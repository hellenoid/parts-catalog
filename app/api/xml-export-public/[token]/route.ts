import { NextResponse, after } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { createWriteStream, promises as fs } from 'fs';
import { pipeline } from 'stream/promises';
import { generateXmlStream } from '../../lib/xml-stream-generator';
import { getXmlFileUrl, storeXmlFile } from '../../lib/blob-storage';

/**
 * Отримує dataVersion для бази даних (залежить від останнього оновлення товарів)
 */
async function getDataVersion(db: any): Promise<string> {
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

/**
 * Генерує XML на вимогу і зберігає в Blob Storage
 * Запускається в фоні через after()
 */
async function generateXmlOnDemand(db: any, configId: string, configName: string, config: any): Promise<void> {
  const jobId = new ObjectId();
  const jobStartTime = Date.now();

  console.log(`[public-feed-gen] Starting on-demand generation for ${configName}`);

  try {
    // Створюємо джоб для відстеження
    await db.collection('xmlExportJobs').insertOne({
      _id: jobId,
      configId,
      status: 'running',
      progress: 'Генерація XML',
      startedAt: new Date(),
      updatedAt: new Date(),
      source: 'on-demand',
    });

    // Генеруємо XML stream
    const { stream, metadata } = await generateXmlStream(db, {
      config,
      onProgress: async (processed: number, total: number) => {
        console.log(`[public-feed-gen] Progress for ${configName}: ${processed}/${total}`);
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
      },
    });

    // Зберігаємо в тимчасовий файл
    const tempFilePath = `/tmp/xml-on-demand-${String(jobId)}.xml`;
    await streamToFile(stream, tempFilePath);
    const xmlContent = await fs.readFile(tempFilePath, 'utf-8');

    // Очищаємо тимчасовий файл
    try {
      await fs.unlink(tempFilePath);
    } catch (error) {
      console.warn(`[public-feed-gen] Failed to delete temp file: ${tempFilePath}`);
    }

    // Зберігаємо в Blob Storage
    const stored = await storeXmlFile(configId, configName, xmlContent, {
      dataVersion: metadata.dataVersion,
      totalItems: metadata.totalItems,
      onlyInStock: config.onlyInStock || false,
      skipZeroPrice: config.skipZeroPrice || false,
    });

    const jobDuration = Date.now() - jobStartTime;
    console.log(`[public-feed-gen] Generated ${configName}: ${stored.size} bytes, ${metadata.totalItems} items, duration: ${jobDuration}ms`);

    // Оновлюємо джоб
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      {
        $set: {
          status: 'done',
          progress: 'Завершено',
          finishedAt: new Date(),
          updatedAt: new Date(),
          duration: jobDuration,
          size: stored.size,
          url: stored.url,
          bytes: stored.size,
          dataVersion: metadata.dataVersion,
          partsCount: metadata.totalItems,
          lastDataUpdate: new Date().toISOString(),
        },
      }
    );

    console.log(`[public-feed-gen] Generation completed for ${configName}`);
  } catch (error) {
    console.error(`[public-feed-gen] Error generating ${configName}:`, error);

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
  }
}

export const maxDuration = 300; // 5 хвилин (максимум для hobby плану Vercel)
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

function buildFeedHeaders(opts: {
  safeName: string;
  fromCache: boolean;
  stale?: boolean;
  generatedAt: number;
  dataVersion: string;
  etag: string;
}) {
  return {
    'Content-Type': 'application/xml; charset=utf-8',
    'Content-Disposition': `inline; filename="${opts.safeName}.xml"`,
    'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Last-Modified': new Date(opts.generatedAt).toUTCString(),
    ETag: opts.etag,
    'X-XML-Cache': opts.fromCache ? (opts.stale ? 'STALE' : 'HIT') : 'MISS',
    'X-XML-Generated-At': new Date(opts.generatedAt).toISOString(),
    'X-XML-Data-Version': opts.dataVersion,
  };
}



async function resolveFeed(token: string) {
  const db = await connectToDatabase();
  if (!db) {
    return { error: NextResponse.json({ error: 'Database connection failed' }, { status: 500 }) };
  }

  const link = await db.collection('xmlExportLinks').findOne({ token });
  if (!link) {
    return { error: NextResponse.json({ error: 'Link not found' }, { status: 404 }) };
  }
  if (!link.active) {
    return { error: NextResponse.json({ error: 'Link is inactive' }, { status: 403 }) };
  }

  // Автоматично видаляємо старі фільтри з посилань (міграція)
  if (link.filters) {
    await db.collection('xmlExportLinks').updateOne(
      { _id: link._id },
      { $unset: { filters: '' } }
    );
    delete link.filters;
  }

  const config = await db.collection('xmlExportConfigs').findOne({
    _id: new ObjectId(link.configId),
  });
  if (!config) {
    return { error: NextResponse.json({ error: 'Configuration not found' }, { status: 404 }) };
  }

  // Перевіряємо, чи є активний джоб генерации
  const activeJob = await db.collection('xmlExportJobs').findOne({
    configId: link.configId,
    status: { $in: ['queued', 'running'] }
  });

  return { db, link, config, activeJob };
}

