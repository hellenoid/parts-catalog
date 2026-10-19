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

    // warm=1 — лише кеш, без генерації
    if (warmOnly) {
      const result = await generateXmlExport(db, config, limit, {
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

    const { xml, fromCache, generatedAt } = await generateXmlExport(db, config, limit, {
      forceRefresh: forceRefresh || limit !== undefined, // Прев'ю завжди свіже
    });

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
