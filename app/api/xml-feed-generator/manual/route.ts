import { NextResponse } from 'next/server';
import { after } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { createWriteStream, promises as fs } from 'fs';
import { pipeline } from 'stream/promises';
import { generateXmlStream, collectSourceFields } from '../../lib/xml-stream-generator';
import { generateFeedChunked, FeedCancelledError, type ChunkedFeedContext } from '../../lib/xml-feed-chunks';
import {
  computeUnionSourceFields,
  createValuesContext,
  ensureValuesChunks,
  generateConfigFeedValues,
  type ValuesRunContext,
} from '../../lib/xml-feed-values';
import { ensureConditionAssessmentDictionary } from '../../lib/condition-assessments';
import { getCatalogDataVersion } from '../../lib/catalog-data-version';
import { storeXmlFile, cleanupOldFiles } from '../../lib/blob-storage';
import { recordFeedState } from '../../lib/xml-feed-state';
import { acquireFeedLock, releaseFeedLock, renewFeedLock } from '../../lib/xml-feed-lock';
import { buildCacheKey, cleanupUnusedXmlData } from '../../lib/xml-export-generator';

export const maxDuration = 300; // 5 хвилин для Hobby плану
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

// Abort map для manual trigger джобів
declare global {
  // eslint-disable-next-line no-var
  var __xmlManualAborts: Map<string, AbortController> | undefined;
}

function getManualAbortMap(): Map<string, AbortController> {
  if (!globalThis.__xmlManualAborts) {
    globalThis.__xmlManualAborts = new Map();
  }
  return globalThis.__xmlManualAborts;
}

/**
 * Manual trigger endpoint для генерації XML фідів з адмінки
 * Не вимагає CRON_SECRET авторизації - використовує сесію користувача
 * Використовує after() для фонової генерації (продовжується після закриття сторінки)
 * Створює джоби в xmlExportJobs для відстеження статусу
 *
 * Usage:
 * POST /api/xml-feed-generator/manual?configId=xxx (для конкретного конфігу)
 * POST /api/xml-feed-generator/manual (для всіх активних конфігів)
 */

