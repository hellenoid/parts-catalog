import { NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ru = searchParams.get('ru');
    const all = searchParams.get('all');

    const db = await connectToDatabase();
    const translations = db.collection('translations');

    // Якщо запитують всі переклади
    if (all === 'true') {
      const allTranslations = await translations.find({}).toArray();
      const translationsMap: Record<string, string> = {}; // ru -> ua
      allTranslations.forEach((t: any) => {
        if (t.ru && t.ua) {
          translationsMap[t.ru.toLowerCase().trim()] = t.ua.trim();
        }
      });
      return new NextResponse(JSON.stringify(translationsMap), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Якщо запитують список для адмінки з пагінацією та пошуком
    const list = searchParams.get('list');
    if (list === 'true') {
      const page = Math.max(parseInt(searchParams.get('page') || '0', 10) || 0, 0);
      const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '50', 10) || 50, 1), 500);
      const search = (searchParams.get('search') || '').trim();

      const filter: any = {};
      if (search) {
        filter.$or = [
          { ru: { $regex: search, $options: 'i' } },
          { ua: { $regex: search, $options: 'i' } }
        ];
      }

      const [items, totalCount] = await Promise.all([
        translations.find(filter).sort({ ru: 1 }).skip(page * limit).limit(limit).toArray(),
        translations.countDocuments(filter)
      ]);

      const result = items.map((t: any) => ({
        _id: t._id?.toString(),
        ru: t.ru ?? '',
        ua: t.ua ?? ''
      }));

      return NextResponse.json({
        translations: result,
        totalCount,
        hasMore: (page + 1) * limit < totalCount
      });
    }

    // Якщо не вказано ru, повертаємо помилку
    if (!ru) {
      return new NextResponse(JSON.stringify({ error: 'Потрібен параметр ru або all=true' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Пошук нечутливий до регістру та пробілів
    // Видаляємо зайві пробіли та порівнюємо у нижньому регістрі
    const ruNormalized = ru.trim().replace(/\s+/g, ' ').toLowerCase();
    const found = await translations.findOne({
      $expr: {
        $eq: [
          { $toLower: { $trim: { input: "$ru" } } },
          ruNormalized
        ]
      }
    });
    return new NextResponse(JSON.stringify({ ua: found ? found.ua : null }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    return new NextResponse(JSON.stringify({ error: 'Помилка при пошуку перекладу', details: error instanceof Error ? error.message : 'Невідома помилка' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const ru = typeof body.ru === 'string' ? body.ru.trim() : '';
    const ua = typeof body.ua === 'string' ? body.ua.trim() : '';

    if (!ru || !ua) {
      return NextResponse.json({ error: 'Поля ru та ua обов\'язкові' }, { status: 400 });
    }

    const db = await connectToDatabase();
    const translations = db.collection('translations');

    const existing = await translations.findOne({ ru });
    if (existing) {
      return NextResponse.json({ error: 'Переклад для цього російського тексту вже існує' }, { status: 400 });
    }

    const result = await translations.insertOne({ ru, ua, createdAt: new Date(), updatedAt: new Date() });
    return NextResponse.json({ _id: result.insertedId.toString(), ru, ua }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Помилка створення перекладу' }, { status: 500 });
  }
}
