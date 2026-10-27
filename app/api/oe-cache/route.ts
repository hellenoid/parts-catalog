import { NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import { loadOePartsMapStreaming } from '../lib/xml-stream-generator';

export const maxDuration = 300; // 5 хвилин для кешування OE даних
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MIN_SYNC_DELAY_MS = 20 * 60 * 1000; // 20 хвилин після синхронізації каталогу

/**
 * Cron Job endpoint для кешування OE даних
 * Запускається автоматично GitHub Actions кожні 10 хвилин
 * Але працює тільки якщо пройшло 20 хвилин після останньої синхронізації каталогу
 *
 * Usage:
 * POST /api/oe-cache?force=true - примусовий запуск без затримки
 * POST /api/oe-cache - автоматичний запуск з перевіркою затримки
 *
 * Cron Job авторизація: Bearer {CRON_SECRET}
 */

export async function POST(req: Request) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  // Перевірка авторизації
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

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

  // Перевіряємо параметр force для примусового запуску
  const url = new URL(req.url);
  const force = url.searchParams.get('force') === 'true';

  console.log('[oe-cache] Starting OE data caching task');
  console.log(`[oe-cache] Timestamp: ${new Date().toISOString()}, force: ${force}`);

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    // Перевіряємо, чи пройшло 20 хвилин після останньої синхронізації каталогу
    if (!force) {
      const settings = await db.collection('syncsettings').findOne({});
      const lastCatalogSyncAt = settings?.lastCatalogSyncAt;

      if (!lastCatalogSyncAt) {
        console.log('[oe-cache] No catalog sync found, skipping (waiting for first sync)');
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: 'no_catalog_sync',
          message: 'Очікування першої синхронізації каталогу',
        });
      }

      const timeSinceSync = Date.now() - new Date(lastCatalogSyncAt).getTime();
      console.log(`[oe-cache] Time since last catalog sync: ${Math.floor(timeSinceSync / 1000)}s`);

      if (timeSinceSync < MIN_SYNC_DELAY_MS) {
        const remainingTime = Math.floor((MIN_SYNC_DELAY_MS - timeSinceSync) / 1000);
        console.log(`[oe-cache] Too soon after catalog sync, skipping. Wait ${remainingTime}s more`);
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: 'too_soon_after_sync',
          message: `Занадто рано після синхронізації каталогу. Очікування ${remainingTime} секунд`,
          remainingTime,
        });
      }
    } else {
      console.log('[oe-cache] Force mode, skipping sync delay check');
    }

    const startTime = Date.now();

    // Завантажуємо всі необхідні поля для кешування
    const sourceFields = [
      'partNumber',
      'name',
      'nameUA',
      'nameRU',
      'manufacturerNumber',
      'brand',
      'make',
      'model',
      'crossNumbers',
    ];

    console.log('[oe-cache] Loading OE parts data...');

    // Використовуємо функцію завантаження з кешуванням
    const oePartsMap = await loadOePartsMapStreaming(db, sourceFields);

    const duration = Date.now() - startTime;

    console.log(`[oe-cache] OE data caching completed in ${duration}ms, map size: ${oePartsMap.size}`);

    return NextResponse.json({
      success: true,
      cachedEntries: oePartsMap.size,
      duration,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[oe-cache] Fatal error:', error);
    return NextResponse.json(
      {
        error: 'OE data caching failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
