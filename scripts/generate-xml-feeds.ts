/**
 * Generate XML Feeds Script
 * Призначений для запуску в GitHub Actions без обмежень Vercel (60 секунд)
 * Генерує XML фіди для всіх активних конфігурацій та зберігає в Vercel Blob Storage
 */

import { MongoClient, Db, ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { generateXmlStream } from '../app/api/lib/xml-stream-generator';
import { storeXmlFile, hasValidXmlFile, cleanupOldFiles } from '../app/api/lib/blob-storage';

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

  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  console.log('[github-actions] Connected to MongoDB');

  const db = client.db();
  return db;
}

/**
 * Stream to string converter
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

/**
 * Generate XML for a single configuration
 */
async function generateXmlForConfig(
  db: Db,
  config: any,
  forceRefresh: boolean
): Promise<{ status: string; configId: string; configName: string; error?: string; url?: string; size?: number; totalItems?: number }> {
  const configId = String(config._id);
  const configName = config.name || 'unnamed';

  console.log(`[github-actions] Processing config: ${configId} (${configName})`);

  try {
    // Check if valid file exists (unless force refresh)
    if (!forceRefresh) {
      const hasValid = await hasValidXmlFile(configId, configName);
      if (hasValid) {
        console.log(`[github-actions] Skipping ${configName} - valid file exists`);
        return {
          status: 'skipped',
          configId,
          configName,
        };
      }
    }

    // Generate XML stream
    console.log(`[github-actions] Starting XML generation for ${configName}`);
    const { stream, metadata } = await generateXmlStream(db, {
      config,
      onProgress: (processed: number, total: number) => {
        console.log(`[github-actions] Progress for ${configName}: ${processed}/${total}`);
      },
    });

    // Convert stream to string
    console.log(`[github-actions] Converting stream to string for ${configName}`);
    const xmlContent = await streamToString(stream);
    console.log(`[github-actions] Stream conversion completed for ${configName}, size: ${xmlContent.length} bytes`);

    // Store in Blob Storage
    console.log(`[github-actions] Storing XML in Blob Storage for ${configName}`);
    const stored = await storeXmlFile(configId, configName, xmlContent, {
      dataVersion: metadata.dataVersion,
      totalItems: metadata.totalItems,
      onlyInStock: config.onlyInStock || false,
      skipZeroPrice: config.skipZeroPrice || false,
    });

    console.log(`[github-actions] Generated ${configName}: ${stored.size} bytes, ${metadata.totalItems} items, url: ${stored.url}`);

    return {
      status: 'success',
      configId,
      configName,
      url: stored.url,
      size: stored.size,
      totalItems: metadata.totalItems,
    };
  } catch (error) {
    console.error(`[github-actions] Error processing ${configName}:`, error);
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

    let configsToProcess;

    if (CONFIG_ID) {
      // Generate only specific config
      const config = await db.collection('xmlExportConfigs').findOne({
        _id: new ObjectId(CONFIG_ID),
      });
      if (!config) {
        throw new Error(`Configuration not found: ${CONFIG_ID}`);
      }
      configsToProcess = [config];
    } else {
      // Generate all configs with active links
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
