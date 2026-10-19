import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import {
  generateXmlExport,
  normalizeXmlFilters,
  XmlExportColdCacheError,
  type XmlExportFilters,
} from '../../lib/xml-export-generator';

export const maxDuration = 1200; // 20 хвилин для великих каталогів
export const runtime = 'nodejs';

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
    'Cache-Control': opts.previewLimit
      ? 'no-store'
      : 'public, max-age=60, stale-while-revalidate=300',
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

function mergeFilters(
  linkFilters: XmlExportFilters | undefined,
  previewLimit?: number
): XmlExportFilters | undefined {
  if (previewLimit) {
    return normalizeXmlFilters({ ...(linkFilters || {}), limit: previewLimit });
  }
  return linkFilters;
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

  const config = await db.collection('xmlExportConfigs').findOne({
    _id: new ObjectId(link.configId),
  });
  if (!config) {
    return { error: NextResponse.json({ error: 'Configuration not found' }, { status: 404 }) };
  }

  const filters: XmlExportFilters | undefined = normalizeXmlFilters(link.filters);
  return { db, link, config, filters };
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

  const { db, config, filters: linkFilters } = resolved as Exclude<
    Awaited<ReturnType<typeof resolveFeed>>,
    { error: NextResponse }
  >;

  const forceRefresh = new URL(req.url).searchParams.get('refresh') === '1';
  const previewLimit = parsePreviewLimit(req);
  const filters = mergeFilters(linkFilters, previewLimit);
  const isPreview = Boolean(previewLimit);

  // Прев'ю (?limit=N) — завжди швидка свіжа вибірка, без cold-блокування
  // Повний фід — кеш / SWR; якщо кешу немає — чекаємо на генерацію (не background)
  // @ts-expect-error Mongoose Db vs mongodb Db
  const result = await generateXmlExport(db, config, filters, {
    forceRefresh: isPreview || forceRefresh,
    staleWhileRevalidate: !isPreview && !forceRefresh,
    backgroundIfCold: false, // Вимкнено для маркетплейсів - вони повинні отримати дані
  });

  const safeName = String(config.name || 'export').replace(/[^\w\-а-яА-ЯіїєґІЇЄҐ]+/gi, '_');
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