/**
 * Helper: конвертує Node.js Readable stream в файл (для уникнення вичерпання пам'яті)
 */
async function streamToFile(stream: Readable, filePath: string): Promise<void> {
  const writeStream = createWriteStream(filePath);
  await pipeline(stream, writeStream);
}

function coldCacheResponse(req: Request) {
  const accept = req.headers.get('accept') || '';
  const wantsHtml = accept.includes('text/html');

  if (wantsHtml) {
    const html = `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="utf-8" />
  <title>XML ще не готовий</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem; line-height: 1.5; }
    a { color: #1565c0; }
  </style>
</head>
<body>
  <h1>XML ще не готовий</h1>
  <p>Повний фід потрібно згенерувати через:</p>
  <ul>
    <li>GitHub Actions (автоматично кожні 30 хвилин)</li>
    <li>Кнопку "Оновити XML (увесь каталог)" в адмінці</li>
    <li>Кнопку "Генерувати всі фіди" в адмінці</li>
  </ul>
</body>
</html>`;
    return new NextResponse(html, {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Retry-After': '60',
        'Cache-Control': 'no-store',
      },
    });
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<error>
  <message>XML needs to be generated first. Use GitHub Actions or "Update XML" button in admin.</message>
  <code>CACHE_BUILDING</code>
</error>
`;
  return new NextResponse(body, {
    status: 503,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Retry-After': '60',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, If-None-Match, If-Modified-Since',
    },
  });
}

async function handleFeed(req: Request, token: string, withBody: boolean) {
  const resolved = await resolveFeed(token);
  if ('error' in resolved && resolved.error) return resolved.error;

  const { db, config, activeJob } = resolved as Exclude<
    Awaited<ReturnType<typeof resolveFeed>>,
    { error: NextResponse }
  >;

  console.log(`[public-feed] START token=${token.slice(0, 8)}... configId=${config._id} configName=${config.name} activeJob=${activeJob ? 'yes' : 'no'}`);

  const configIdStr = String(config._id);
  const configName = config.name || 'unnamed';

  // Пробуємо отримати з Blob Storage
  const currentDataVersion = await getDataVersion(db);
  console.log(`[public-feed] Attempting to fetch from Blob Storage for configId=${configIdStr}, configName=${configName}, dataVersion=${currentDataVersion.slice(0, 30)}...`);
  const blobResult = await getXmlFileUrl(configIdStr, configName, currentDataVersion);
  if (blobResult) {
    // Перевіряємо, чи конфігурація новіша за файл
    const configUpdatedAt = config.updatedAt ? new Date(config.updatedAt).getTime() : 0;
    const fileGeneratedAt = blobResult.metadata.generatedAt;
    const fileAge = Date.now() - fileGeneratedAt;

    // Також перевіряємо, чи збігаються налаштування фільтрів
    const configOnlyInStock = Boolean(config.onlyInStock);
    const configSkipZeroPrice = Boolean(config.skipZeroPrice);
    const metadataOnlyInStock = Boolean(blobResult.metadata.onlyInStock);
    const metadataSkipZeroPrice = Boolean(blobResult.metadata.skipZeroPrice);

    const filtersChanged = configOnlyInStock !== metadataOnlyInStock || configSkipZeroPrice !== metadataSkipZeroPrice;

    console.log(`[public-feed] Filter comparison: configOnlyInStock=${configOnlyInStock}, metadataOnlyInStock=${metadataOnlyInStock}, configSkipZeroPrice=${configSkipZeroPrice}, metadataSkipZeroPrice=${metadataSkipZeroPrice}, filtersChanged=${filtersChanged}`);
    console.log(`[public-feed] File age: ${Math.floor(fileAge / 1000)}s (${Math.floor(fileAge / 60000)}min)`);

    // Перевіряємо версію даних - якщо змінилася, файл застарів
    const dataVersionChanged = blobResult.metadata.dataVersion !== currentDataVersion;

    console.log(`[public-feed] Data version check: blob=${blobResult.metadata.dataVersion.slice(0, 30)}..., current=${currentDataVersion.slice(0, 30)}..., changed=${dataVersionChanged}`);

    // Файл вважається застарілим якщо:
    // 1. Змінилися фільтри конфігурації
    // 2. Конфігурація оновлена після генерації файлу
    // 3. Файл старший за 10 хвилин І dataVersion змінилася
    const FILE_FRESHNESS_MS = 10 * 60 * 1000; // 10 хвилин
    const fileIsStale = fileAge > FILE_FRESHNESS_MS;
    const needsRegeneration = filtersChanged || configUpdatedAt > fileGeneratedAt || (fileIsStale && dataVersionChanged);

    if (needsRegeneration) {
      const reasons = [];
      if (filtersChanged) reasons.push('filters changed');
      else if (configUpdatedAt > fileGeneratedAt) reasons.push('config updated');
      if (fileIsStale && dataVersionChanged) reasons.push('file stale and data version changed');
      console.log(`[public-feed] File outdated: ${reasons.join(', ')}, triggering regeneration`);

      // Якщо немає активного джоба, запускаємо генерацію в фоні
      if (!activeJob) {
        console.log(`[public-feed] No active job, starting generation in background`);
        const generationPromise = generateXmlOnDemand(db, configIdStr, configName, config);
        after(() => generationPromise);
      } else {
        console.log(`[public-feed] Active job exists, will wait for completion`);
      }

      // Якщо файл молодший за 10 хвилин, повертаємо його з попередженням
      // Якщо старший - повертаємо 503
      if (!fileIsStale) {
        console.log(`[public-feed] Serving from Blob Storage (with regeneration scheduled): ${blobResult.url}`);
      } else {
        console.log(`[public-feed] File too old, returning 503`);
        return coldCacheResponse(req);
      }
    } else {
      console.log(`[public-feed] Serving from Blob Storage: ${blobResult.url}`);

      // Отримуємо вміст файлу
      const blobResponse = await fetch(blobResult.url);
      if (blobResponse.ok) {
        const xmlContent = await blobResponse.text();

        const transliterate = (text: string): string => {
          const ukToEn: Record<string, string> = {
            'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'ґ': 'g',
            'д': 'd', 'е': 'e', 'є': 'ye', 'ж': 'zh', 'з': 'z',
            'и': 'y', 'і': 'i', 'ї': 'yi', 'й': 'y', 'к': 'k',
            'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p',
            'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f',
            'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
            'ь': '', 'ю': 'yu', 'я': 'ya',
            'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Ґ': 'G',
            'Д': 'D', 'Е': 'E', 'Є': 'Ye', 'Ж': 'Zh', 'З': 'Z',
            'И': 'Y', 'І': 'I', 'Ї': 'Yi', 'Й': 'Y', 'К': 'K',
            'Л': 'L', 'М': 'M', 'Н': 'N', 'О': 'O', 'П': 'P',
            'Р': 'R', 'С': 'S', 'Т': 'T', 'У': 'U', 'Ф': 'F',
            'Х': 'Kh', 'Ц': 'Ts', 'Ч': 'Ch', 'Ш': 'Sh', 'Щ': 'Shch',
            'Ь': '', 'Ю': 'Yu', 'Я': 'Ya'
          };
          return text.split('').map(char => ukToEn[char] || char).join('');
        };

        const safeName = transliterate(configName)
          .replace(/[^a-zA-Z0-9_\-\s]/g, '_')
          .replace(/\s+/g, '_')
          .trim();
        const etag = `"${blobResult.metadata.dataVersion}-${blobResult.metadata.generatedAt}-full"`;

        const headers = buildFeedHeaders({
          safeName,
          fromCache: true,
          stale: false,
          generatedAt: blobResult.metadata.generatedAt,
          dataVersion: blobResult.metadata.dataVersion,
          etag,
        });

        if (!withBody) {
          return new NextResponse(null, {
            status: 200,
            headers: {
              ...headers,
              'Content-Length': String(Buffer.byteLength(xmlContent)),
            },
          });
        }

        return new NextResponse(xmlContent, { headers });
      } else {
        console.error(`[public-feed] Failed to fetch from Blob URL: ${blobResult.url}, status: ${blobResponse.status}`);
      }
    }
  } else {
    console.log(`[public-feed] No valid file found in Blob Storage`);
  }

  // Якщо файлу немає в Blob Storage або застарів - повертаємо 503
  // Генерація має відбуватися через GitHub Actions або кнопку "Оновити XML"
  console.log(`[public-feed] No valid Blob file, returning 503 - XML needs to be generated first`);
  return coldCacheResponse(req);
}

export async function HEAD(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    return await handleFeed(req, token, false);
  } catch (error) {
    console.error('Error in public XML HEAD:', error);
    return NextResponse.json({ error: 'Error generating XML' }, { status: 500 });
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    return await handleFeed(req, token, true);
  } catch (error) {
    console.error('Error generating public XML export:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error generating XML', details }, { status: 500 });
  }
}
