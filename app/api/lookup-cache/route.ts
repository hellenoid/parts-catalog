import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';

export const maxDuration = 300; // 5 хвилин для кешування lookup даних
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
    const newest = await db.collection(collectionName)
      .find({}, { projection: { _id: 1, updatedAt: 1 } })
      .sort({ _id: -1 })
      .limit(1)
      .toArray();

    if (newest.length === 0) return 'empty';
    const doc = newest[0];
    return `${doc._id}|${doc.updatedAt || 'no-updated'}`;
  } catch (error) {
    console.error(`[lookup-cache] Error getting data version for ${collectionName}:`, error);
    return 'error';
  }
}

/**
 * Отримує закешований dataVersion
 */
async function getCachedDataVersion(db: any, cacheName: string): Promise<string | null> {
  try {
    const cached = await db.collection('lookupCacheMetadata').findOne({ cacheName });
    return cached?.dataVersion || null;
  } catch (error) {
    console.error(`[lookup-cache] Error getting cached version for ${cacheName}:`, error);
    return null;
  }
}

/**
 * Оновлює закешований dataVersion
 */
async function updateCachedDataVersion(db: any, cacheName: string, dataVersion: string): Promise<void> {
  try {
    await db.collection('lookupCacheMetadata').updateOne(
      { cacheName },
      { $set: { dataVersion, updatedAt: Date.now() } },
      { upsert: true }
    );
  } catch (error) {
    console.error(`[lookup-cache] Error updating cached version for ${cacheName}:`, error);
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

    console.log('[lookup-cache] Caching OE parts...');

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
        console.log(`[lookup-cache] Loaded ${loaded} OE parts`);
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

    console.log(`[lookup-cache] Cached ${dataToStore.length} OE parts`);

    return { cached: true, entries: dataToStore.length, duration: Date.now() - startTime };
  } catch (error) {
    console.error('[lookup-cache] Error caching OE parts:', error);
    return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'error' };
  }
}

/**
 * Кешує Brand/Model дані
 */
async function cacheBrandModels(db: any): Promise<CacheResult> {
  const startTime = Date.now();
  const cacheName = 'brandModels';

  try {
    const currentVersion = await getDataVersion(db, 'brand-models');
    const cachedVersion = await getCachedDataVersion(db, cacheName);

    if (cachedVersion === currentVersion) {
      return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'data_not_changed' };
    }

    console.log('[lookup-cache] Caching brand models...');

    const data = await db.collection('brand-models').find({}).toArray();

    await db.collection('brandModelsCache').updateOne(
      { dataVersion: currentVersion },
      {
        $set: {
          data,
          dataVersion: currentVersion,
          cachedAt: Date.now(),
          size: data.length,
        },
      },
      { upsert: true }
    );

    await updateCachedDataVersion(db, cacheName, currentVersion);

    await db.collection('brandModelsCache').deleteMany({
      cachedAt: { $lt: Date.now() - CACHE_TTL_MS },
    });

    console.log(`[lookup-cache] Cached ${data.length} brand models`);

    return { cached: true, entries: data.length, duration: Date.now() - startTime };
  } catch (error) {
    console.error('[lookup-cache] Error caching brand models:', error);
    return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'error' };
  }
}

/**
 * Кешує Categories дані
 */
async function cacheCategories(db: any): Promise<CacheResult> {
  const startTime = Date.now();
  const cacheName = 'categories';

  try {
    const currentVersion = await getDataVersion(db, 'categories');
    const cachedVersion = await getCachedDataVersion(db, cacheName);

    if (cachedVersion === currentVersion) {
      return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'data_not_changed' };
    }

    console.log('[lookup-cache] Caching categories...');

    const data = await db.collection('categories').find({}).toArray();

    await db.collection('categoriesCache').updateOne(
      { dataVersion: currentVersion },
      {
        $set: {
          data,
          dataVersion: currentVersion,
          cachedAt: Date.now(),
          size: data.length,
        },
      },
      { upsert: true }
    );

    await updateCachedDataVersion(db, cacheName, currentVersion);

    await db.collection('categoriesCache').deleteMany({
      cachedAt: { $lt: Date.now() - CACHE_TTL_MS },
    });

    console.log(`[lookup-cache] Cached ${data.length} categories`);

    return { cached: true, entries: data.length, duration: Date.now() - startTime };
  } catch (error) {
    console.error('[lookup-cache] Error caching categories:', error);
    return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'error' };
  }
}

