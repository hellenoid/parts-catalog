import { NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';
import Part from '../../models/Part';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const field = searchParams.get('field');
    const searchValue = searchParams.get('search');

    if (!field) {
      return new NextResponse(JSON.stringify({ 
        error: 'Поле не вказано'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    await connectDB();

    // Базовий запит
    let query: any = {};

    // Додаємо всі активні фільтри, крім того, для якого отримуємо унікальні значення
    for (const [key, value] of searchParams.entries()) {
      if (key !== 'field' && key !== 'search' && value) {
        // Якщо значення в лапках, шукаємо точний збіг
        if (value.startsWith('"') && value.endsWith('"')) {
          query[key] = value.slice(1, -1);
        } else {
          query[key] = new RegExp(value, 'i');
        }
      }
    }

    // Отримуємо унікальні значення
    const values = await Part.distinct(field, query);

    // Фільтруємо та сортуємо значення
    let sortedValues = values
      .filter(Boolean) // Видаляємо пусті значення
      .filter((value: string) => {
        // Якщо є пошуковий запит, фільтруємо за ним
        if (searchValue) {
          const searchLower = searchValue.toLowerCase();
          const valueLower = value.toLowerCase();
          
          // Точний пошук для коротких значень (наприклад, Q5)
          if (searchLower.length <= 3) {
            return valueLower === searchLower;
          }
          
          // Для довших значень використовуємо часткове співпадіння
          return valueLower.includes(searchLower);
        }
        return true;
      })
      .sort((a: string, b: string) => {
        // Спочатку сортуємо за точним збігом, якщо є пошуковий запит
        if (searchValue) {
          const searchLower = searchValue.toLowerCase();
          const aLower = a.toLowerCase();
          const bLower = b.toLowerCase();
          
          const aExact = aLower === searchLower;
          const bExact = bLower === searchLower;
          
          if (aExact && !bExact) return -1;
          if (!aExact && bExact) return 1;
          
          // Якщо обидва не точні збіги, сортуємо за довжиною
          if (aLower.includes(searchLower) && bLower.includes(searchLower)) {
            return a.length - b.length;
          }
        }
        
        // Потім за алфавітом
        return a.localeCompare(b, 'uk');
      });

    return new NextResponse(JSON.stringify({ 
      values: sortedValues
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (error) {
    console.error('Error in GET /api/parts/unique-values:', error);
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при отриманні унікальних значень',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
} 