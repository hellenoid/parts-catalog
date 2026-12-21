/**
 * Vercel Blob Storage Service
 * Зберігає та віддає XML файли для маркетплейсів
 * Використовує Vercel Blob або S3-сумісне сховище
 */

import { put, list, del, head } from '@vercel/blob';
import { Readable } from 'stream';

// Extend types for @vercel/blob metadata support
declare module '@vercel/blob' {
  interface PutBlobResult {
    size: number;
    uploadedAt: Date;
  }

  interface ListBlobResultBlob {
    metadata?: Record<string, any>;
  }

  interface PutCommandOptions {
    metadata?: Record<string, any>;
  }

  interface HeadBlobResult {
    metadata?: Record<string, any>;
  }
}

export interface BlobMetadata {
  configId: string;
  configName: string;
  generatedAt: number;
  dataVersion: string;
  totalItems: number;
  size: number;
  onlyInStock?: boolean;
  skipZeroPrice?: boolean;
  skipUnpricedOeDuplicates?: boolean;
}

export interface StoredXmlFile {
  url: string;
  pathname: string;
  size: number;
  uploadedAt: Date;
  metadata: BlobMetadata;
}

const BLOB_PREFIX = 'xml-feeds/';
// TTL для прибирання orphan-файлів у cleanupOldFiles.
// Має бути більшим за інтервал cron — інакше файли видалятимуться
// до перевірки актуальності і skip-логіка ніколи не спрацює.
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 днів

/**
 * Базовий шлях фіда в Blob Storage (без розширення).
 * Чанки інкрементальної генерації зберігаються як `${base}/chunk-XX.xml`,
 * маніфест — `${base}/manifest.json`, моноліт — `${base}.xml`.
 */
export function getFeedBasePath(configId: string, configName: string): string {
  const safeName = configName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  return `${BLOB_PREFIX}${configId}-${safeName}`;
}

/**
 * Генерує унікальний ім'я файлу для XML фіду
 */
export function getBlobPathname(configId: string, configName: string): string {
  return `${getFeedBasePath(configId, configName)}.xml`;
}

/**
 * Зберігає XML файл у Blob Storage
 */
export async function storeXmlFile(
  configId: string,
  configName: string,
  xmlContent: string | Readable,
  metadata: Partial<BlobMetadata> & { onlyInStock?: boolean; skipZeroPrice?: boolean; skipUnpricedOeDuplicates?: boolean }
): Promise<StoredXmlFile> {
  const pathname = getBlobPathname(configId, configName);

  const fullMetadata: BlobMetadata = {
    configId,
    configName,
    generatedAt: Date.now(),
    dataVersion: metadata.dataVersion || '',
    totalItems: metadata.totalItems || 0,
    size: typeof xmlContent === 'string' ? Buffer.byteLength(xmlContent) : 0,
    onlyInStock: metadata.onlyInStock || false,
    skipZeroPrice: metadata.skipZeroPrice || false,
    skipUnpricedOeDuplicates: metadata.skipUnpricedOeDuplicates || false,
    ...metadata,
  };

  console.log(`[blob-store] Storing XML file: ${pathname}, size: ${fullMetadata.size} bytes, items: ${fullMetadata.totalItems}`);

  try {
    // Спочатку видаляємо старий файл, якщо існує, для гарантії перезапису
    try {
      await del(pathname);
      console.log(`[blob-store] Deleted old file: ${pathname}`);
    } catch (delError) {
      // Якщо файл не існує, ігноруємо помилку
      const delErrorMessage = delError instanceof Error ? delError.message : String(delError);
      if (!delErrorMessage.includes('not found') && !delErrorMessage.includes('404')) {
        console.log(`[blob-store] Could not delete old file (may not exist): ${delErrorMessage}`);
      }
    }

    // Зберігаємо новий файл з налаштуваннями кешування
    const blob = await put(pathname, xmlContent, {
      access: 'public',
      addRandomSuffix: false,
      metadata: fullMetadata as Record<string, any>,
      // Вимикаємо кешування на рівні Blob Storage
      cacheControlMaxAge: 0,
    });

    // Для stream-upload put() не повертає size — дістаємо реальний через head()
    let actualSize = blob.size;
    if (!actualSize) {
      try {
        const info = await head(pathname);
        actualSize = info?.size ?? 0;
      } catch {
        actualSize = 0;
      }
    }
    fullMetadata.size = actualSize;

    console.log(`[blob-store] Stored successfully: ${blob.url}, size: ${actualSize} bytes`);

    return {
      url: blob.url,
      pathname: blob.pathname,
      size: actualSize,
      uploadedAt: blob.uploadedAt,
      metadata: fullMetadata,
    };
  } catch (error) {
    // Якщо Blob Storage не налаштований, повертаємо помилку але без крешу
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('No token found') || errorMessage.includes('BLOB_READ_WRITE_TOKEN')) {
      console.log('[blob-store] Blob Storage not configured, file not stored');
      throw new Error('Blob Storage not configured');
    }
    throw error;
  }
}

/**
 * Отримує URL XML файлу з Blob Storage
 */
