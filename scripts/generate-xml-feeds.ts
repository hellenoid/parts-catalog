/**
 * Generate XML Feeds Script
 * Призначений для запуску в GitHub Actions без обмежень Vercel (60 секунд)
 * Генерує XML фіди для всіх активних конфігурацій та зберігає в Vercel Blob Storage
 */

import { MongoClient, Db, ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { createWriteStream, promises as fs } from 'fs';
import { pipeline } from 'stream/promises';
import { generateXmlStream, collectSourceFields } from '../app/api/lib/xml-stream-generator';
import { generateFeedChunked, type ChunkedFeedContext } from '../app/api/lib/xml-feed-chunks';
import {
  computeUnionSourceFields,
  createValuesContext,
  ensureValuesChunks,
  generateConfigFeedValues,
  type ValuesRunContext,
} from '../app/api/lib/xml-feed-values';
import { ensureConditionAssessmentDictionary } from '../app/api/lib/condition-assessments';
import { getCatalogDataVersion } from '../app/api/lib/catalog-data-version';
import { cleanupUnusedXmlData } from '../app/api/lib/xml-export-generator';
import { acquireFeedLock, releaseFeedLock, renewFeedLock } from '../app/api/lib/xml-feed-lock';
import { listFeedQueue, dequeueFeedConfig, completeQueuedJobs } from '../app/api/lib/xml-feed-queue';
import { storeXmlFile, hasValidXmlFile, cleanupOldFiles } from '../app/api/lib/blob-storage';
import { recordFeedState } from '../app/api/lib/xml-feed-state';

// Environment variables
const MONGODB_URI = process.env.MONGODB_URI;
const BLOB_READ_WRITE_TOKEN = process.env.BLOB_READ_WRITE_TOKEN;

// Configuration
const FORCE_REFRESH = process.env.FORCE_REFRESH === 'true';
const CONFIG_ID = process.env.CONFIG_ID || null;

/**
 * Connect to MongoDB
 */
async function connectToDatabase(): Promise<Db> {
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is not set');
  }

  const client = new MongoClient(MONGODB_URI, {
    serverSelectionTimeoutMS: 30000, // 30 секунд для вибору сервера
    socketTimeoutMS: 120000, // 2 хвилини для socket operations
    connectTimeoutMS: 30000, // 30 секунд для підключення
  });
  await client.connect();
  console.log('[github-actions] Connected to MongoDB');

  const db = client.db();
  return db;
}

/**
 * Stream to file converter (для уникнення вичерпання пам'яті)
 */
async function streamToFile(stream: Readable, filePath: string): Promise<void> {
  const writeStream = createWriteStream(filePath);
  await pipeline(stream, writeStream);
}

/**
 * Generate XML for a single configuration
 */
