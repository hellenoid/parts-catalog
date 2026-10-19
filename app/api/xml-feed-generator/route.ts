import { NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import { ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { generateXmlStream } from '../lib/xml-stream-generator';
import { storeXmlFile, hasValidXmlFile, cleanupOldFiles } from '../lib/blob-storage';

export const maxDuration = 300; // 5 хвилин для Hobby плану
export const runtime = 'nodejs';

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

  console.log(`[xml-feed-gen] Starting generation task (cron=${isCronJob})`);

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    // Очищаємо старі файли перед генерацією
    const cleanedUp = await cleanupOldFiles();
    console.log(`[xml-feed-gen] Cleaned up ${cleanedUp} old files`);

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

    const results = [];

    for (const config of configsToProcess) {
      const configIdStr = String(config._id);
      const configName = config.name || 'unnamed';

      console.log(`[xml-feed-gen] Processing config: ${configIdStr} (${configName})`);

      try {
        // Перевіряємо, чи існує актуальний файл
        if (!forceRefresh) {
          const hasValid = await hasValidXmlFile(configIdStr, configName);
          if (hasValid) {
            console.log(`[xml-feed-gen] Skipping ${configName} - valid file exists`);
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
          onProgress: (processed: number, total: number) => {
            console.log(`[xml-feed-gen] Progress for ${configName}: ${processed}/${total}`);
          },
        });

        // Конвертуємо stream в string для зберігання в Blob
        const xmlContent = await streamToString(stream);

        // Зберігаємо в Blob Storage
        const stored = await storeXmlFile(configIdStr, configName, xmlContent, {
          dataVersion: metadata.dataVersion,
          totalItems: metadata.totalItems,
        });

        console.log(`[xml-feed-gen] Generated ${configName}: ${stored.size} bytes, ${metadata.totalItems} items`);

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
        results.push({
          configId: configIdStr,
          configName,
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return NextResponse.json({
      success: true,
      processed: configsToProcess.length,
      results,
      timestamp: new Date().toISOString(),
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
