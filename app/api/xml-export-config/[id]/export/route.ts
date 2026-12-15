import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { getXmlFileUrl } from '../../../lib/blob-storage';

export const maxDuration = 60; // 1 хвилина для завантаження з Blob Storage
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

    const configIdStr = String(config._id);
    const configName = config.name || 'unnamed';

    // Пробуємо отримати готовий фід з Blob Storage
    const blobResult = await getXmlFileUrl(configIdStr, configName);

    if (!blobResult) {
      return NextResponse.json(
        { error: 'Фід ще не згенеровано. Натисніть "Оновити XML" для генерації.' },
        { status: 404 }
      );
    }

    // Завантажуємо вміст файлу з Blob Storage
    const blobResponse = await fetch(blobResult.url);
    if (!blobResponse.ok) {
      return NextResponse.json(
        { error: 'Не вдалося завантажити фід з Blob Storage' },
        { status: 500 }
      );
    }

    const xmlContent = await blobResponse.text();

    // Переконуємося, що XML має декларацію на початку
    let contentToCheck = xmlContent.replace(/^﻿/, '');
    contentToCheck = contentToCheck.trimStart();
    let finalXmlContent = xmlContent;
    if (!contentToCheck.startsWith('<?xml')) {
      finalXmlContent = '<?xml version="1.0" encoding="UTF-8"?>\n' + xmlContent;
    }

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

    const safeName = transliterate(configName)
      .replace(/[^a-zA-Z0-9_\-\s]/g, '_')
      .replace(/\s+/g, '_')
      .trim();
    const fileName = `${safeName}.xml`;

    return new NextResponse(finalXmlContent, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
        'X-XML-Generated-At': new Date(blobResult.metadata.generatedAt).toISOString(),
        'X-XML-Data-Version': blobResult.metadata.dataVersion,
        'X-XML-Items': String(blobResult.metadata.totalItems),
      },
    });
  } catch (error) {
    console.error('Error downloading XML from Blob Storage:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error downloading XML', details }, { status: 500 });
  }
}
