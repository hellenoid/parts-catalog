import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';

export const maxDuration = 300; // 5 хвилин для кешування OE даних
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 години

interface CacheResult {
  cached: boolean;
  entries: number;
  duration: number;
  skipped?: boolean;
  reason?: string;
}

/**
 * Отримує dataVersion для колекції
 */
async function getDataVersion(db: any, collectionName: string): Promise<string> {
  try {
    const col = db.collection(collectionName);
    // count + max(updatedAt) — має збігатися з getOeDataVersion у
    // xml-stream-generator.ts, бо oePartsCache шукається за цим ключем.
    const [count, newestUpd] = await Promise.all([
      col.countDocuments(),
      col
        .find({ updatedAt: { $exists: true, $ne: null } })
        .project({ updatedAt: 1 })
        .sort({ updatedAt: -1 })
        .limit(1)
        .toArray(),
    ]);

    if (count === 0) return 'empty';
    const updatedAt = newestUpd[0]?.updatedAt;
    return `${count}|${updatedAt ? new Date(updatedAt).toISOString() : 'no-updated'}`;
  } catch (error) {
    console.error(`[oe-cache] Error getting data version for ${collectionName}:`, error);
    return 'error';
  }
}

/**
 * Отримує закешований dataVersion
 */
async function getCachedDataVersion(db: any, cacheName: string): Promise<string | null> {
  try {
    const cached = await db.collection('oeCacheMetadata').findOne({ cacheName });
    return cached?.dataVersion || null;
  } catch (error) {
    console.error(`[oe-cache] Error getting cached version for ${cacheName}:`, error);
    return null;
  }
}

/**
 * Оновлює закешований dataVersion
 */
async function updateCachedDataVersion(db: any, cacheName: string, dataVersion: string): Promise<void> {
  try {
    await db.collection('oeCacheMetadata').updateOne(
      { cacheName },
      { $set: { dataVersion, updatedAt: Date.now() } },
      { upsert: true }
    );
  } catch (error) {
    console.error(`[oe-cache] Error updating cached version for ${cacheName}:`, error);
  }
}

/**
 * Кешує OE дані
 */
async function cacheOeParts(db: any): Promise<CacheResult> {
  const startTime = Date.now();
  const cacheName = 'oeParts';

  try {
    const currentVersion = await getDataVersion(db, 'partreferences');
    const cachedVersion = await getCachedDataVersion(db, cacheName);

    if (cachedVersion === currentVersion) {
      return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'data_not_changed' };
    }

    console.log('[oe-cache] Caching OE parts...');

    const cursor = db.collection('partreferences').find({}, {
      projection: {
        partNumber: 1,
        name: 1,
        nameUA: 1,
        nameRU: 1,
        manufacturerNumber: 1,
        brand: 1,
        make: 1,
        model: 1,
        crossNumbers: 1,
      },
      batchSize: 5000,
    });

    const oePartsMap = new Map<string, any>();
    let loaded = 0;

    for await (const part of cursor) {
      if (!part.partNumber) continue;

      const normalized = part.partNumber.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

      if (normalized && !oePartsMap.has(normalized)) {
        oePartsMap.set(normalized, part);
      }
      if (part.partNumber && !oePartsMap.has(part.partNumber)) {
        oePartsMap.set(part.partNumber, part);
      }
      if (part.partNumber && !oePartsMap.has(part.partNumber.toLowerCase())) {
        oePartsMap.set(part.partNumber.toLowerCase(), part);
      }

      loaded++;
      if (loaded % 10000 === 0) {
        console.log(`[oe-cache] Loaded ${loaded} OE parts`);
      }
    }

    await cursor.close();

    // Зберігаємо в кеш
    const data = Array.from(oePartsMap.entries()).map(([key, value]) => ({ key, value }));
    const maxEntries = 500000;
    const dataToStore = data.length > maxEntries ? data.slice(0, maxEntries) : data;

    await db.collection('oePartsCache').updateOne(
      { dataVersion: currentVersion },
      {
        $set: {
          data: dataToStore,
          dataVersion: currentVersion,
          cachedAt: Date.now(),
          size: dataToStore.length,
        },
      },
      { upsert: true }
    );

    // Оновлюємо metadata
    await updateCachedDataVersion(db, cacheName, currentVersion);

    // Очищаємо старі кеші
    await db.collection('oePartsCache').deleteMany({
      cachedAt: { $lt: Date.now() - CACHE_TTL_MS },
    });

    console.log(`[oe-cache] Cached ${dataToStore.length} OE parts`);

    return { cached: true, entries: dataToStore.length, duration: Date.now() - startTime };
  } catch (error) {
    console.error('[oe-cache] Error caching OE parts:', error);
    return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'error' };
  }
}

/**
 * Cron Job endpoint для кешування OE даних
 * Запускається автоматично GitHub Actions кожні 10 хвилин
 * Кешує тільки якщо дані змінилися (перевіряє dataVersion)
 *
 * Usage:
 * POST /api/lookup-cache?force=true - примусовий кешування
 * POST /api/lookup-cache - автоматичний кешування з перевіркою dataVersion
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

    // Створюємо індекси при першому зверненні
    try {
      await db.collection('oeCacheMetadata').createIndex({ cacheName: 1 }, { name: 'oeCacheMetadata_cacheName_idx', unique: true });
      await db.collection('oePartsCache').createIndex({ dataVersion: 1 }, { name: 'oePartsCache_dataVersion_idx', unique: true });
      await db.collection('oePartsCache').createIndex({ cachedAt: 1 }, { name: 'oePartsCache_cachedAt_idx' });
    } catch {
      // Індекси вже існують
    }

    const startTime = Date.now();

    // Кешуємо тільки OE дані (використовуються при генерації XML)
    const result = await cacheOeParts(db);

    const totalDuration = Date.now() - startTime;

    console.log(`[oe-cache] Completed in ${totalDuration}ms, cached: ${result.cached}, entries: ${result.entries}`);

    return NextResponse.json({
      success: true,
      results: {
        oeParts: result,
      },
      summary: {
        totalCached: result.cached ? 1 : 0,
        totalSkipped: result.skipped ? 1 : 0,
        totalEntries: result.entries,
        totalDuration,
      },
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
