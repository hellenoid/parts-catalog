import { NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import { ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { generateXmlStream } from '../lib/xml-stream-generator';
import { getCatalogDataVersion } from '../lib/catalog-data-version';
import { storeXmlFile, hasValidXmlFile, cleanupOldFiles } from '../lib/blob-storage';
import { recordFeedState } from '../lib/xml-feed-state';
import { buildCacheKey, cleanupUnusedXmlData } from '../lib/xml-export-generator';

export const maxDuration = 60; // 60 секунд для Pro плану (максимум дозволений Vercel)
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Cron Job endpoint для генерації XML фідів
 * Запускається автоматично Vercel Cron щодня о 3-й ночі
 *
 * Usage:
 * GET /api/xml-feed-generator?configId=xxx (для конкретного конфігу)
 * GET /api/xml-feed-generator (для всіх активних конфігів)
 *
 * Cron Job авторизація: Bearer {CRON_SECRET}
 * Manual trigger з адмінки: без авторизації (перевіряється сесія)
 */

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  const isCronJob = authHeader?.startsWith('Bearer ');

  // Перевірка авторизації для Cron Job
  if (isCronJob) {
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
  }

  const url = new URL(req.url);
  const configId = url.searchParams.get('configId');
  const forceRefresh = url.searchParams.get('force') === '1';

  console.log(`[xml-feed-gen] Starting generation task (cron=${isCronJob}, forceRefresh=${forceRefresh})`);
  console.log(`[xml-feed-gen] Timestamp: ${new Date().toISOString()}`);

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    // Очищаємо старі файли перед генерацією (якщо Blob Storage налаштований)
    try {
      const cleanedUp = await cleanupOldFiles();
      console.log(`[xml-feed-gen] Cleaned up ${cleanedUp} old files`);
    } catch (error) {
      console.log('[xml-feed-gen] Blob Storage cleanup skipped (not configured)');
    }

    // Чищення невикористовуваних XML-даних (прострочені кеші, старі джоби)
    try {
      const cleanupResult = await cleanupUnusedXmlData(db);
      console.log(`[xml-feed-gen] Unused data cleanup: ${JSON.stringify(cleanupResult)}`);
    } catch (error) {
      console.error('[xml-feed-gen] Unused data cleanup failed:', error);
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

    console.log(`[xml-feed-gen] Processing ${configsToProcess.length} configurations`);

    // Єдина версія для перевірки актуальності та метаданих згенерованих файлів
    const currentDataVersion = await getCatalogDataVersion(db);

    const results = [];
    const generationStartTime = Date.now();

    for (const config of configsToProcess) {
      const configIdStr = String(config._id);
      const configName = config.name || 'unnamed';
      const configStartTime = Date.now();

      console.log(`[xml-feed-gen] Processing config: ${configIdStr} (${configName}) at ${new Date().toISOString()}`);

      let jobId: any = null;
      try {
        // Створюємо джоб для відстеження в UI
        const now = new Date();
        const jobInsert = await db.collection('xmlExportJobs').insertOne({
          configId: configIdStr,
          configName,
          status: 'running',
          createdAt: now,
          updatedAt: now,
          startedAt: now,
          finishedAt: null,
          progress: 'Генерація через Cron',
          error: null,
        });
        jobId = jobInsert.insertedId;

        // Перевіряємо, чи існує актуальний файл
        if (!forceRefresh) {
          const hasValid = await hasValidXmlFile(configIdStr, configName, currentDataVersion);
          if (hasValid) {
            console.log(`[xml-feed-gen] Skipping ${configName} - valid file exists`);
            await db.collection('xmlExportJobs').updateOne(
              { _id: jobId },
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
        console.log(`[xml-feed-gen] Starting XML generation for ${configName} at ${new Date().toISOString()}`);
        const { stream, metadata } = await generateXmlStream(db, {
          config,
          dataVersion: currentDataVersion,
          onProgress: async (processed: number, total: number) => {
            console.log(`[xml-feed-gen] Progress for ${configName}: ${processed}/${total} at ${new Date().toISOString()}`);
            // Оновлюємо прогрес в створеному джобі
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
        console.log(`[xml-feed-gen] XML generation completed for ${configName} at ${new Date().toISOString()}`);

        // Конвертуємо stream в string для зберігання в Blob
        console.log(`[xml-feed-gen] Converting stream to string for ${configName} at ${new Date().toISOString()}`);
        const xmlContent = await streamToString(stream);
        console.log(`[xml-feed-gen] Stream conversion completed for ${configName} at ${new Date().toISOString()}, size: ${xmlContent.length} bytes`);

        let stored;
        try {
          // Зберігаємо в Blob Storage
          console.log(`[xml-feed-gen] Storing XML in Blob Storage for ${configName} at ${new Date().toISOString()}`);
          stored = await storeXmlFile(configIdStr, configName, xmlContent, {
            dataVersion: metadata.dataVersion,
            totalItems: metadata.totalItems,
            onlyInStock: config.onlyInStock || false,
            skipZeroPrice: config.skipZeroPrice || false,
            skipUnpricedOeDuplicates: config.skipUnpricedOeDuplicates || false,
          });
          const configDuration = Date.now() - configStartTime;
          console.log(`[xml-feed-gen] Generated ${configName}: ${stored.size} bytes, ${metadata.totalItems} items, duration: ${configDuration}ms, url: ${stored.url}`);
        } catch (error) {
          console.log(`[xml-feed-gen] Blob Storage not configured, using MongoDB cache only`);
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
            console.log(`[xml-feed-gen] Updated MongoDB cache for ${configName}`);
          } catch (error) {
            // Якщо файл завеликий для MongoDB кешу (>16MB), ігноруємо помилку
            if (error instanceof Error && error.message.includes('out of range')) {
              console.log(`[xml-feed-gen] XML too large for MongoDB cache (${stored.size} bytes), relying on Blob Storage only`);
            } else {
              throw error;
            }
          }
        } else {
          console.log(`[xml-feed-gen] Blob Storage not configured, skipping MongoDB cache update`);
        }

        // Оновлюємо джоб як успішний
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId },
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
        console.error(`[xml-feed-gen] Error processing ${configName}:`, error);
        const message = error instanceof Error ? error.message : 'Unknown error';
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId },
          {
            $set: {
              status: 'error',
              finishedAt: new Date(),
              progress: null,
              error: message,
            },
          }
        );
        results.push({
          configId: configIdStr,
          configName,
          status: 'error',
          error: message,
        });
      }
    }

    const totalDuration = Date.now() - generationStartTime;
    console.log(`[xml-feed-gen] Total generation completed in ${totalDuration}ms for ${configsToProcess.length} configs`);

    return NextResponse.json({
      success: true,
      processed: configsToProcess.length,
      results,
      timestamp: new Date().toISOString(),
      totalDuration,
    });
  } catch (error) {
    console.error('[xml-feed-gen] Fatal error:', error);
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
 * Helper: конвертує Node.js Readable stream в string
 */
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
