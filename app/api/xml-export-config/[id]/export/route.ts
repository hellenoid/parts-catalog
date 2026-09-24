import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { generateXmlExport } from '../../../lib/xml-export-generator';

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

    // @ts-expect-error - Mongoose's Db type is compatible but has duplicate mongodb types
    const { xml, fromCache, generatedAt } = await generateXmlExport(db, config, undefined, {
      forceRefresh,
    });

    if (warmOnly) {
      return NextResponse.json({
        ok: true,
        fromCache,
        bytes: Buffer.byteLength(xml),
        generatedAt: new Date(generatedAt).toISOString(),
      });
    }

    const safeName = String(config.name || 'export').replace(/[^\w\-а-яА-ЯіїєґІЇЄҐ]+/gi, '_');

    return new NextResponse(xml, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeName}.xml"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
        'X-XML-Cache': fromCache ? 'HIT' : 'MISS',
        'X-XML-Generated-At': new Date(generatedAt).toISOString(),
      },
    });
  } catch (error) {
    console.error('Error generating XML export:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error generating XML', details }, { status: 500 });
  }
}
