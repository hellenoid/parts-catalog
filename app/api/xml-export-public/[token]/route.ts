import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import {
  generateXmlExport,
  XmlExportColdCacheError,
} from '../../lib/xml-export-generator';
import { getXmlFileUrl } from '../../lib/blob-storage';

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
  previewLimit?: number;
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
    ...(opts.previewLimit ? { 'X-XML-Preview-Limit': String(opts.previewLimit) } : {}),
  };
}

function parsePreviewLimit(req: Request): number | undefined {
  const raw = new URL(req.url).searchParams.get('limit');
  if (!raw) return undefined;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return undefined;
  return Math.min(n, 2000);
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

function isColdCacheError(error: unknown): boolean {
  return (
    error instanceof XmlExportColdCacheError ||
    (error instanceof Error && error.name === 'XmlExportColdCacheError')
  );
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
  <h1>Повний XML ще не в кеші</h1>
  <p>Для швидкого перегляду додайте до URL параметр, наприклад:</p>
  <p><code>?limit=100</code></p>
  <p>Або в адмінці натисніть «Відкрити прев'ю» / зробіть «Оновити → Увесь каталог» для повного фіду маркетплейсу.</p>
</body>
</html>`;
    return new NextResponse(html, {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Retry-After': '20',
        'Cache-Control': 'no-store',
      },
    });
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<error>
  <message>Full XML cache is cold. Use ?limit=100 for quick preview, or run full catalog refresh in admin.</message>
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

  const forceRefresh = new URL(req.url).searchParams.get('refresh') === '1';
  const previewLimit = parsePreviewLimit(req);
  const isPreview = Boolean(previewLimit);

  console.log(`[public-feed] token=${token.slice(0, 8)}... configId=${config._id} isPreview=${isPreview} forceRefresh=${forceRefresh} previewLimit=${previewLimit} activeJob=${activeJob ? 'yes' : 'no'}`);

  const configIdStr = String(config._id);
  const configName = config.name || 'unnamed';

  // Для повного фіду (не прев'ю) спочатку пробуємо отримати з Blob Storage
  if (!isPreview && !forceRefresh) {
    console.log(`[public-feed] Attempting to fetch from Blob Storage for configId=${configIdStr}, configName=${configName}`);
    const blobResult = await getXmlFileUrl(configIdStr, configName);
    if (blobResult) {
      // Перевіряємо, чи конфігурація новіша за файл
      const configUpdatedAt = config.updatedAt ? new Date(config.updatedAt).getTime() : 0;
      const fileGeneratedAt = blobResult.metadata.generatedAt;

      // Також перевіряємо, чи збігаються налаштування фільтрів (для запобігання використання застарілого кешу)
      const configOnlyInStock = config.onlyInStock || false;
      const configSkipZeroPrice = config.skipZeroPrice || false;
      const metadataOnlyInStock = blobResult.metadata.onlyInStock || false;
      const metadataSkipZeroPrice = blobResult.metadata.skipZeroPrice || false;

      const filtersChanged = configOnlyInStock !== metadataOnlyInStock || configSkipZeroPrice !== metadataSkipZeroPrice;

      if (configUpdatedAt > fileGeneratedAt || filtersChanged) {
        const reason = filtersChanged ? 'filters changed' : 'config updated';
        console.log(`[public-feed] ${reason} (${configUpdatedAt} > ${fileGeneratedAt}), regenerating`);
        // Продовжуємо до генерації нового файлу
      } else {
        console.log(`[public-feed] Serving from Blob Storage: ${blobResult.url}`);

        // Отримуємо вміст файлу без додаткових заголовків кешування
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
      console.log(`[public-feed] No valid file found in Blob Storage, falling back to MongoDB cache/generation`);
    }
  }

  // Fallback до старої логіки для прев'ю або якщо файл не знайдено
  // Якщо є активний джоб генерации, не використовуємо stale-while-revalidate
  const hasActiveJob = activeJob !== null;

  // Прев'ю (?limit=N) — завжди швидка свіжа вибірка, без cold-блокування
  // Повний фід — кеш / SWR; якщо кешу немає — генеруємо на місці (без backgroundIfCold для локального розроблення)
  const result = await generateXmlExport(db, config, previewLimit, {
    forceRefresh: isPreview || forceRefresh,
    staleWhileRevalidate: !isPreview && !forceRefresh && !hasActiveJob, // Не використовуємо stale, якщо є активний джоб
    backgroundIfCold: false, // Генеруємо на місці замість 503
    cacheOnly: false, // Завжди генеруємо, не тільки читати кеш
  });

  console.log(`[public-feed-result] token=${token.slice(0, 8)}... fromCache=${result.fromCache} stale=${result.stale} bytes=${Buffer.byteLength(result.xml)}`);

  // Транслітерація українських літер для імені файлу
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

  const safeName = transliterate(String(config.name || 'export'))
    .replace(/[^a-zA-Z0-9_\-\s]/g, '_')
    .replace(/\s+/g, '_')
    .trim();
  const fileBase = isPreview ? `${safeName}_preview_${previewLimit}` : safeName;
  const etag = `"${result.dataVersion}-${result.generatedAt}-${previewLimit || 'full'}"`;

  const headers = buildFeedHeaders({
    safeName: fileBase,
    fromCache: result.fromCache,
    stale: result.stale,
    generatedAt: result.generatedAt,
    dataVersion: result.dataVersion,
    etag,
    previewLimit,
  });

  if (!withBody) {
    return new NextResponse(null, {
      status: 200,
      headers: {
        ...headers,
        'Content-Length': String(Buffer.byteLength(result.xml)),
      },
    });
  }

  return new NextResponse(result.xml, { headers });
}

export async function HEAD(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    return await handleFeed(req, token, false);
  } catch (error) {
    if (isColdCacheError(error)) return coldCacheResponse(req);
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
    if (isColdCacheError(error)) return coldCacheResponse(req);
    console.error('Error generating public XML export:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error generating XML', details }, { status: 500 });
  }
}
