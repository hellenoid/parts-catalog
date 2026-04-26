import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import { MongoClient } from 'mongodb';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ru = searchParams.get('ru');
    const all = searchParams.get('all');
    
    await connectDB();
    const client = (global as any).mongoClient as MongoClient;
    const translations = client.db('parts-catalog').collection('translations');
    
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