/**
 * Кешує Groups/Subgroups дані
 */
async function cacheGroups(db: any): Promise<CacheResult> {
  const startTime = Date.now();
  const cacheName = 'groups';

  try {
    const currentVersion = await getDataVersion(db, 'groups');
    const cachedVersion = await getCachedDataVersion(db, cacheName);

    if (cachedVersion === currentVersion) {
      return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'data_not_changed' };
    }

    console.log('[lookup-cache] Caching groups...');

    const [groups, subgroups] = await Promise.all([
      db.collection('groups').find({}).toArray(),
      db.collection('subgroups').find({}).toArray(),
    ]);

    await db.collection('groupsCache').updateOne(
      { dataVersion: currentVersion },
      {
        $set: {
          data: { groups, subgroups },
          dataVersion: currentVersion,
          cachedAt: Date.now(),
          size: groups.length + subgroups.length,
        },
      },
      { upsert: true }
    );

    await updateCachedDataVersion(db, cacheName, currentVersion);

    await db.collection('groupsCache').deleteMany({
      cachedAt: { $lt: Date.now() - CACHE_TTL_MS },
    });

    console.log(`[lookup-cache] Cached ${groups.length} groups and ${subgroups.length} subgroups`);

    return { cached: true, entries: groups.length + subgroups.length, duration: Date.now() - startTime };
  } catch (error) {
    console.error('[lookup-cache] Error caching groups:', error);
    return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'error' };
  }
}

/**
 * Кешує Part Names дані
 */
async function cachePartNames(db: any): Promise<CacheResult> {
  const startTime = Date.now();
  const cacheName = 'partNames';

  try {
    const currentVersion = await getDataVersion(db, 'part-names');
    const cachedVersion = await getCachedDataVersion(db, cacheName);

    if (cachedVersion === currentVersion) {
      return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'data_not_changed' };
    }

    console.log('[lookup-cache] Caching part names...');

    const data = await db.collection('part-names').find({}).toArray();

    await db.collection('partNamesCache').updateOne(
      { dataVersion: currentVersion },
      {
        $set: {
          data,
          dataVersion: currentVersion,
          cachedAt: Date.now(),
          size: data.length,
        },
      },
      { upsert: true }
    );

    await updateCachedDataVersion(db, cacheName, currentVersion);

    await db.collection('partNamesCache').deleteMany({
      cachedAt: { $lt: Date.now() - CACHE_TTL_MS },
    });

    console.log(`[lookup-cache] Cached ${data.length} part names`);

    return { cached: true, entries: data.length, duration: Date.now() - startTime };
  } catch (error) {
    console.error('[lookup-cache] Error caching part names:', error);
    return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'error' };
  }
}

/**
 * Кешує Years дані
 */
async function cacheYears(db: any): Promise<CacheResult> {
  const startTime = Date.now();
  const cacheName = 'years';

  try {
    const currentVersion = await getDataVersion(db, 'years');
    const cachedVersion = await getCachedDataVersion(db, cacheName);

    if (cachedVersion === currentVersion) {
      return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'data_not_changed' };
    }

    console.log('[lookup-cache] Caching years...');

    const data = await db.collection('years').find({}).toArray();

    await db.collection('yearsCache').updateOne(
      { dataVersion: currentVersion },
      {
        $set: {
          data,
          dataVersion: currentVersion,
          cachedAt: Date.now(),
          size: data.length,
        },
      },
      { upsert: true }
    );

    await updateCachedDataVersion(db, cacheName, currentVersion);

    await db.collection('yearsCache').deleteMany({
      cachedAt: { $lt: Date.now() - CACHE_TTL_MS },
    });

    console.log(`[lookup-cache] Cached ${data.length} years`);

    return { cached: true, entries: data.length, duration: Date.now() - startTime };
  } catch (error) {
    console.error('[lookup-cache] Error caching years:', error);
    return { cached: false, entries: 0, duration: Date.now() - startTime, skipped: true, reason: 'error' };
  }
}