async function generateXmlForConfig(
  db: Db,
  config: any,
  forceRefresh: boolean,
  currentDataVersion: string,
  ctx: ChunkedFeedContext,
  valuesCtx: ValuesRunContext,
  lockOwner: string
): Promise<{ status: string; configId: string; configName: string; error?: string; url?: string; size?: number; totalItems?: number; reason?: string; staleChunks?: number }> {
  const configId = String(config._id);
  const configName = config.name || 'unnamed';

  console.log(`[github-actions] Processing config: ${configId} (${configName})`);
  console.log(`[github-actions] Config filters: onlyInStock=${config.onlyInStock}, skipZeroPrice=${config.skipZeroPrice}`);

  // Create job in MongoDB
  const jobId = new ObjectId();
  const jobStartTime = Date.now();

  await db.collection('xmlExportJobs').insertOne({
    _id: jobId,
    configId: configId,
    status: 'running',
    progress: 'Генерація XML',
    createdAt: new Date(),
    startedAt: new Date(),
    updatedAt: new Date(),
    source: 'github-actions',
  });

  console.log(`[github-actions] Created job: ${jobId}`);

  try {
    console.log(`[github-actions] Current data version: ${currentDataVersion.slice(0, 80)}...`);

    // Спроба shared-values генерації: спільні values-чанки + компіляція моноліту.
    // 'fallback' або помилка → chunked v1 → legacy.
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
              status: 'done',
              progress: 'Пропущено (без змін)',
              finishedAt: new Date(),
              updatedAt: new Date(),
              dataVersion: currentDataVersion,
              partsCount: values.totalItems,
              lastDataUpdate: new Date().toISOString(),
            },
          }
        );
        return {
          status: 'skipped',
          configId,
          configName,
          totalItems: values.totalItems,
          reason: 'no_changes',
        };
      }

      if (values.status === 'success') {
        const jobDuration = Date.now() - jobStartTime;
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId },
          {
            $set: {
              status: 'done',
              progress: 'Завершено',
              finishedAt: new Date(),
              updatedAt: new Date(),
              duration: jobDuration,
              size: values.size,
              url: values.url,
              bytes: values.size,
              dataVersion: currentDataVersion,
              partsCount: values.totalItems,
              lastDataUpdate: new Date().toISOString(),
            },
          }
        );
        console.log(`[github-actions] Job ${jobId} (values) completed in ${jobDuration}ms, items: ${values.totalItems}`);
        return {
          status: 'success',
          configId,
          configName,
          url: values.url,
          size: values.size,
          totalItems: values.totalItems,
        };
      }

      console.log(`[github-actions] Values mode unavailable for ${configName} (${values.reason}), trying chunked`);
    } catch (valuesError) {
      console.error(`[github-actions] Values generation failed for ${configName}, falling back:`, valuesError);
    }

    // Спроба інкрементальної генерації по чанках.
    // Повертає 'fallback', якщо каталог не з колекції parts — тоді йде legacy-шлях.
    try {
      const chunked = await generateFeedChunked(db, config, {
        forceRefresh,
        dataVersion: currentDataVersion,
        ctx,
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
              status: 'done',
              progress: 'Пропущено (без змін)',
              finishedAt: new Date(),
              updatedAt: new Date(),
              dataVersion: currentDataVersion,
              partsCount: chunked.totalItems,
              lastDataUpdate: new Date().toISOString(),
            },
          }
        );
        return {
          status: 'skipped',
          configId,
          configName,
          totalItems: chunked.totalItems,
          reason: 'no_changes',
        };
      }

      if (chunked.status === 'success') {
        const jobDuration = Date.now() - jobStartTime;
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId },
          {
            $set: {
              status: 'done',
              progress: 'Завершено',
              finishedAt: new Date(),
              updatedAt: new Date(),
              duration: jobDuration,
              size: chunked.size,
              url: chunked.url,
              bytes: chunked.size,
              dataVersion: currentDataVersion,
              partsCount: chunked.totalItems,
              staleChunks: chunked.staleChunks,
              lastDataUpdate: new Date().toISOString(),
            },
          }
        );
        console.log(`[github-actions] Job ${jobId} (chunked) completed in ${jobDuration}ms, stale chunks: ${chunked.staleChunks}`);
        return {
          status: 'success',
          configId,
          configName,
          url: chunked.url,
          size: chunked.size,
          totalItems: chunked.totalItems,
          staleChunks: chunked.staleChunks,
        };
      }

      console.log(`[github-actions] Chunked mode unavailable for ${configName} (${chunked.reason}), falling back to full generation`);
    } catch (chunkedError) {
      console.error(`[github-actions] Chunked generation failed for ${configName}, falling back:`, chunkedError);
    }

    // Check if valid file exists (unless force refresh)
    if (!forceRefresh) {
      const hasValid = await hasValidXmlFile(configId, configName, currentDataVersion);
      if (hasValid) {
        console.log(`[github-actions] Skipping ${configName} - valid file exists with matching data version`);
        await db.collection('xmlExportJobs').updateOne(
          { _id: jobId },
          {
            $set: {
              status: 'done',
              progress: 'Пропущено (файл актуальний)',
              finishedAt: new Date(),
              updatedAt: new Date(),
              dataVersion: currentDataVersion,
              lastDataUpdate: new Date().toISOString(),
            },
          }
        );
        return {
          status: 'skipped',
          configId,
          configName,
        };
      } else {
        console.log(`[github-actions] Data version changed or file expired, regenerating ${configName}`);
      }
    }

    // Update job progress
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      {
        $set: {
          progress: 'Читання каталогу',
          updatedAt: new Date(),
        },
      }
    );

    // Generate XML stream
    console.log(`[github-actions] Starting XML generation for ${configName}`);
    console.log(`[github-actions] Memory before generation: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);
    const { stream, metadata } = await generateXmlStream(db, {
      config,
      dataVersion: currentDataVersion,
      onProgress: async (processed: number, total: number) => {
        console.log(`[github-actions] Progress for ${configName}: ${processed}/${total} (${Math.round((processed / total) * 100)}%)`);
        // Продовжуємо TTL lock під час довгої legacy-генерації
        await renewFeedLock(db, lockOwner).catch(() => {});
        // Update job progress in MongoDB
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
        // Логуємо пам'ять кожні 10000 товарів
        if (processed % 10000 === 0) {
          console.log(`[github-actions] Memory at ${processed}: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);
        }
      },
    });

    // Use temporary file to avoid memory issues
    const tempFilePath = `/tmp/${configId}-${configName}.xml`;
    console.log(`[github-actions] Writing stream to temporary file: ${tempFilePath}`);
    console.log(`[github-actions] Memory before file write: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);
    await streamToFile(stream, tempFilePath);
    console.log(`[github-actions] Stream written to file successfully`);
    console.log(`[github-actions] Memory after file write: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);

    // Read file and store in Blob Storage
    console.log(`[github-actions] Reading file for Blob Storage upload`);
    const xmlContent = await fs.readFile(tempFilePath, 'utf-8');
    console.log(`[github-actions] File read completed, size: ${xmlContent.length} bytes`);
    console.log(`[github-actions] Memory after file read: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`);

    // Update job progress
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      {
        $set: {
          progress: 'Збереження у Blob Storage',
          updatedAt: new Date(),
        },
      }
    );

    // Store in Blob Storage with timeout
    console.log(`[github-actions] Storing XML in Blob Storage for ${configName}`);
    console.log(`[github-actions] Config filters: onlyInStock=${config.onlyInStock}, skipZeroPrice=${config.skipZeroPrice}`);
    const storePromise = storeXmlFile(configId, configName, xmlContent, {
      dataVersion: metadata.dataVersion,
      totalItems: metadata.totalItems,
      onlyInStock: config.onlyInStock || false,
      skipZeroPrice: config.skipZeroPrice || false,
      skipUnpricedOeDuplicates: config.skipUnpricedOeDuplicates || false,
    });

    // 10 хвилин timeout для завантаження великих файлів
    const stored = await Promise.race([
      storePromise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Blob Storage upload timeout (10 minutes)')), 600000)
      ),
    ]) as Awaited<typeof storePromise>;

    const actualSize = stored.size || Buffer.byteLength(xmlContent);
    console.log(`[github-actions] Generated ${configName}: ${actualSize} bytes, ${metadata.totalItems} items, url: ${stored.url}`);

    await recordFeedState(db, configId, {
      onlyInStock: Boolean(config.onlyInStock),
      skipZeroPrice: Boolean(config.skipZeroPrice),
      skipUnpricedOeDuplicates: Boolean(config.skipUnpricedOeDuplicates),
      dataVersion: metadata.dataVersion,
      totalItems: metadata.totalItems,
    });

    // Clean up temporary file
    try {
      await fs.unlink(tempFilePath);
      console.log(`[github-actions] Temporary file deleted: ${tempFilePath}`);
    } catch (error) {
      console.warn(`[github-actions] Failed to delete temporary file: ${tempFilePath}`);
    }

    // Update job to done
    const jobDuration = Date.now() - jobStartTime;
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      {
        $set: {
          status: 'done',
          progress: 'Завершено',
          finishedAt: new Date(),
          updatedAt: new Date(),
          duration: jobDuration,
          size: actualSize,
          url: stored.url,
          bytes: actualSize,
          dataVersion: metadata.dataVersion,
          partsCount: metadata.totalItems,
          lastDataUpdate: new Date().toISOString(),
        },
      }
    );

    console.log(`[github-actions] Job ${jobId} completed in ${jobDuration}ms`);

    return {
      status: 'success',
      configId,
      configName,
      url: stored.url,
      size: actualSize,
      totalItems: metadata.totalItems,
    };
  } catch (error) {
    console.error(`[github-actions] Error processing ${configName}:`, error);

    // Update job to error
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      {
        $set: {
          status: 'error',
          progress: 'Помилка',
          error: error instanceof Error ? error.message : 'Unknown error',
          finishedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    return {
      status: 'error',
      configId,
      configName,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Main function
 */
async function main() {
  console.log('[github-actions] Starting XML feeds generation');
  console.log(`[github-actions] Timestamp: ${new Date().toISOString()}`);
  console.log(`[github-actions] Force refresh: ${FORCE_REFRESH}`);
  console.log(`[github-actions] Config ID: ${CONFIG_ID || 'all'}`);
  console.log(`[github-actions] Node version: ${process.version}`);
  console.log(`[github-actions] Platform: ${process.platform}`);
  console.log(`[github-actions] Memory: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB / ${Math.round(process.memoryUsage().heapTotal / 1024 / 1024)}MB`);

  let db: Db | null = null;
  const lockOwner = `gh-${Date.now()}`;
  let lockAcquired = false;

  try {
    // Connect to database
    db = await connectToDatabase();

    // Розподілений lock: не запускаємо pipeline паралельно з Vercel/іншими запусками
    lockAcquired = await acquireFeedLock(db, {
      owner: lockOwner,
      waitMs: 20 * 60 * 1000, // до 20 хв чекати звільнення (зомбі-lock живе ≤10 хв)
    });
    if (!lockAcquired) {
      console.log('[github-actions] Another feed generation is in progress (lock held), skipping this run');
      return;
    }
    console.log('[github-actions] Feed lock acquired');

    // Cleanup old files before generation
    try {
      const cleanedUp = await cleanupOldFiles();
      console.log(`[github-actions] Cleaned up ${cleanedUp} old files`);
    } catch (error) {
      console.log('[github-actions] Blob Storage cleanup skipped (not configured)');
    }

    // Cleanup unused data in MongoDB (expired caches, orphaned jobs)
    try {
      const cleanupResult = await cleanupUnusedXmlData(db);
      console.log(`[github-actions] Unused data cleanup: ${JSON.stringify(cleanupResult)}`);
    } catch (error) {
      console.error('[github-actions] Unused data cleanup failed:', error);
    }

    let configsToProcess;

    if (CONFIG_ID) {
      // Generate only specific config
      const config = await db.collection('xmlExportConfigs').findOne({
        _id: new ObjectId(CONFIG_ID),
      });
      if (!config) {
        throw new Error(`Configuration not found: ${CONFIG_ID}`);
      }

      // Перевіряємо наявність активних посилань для конкретного конфігу
      const activeLinks = await db.collection('xmlExportLinks').find({
        configId: CONFIG_ID,
        active: true,
      }).toArray();

      if (activeLinks.length === 0) {
        console.log(`[github-actions] Skipping config ${CONFIG_ID} - no active links found`);
        console.log('\n=== Summary ===');
        console.log(`${config.name || 'unnamed'}: skipped (no active links)`);
        console.log('\nTotal: 0 success, 0 errors, 1 skipped');
        return;
      }

      configsToProcess = [config];
    } else {
      // Generate all configs with active links
      const links = await db
        .collection('xmlExportLinks')
        .find({ active: true })
        .toArray();

      if (links.length === 0) {
        console.log('[github-actions] No active links found, skipping all configs');
        console.log('\n=== Summary ===');
        console.log('No configurations to process (no active links)');
        console.log('\nTotal: 0 success, 0 errors, 0 skipped');
        return;
      }

      const uniqueConfigIds = new Set(links.map((link) => link.configId));
      configsToProcess = await db
        .collection('xmlExportConfigs')
        .find({
          _id: { $in: Array.from(uniqueConfigIds).map((id) => new ObjectId(id)) },
        })
        .toArray();
    }

    console.log(`[github-actions] Processing ${configsToProcess.length} configurations`);

    // Індекс для швидкого пошуку змінених товарів за updatedAt (інкрементальна генерація)
    try {
      await db.collection('parts').createIndex({ updatedAt: 1 }, { name: 'parts_updatedAt_idx' });
    } catch (indexError) {
      console.warn('[github-actions] Could not ensure parts.updatedAt index:', indexError);
    }

    // Довідник оцінок стану потрібен для рендеру — забезпечуємо один раз на run
    try {
      await ensureConditionAssessmentDictionary(db);
    } catch (error) {
      console.warn('[github-actions] Condition assessment dictionary ensure failed:', error);
    }

    // Обчислюємо версію даних один раз для всіх конфігів —
    // вона однакова, бо фіди будуються з одних колекцій.
    const currentDataVersion = await getCatalogDataVersion(db);
    console.log(`[github-actions] Catalog data version: ${currentDataVersion.slice(0, 80)}...`);

    // Спільний контекст інкрементальної генерації: індекс товарів і OE-мапа
    // завантажуються один раз на run для всіх конфігів.
    const chunkedCtx: ChunkedFeedContext = {
      scanStartedAt: new Date(),
      sourceFieldsUnion: Array.from(
        new Set(
          configsToProcess.flatMap((config: any) =>
            collectSourceFields(config.fieldMappings || [])
          )
        )
      ),
      heartbeat: () => (db ? renewFeedLock(db, lockOwner).catch(() => {}) : undefined),
    };

    // Shared-values пайплайн: union полів по ВСІХ конфігах колекції
    // (values-чанки спільні — новий конфіг не має ламати fieldsHash).
    const valuesCtx = createValuesContext(await computeUnionSourceFields(db));
    valuesCtx.heartbeat = () => (db ? renewFeedLock(db, lockOwner).catch(() => {}) : undefined);
    const valuesReady = await ensureValuesChunks(db, valuesCtx, {
      forceRefresh: FORCE_REFRESH,
    });
    if (!valuesReady.ready) {
      console.log(`[github-actions] Values chunks unavailable (${valuesReady.reason}), per-config fallback`);
    }

    const results = [];
    const generationStartTime = Date.now();

    for (const config of configsToProcess) {
      // Продовжуємо TTL lock під час довгого run
      await renewFeedLock(db, lockOwner).catch(() => {});
      const result = await generateXmlForConfig(db, config, FORCE_REFRESH, currentDataVersion, chunkedCtx, valuesCtx, lockOwner);
      results.push(result);
    }

    // Черга запитів з Vercel-кнопок: конфіги, що не влізли в цей run
    // (lock був зайнятий), обробляємо в кінці — вони "встигли почекати".
    try {
      const processedIds = new Set(configsToProcess.map((c: any) => String(c._id)));
      const queued = await listFeedQueue(db);
      for (const item of queued) {
        if (processedIds.has(item.configId)) {
          // Конфіг уже оброблено в цьому run — просто закриваємо чергу
          await dequeueFeedConfig(db, item._id);
          await completeQueuedJobs(db, item.configId, 'done');
          continue;
        }
        const qConfig = await db.collection('xmlExportConfigs').findOne({
          _id: new ObjectId(item.configId),
        });
        const activeLinks = qConfig
          ? await db.collection('xmlExportLinks').countDocuments({
              configId: item.configId,
              active: true,
            })
          : 0;
        if (!qConfig || activeLinks === 0) {
          await dequeueFeedConfig(db, item._id);
          continue;
        }
        console.log(`[github-actions] Processing queued config: ${item.configId}`);
        await renewFeedLock(db, lockOwner).catch(() => {});
        const result = await generateXmlForConfig(db, qConfig, FORCE_REFRESH, currentDataVersion, chunkedCtx, valuesCtx, lockOwner);
        results.push(result);
        processedIds.add(item.configId);
        await dequeueFeedConfig(db, item._id);
        await completeQueuedJobs(
          db,
          item.configId,
          result.status === 'error' ? 'error' : 'done',
          result.status === 'error' ? result.error : undefined
        );
      }
    } catch (queueError) {
      console.error('[github-actions] Queue drain failed:', queueError);
    }

    const totalDuration = Date.now() - generationStartTime;
    console.log(`[github-actions] Total generation completed in ${totalDuration}ms for ${configsToProcess.length} configs`);

    // Print summary
    console.log('\n=== Summary ===');
    for (const result of results) {
      console.log(`${result.configName}: ${result.status}`);
      if (result.status === 'success') {
        console.log(`  URL: ${result.url}`);
        console.log(`  Size: ${result.size} bytes`);
        console.log(`  Items: ${result.totalItems}`);
        if (result.staleChunks != null) {
          console.log(`  Stale chunks: ${result.staleChunks}`);
        }
      } else if (result.status === 'error') {
        console.log(`  Error: ${result.error}`);
      } else if (result.status === 'skipped' && result.reason === 'no_active_links') {
        console.log(`  Reason: No active links found`);
      }
    }

    const successCount = results.filter((r) => r.status === 'success').length;
    const errorCount = results.filter((r) => r.status === 'error').length;
    const skippedCount = results.filter((r) => r.status === 'skipped').length;

    console.log(`\nTotal: ${successCount} success, ${errorCount} errors, ${skippedCount} skipped`);

    if (errorCount > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error('[github-actions] Fatal error:', error);
    process.exit(1);
  } finally {
    if (db && lockAcquired) {
      await releaseFeedLock(db, lockOwner).catch(() => {});
      console.log('[github-actions] Feed lock released');
    }
    if (db) {
      await db.client?.close();
      console.log('[github-actions] MongoDB connection closed');
    }
  }
}

// Run the script
main();