export async function POST(req: Request) {
  const url = new URL(req.url);
  const configId = url.searchParams.get('configId');
  const forceRefresh = url.searchParams.get('force') === '1';

  console.log('[xml-feed-gen-manual] Starting manual generation task');

  // Якщо налаштовано GitHub token — делегуємо генерацію GitHub Actions:
  // там немає Vercel-ліміту 300s, а job-статуси пише той самий скрипт,
  // тож UI polling працює без змін.
  const githubToken = process.env.GITHUB_TOKEN;
  const githubRepo = process.env.GITHUB_REPO || 'hellenoid/parts-catalog';
  if (githubToken) {
    try {
      const res = await fetch(
        `https://api.github.com/repos/${githubRepo}/actions/workflows/xml-feeds-sync.yml/dispatches`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${githubToken}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ref: 'main',
            inputs: {
              force_refresh: forceRefresh ? 'true' : 'false',
              config_id: configId || '',
            },
          }),
        }
      );

      if (res.status === 204) {
        console.log('[xml-feed-gen-manual] Dispatched to GitHub Actions');
        return NextResponse.json({
          success: true,
          dispatched: true,
          message: 'Генерацію запущено в GitHub Actions. Можна закрити сторінку — статус оновиться автоматично.',
          timestamp: new Date().toISOString(),
        });
      }

      const details = await res.text();
      console.error(`[xml-feed-gen-manual] GitHub dispatch failed: ${res.status} ${details}`);
      return NextResponse.json(
        { error: 'GitHub Actions dispatch failed', details },
        { status: 502 }
      );
    } catch (dispatchError) {
      console.error('[xml-feed-gen-manual] GitHub dispatch error:', dispatchError);
      return NextResponse.json(
        {
          error: 'GitHub Actions dispatch failed',
          details: dispatchError instanceof Error ? dispatchError.message : 'Unknown error',
        },
        { status: 502 }
      );
    }
  }

  let lockOwner: string | null = null;
  let dbForRelease: any = null;

  try {
    const db = await connectToDatabase();
    dbForRelease = db;
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    // Очищаємо старі файли перед генерацією (якщо Blob Storage налаштований)
    try {
      const cleanedUp = await cleanupOldFiles();
      console.log(`[xml-feed-gen-manual] Cleaned up ${cleanedUp} old files`);
    } catch (error) {
      console.log('[xml-feed-gen-manual] Blob Storage cleanup skipped (not configured)');
    }

    // Чищення невикористовуваних XML-даних (прострочені кеші, старі джоби)
    try {
      const cleanupResult = await cleanupUnusedXmlData(db);
      console.log(`[xml-feed-gen-manual] Unused data cleanup: ${JSON.stringify(cleanupResult)}`);
    } catch (error) {
      console.error('[xml-feed-gen-manual] Unused data cleanup failed:', error);
    }

    let configsToProcess;

    if (configId) {
      // Генеруємо тільки конкретний конфіг
      const config = await db.collection('xmlExportConfigs').findOne({
        _id: new ObjectId(configId),
      });
      if (!config) {
        return NextResponse.json(
          { error: 'Configuration not found' },
          { status: 404 }
        );
      }
      configsToProcess = [config];
    } else {
      // Генеруємо всі конфіги з активними посиланнями
      const links = await db
        .collection('xmlExportLinks')
        .find({ active: true })
        .toArray();

      const uniqueConfigIds = new Set(links.map((link) => link.configId));
      configsToProcess = await db
        .collection('xmlExportConfigs')
        .find({
          _id: { $in: Array.from(uniqueConfigIds).map((id) => new ObjectId(id)) },
        })
        .toArray();
    }

    console.log(`[xml-feed-gen-manual] Processing ${configsToProcess.length} configurations`);

    // Розподілений lock: не запускаємо генерацію паралельно з GH Actions/іншими запусками
    lockOwner = `manual-${Date.now()}`;
    const lockAcquired = await acquireFeedLock(db, { owner: lockOwner, waitMs: 0 });
    if (!lockAcquired) {
      return NextResponse.json(
        {
          success: false,
          error: 'GENERATION_IN_PROGRESS',
          message: 'Генерація XML вже виконується (інший процес). Зачекайте завершення.',
        },
        { status: 409 }
      );
    }

    // Створюємо джоби для кожної конфігурації для відстеження
    const jobIds: ObjectId[] = [];
    const now = new Date();
    const generationStartTime = Date.now();

    for (const config of configsToProcess) {
      const configIdStr = String(config._id);
      const configName = config.name || 'unnamed';

      // Перевіряємо, чи вже є активний джоб
      const existing = await db.collection('xmlExportJobs').findOne({
        configId: configIdStr,
        status: { $in: ['queued', 'running'] },
      });

      if (existing) {
        console.log(`[xml-feed-gen-manual] Job already running for ${configName}, skipping`);
        continue;
      }

      // Створюємо новий джоб
      const insert = await db.collection('xmlExportJobs').insertOne({
        configId: configIdStr,
        configName,
        status: 'queued' as JobStatus,
        createdAt: now,
        updatedAt: now,
        startedAt: null,
        finishedAt: null,
        progress: null,
        error: null,
        source: 'admin-manual',
      });

      jobIds.push(insert.insertedId);
    }

    // Запускаємо генерацію в фоні з after()
    const promise = runGenerationInBackground(db, configsToProcess, jobIds, forceRefresh, generationStartTime, lockOwner);
    after(() => promise);

    return NextResponse.json({
      success: true,
      message: 'Генерація запущена в фоні. Можна закрити сторінку.',
      processed: configsToProcess.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[xml-feed-gen-manual] Fatal error:', error);
    // Якщо lock захоплено, але генерацію не запущено — звільняємо
    if (dbForRelease && lockOwner) {
      await releaseFeedLock(dbForRelease, lockOwner).catch(() => {});
    }
    return NextResponse.json(
      {
        error: 'Generation failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE endpoint для скасування manual trigger джобів
 */
export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const configId = url.searchParams.get('configId');

  if (!configId) {
    return NextResponse.json(
      { error: 'configId is required' },
      { status: 400 }
    );
  }

  console.log(`[xml-feed-gen-manual] Cancelling manual job for config: ${configId}`);

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    // Знаходимо активний джоб
    const job = await db.collection('xmlExportJobs').findOne({
      configId,
      status: { $in: ['queued', 'running'] },
    });

    if (!job) {
      return NextResponse.json(
        { error: 'No active job found' },
        { status: 404 }
      );
    }

    // Скасовуємо через AbortController
    const abortMap = getManualAbortMap();
    const controller = abortMap.get(String(job._id));
    if (controller) {
      controller.abort();
      abortMap.delete(String(job._id));
      console.log(`[xml-feed-gen-manual] Aborted job: ${job._id}`);
    }

    // Оновлюємо статус
    await db.collection('xmlExportJobs').updateOne(
      { _id: job._id },
      {
        $set: {
          status: 'cancelled' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          progress: null,
        },
      }
    );

    return NextResponse.json({
      success: true,
      message: 'Job cancelled',
    });
  } catch (error) {
    console.error('[xml-feed-gen-manual] Error cancelling job:', error);
    return NextResponse.json(
      {
        error: 'Failed to cancel job',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

/**
 * GET endpoint для отримання статусу manual trigger джоба
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const configId = url.searchParams.get('configId');

  if (!configId) {
    return NextResponse.json(
      { error: 'configId is required' },
      { status: 400 }
    );
  }

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    // Пріоритет — активний джоб: auto-cleaned старі job-и мають finishedAt=now
    // і інакше "обганяють" свіжий queued/running у сортуванні по finishedAt.
    const job =
      (await db.collection('xmlExportJobs').findOne(
        { configId, status: { $in: ['queued', 'running'] } },
        { sort: { createdAt: -1 } }
      )) ??
      (await db.collection('xmlExportJobs').findOne(
        { configId },
        { sort: { finishedAt: -1, createdAt: -1, updatedAt: -1 } }
      ));

    return NextResponse.json({
      job,
    });
  } catch (error) {
    console.error('[xml-feed-gen-manual] Error getting job status:', error);
    return NextResponse.json(
      {
        error: 'Failed to get job status',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

async function runGenerationInBackground(
  db: any,
  configsToProcess: any[],
  jobIds: ObjectId[],
  forceRefresh: boolean,
  generationStartTime: number,
  lockOwner: string
) {
  const results = [];

  // Скасування через DELETE працює крос-інстансно: перевіряємо, чи лишився
  // хоча б один активний (queued/running) джоб цього run. Якщо всі скасовано —
  // зупиняємо генерацію на межі наступного чанку/конфігу.
  const isCancelled = async (): Promise<boolean> => {
    const active = await db
      .collection('xmlExportJobs')
      .countDocuments({
        _id: { $in: jobIds },
        status: { $in: ['queued', 'running'] },
      })
      .catch(() => 1); // при помилці не перериваємо генерацію
    return active === 0;
  };

  // Прогрес по етапах для всіх джобів
  const setAllProgress = async (text: string) => {
    await db.collection('xmlExportJobs').updateMany(
      { _id: { $in: jobIds }, status: { $in: ['queued', 'running'] } },
      { $set: { progress: text, updatedAt: new Date() } }
    );
  };

  try {
  // Спільний контекст інкрементальної генерації + версія даних (один раз на run)
  let chunkedCtx: ChunkedFeedContext | null = null;
  let valuesCtx: ValuesRunContext | null = null;
  let currentDataVersion = '';
  try {
    await setAllProgress('Етап 1/2: оновлення спільних значень каталогу');
    await ensureConditionAssessmentDictionary(db);
    currentDataVersion = await getCatalogDataVersion(db);
    chunkedCtx = {
      scanStartedAt: new Date(),
      sourceFieldsUnion: Array.from(
        new Set(
          configsToProcess.flatMap((config: any) =>
            collectSourceFields(config.fieldMappings || [])
          )
        )
      ),
      heartbeat: () => renewFeedLock(db, lockOwner).catch(() => {}),
      isCancelled,
    };
    // Shared-values пайплайн: union по всіх конфігах колекції
    valuesCtx = createValuesContext(await computeUnionSourceFields(db));
    valuesCtx.heartbeat = () => renewFeedLock(db, lockOwner).catch(() => {});
    valuesCtx.isCancelled = isCancelled;
    const valuesReady = await ensureValuesChunks(db, valuesCtx);
    if (!valuesReady.ready) {
      console.log(`[xml-feed-gen-manual-bg] Values chunks unavailable (${valuesReady.reason})`);
      valuesCtx = null;
    }
  } catch (error) {
    // Скасування не маскуємо під помилку ініціалізації — пропускаємо нагору
    if (error instanceof FeedCancelledError) throw error;
    console.warn('[xml-feed-gen-manual-bg] Incremental context init failed, will use legacy path:', error);
  }

  for (let i = 0; i < configsToProcess.length; i++) {
    if (await isCancelled()) throw new FeedCancelledError();
    const config = configsToProcess[i];
    const jobId = jobIds[i];
    const configIdStr = String(config._id);
    const configName = config.name || 'unnamed';
    const configStartTime = Date.now();

    // Продовжуємо TTL lock та інформуємо про етап
    await renewFeedLock(db, lockOwner).catch(() => {});
    if (jobId) {
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId },
        {
          $set: {
            progress: `Етап 2/2: конфігурація ${i + 1}/${configsToProcess.length} — ${configName}`,
            updatedAt: new Date(),
          },
        }
      );
    }

    if (!jobId) {
      console.log(`[xml-feed-gen-manual-bg] Skipping ${configName} - no job created`);
      continue;
    }

    console.log(`[xml-feed-gen-manual-bg] Processing config: ${configIdStr} (${configName})`);

    // Створюємо AbortController для цього джоба
    const abortController = new AbortController();
    const abortMap = getManualAbortMap();
    abortMap.set(String(jobId), abortController);

    try {
      // Оновлюємо статус на running
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId },
        {
          $set: {
            status: 'running' as JobStatus,
            startedAt: new Date(),
            updatedAt: new Date(),
            progress: 'Генерація XML',
          },
        }
      );

      // Скасування могло прийти поки джоб чекав у черзі — не генеруємо марно
      const jobDoc = await db.collection('xmlExportJobs').findOne(
        { _id: jobId },
        { projection: { status: 1 } }
      );
      if (!jobDoc || jobDoc.status === 'cancelled') throw new FeedCancelledError();

      // Спроба shared-values генерації (спільні чанки + компіляція моноліту).
      if (valuesCtx) {
        try {
          const values = await generateConfigFeedValues(db, config, valuesCtx, {
            forceRefresh,
            dataVersion: currentDataVersion,
            onProgress: async (done, total, label) => {
              await db.collection('xmlExportJobs').updateOne(
                { _id: jobId },
                {
                  $set: {
                    progress: `Значення ${done}/${total} (${label})`,
                    updatedAt: new Date(),
                  },
                }
              );
            },
          });

          if (values.status === 'skipped') {
            await db.collection('xmlExportJobs').updateOne(
              { _id: jobId },
              {
                $set: {
                  status: 'done' as JobStatus,
                  finishedAt: new Date(),
                  updatedAt: new Date(),
                  progress: null,
                  partsCount: values.totalItems,
                  dataVersion: currentDataVersion,
                  lastDataUpdate: new Date().toISOString(),
                  error: null,
                },
              }
            );
            results.push({
              configId: configIdStr,
              configName,
              status: 'skipped',
              reason: 'no_changes',
              totalItems: values.totalItems,
            });
            continue;
          }

          if (values.status === 'success') {
            await db.collection('xmlExportJobs').updateOne(
              { _id: jobId },
              {
                $set: {
                  status: 'done' as JobStatus,
                  finishedAt: new Date(),
                  updatedAt: new Date(),
                  progress: null,
                  bytes: values.size,
                  dataVersion: currentDataVersion,
                  partsCount: values.totalItems,
                  lastDataUpdate: new Date().toISOString(),
                  error: null,
                },
              }
            );
            results.push({
              configId: configIdStr,
              configName,
              status: 'success',
              size: values.size,
              totalItems: values.totalItems,
              url: values.url,
            });
            continue;
          }

          console.log(`[xml-feed-gen-manual-bg] Values unavailable for ${configName} (${values.reason}), trying chunked`);
        } catch (valuesError) {
          console.error(`[xml-feed-gen-manual-bg] Values generation failed for ${configName}, falling back:`, valuesError);
        }
      }

      // Спроба інкрементальної генерації по чанках (швидко при малих змінах).
      // 'fallback' або помилка → legacy-шлях нижче.
      if (chunkedCtx) {
        try {
          const chunked = await generateFeedChunked(db, config, {
            forceRefresh,
            dataVersion: currentDataVersion,
            ctx: chunkedCtx,
            onChunkProgress: async (done, total, label) => {
              await db.collection('xmlExportJobs').updateOne(
                { _id: jobId },
                {
                  $set: {
                    progress: `Чанк ${done}/${total} (${label})`,
                    updatedAt: new Date(),
                  },
                }
              );
            },
          });

          if (chunked.status === 'skipped') {
            await db.collection('xmlExportJobs').updateOne(
              { _id: jobId },
              {
                $set: {
                  status: 'done' as JobStatus,
                  finishedAt: new Date(),
                  updatedAt: new Date(),
                  progress: null,
                  partsCount: chunked.totalItems,
                  dataVersion: currentDataVersion,
                  lastDataUpdate: new Date().toISOString(),
                  error: null,
                },
              }
            );
            results.push({
              configId: configIdStr,
              configName,
              status: 'skipped',
              reason: 'no_changes',
              totalItems: chunked.totalItems,
            });
            continue;
          }

          if (chunked.status === 'success') {
            await db.collection('xmlExportJobs').updateOne(
              { _id: jobId },
              {
                $set: {
                  status: 'done' as JobStatus,
                  finishedAt: new Date(),
                  updatedAt: new Date(),
                  progress: null,
                  bytes: chunked.size,
                  dataVersion: currentDataVersion,
                  partsCount: chunked.totalItems,
                  staleChunks: chunked.staleChunks,
                  lastDataUpdate: new Date().toISOString(),
                  error: null,
                },
              }
            );
            results.push({
              configId: configIdStr,
              configName,
              status: 'success',
              size: chunked.size,
              totalItems: chunked.totalItems,
              url: chunked.url,
            });
            continue;
          }

          console.log(`[xml-feed-gen-manual-bg] Chunked unavailable for ${configName} (${chunked.reason}), using legacy path`);
        } catch (chunkedError) {
          console.error(`[xml-feed-gen-manual-bg] Chunked generation failed for ${configName}, falling back:`, chunkedError);
        }
      }

      // Генеруємо XML stream з AbortSignal
      const { stream, metadata } = await generateXmlStream(db, {
        config,
        signal: abortController.signal,
        onProgress: async (processed: number, total: number) => {
          console.log(`[xml-feed-gen-manual-bg] Progress for ${configName}: ${processed}/${total}`);
          // Оновлюємо прогрес в джобі
          await db.collection('xmlExportJobs').updateOne(
            { _id: jobId },
            {
              $set: {
                progress: `Виконано ${processed}/${total}`,
                partsCount: total,
                updatedAt: new Date(),
              },
            }
          );
        },
      });

      // Використовуємо тимчасовий файл для уникнення вичерпання пам'яті
      const tempFilePath = `/tmp/xml-manual-${String(jobId)}.xml`;
      await streamToFile(stream, tempFilePath);
      const xmlContent = await fs.readFile(tempFilePath, 'utf-8');

      // Очищаємо тимчасовий файл
      try {
        await fs.unlink(tempFilePath);
      } catch (error) {
        console.warn(`[xml-feed-gen-manual-bg] Failed to delete temp file: ${tempFilePath}`);
      }

      let stored;
      try {
        // Зберігаємо в Blob Storage
        stored = await storeXmlFile(configIdStr, configName, xmlContent, {
          dataVersion: metadata.dataVersion,
          totalItems: metadata.totalItems,
          onlyInStock: config.onlyInStock || false,
          skipZeroPrice: config.skipZeroPrice || false,
          skipUnpricedOeDuplicates: config.skipUnpricedOeDuplicates || false,
        });
        const configDuration = Date.now() - configStartTime;
        console.log(`[xml-feed-gen-manual-bg] Generated ${configName}: ${stored.size} bytes, ${metadata.totalItems} items, duration: ${configDuration}ms, url: ${stored.url}`);
      } catch (error) {
        console.log(`[xml-feed-gen-manual-bg] Blob Storage not configured, using MongoDB cache only`);
        stored = {
          size: Buffer.byteLength(xmlContent),
          url: null,
        };
      }

      // Оновлюємо стан фіда в Mongo (Blob metadata не підтримується SDK)
      if (stored.url) {
        await recordFeedState(db, configIdStr, {
          onlyInStock: Boolean(config.onlyInStock),
          skipZeroPrice: Boolean(config.skipZeroPrice),
          skipUnpricedOeDuplicates: Boolean(config.skipUnpricedOeDuplicates),
          dataVersion: metadata.dataVersion,
          totalItems: metadata.totalItems,
        });
      }

      // Оновлюємо кеш в MongoDB (для сумісності з існуючою системою)
      // Тільки якщо Blob Storage налаштований, оскільки MongoDB має ліміт 16MB на документ
      if (stored.url) {
        const cacheKey = buildCacheKey(config);
        try {
          await db.collection('xmlExportCache').updateOne(
            { key: cacheKey },
            {
              $set: {
                configId: configIdStr,
                xml: xmlContent,
                generatedAt: Date.now(),
                bytes: stored.size,
                dataVersion: metadata.dataVersion,
              },
            },
            { upsert: true }
          );
          console.log(`[xml-feed-gen-manual-bg] Updated MongoDB cache for ${configName}`);
        } catch (error) {
          // Якщо файл завеликий для MongoDB кешу (>16MB), ігноруємо помилку
          if (error instanceof Error && error.message.includes('out of range')) {
            console.log(`[xml-feed-gen-manual-bg] XML too large for MongoDB cache (${stored.size} bytes), relying on Blob Storage only`);
          } else {
            throw error;
          }
        }
      } else {
        console.log(`[xml-feed-gen-manual-bg] Blob Storage not configured, skipping MongoDB cache update`);
      }

      // Оновлюємо статус на done
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId },
        {
          $set: {
            status: 'done' as JobStatus,
            finishedAt: new Date(),
            updatedAt: new Date(),
            progress: null,
            bytes: stored.size,
            dataVersion: metadata.dataVersion,
            lastDataUpdate: new Date().toISOString(),
            error: null,
          },
        }
      );

      results.push({
        configId: configIdStr,
        configName,
        status: 'success',
        size: stored.size,
        totalItems: metadata.totalItems,
        url: stored.url,
      });
    } catch (error) {
      console.error(`[xml-feed-gen-manual-bg] Error processing ${configName}:`, error);

      // Перевіряємо, чи помилка через abort/скасування
      if (error instanceof FeedCancelledError || (error instanceof Error && error.name === 'AbortError')) {
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId },
          {
            $set: {
              status: 'cancelled' as JobStatus,
              finishedAt: new Date(),
              updatedAt: new Date(),
              progress: null,
            },
          }
        );
        console.log(`[xml-feed-gen-manual-bg] Job cancelled: ${configName}`);
      } else {
        // Оновлюємо статус на error
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId },
          {
            $set: {
              status: 'error' as JobStatus,
              finishedAt: new Date(),
              updatedAt: new Date(),
              progress: null,
              error: error instanceof Error ? error.message : 'Unknown error',
            },
          }
        );

        results.push({
          configId: configIdStr,
          configName,
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    } finally {
      // Очищаємо AbortController
      abortMap.delete(String(jobId));
    }
  }

  const totalDuration = Date.now() - generationStartTime;
  console.log(`[xml-feed-gen-manual-bg] Completed: ${results.length} configurations processed, total duration: ${totalDuration}ms`);
  } catch (error) {
    // Фатальна помилка або скасування поза per-config try (наприклад, Етап 1).
    // Закриваємо активні джоби цього run, щоб вони не висіли 'running' до stale-timeout.
    const cancelled = error instanceof FeedCancelledError;
    console.error(`[xml-feed-gen-manual-bg] ${cancelled ? 'Cancelled' : 'Fatal error'}:`, error);
    await db.collection('xmlExportJobs').updateMany(
      { _id: { $in: jobIds }, status: { $in: ['queued', 'running'] } },
      {
        $set: {
          status: cancelled ? ('cancelled' as JobStatus) : ('error' as JobStatus),
          finishedAt: new Date(),
          updatedAt: new Date(),
          progress: null,
          ...(cancelled ? {} : { error: error instanceof Error ? error.message : 'Unknown error' }),
        },
      }
    );
  } finally {
    await releaseFeedLock(db, lockOwner).catch(() => {});
    console.log('[xml-feed-gen-manual-bg] Feed lock released');
  }
}

/**
 * Helper: конвертує Node.js Readable stream в файл (для уникнення вичерпання пам'яті)
 */
async function streamToFile(stream: Readable, filePath: string): Promise<void> {
  const writeStream = createWriteStream(filePath);
  await pipeline(stream, writeStream);
}
