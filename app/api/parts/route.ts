import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Part from '../models/Part';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  console.log('GET /api/parts - Start');
  try {
    const { searchParams } = new URL(request.url);
    
    // Додаємо параметри пагінації
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');

    // Базовий запит
    let query: any = {};

    // Функція для нормалізації пошукового запиту
    const normalizeSearchValue = (value: string) => {
      return value.replace(/-/g, '').toUpperCase();
    };

    // Функція для створення регулярного виразу
    const createSearchRegex = (value: string) => {
      // Нормалізуємо значення (видаляємо дефіси і переводимо в верхній регістр)
      const normalized = normalizeSearchValue(value);
      
      // Створюємо два варіанти патерну:
      // 1. Для пошуку без дефісів
      const withoutDashes = normalized;
      // 2. Для пошуку з дефісами
      const withDashes = normalized.split('').join('-?');
      
      // Об'єднуємо обидва варіанти через |
      const pattern = `${withoutDashes}|${withDashes}`;
      console.log('Search pattern:', pattern);
      
      return new RegExp(pattern, 'i');
    };

    // Універсальний пошук OE номерів (мобільна версія)
    if (searchParams.has('numberSearch')) {
      const value = searchParams.get('numberSearch');
      if (value) {
        const searchRegex = createSearchRegex(value);
        console.log('numberSearch regex:', searchRegex);
        
        query = {
          $or: [
            // Пошук по manufacturerNumber
            { 
              manufacturerNumber: {
                $regex: searchRegex
              }
            },
            // Пошук по crossNumbers як масиву
            { 
              crossNumbers: {
                $elemMatch: {
                  $regex: searchRegex
                }
              }
            }
          ]
        };
      }
    }

    // Фільтр для manufacturerNumber (десктопна версія)
    if (searchParams.has('manufacturerNumber')) {
      const value = searchParams.get('manufacturerNumber');
      if (value) {
        const searchRegex = createSearchRegex(value);
        console.log('manufacturerNumber search regex:', searchRegex);
        query.manufacturerNumber = {
          $regex: searchRegex
        };
      }
    }

    // Фільтр для crossNumbers (десктопна версія)
    if (searchParams.has('crossNumbers')) {
      const value = searchParams.get('crossNumbers');
      if (value) {
        const searchRegex = createSearchRegex(value);
        console.log('crossNumbers search regex:', searchRegex);
        query.crossNumbers = {
          $elemMatch: {
            $regex: searchRegex
          }
        };
      }
    }

    console.log('Final query:', JSON.stringify(query, null, 2));

    await connectDB();
    
    // Отримуємо загальну кількість документів через агрегацію
    const countPipeline = [
      { $match: query },
      { $count: 'total' }
    ];
    const countResult = await Part.aggregate(countPipeline);
    const total = countResult[0]?.total || 0;
    console.log('Total documents:', total);
    
    // Отримуємо документи через агрегацію з пагінацією
    const pipeline = [
      { $match: query },
      { $skip: skip },
      { $limit: limit }
    ];
    
    const parts = await Part.aggregate(pipeline);
    console.log(`Found ${parts?.length || 0} parts`);
    
    if (!parts) {
      return NextResponse.json({ parts: [], total: 0 });
    }
    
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
    return new NextResponse(JSON.stringify({ error: 'Помилка при отриманні запчастин' }), {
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
    
    console.log('Connecting to MongoDB...');
    await connectDB();
    console.log('Connected to MongoDB');
    
    console.log('Creating new part...');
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
    return new NextResponse(JSON.stringify({ error: 'Помилка при створенні запчастини' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
} 