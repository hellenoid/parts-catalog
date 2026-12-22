import { NextResponse } from 'next/server';
import { after } from 'next/server';
import { connectToDatabase } from '../../../../lib/mongodb';
import type { Db } from 'mongodb';
import { ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { createWriteStream, promises as fs } from 'fs';
import { pipeline } from 'stream/promises';
import { generateXmlStream, collectSourceFields } from '../../../lib/xml-stream-generator';
import { generateFeedChunked, FeedCancelledError, type ChunkedFeedContext } from '../../../lib/xml-feed-chunks';
import {
  computeUnionSourceFields,
  createValuesContext,
  ensureValuesChunks,
  generateConfigFeedValues,
} from '../../../lib/xml-feed-values';
import { ensureConditionAssessmentDictionary } from '../../../lib/condition-assessments';
import { getCatalogDataVersion } from '../../../lib/catalog-data-version';
import { storeXmlFile } from '../../../lib/blob-storage';
import { recordFeedState } from '../../../lib/xml-feed-state';
import { acquireFeedLock, releaseFeedLock, renewFeedLock } from '../../../lib/xml-feed-lock';
import { enqueueFeedConfig } from '../../../lib/xml-feed-queue';
import {
  XmlExportAbortedError,
  abortXmlGenerationsForConfig,
  cleanupUnusedXmlData,
} from '../../../lib/xml-export-generator';

/** Великі каталоги можуть генеруватися довго — дозволяємо фоновій задачі жити довше. */
export const maxDuration = 300; // 5 хвилин (максимум для hobby плану Vercel)
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

const STALE_JOB_MS = 45 * 60 * 1000;
const HEARTBEAT_MS = 10_000;

type AbortMaps = {
  byJobId: Map<string, AbortController>;
  byConfigId: Map<string, AbortController>;
};

declare global {
  // eslint-disable-next-line no-var
  var __xmlRefreshAborts: AbortMaps | undefined;
}

/** Зберігаємо на globalThis — інакше Turbopack HMR губить Map і скасування «не бачить» джоб. */
function getAbortMaps(): AbortMaps {
  if (!globalThis.__xmlRefreshAborts) {
    globalThis.__xmlRefreshAborts = {
      byJobId: new Map(),
      byConfigId: new Map(),
    };
  }
  return globalThis.__xmlRefreshAborts;
}

class JobCancelledError extends Error {
  constructor() {
    super('Job cancelled');
    this.name = 'JobCancelledError';
  }
}

async function markStaleJobs(db: Db, configId?: string) {
  const cutoff = new Date(Date.now() - STALE_JOB_MS);
  const filter: Record<string, unknown> = {
    status: { $in: ['queued', 'running'] },
    updatedAt: { $lt: cutoff },
  };
  if (configId) filter.configId = configId;

  await db.collection('xmlExportJobs').updateMany(filter, {
    $set: {
      status: 'error' as JobStatus,
      finishedAt: new Date(),
      updatedAt: new Date(),
      error: 'Час очікування вичерпано (процес перервано на сервері)',
    },
  });
}

async function assertJobActive(db: Db, jobId: ObjectId, signal: AbortSignal) {
  if (signal.aborted) throw new JobCancelledError();

  const job = await db.collection('xmlExportJobs').findOne(
    { _id: jobId },
    { projection: { status: 1 } }
  );
  if (!job || job.status === 'cancelled') throw new JobCancelledError();
  if (job.status !== 'queued' && job.status !== 'running') {
    throw new JobCancelledError();
  }
}

function registerAbort(jobId: ObjectId, configId: string): AbortController {
  const maps = getAbortMaps();
  const jobKey = jobId.toString();

  const prev = maps.byConfigId.get(configId);
  if (prev && !prev.signal.aborted) {
    prev.abort();
  }

  const controller = new AbortController();
  maps.byJobId.set(jobKey, controller);
  maps.byConfigId.set(configId, controller);
  return controller;
}

function clearAbortRegistration(jobId: ObjectId, configId: string, controller: AbortController) {
  const maps = getAbortMaps();
  maps.byJobId.delete(jobId.toString());
  if (maps.byConfigId.get(configId) === controller) {
    maps.byConfigId.delete(configId);
  }
}

function abortConfigJobs(configId: string) {
  const maps = getAbortMaps();
  const controller = maps.byConfigId.get(configId);
  if (controller && !controller.signal.aborted) {
    controller.abort();
  }
  maps.byConfigId.delete(configId);
  if (controller) {
    for (const [jobKey, ctrl] of [...maps.byJobId.entries()]) {
      if (ctrl === controller) maps.byJobId.delete(jobKey);
    }
  }
}

async function runRefreshJob(jobId: ObjectId, configId: string, signal: AbortSignal) {
  const jobKey = jobId.toString();
  const configIdStr = configId;
  console.log(`[xml-refresh] start job=${jobKey} config=${configIdStr}`);

  const controller = getAbortMaps().byJobId.get(jobKey);
  const db = await connectToDatabase();
  if (!db) {
    if (controller) clearAbortRegistration(jobId, configIdStr, controller);
    return;
  }

  // Розподілений lock: не запускаємо генерацію паралельно з GH Actions/іншими запусками
  const lockOwner = `refresh-${jobKey}`;
  const lockAcquired = await acquireFeedLock(db, { owner: lockOwner, waitMs: 0 });
  if (!lockAcquired) {
    // Lock зайнятий — ставимо конфіг у чергу: наступний GH run обробить її
    // після основних конфігів. Джоб лишається 'queued' (не помилка).
    console.log(`[xml-refresh] Feed lock held by another process, queueing config=${configIdStr} job=${jobKey}`);
    await enqueueFeedConfig(db, configIdStr).catch((e) =>
      console.error('[xml-refresh] Failed to enqueue config:', e)
    );
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: { $in: ['queued', 'running'] } },
      {
        $set: {
          progress: 'В черзі на генерацію',
          updatedAt: new Date(),
        },
      }
    );
    if (controller) clearAbortRegistration(jobId, configIdStr, controller);
    return;
  }
  console.log(`[xml-refresh] Feed lock acquired, job=${jobKey}`);

  let heartbeat: ReturnType<typeof setInterval> | null = null;
  const jobStartTime = Date.now();

  try {
    const claimed = await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'queued' },
      {
        $set: {
          status: 'running' as JobStatus,
          startedAt: new Date(),
          updatedAt: new Date(),
          progress: 'Завантаження конфігурації',
        },
      }
    );

    if (claimed.matchedCount === 0) {
      console.log(`[xml-refresh] job=${jobKey} not claimed (already cancelled or taken)`);
      return;
    }

    heartbeat = setInterval(() => {
      if (signal.aborted) return;
      void db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: 'running' },
        { $set: { updatedAt: new Date() } }
      );
      void renewFeedLock(db, lockOwner);
    }, HEARTBEAT_MS);

    const jobDoc = await db.collection('xmlExportJobs').findOne({ _id: jobId });

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(configIdStr) });
    if (!config) {
      throw new Error('Configuration not found');
    }

    const configName = config.name || 'unnamed';
    console.log(`[xml-refresh] Generating XML for config: ${configIdStr} (${configName})`);

    // Чищення невикористовуваних XML-даних під час генерації
    try {
      const cleanupResult = await cleanupUnusedXmlData(db);
      console.log(`[xml-refresh] Unused data cleanup: ${JSON.stringify(cleanupResult)}`);
    } catch (error) {
      console.error('[xml-refresh] Unused data cleanup failed:', error);
    }

    await assertJobActive(db, jobId, signal);

    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      {
        $set: {
          progress: 'Читання каталогу',
          updatedAt: new Date(),
        },
      }
    );

    console.log(`[xml-refresh] Reading catalog for job=${jobKey}`);

    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      {
        $set: {
          progress: 'Генерація XML',
          updatedAt: new Date(),
        },
      }
    );

    // Скасування з адмінки — крос-інстансно через статус джоба в Mongo
    const jobCancelled = async (): Promise<boolean> => {
      const job = await db.collection('xmlExportJobs').findOne(
        { _id: jobId },
        { projection: { status: 1 } }
      );
      return !job || (job.status !== 'queued' && job.status !== 'running');
    };

    // Спроба shared-values генерації: спільні values-чанки + компіляція моноліту.
    // 'fallback' або помилка → chunked v1 → legacy-шлях нижче.
    let valuesHandled = false;
    let currentDataVersion = '';
    try {
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: 'running' },
        { $set: { progress: 'Етап 1/2: спільні значення каталогу', updatedAt: new Date() } }
      );
      await ensureConditionAssessmentDictionary(db);
      currentDataVersion = await getCatalogDataVersion(db);
      const valuesCtx = createValuesContext(await computeUnionSourceFields(db));
      valuesCtx.heartbeat = () => renewFeedLock(db, lockOwner).catch(() => {});
      valuesCtx.isCancelled = jobCancelled;
      const valuesReady = await ensureValuesChunks(db, valuesCtx);
      if (valuesReady.ready) {
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId, status: 'running' },
          { $set: { progress: 'Етап 2/2: компіляція XML цього фіда', updatedAt: new Date() } }
        );
        const values = await generateConfigFeedValues(db, config, valuesCtx, {
          forceRefresh: false,
          dataVersion: currentDataVersion,
          onProgress: async (done, total, label) => {
            await db.collection('xmlExportJobs').updateOne(
              { _id: jobId, status: 'running' },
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
            { _id: jobId, status: 'running' },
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
          console.log(`[xml-refresh] done job=${jobKey} (values skipped, no changes)`);
          valuesHandled = true;
        } else if (values.status === 'success') {
          await db.collection('xmlExportJobs').updateOne(
            { _id: jobId, status: 'running' },
            {
              $set: {
                status: 'done' as JobStatus,
                finishedAt: new Date(),
                updatedAt: new Date(),
                progress: null,
                bytes: values.size,
                partsCount: values.totalItems,
                dataVersion: currentDataVersion,
                lastDataUpdate: new Date().toISOString(),
                error: null,
              },
            }
          );
          console.log(`[xml-refresh] done job=${jobKey} (values compiled)`);
          valuesHandled = true;
        } else {
          console.log(`[xml-refresh] Values unavailable (${values.reason}), trying chunked`);
        }
      }
    } catch (valuesError) {
      // Скасування не маскуємо під помилку — пропускаємо у outer catch
      if (valuesError instanceof FeedCancelledError) throw valuesError;
      console.error(`[xml-refresh] Values generation failed, falling back:`, valuesError);
    }

    if (valuesHandled) return;

    // Спроба інкрементальної генерації по чанках (швидко при малих змінах).
    // 'fallback' або помилка → legacy-шлях нижче.
    let chunkedHandled = false;
    try {
      await ensureConditionAssessmentDictionary(db);
      if (!currentDataVersion) currentDataVersion = await getCatalogDataVersion(db);
      const chunkedDataVersion = currentDataVersion;
      const chunkedCtx: ChunkedFeedContext = {
        scanStartedAt: new Date(),
        sourceFieldsUnion: collectSourceFields(config.fieldMappings || []),
        heartbeat: () => renewFeedLock(db, lockOwner).catch(() => {}),
        isCancelled: jobCancelled,
      };

      const chunked = await generateFeedChunked(db, config, {
        forceRefresh: false,
        dataVersion: chunkedDataVersion,
        ctx: chunkedCtx,
        onChunkProgress: async (done, total, label) => {
          await db.collection('xmlExportJobs').updateOne(
            { _id: jobId, status: 'running' },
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
          { _id: jobId, status: 'running' },
          {
            $set: {
              status: 'done' as JobStatus,
              finishedAt: new Date(),
              updatedAt: new Date(),
              progress: null,
              partsCount: chunked.totalItems,
              dataVersion: chunkedDataVersion,
              lastDataUpdate: new Date().toISOString(),
              error: null,
            },
          }
        );
        console.log(`[xml-refresh] done job=${jobKey} (chunked skipped, no changes)`);
        chunkedHandled = true;
      } else if (chunked.status === 'success') {
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId, status: 'running' },
          {
            $set: {
              status: 'done' as JobStatus,
              finishedAt: new Date(),
              updatedAt: new Date(),
              progress: null,
              bytes: chunked.size,
              dataVersion: chunkedDataVersion,
              partsCount: chunked.totalItems,
              staleChunks: chunked.staleChunks,
              lastDataUpdate: new Date().toISOString(),
              error: null,
            },
          }
        );
        console.log(`[xml-refresh] done job=${jobKey} (chunked, stale=${chunked.staleChunks})`);
        chunkedHandled = true;
      } else {
        console.log(`[xml-refresh] Chunked unavailable (${chunked.reason}), using legacy path`);
      }
    } catch (chunkedError) {
      if (chunkedError instanceof FeedCancelledError) throw chunkedError;
      console.error(`[xml-refresh] Chunked generation failed, falling back to legacy:`, chunkedError);
    }

    if (chunkedHandled) return;

    // Використовуємо streaming генератор для генерації XML з нуля з актуальних даних БД
    const { stream, metadata } = await generateXmlStream(db, {
      config,
      signal,
      onProgress: async (processed: number, total: number) => {
        console.log(`[xml-refresh] Progress for ${configName}: ${processed}/${total}`);
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId },
          {
            $set: {
              progress: `${processed}/${total}`,
              partsCount: total,
              updatedAt: new Date(),
            },
          }
        );
      },
    });

    // Використовуємо тимчасовий файл для уникнення вичерпання пам'яті
    const tempFilePath = `/tmp/xml-refresh-${jobKey}.xml`;
    console.log(`[xml-refresh] Writing stream to temp file: ${tempFilePath}`);
    await streamToFile(stream, tempFilePath);
    console.log(`[xml-refresh] Stream written successfully, reading temp file: ${tempFilePath}`);
    const xmlContent = await fs.readFile(tempFilePath, 'utf-8');
    console.log(`[xml-refresh] File read successfully, size: ${Buffer.byteLength(xmlContent)} bytes`);

    // Очищаємо тимчасовий файл
    try {
      await fs.unlink(tempFilePath);
      console.log(`[xml-refresh] Deleted temp file: ${tempFilePath}`);
    } catch (error) {
      console.warn(`[xml-refresh] Failed to delete temp file: ${tempFilePath}`);
    }

    const jobDuration = Date.now() - jobStartTime;
    console.log(`[xml-refresh] XML generated for ${configName}: ${Buffer.byteLength(xmlContent)} bytes, ${metadata.totalItems} items, duration: ${jobDuration}ms`);

    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      {
        $set: {
          progress: `Збереження у Blob Storage`,
          updatedAt: new Date(),
        },
      }
    );

    // Зберігаємо в Blob Storage
    let stored;
    let blobError = null;
    console.log(`[xml-refresh] Attempting to store XML in Blob: configId=${configIdStr}, size=${Buffer.byteLength(xmlContent)} bytes`);
    try {
      stored = await storeXmlFile(configIdStr, configName, xmlContent, {
        dataVersion: metadata.dataVersion,
        totalItems: metadata.totalItems,
        onlyInStock: config.onlyInStock || false,
        skipZeroPrice: config.skipZeroPrice || false,
        skipUnpricedOeDuplicates: config.skipUnpricedOeDuplicates || false,
      });
      console.log(`[xml-refresh] Stored in Blob: ${stored.url}, size: ${stored.size} bytes`);
    } catch (error) {
      blobError = error instanceof Error ? error.message : String(error);
      console.error(`[xml-refresh] Blob Storage error: ${blobError}`);
      stored = {
        size: Buffer.byteLength(xmlContent),
        url: null,
      };
    }
    console.log(`[xml-refresh] Blob storage operation completed, has URL: ${!!stored.url}`);

    // Якщо не вдалося зберегти в Blob Storage - помечаємо джоб як error
    if (!stored.url) {
      console.error(`[xml-refresh] Job marked as error due to Blob Storage failure: ${blobError}`);
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: 'running' },
        {
          $set: {
            status: 'error' as JobStatus,
            finishedAt: new Date(),
            updatedAt: new Date(),
            progress: null,
            error: blobError || 'Failed to store in Blob Storage',
          },
        }
      );
      return;
    }

    await recordFeedState(db, configIdStr, {
      onlyInStock: Boolean(config.onlyInStock),
      skipZeroPrice: Boolean(config.skipZeroPrice),
      skipUnpricedOeDuplicates: Boolean(config.skipUnpricedOeDuplicates),
      dataVersion: metadata.dataVersion,
      totalItems: metadata.totalItems,
    });

    const done = await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      {
        $set: {
          status: 'done' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          progress: null,
          bytes: stored.size,
          dataVersion: metadata.dataVersion,
          partsCount: metadata.totalItems,
          lastDataUpdate: new Date().toISOString(),
          error: null,
        },
      }
    );

    if (done.matchedCount > 0) {
      console.log(
        `[xml-refresh] done job=${jobKey}, config=${configIdStr}, items=${metadata.totalItems}, size=${stored.size} bytes`
      );
    } else {
      console.log(`[xml-refresh] finished but status was not running (cancelled?) job=${jobKey}`);
    }
  } catch (error) {
    const isCancelled =
      error instanceof JobCancelledError ||
      error instanceof FeedCancelledError ||
      error instanceof XmlExportAbortedError ||
      (error instanceof Error && error.name === 'AbortError') ||
      signal.aborted;

    if (isCancelled) {
      console.log(`[xml-refresh] cancelled job=${jobKey}`);
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: { $in: ['queued', 'running', 'cancelled'] } },
        {
          $set: {
            status: 'cancelled' as JobStatus,
            finishedAt: new Date(),
            updatedAt: new Date(),
            progress: null,
            error: null,
          },
        }
      );
      return;
    }

    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[xml-refresh] failed job=${jobKey}:`, error);
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: { $in: ['queued', 'running'] } },
      {
        $set: {
          status: 'error' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          progress: null,
          error: message,
        },
      }
    );
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    await releaseFeedLock(db, lockOwner).catch(() => {});
    console.log(`[xml-refresh] Feed lock released, job=${jobKey}`);
    if (controller) {
      clearAbortRegistration(jobId, configIdStr, controller);
    } else {
      getAbortMaps().byJobId.delete(jobKey);
    }
  }
}

/**
 * Helper: конвертує Node.js Readable stream в файл (для уникнення вичерпання пам'яті)
 */
async function streamToFile(stream: Readable, filePath: string): Promise<void> {
  const writeStream = createWriteStream(filePath);
  await pipeline(stream, writeStream);
}

function scheduleRefreshJob(jobId: ObjectId, configId: string, signal: AbortSignal) {
  // Стартуємо одразу (надійно в next dev), after() тримає процес на serverless.
  const promise = runRefreshJob(jobId, configId, signal);
  try {
    after(() => promise);
  } catch {
    // promise вже виконується
  }
}

/** Статус останнього джоба. ?light=1 — лише статус (для полінгу, без важких запитів). */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const light = new URL(req.url).searchParams.get('light') === '1';

  try {
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    // Пріоритет — активний джоб: auto-cleaned старі job-и мають finishedAt=now
    // і інакше "обганяють" свіжий queued/running у сортуванні по finishedAt.
    const job =
      (await db
        .collection('xmlExportJobs')
        .find({ configId: id, status: { $in: ['queued', 'running'] } })
        .sort({ createdAt: -1 })
        .limit(1)
        .next()) ??
      (await db
        .collection('xmlExportJobs')
        .find({ configId: id })
        .sort({ finishedAt: -1, createdAt: -1, updatedAt: -1 })
        .limit(1)
        .next());

    if (light) {
      return NextResponse.json({
        job: job ? { ...job, _id: job._id.toString() } : null,
      });
    }

    const partsCol = db.collection('parts');
    const sample = await partsCol.findOne({}, { projection: { _id: 1 } });
    const target = sample ? partsCol : db.collection('partreferences');

    const [newestUpdated, partsCount] = await Promise.all([
      target
        .find(
          { updatedAt: { $exists: true, $ne: null } },
          { projection: { updatedAt: 1 } }
        )
        .sort({ updatedAt: -1 })
        .limit(1)
        .toArray(),
      target.estimatedDocumentCount(),
    ]);

    const lastDataUpdate = newestUpdated[0]?.updatedAt || null;

    if (!job) {
      return NextResponse.json({
        job: null,
        lastDataUpdate,
        partsCount,
      });
    }

    return NextResponse.json({
      job: {
        ...job,
        _id: job._id.toString(),
      },
      lastDataUpdate,
      partsCount,
    });
  } catch (error) {
    console.error('Error fetching XML refresh job:', error);
    return NextResponse.json({ error: 'Error fetching job status' }, { status: 500 });
  }
}

/** Запуск фонового оновлення XML на сервері (можна закрити сторінку).
 * Повне оновлення всього каталогу + оновлення посилань маркетплейсів.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    await markStaleJobs(db, id);

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(id) });
    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    // Перевіряємо наявність активних посилань перед генерацією
    const activeLinks = await db.collection('xmlExportLinks').find({
      configId: id,
      active: true,
    }).toArray();

    if (activeLinks.length === 0) {
      return NextResponse.json({
        success: false,
        error: 'NO_ACTIVE_LINKS',
        message: 'Немає активних посилань для маркетплейсів. Створіть посилання в меню "Посилання для маркетплейсів" перед генерацією XML.',
      }, { status: 400 });
    }

    const existing = await db.collection('xmlExportJobs').findOne({
      configId: id,
      status: { $in: ['queued', 'running'] },
    });

    if (existing) {
      return NextResponse.json({
        success: true,
        alreadyRunning: true,
        message: 'Оновлення вже виконується на сервері',
        job: { ...existing, _id: existing._id.toString() },
      });
    }

    // Якщо налаштовано GitHub token — делегуємо генерацію GitHub Actions:
    // там немає Vercel-ліміту 300s (актуально при повній регенерації values-шару).
    // Job-статуси пише GH-скрипт у ту саму колекцію — polling працює без змін.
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
              inputs: { force_refresh: 'false', config_id: id },
            }),
          }
        );

        if (res.status === 204) {
          console.log(`[xml-refresh] Dispatched config=${id} to GitHub Actions`);
          return NextResponse.json({
            success: true,
            alreadyRunning: false,
            dispatched: true,
            message: 'Оновлення XML запущено в GitHub Actions. Статус з\'явиться за 1-2 хв.',
          });
        }

        const details = await res.text();
        console.error(`[xml-refresh] GitHub dispatch failed: ${res.status} ${details}`);
        return NextResponse.json(
          { error: 'GitHub Actions dispatch failed', details },
          { status: 502 }
        );
      } catch (dispatchError) {
        console.error('[xml-refresh] GitHub dispatch error:', dispatchError);
        return NextResponse.json(
          {
            error: 'GitHub Actions dispatch failed',
            details: dispatchError instanceof Error ? dispatchError.message : 'Unknown error',
          },
          { status: 502 }
        );
      }
    }

    const now = new Date();
    const insert = await db.collection('xmlExportJobs').insertOne({
      configId: id,
      configName: config.name || '',
      status: 'queued' as JobStatus,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      finishedAt: null,
      progress: null,
      error: null,
      source: 'admin-refresh',
    });

    const jobId = insert.insertedId;
    const controller = registerAbort(jobId, id);
    scheduleRefreshJob(jobId, id, controller.signal);

    return NextResponse.json({
      success: true,
      alreadyRunning: false,
      message: 'Оновлення XML запущено на сервері. Можна закрити сторінку.',
      job: {
        _id: jobId.toString(),
        configId: id,
        status: 'queued',
        createdAt: now.toISOString(),
      },
    });
  } catch (error) {
    console.error('Error starting XML refresh job:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error starting refresh', details }, { status: 500 });
  }
}

/** Скасування оновлення XML */
export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    // 1) Abort джоба  2) Abort УСІХ generateXmlExport цього config (warm/bg/links)
    abortConfigJobs(id);
    const abortedGens = abortXmlGenerationsForConfig(id);

    const result = await db.collection('xmlExportJobs').updateMany(
      {
        configId: id,
        status: { $in: ['queued', 'running'] },
      },
      {
        $set: {
          status: 'cancelled' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          progress: null,
        },
      }
    );

    console.log(
      `[xml-refresh] cancel requested config=${id} jobsMatched=${result.matchedCount} gensAborted=${abortedGens}`
    );

    const cancelledJob = await db
      .collection('xmlExportJobs')
      .find({ configId: id })
      .sort({ createdAt: -1 })
      .limit(1)
      .next();

    // Якщо джоб уже cancelled (race з catch у runRefreshJob) — все одно success
    if (result.matchedCount === 0) {
      if (cancelledJob?.status === 'cancelled' || abortedGens > 0) {
        return NextResponse.json({
          success: true,
          message: 'Оновлення скасовано',
          job: cancelledJob
            ? { ...cancelledJob, _id: cancelledJob._id.toString() }
            : null,
        });
      }
      return NextResponse.json({ error: 'No active job found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Оновлення скасовано',
      job: cancelledJob
        ? { ...cancelledJob, _id: cancelledJob._id.toString() }
        : null,
    });
  } catch (error) {
    console.error('Error cancelling XML refresh:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error cancelling refresh', details }, { status: 500 });
  }
}
