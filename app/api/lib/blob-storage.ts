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
}

export interface StoredXmlFile {
  url: string;
  pathname: string;
  size: number;
  uploadedAt: Date;
  metadata: BlobMetadata;
}

const BLOB_PREFIX = 'xml-feeds/';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 година (оскільки оновлюється кожні 30 хв)

/**
 * Генерує унікальний ім'я файлу для XML фіду
 * Якщо передано dataVersion, додає його до імені для уникнення кешування CDN
 */
export function getBlobPathname(configId: string, configName: string, dataVersion?: string): string {
  const safeName = configName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  // Якщо є dataVersion, додаємо перші 8 символів для унікальності
  const versionSuffix = dataVersion ? `-${dataVersion.slice(0, 8)}` : '';

  return `${BLOB_PREFIX}${configId}-${safeName}${versionSuffix}.xml`;
}

/**
 * Зберігає XML файл у Blob Storage
 */
export async function storeXmlFile(
  configId: string,
  configName: string,
  xmlContent: string | Readable,
  metadata: Partial<BlobMetadata> & { onlyInStock?: boolean; skipZeroPrice?: boolean }
): Promise<StoredXmlFile> {
  const pathname = getBlobPathname(configId, configName, metadata.dataVersion);

  const fullMetadata: BlobMetadata = {
    configId,
    configName,
    generatedAt: Date.now(),
    dataVersion: metadata.dataVersion || '',
    totalItems: metadata.totalItems || 0,
    size: typeof xmlContent === 'string' ? Buffer.byteLength(xmlContent) : 0,
    onlyInStock: metadata.onlyInStock || false,
    skipZeroPrice: metadata.skipZeroPrice || false,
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
      // Вимикаємо кешування на рівні Blob Storage та CDN
      cacheControlMaxAge: 0,
    });

    console.log(`[blob-store] Stored successfully: ${blob.url}, size: ${blob.size} bytes`);

    return {
      url: blob.url,
      pathname: blob.pathname,
      size: blob.size,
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
  configName: string,
  expectedDataVersion?: string
): Promise<{ url: string; metadata: BlobMetadata } | null> {
  // Спочатку пробуємо знайти файл з конкретною версією даних
  const pathname = getBlobPathname(configId, configName, expectedDataVersion);

  console.log(`[blob-store] Looking for file: ${pathname} (configId=${configId}, configName=${configName}, dataVersion=${expectedDataVersion?.slice(0, 8)}...)`);

  try {
    // Використовуємо head для точного отримання інформації про файл
    const blob = await head(pathname);

    if (!blob) {
      console.log(`[blob-store] File not found: ${pathname}`);
      // Якщо файл не знайдено з конкретною версією, пробуємо знайти найновіший
      if (expectedDataVersion) {
        console.log(`[blob-store] Trying to find latest file for configId=${configId}`);
        return await getLatestFileForConfig(configId, configName);
      }
      return null;
    }

    // Перевіряємо TTL
    const age = Date.now() - blob.uploadedAt.getTime();
    if (age > CACHE_TTL_MS) {
      console.log(`[blob-store] File expired: ${pathname}, age: ${Math.floor(age / 1000)}s`);
      return null;
    }

    const metadata = blob.metadata as unknown as BlobMetadata;

    console.log(`[blob-store] Found file: ${pathname}, url: ${blob.url}, age: ${Math.floor(age / 1000)}s`);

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
      // Якщо файл не знайдено з конкретною версією, пробуємо знайти найновіший
      if (expectedDataVersion) {
        console.log(`[blob-store] Trying to find latest file for configId=${configId}`);
        return await getLatestFileForConfig(configId, configName);
      }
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
 * Знаходить найновіший файл для конфігурації
 */
async function getLatestFileForConfig(
  configId: string,
  configName: string
): Promise<{ url: string; metadata: BlobMetadata } | null> {
  try {
    const blobs = await list({ prefix: BLOB_PREFIX });
    const configBlobs = blobs.blobs.filter(blob =>
      blob.pathname.includes(`${configId}-`)
    );

    if (configBlobs.length === 0) {
      console.log(`[blob-store] No files found for configId=${configId}`);
      return null;
    }

    // Сортуємо за uploadedAt і беремо найновіший
    configBlobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
    const latestBlob = configBlobs[0];

    console.log(`[blob-store] Found latest file: ${latestBlob.pathname}, uploadedAt: ${latestBlob.uploadedAt.toISOString()}`);

    const metadata = latestBlob.metadata as unknown as BlobMetadata;

    return {
      url: latestBlob.url,
      metadata: metadata || {
        configId,
        configName,
        generatedAt: latestBlob.uploadedAt.getTime(),
        dataVersion: '',
        totalItems: 0,
        size: latestBlob.size,
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[blob-store] Error finding latest file for configId=${configId}:`, errorMessage);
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
  const result = await getXmlFileUrl(configId, configName, expectedDataVersion);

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
