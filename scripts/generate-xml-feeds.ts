/**
 * Generate XML Feeds Script
 * Призначений для запуску в GitHub Actions без обмежень Vercel (60 секунд)
 * Генерує XML фіди для всіх активних конфігурацій та зберігає в Vercel Blob Storage
 */

import { MongoClient, Db, ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { createWriteStream, promises as fs } from 'fs';
import { pipeline } from 'stream/promises';
import { generateXmlStream } from '../app/api/lib/xml-stream-generator';
import { cleanupUnusedXmlData } from '../app/api/lib/xml-export-generator';
import { storeXmlFile, hasValidXmlFile, cleanupOldFiles } from '../app/api/lib/blob-storage';

/**
 * Отримує dataVersion для бази даних (залежить від останнього оновлення товарів)
 */
async function getDataVersion(db: Db): Promise<string> {
  const partsCol = db.collection('parts');
  const sample = await partsCol.findOne({}, { projection: { _id: 1 } });
  const target = sample ? partsCol : db.collection('partreferences');

  const [count, newestInserted, newestUpdated] = await Promise.all([
    target.estimatedDocumentCount(),
    target
      .find({}, { projection: { _id: 1, itemNumber: 1, createdAt: 1 } })
      .sort({ _id: -1 })
      .limit(1)
      .toArray(),
    target
      .find(
        { updatedAt: { $exists: true, $ne: null } },
        { projection: { updatedAt: 1, itemNumber: 1 } }
      )
      .sort({ _id: -1 })
      .limit(1)
      .toArray(),
  ]);

  const inserted = newestInserted[0];
  const updated = newestUpdated[0];
  const version = [
    count,
    String(inserted?._id || ''),
    inserted?.itemNumber || '',
    inserted?.createdAt || '',
    updated?.updatedAt || '',
  ].join('|');
  return version;
}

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
  forceRefresh: boolean
): Promise<{ status: string; configId: string; configName: string; error?: string; url?: string; size?: number; totalItems?: number; reason?: string }> {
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
    // Get current data version from database
    const currentDataVersion = await getDataVersion(db);
    console.log(`[github-actions] Current data version: ${currentDataVersion.slice(0, 50)}...`);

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
      onProgress: async (processed: number, total: number) => {
        console.log(`[github-actions] Progress for ${configName}: ${processed}/${total} (${Math.round((processed / total) * 100)}%)`);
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

  try {
    // Connect to database
    db = await connectToDatabase();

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

    const results = [];
    const generationStartTime = Date.now();

    for (const config of configsToProcess) {
      const result = await generateXmlForConfig(db, config, FORCE_REFRESH);
      results.push(result);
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
    if (db) {
      await db.client?.close();
      console.log('[github-actions] MongoDB connection closed');
    }
  }
}

// Run the script
main();