/**
 * Cron Job endpoint для кешування lookup даних
 * Запускається автоматично GitHub Actions кожні 10 хвилин
 * Кешує тільки якщо дані змінилися (перевіряє dataVersion)
 *
 * Usage:
 * POST /api/lookup-cache?force=true - примусовий кешування всіх даних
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

  console.log('[lookup-cache] Starting lookup data caching task');
  console.log(`[lookup-cache] Timestamp: ${new Date().toISOString()}, force: ${force}`);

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
      await db.collection('lookupCacheMetadata').createIndex({ cacheName: 1 }, { name: 'lookupCacheMetadata_cacheName_idx', unique: true });
      await db.collection('oePartsCache').createIndex({ dataVersion: 1 }, { name: 'oePartsCache_dataVersion_idx', unique: true });
      await db.collection('oePartsCache').createIndex({ cachedAt: 1 }, { name: 'oePartsCache_cachedAt_idx' });
      await db.collection('brandModelsCache').createIndex({ dataVersion: 1 }, { name: 'brandModelsCache_dataVersion_idx', unique: true });
      await db.collection('brandModelsCache').createIndex({ cachedAt: 1 }, { name: 'brandModelsCache_cachedAt_idx' });
      await db.collection('categoriesCache').createIndex({ dataVersion: 1 }, { name: 'categoriesCache_dataVersion_idx', unique: true });
      await db.collection('categoriesCache').createIndex({ cachedAt: 1 }, { name: 'categoriesCache_cachedAt_idx' });
      await db.collection('groupsCache').createIndex({ dataVersion: 1 }, { name: 'groupsCache_dataVersion_idx', unique: true });
      await db.collection('groupsCache').createIndex({ cachedAt: 1 }, { name: 'groupsCache_cachedAt_idx' });
      await db.collection('partNamesCache').createIndex({ dataVersion: 1 }, { name: 'partNamesCache_dataVersion_idx', unique: true });
      await db.collection('partNamesCache').createIndex({ cachedAt: 1 }, { name: 'partNamesCache_cachedAt_idx' });
      await db.collection('yearsCache').createIndex({ dataVersion: 1 }, { name: 'yearsCache_dataVersion_idx', unique: true });
      await db.collection('yearsCache').createIndex({ cachedAt: 1 }, { name: 'yearsCache_cachedAt_idx' });
    } catch {
      // Індекси вже існують
    }

    const startTime = Date.now();

    // Кешуємо дані по порядку
    const results: Record<string, CacheResult> = {};

    // 1. OE Parts
    results.oeParts = await cacheOeParts(db);

    // 2. Brand Models
    results.brandModels = await cacheBrandModels(db);

    // 3. Categories
    results.categories = await cacheCategories(db);

    // 4. Groups/Subgroups
    results.groups = await cacheGroups(db);

    // 5. Part Names
    results.partNames = await cachePartNames(db);

    // 6. Years
    results.years = await cacheYears(db);

    const totalDuration = Date.now() - startTime;

    // Підраховуємо загальні результати
    const totalCached = Object.values(results).filter(r => r.cached).length;
    const totalSkipped = Object.values(results).filter(r => r.skipped).length;
    const totalEntries = Object.values(results).reduce((sum, r) => sum + r.entries, 0);

    console.log(`[lookup-cache] Completed in ${totalDuration}ms, cached: ${totalCached}, skipped: ${totalSkipped}, entries: ${totalEntries}`);

    return NextResponse.json({
      success: true,
      results,
      summary: {
        totalCached,
        totalSkipped,
        totalEntries,
        totalDuration,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[lookup-cache] Fatal error:', error);
    return NextResponse.json(
      {
        error: 'Lookup data caching failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
