import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Part from '../models/Part';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Функція для нормалізації пошукового запиту
const normalizeSearchValue = (value: string) => {
  return value.replace(/[-\s]/g, '').toUpperCase();
};

// Функція для валідації параметрів пагінації
const validatePaginationParams = (limit: number, skip: number) => {
  return {
    limit: Math.min(Math.max(1, limit), 100), // Обмежуємо limit від 1 до 100
    skip: Math.max(0, skip) // skip не може бути від'ємним
  };
};

// Функція для створення регулярного виразу для часткового співпадіння
const createPartialMatchRegex = (value: string) => {
  const escapedValue = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escapedValue.split('').join('[-\\s]*'), 'i');
};

export async function GET(request: Request) {
  console.log('GET /api/parts - Start');
  try {
    const { searchParams } = new URL(request.url);
    
    // Валідуємо параметри пагінації
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');
    
    if (isNaN(limit) || isNaN(skip) || limit < 1 || skip < 0) {
      return new NextResponse(JSON.stringify({ 
        error: 'Невірні параметри пагінації'
      }), {
        status: 400,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }

    // Базовий запит
    let query: any = {};

    // Обробка текстових фільтрів
    const textFilters = ['name', 'brand', 'model', 'body', 'equipment', 'engine', 'year', 'position', 'side', 'condition', 'supply', 'manufacturer', 'color'];
    textFilters.forEach(field => {
      const value = searchParams.get(field);
      if (value) {
        query[field] = new RegExp(value, 'i');
      }
    });

    // Обробка числових фільтрів
    if (searchParams.has('price')) {
      const price = parseFloat(searchParams.get('price') || '0');
      if (!isNaN(price)) {
        query.price = price;
      }
    }

    // Фільтр для manufacturerNumber (OE номер)
    if (searchParams.has('manufacturerNumber')) {
      const value = searchParams.get('manufacturerNumber');
      if (value) {
        const normalizedValue = normalizeSearchValue(value);
        // Створюємо регулярний вираз, який ігнорує всі роздільники
        const searchRegex = new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
        query.manufacturerNumber = searchRegex;
      }
    }

    // Фільтр для crossNumbers
    if (searchParams.has('crossNumbers')) {
      const value = searchParams.get('crossNumbers');
      if (value) {
        const normalizedValue = normalizeSearchValue(value);
        // Створюємо регулярний вираз, який ігнорує всі роздільники
        const searchRegex = new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
        query.crossNumbers = { $in: [searchRegex] };
      }
    }

    // Універсальний пошук по номерах (OE + крос)
    if (searchParams.has('numberSearch')) {
      const value = searchParams.get('numberSearch');
      const exactMatch = searchParams.get('exactMatch') === 'true';

      if (value) {
        const normalizedValue = normalizeSearchValue(value);
        
        if (exactMatch) {
          // Точний пошук тільки по manufacturerNumber
          const searchRegex = new RegExp('^' + normalizedValue.split('').join('[-\\s]*') + '$', 'i');
          query.manufacturerNumber = searchRegex;
        } else {
          // Стандартний пошук по OE та крос-номерах
          const searchRegex = new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
          query.$or = [
            { manufacturerNumber: searchRegex },
            { crossNumbers: { $in: [searchRegex] } }
          ];
        }
      }
    }

    // Фільтр для itemNumber (точне співпадіння)
    if (searchParams.has('itemNumber')) {
      const value = searchParams.get('itemNumber');
      if (value) {
        const normalizedValue = value.replace(/\D/g, '');
        query.itemNumber = normalizedValue;
      }
    }

    // Фільтр для donorNumber
    if (searchParams.has('donorNumber')) {
      const value = searchParams.get('donorNumber');
      if (value) {
        query.donorNumber = new RegExp(value, 'i');
      }
    }

    console.log('Final query:', JSON.stringify(query, null, 2));

    await connectDB();
    
    // Отримуємо загальну кількість документів
    const total = await Part.countDocuments(query);
    console.log('Total documents:', total);
    
    // Отримуємо документи з пагінацією
    const parts = await Part.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    
    console.log(`Found ${parts?.length || 0} parts`);
    
    return new NextResponse(JSON.stringify({ 
      parts,
      total,
      hasMore: skip + parts.length < total
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (error) {
    console.error('Error in GET /api/parts:', error);
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при отриманні запчастин',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
}

export async function POST(request: Request) {
  console.log('POST /api/parts - Start');
  try {
    const body = await request.json();
    console.log('Request body:', JSON.stringify(body));
    
    await connectDB();
    
    // Нормалізація даних перед збереженням
    if (body.crossNumbers) {
      body.normalizedCrossNumbers = body.crossNumbers.map(normalizeSearchValue);
    }
    if (body.manufacturerNumber) {
      body.manufacturerNumber = normalizeSearchValue(body.manufacturerNumber);
    }
    
    const part = await Part.create(body);
    console.log('Part created:', JSON.stringify(part));
    
    return new NextResponse(JSON.stringify(part), {
      status: 201,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  } catch (error) {
    console.error('Error in POST /api/parts:', error);
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при створенні запчастини',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
} 