import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import {
  generateXmlExport,
  type XmlExportFilters,
} from '../../lib/xml-export-generator';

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
    // inline — маркетплейси читають фід як URL, не як вкладення
    'Content-Disposition': `inline; filename="${opts.safeName}.xml"`,
    'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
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

  const config = await db.collection('xmlExportConfigs').findOne({
    _id: new ObjectId(link.configId),
  });
  if (!config) {
    return { error: NextResponse.json({ error: 'Configuration not found' }, { status: 404 }) };
  }

  const filters: XmlExportFilters | undefined = link.filters
    ? {
        limit: link.filters.limit,
        startFrom: link.filters.startFrom,
        endTo: link.filters.endTo,
        filterBy: link.filters.filterBy,
        filterValue: link.filters.filterValue,
      }
    : undefined;

  return { db, link, config, filters };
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

export async function HEAD(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;

  try {
    const resolved = await resolveFeed(token);
    if ('error' in resolved && resolved.error) return resolved.error;

    const { db, config, filters } = resolved as Exclude<Awaited<ReturnType<typeof resolveFeed>>, { error: NextResponse }>;
    const forceRefresh = new URL(req.url).searchParams.get('refresh') === '1';

    // @ts-expect-error - Mongoose's Db type is compatible but has duplicate mongodb types
    const result = await generateXmlExport(db, config, filters, {
      forceRefresh,
      staleWhileRevalidate: !forceRefresh,
    });

    const safeName = String(config.name || 'export').replace(/[^\w\-а-яА-ЯіїєґІЇЄҐ]+/gi, '_');
    const etag = `"${result.dataVersion}-${result.generatedAt}"`;

    const ifNoneMatch = req.headers.get('if-none-match');
    if (ifNoneMatch && ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: buildFeedHeaders({
          safeName,
          fromCache: true,
          stale: result.stale,
          generatedAt: result.generatedAt,
          dataVersion: result.dataVersion,
          etag,
        }),
      });
    }

    return new NextResponse(null, {
      status: 200,
      headers: {
        ...buildFeedHeaders({
          safeName,
          fromCache: result.fromCache,
          stale: result.stale,
          generatedAt: result.generatedAt,
          dataVersion: result.dataVersion,
          etag,
        }),
        'Content-Length': String(Buffer.byteLength(result.xml)),
      },
    });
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
    const resolved = await resolveFeed(token);
    if ('error' in resolved && resolved.error) return resolved.error;

    const { db, config, filters } = resolved as Exclude<Awaited<ReturnType<typeof resolveFeed>>, { error: NextResponse }>;
    const forceRefresh = new URL(req.url).searchParams.get('refresh') === '1';

    // @ts-expect-error - Mongoose's Db type is compatible but has duplicate mongodb types
    const result = await generateXmlExport(db, config, filters, {
      forceRefresh,
      staleWhileRevalidate: !forceRefresh,
    });

    const safeName = String(config.name || 'export').replace(/[^\w\-а-яА-ЯіїєґІЇЄҐ]+/gi, '_');
    const etag = `"${result.dataVersion}-${result.generatedAt}"`;

    const ifNoneMatch = req.headers.get('if-none-match');
    if (ifNoneMatch && ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: buildFeedHeaders({
          safeName,
          fromCache: true,
          stale: result.stale,
          generatedAt: result.generatedAt,
          dataVersion: result.dataVersion,
          etag,
        }),
      });
    }

    return new NextResponse(result.xml, {
      headers: buildFeedHeaders({
        safeName,
        fromCache: result.fromCache,
        stale: result.stale,
        generatedAt: result.generatedAt,
        dataVersion: result.dataVersion,
        etag,
      }),
    });
  } catch (error) {
    console.error('Error generating public XML export:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error generating XML', details }, { status: 500 });
  }
}
