import { NextResponse } from 'next/server';
import { after } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { generateXmlStream } from '../../lib/xml-stream-generator';
import { storeXmlFile, hasValidXmlFile, cleanupOldFiles } from '../../lib/blob-storage';
import { buildCacheKey } from '../../lib/xml-export-generator';

export const maxDuration = 300; // 5 хвилин для Hobby плану
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

// Global map для abort контролерів
declare global {
  // eslint-disable-next-line no-var
  var __xmlAsyncAborts: Map<string, AbortController> | undefined;
}

function getAsyncAbortMap(): Map<string, AbortController> {
  if (!globalThis.__xmlAsyncAborts) {
    globalThis.__xmlAsyncAborts = new Map();
  }
  return globalThis.__xmlAsyncAborts;
}

/**
 * Async endpoint для GitHub Actions
 * Відповідає миттєво з task ID, генерує в фоні
 *
 * Usage:
 * GET /api/xml-feed-generator/async?configId=xxx (для конкретного конфігу)
 * GET /api/xml-feed-generator/async (для всіх активних конфігів)
 *
 * Cron Job авторизація: Bearer {CRON_SECRET}
 */
export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  // Перевірка авторизації
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'CRON_SECRET not configured' },
      { status: 500 }
    );
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const url = new URL(req.url);
  const configId = url.searchParams.get('configId');
  const forceRefresh = url.searchParams.get('force') === '1';

  console.log('[xml-feed-gen-async] Starting async generation task');

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    // Очищаємо старі файли перед генерацією
    try {
      const cleanedUp = await cleanupOldFiles();
      console.log(`[xml-feed-gen-async] Cleaned up ${cleanedUp} old files`);
    } catch (error) {
      console.log('[xml-feed-gen-async] Blob Storage cleanup skipped (not configured)');
    }

    let configsToProcess;

    if (configId) {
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

    console.log(`[xml-feed-gen-async] Processing ${configsToProcess.length} configurations`);

    // Створюємо один task ID для всіх конфігів
    const now = new Date();
    const taskInsert = await db.collection('xmlExportTasks').insertOne({
      status: 'queued' as JobStatus,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      finishedAt: null,
      progress: null,
      error: null,
      configsToProcess: configsToProcess.length,
      configIds: configsToProcess.map((c) => String(c._id)),
    });

    const taskId = String(taskInsert.insertedId);

    // Запускаємо генерацію в фоні
    const promise = runGenerationInBackground(db, configsToProcess, taskId, forceRefresh);
    after(() => promise);

    return NextResponse.json({
      success: true,
      taskId,
      message: 'Generation started in background',
      configsToProcess: configsToProcess.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[xml-feed-gen-async] Fatal error:', error);
    return NextResponse.json(
      {
        error: 'Generation failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

async function runGenerationInBackground(
  db: any,
  configsToProcess: any[],
  taskId: string,
  forceRefresh: boolean
) {
  const results = [];
  const generationStartTime = Date.now();

  // Оновлюємо статус на running
  await db.collection('xmlExportTasks').updateOne(
    { _id: new ObjectId(taskId) },
    {
      $set: {
        status: 'running' as JobStatus,
        startedAt: new Date(),
        updatedAt: new Date(),
        progress: 'Starting generation',
      },
    }
  );

  for (let i = 0; i < configsToProcess.length; i++) {
    const config = configsToProcess[i];
    const configIdStr = String(config._id);
    const configName = config.name || 'unnamed';
    const configStartTime = Date.now();

    console.log(`[xml-feed-gen-async-bg] Processing config: ${configIdStr} (${configName})`);

    // Створюємо AbortController
    const abortController = new AbortController();
    const abortMap = getAsyncAbortMap();
    abortMap.set(taskId, abortController);

    try {
      // Оновлюємо прогрес
      await db.collection('xmlExportTasks').updateOne(
        { _id: new ObjectId(taskId) },
        {
          $set: {
            progress: `Processing ${i + 1}/${configsToProcess.length}: ${configName}`,
            updatedAt: new Date(),
          },
        }
      );

      // Створюємо джоб для відстеження в UI
      const jobInsert = await db.collection('xmlExportJobs').insertOne({
        configId: configIdStr,
        configName,
        status: 'running' as JobStatus,
        createdAt: new Date(),
        updatedAt: new Date(),
        startedAt: new Date(),
        finishedAt: null,
        progress: 'Генерація через Async',
        error: null,
      });

      // Перевіряємо, чи існує актуальний файл
      if (!forceRefresh) {
        const hasValid = await hasValidXmlFile(configIdStr, configName);
        if (hasValid) {
          console.log(`[xml-feed-gen-async-bg] Skipping ${configName} - valid file exists`);
          await db.collection('xmlExportJobs').updateOne(
            { _id: jobInsert.insertedId },
            {
              $set: {
                status: 'done',
                finishedAt: new Date(),
                progress: null,
                lastDataUpdate: new Date().toISOString(),
              },
            }
          );
          results.push({
            configId: configIdStr,
            configName,
            status: 'skipped',
            reason: 'valid_file_exists',
          });
          continue;
        }
      }

      // Генеруємо XML stream
      const { stream, metadata } = await generateXmlStream(db, {
        config,
        signal: abortController.signal,
        onProgress: async (processed: number, total: number) => {
          console.log(`[xml-feed-gen-async-bg] Progress for ${configName}: ${processed}/${total}`);
          await db.collection('xmlExportTasks').updateOne(
            { _id: new ObjectId(taskId) },
            {
              $set: {
                progress: `Processing ${i + 1}/${configsToProcess.length}: ${configName} (${processed}/${total})`,
                updatedAt: new Date(),
              },
            }
          );
          await db.collection('xmlExportJobs').updateOne(
            { _id: jobInsert.insertedId },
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

      // Конвертуємо stream в string
      const xmlContent = await streamToString(stream);

      let stored;
      try {
        stored = await storeXmlFile(configIdStr, configName, xmlContent, {
          dataVersion: metadata.dataVersion,
          totalItems: metadata.totalItems,
          onlyInStock: config.onlyInStock || false,
          skipZeroPrice: config.skipZeroPrice || false,
        });
        const configDuration = Date.now() - configStartTime;
        console.log(`[xml-feed-gen-async-bg] Generated ${configName}: ${stored.size} bytes, ${metadata.totalItems} items, duration: ${configDuration}ms, url: ${stored.url}`);
      } catch (error) {
        console.log(`[xml-feed-gen-async-bg] Blob Storage not configured, using MongoDB cache only`);
        stored = {
          size: Buffer.byteLength(xmlContent),
          url: null,
        };
      }

      // Оновлюємо кеш в MongoDB
      if (stored.url) {
        const cacheKey = buildCacheKey(config);
        try {
          await db.collection('xmlExportCache').updateOne(
            { key: cacheKey },
            {
              $set: {
                xml: xmlContent,
                generatedAt: Date.now(),
                bytes: stored.size,
                dataVersion: metadata.dataVersion,
              },
            },
            { upsert: true }
          );
          console.log(`[xml-feed-gen-async-bg] Updated MongoDB cache for ${configName}`);
        } catch (error) {
          if (error instanceof Error && error.message.includes('out of range')) {
            console.log(`[xml-feed-gen-async-bg] XML too large for MongoDB cache (${stored.size} bytes), relying on Blob Storage only`);
          } else {
            throw error;
          }
        }
      } else {
        console.log(`[xml-feed-gen-async-bg] Blob Storage not configured, skipping MongoDB cache update`);
      }

      // Оновлюємо джоб як успішний
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobInsert.insertedId },
        {
          $set: {
            status: 'done',
            finishedAt: new Date(),
            progress: null,
            bytes: stored.size,
            dataVersion: metadata.dataVersion,
            partsCount: metadata.totalItems,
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
      console.error(`[xml-feed-gen-async-bg] Error processing ${configName}:`, error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      results.push({
        configId: configIdStr,
        configName,
        status: 'error',
        error: message,
      });
    } finally {
      abortMap.delete(taskId);
    }
  }

  const totalDuration = Date.now() - generationStartTime;

  // Оновлюємо task як завершений
  const hasErrors = results.some((r) => r.status === 'error');
  await db.collection('xmlExportTasks').updateOne(
    { _id: new ObjectId(taskId) },
    {
      $set: {
        status: hasErrors ? 'error' : 'done',
        finishedAt: new Date(),
        updatedAt: new Date(),
        progress: null,
        error: hasErrors ? 'Some configs failed' : null,
        results,
        totalDuration,
      },
    }
  );

  console.log(`[xml-feed-gen-async-bg] Completed: ${results.length} configurations processed, total duration: ${totalDuration}ms`);
}

async function streamToString(stream: Readable): Promise<string> {
  const chunks: Buffer[] = [];

  return new Promise((resolve, reject) => {
    stream.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    stream.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    stream.on('error', reject);
  });
}
