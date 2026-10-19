import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { generateXmlExport } from '../../../lib/xml-export-generator';

export const maxDuration = 300; // 5 хвилин (максимум для hobby плану Vercel)
export const runtime = 'nodejs';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(id) });

    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const forceRefresh = searchParams.get('refresh') === '1';
    const warmOnly = searchParams.get('warm') === '1';
    const limitRaw = searchParams.get('limit');
    let limit: number | undefined;
    if (limitRaw) {
      const n = parseInt(limitRaw, 10);
      if (!Number.isFinite(n) || n < 1) {
        return NextResponse.json({ error: 'Invalid limit' }, { status: 400 });
      }
      limit = Math.min(n, 2000);
    }
    const filters = limit ? { limit } : undefined;

    // warm=1 — лише кеш, без генерації
    if (warmOnly) {
      const result = await generateXmlExport(db, config, filters, {
        cacheOnly: true,
      });
      return NextResponse.json({
        ok: true,
        fromCache: result.fromCache,
        skipped: Boolean(result.skipped),
        bytes: result.xml ? Buffer.byteLength(result.xml) : 0,
        generatedAt: new Date(result.generatedAt).toISOString(),
      });
    }

    const { xml, fromCache, generatedAt } = await generateXmlExport(db, config, filters, {
      forceRefresh,
    });

    const safeName = String(config.name || 'export').replace(/[^\w\-а-яА-ЯіїєґІЇЄҐ]+/gi, '_');
    const fileName = limit ? `${safeName}_preview_${limit}.xml` : `${safeName}.xml`;

    return new NextResponse(xml, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
        'X-XML-Cache': fromCache ? 'HIT' : 'MISS',
        'X-XML-Generated-At': new Date(generatedAt).toISOString(),
        ...(limit ? { 'X-XML-Preview-Limit': String(limit) } : {}),
      },
    });
  } catch (error) {
    console.error('Error generating XML export:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error generating XML', details }, { status: 500 });
  }
}