export async function getXmlFileUrl(
  configId: string,
  configName: string
): Promise<{ url: string; metadata: BlobMetadata } | null> {
  const pathname = getBlobPathname(configId, configName);

  console.log(`[blob-store] Looking for file: ${pathname} (configId=${configId}, configName=${configName})`);

  try {
    // Використовуємо head для точного отримання інформації про файл
    const blob = await head(pathname);

    if (!blob) {
      console.log(`[blob-store] File not found: ${pathname}`);
      return null;
    }

    const metadata = blob.metadata as unknown as BlobMetadata;

    console.log(`[blob-store] Found file: ${pathname}, url: ${blob.url}`);

    return {
      url: blob.url,
      metadata: metadata || {
        configId,
        configName,
        generatedAt: blob.uploadedAt.getTime(),
        dataVersion: '',
        totalItems: 0,
        size: blob.size,
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[blob-store] Error getting file ${pathname}:`, errorMessage);
    // Якщо файл не знайдено (404), повертаємо null
    if (errorMessage.includes('not found') || errorMessage.includes('404')) {
      console.log(`[blob-store] File not found (404): ${pathname}`);
      return null;
    }
    // Якщо Blob Storage не налаштований, ігноруємо помилку
    if (errorMessage.includes('No token found') || errorMessage.includes('BLOB_READ_WRITE_TOKEN')) {
      console.log('[blob-store] Blob Storage not configured');
      return null;
    }
    return null;
  }
}

/**
 * Перевіряє, чи існує актуальний файл
 */
export async function hasValidXmlFile(
  configId: string,
  configName: string,
  expectedDataVersion?: string
): Promise<boolean> {
  const result = await getXmlFileUrl(configId, configName);

  if (!result) {
    return false;
  }

  // Якщо передано dataVersion, перевіряємо збіг
  if (expectedDataVersion && result.metadata.dataVersion !== expectedDataVersion) {
    console.log(`[blob-store] Data version mismatch: expected ${expectedDataVersion}, got ${result.metadata.dataVersion}`);
    return false;
  }

  return true;
}

/**
 * Видаляє XML файл з Blob Storage
 */
export async function deleteXmlFile(configId: string, configName: string): Promise<void> {
  const pathname = getBlobPathname(configId, configName);

  try {
    await del(pathname);
    console.log(`[blob-store] Deleted file: ${pathname}`);
  } catch (error) {
    console.error('[blob-store] Error deleting file:', error);
  }
}

/**
 * Видаляє всі XML файли конфігурації з Blob Storage,
 * включно з файлами, створеними під старими назвами конфіга
 */
export async function deleteAllXmlFilesForConfig(configId: string): Promise<number> {
  const prefix = `${BLOB_PREFIX}${configId}-`;
  try {
    const blobs = await list({ prefix });
    let deleted = 0;
    for (const blob of blobs.blobs) {
      await del(blob.pathname);
      deleted++;
      console.log(`[blob-store] Deleted config file: ${blob.pathname}`);
    }
    console.log(`[blob-store] Deleted ${deleted} files for config ${configId}`);
    return deleted;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('No token found') || errorMessage.includes('BLOB_READ_WRITE_TOKEN')) {
      console.log('[blob-store] Blob Storage not configured, skipping delete');
      return 0;
    }
    console.error('[blob-store] Error deleting config files:', error);
    return 0;
  }
}

/**
 * Очищає застарілі файли старші за TTL
 */
export async function cleanupOldFiles(): Promise<number> {
  try {
    const blobs = await list({ prefix: BLOB_PREFIX });
    const now = Date.now();
    let deleted = 0;

    for (const blob of blobs.blobs) {
      const age = now - blob.uploadedAt.getTime();
      if (age > CACHE_TTL_MS) {
        await del(blob.pathname);
        deleted++;
        console.log(`[blob-store] Cleanup: deleted ${blob.pathname} (age: ${Math.floor(age / 1000)}s)`);
      }
    }

    console.log(`[blob-store] Cleanup completed: ${deleted} files deleted`);
    return deleted;
  } catch (error) {
    // Якщо Blob Storage не налаштований, ігноруємо помилку
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('No token found') || errorMessage.includes('BLOB_READ_WRITE_TOKEN')) {
      console.log('[blob-store] Blob Storage not configured, skipping cleanup');
      return 0;
    }
    console.error('[blob-store] Error during cleanup:', error);
    return 0;
  }
}

/**
 * Очищає всі файли для конкретної конфігурації
 */
export async function clearConfigFiles(configId: string, configName: string): Promise<number> {
  const pathname = getBlobPathname(configId, configName);
  try {
    await del(pathname);
    console.log(`[blob-store] Cleared file for config: ${pathname}`);
    return 1;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('not found') || errorMessage.includes('404')) {
      console.log(`[blob-store] File not found for config: ${pathname}`);
      return 0;
    }
    console.error('[blob-store] Error clearing config file:', error);
    return 0;
  }
}

/**
 * Отримує всі XML файли для моніторингу
 */
export async function listAllXmlFiles(): Promise<StoredXmlFile[]> {
  try {
    const blobs = await list({ prefix: BLOB_PREFIX });

    return blobs.blobs.map((blob: any) => ({
      url: blob.url,
      pathname: blob.pathname,
      size: blob.size,
      uploadedAt: blob.uploadedAt,
      metadata: (blob.metadata as unknown as BlobMetadata) || {
        configId: '',
        configName: '',
        generatedAt: blob.uploadedAt.getTime(),
        dataVersion: '',
        totalItems: 0,
        size: blob.size,
      },
    }));
  } catch (error) {
    console.error('[blob-store] Error listing files:', error);
    return [];
  }
}
