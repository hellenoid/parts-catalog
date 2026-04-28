import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '../lib/auth';
import connect from '../lib/mongodb';
import PartReference from '../models/PartReference';

// Функція для нормалізації номера запчастини
function normalizePartNumber(input: string): string {
  // Прибираємо всі символи крім букв та цифр (як на фронтенді)
  const cleaned = input.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return cleaned;
}

// Функція для пошуку в реальній OE базі
async function searchOEParts(query: string, limit: number = 10) {
  if (query.length < 2) return [];
  
  try {
    await connect();
    
    const normalizedQuery = normalizePartNumber(query);
    
    // Отримуємо всі записи та фільтруємо їх в JavaScript
    const allParts = await PartReference.find({}).limit(1000).lean();
    
    // Фільтруємо результати за нормалізованими номерами
    const filteredResults = allParts.filter(part => {
      const normalizedPartNumber = normalizePartNumber(part.partNumber);
      const normalizedCatalogNumber = normalizePartNumber(part.catalogNumber || '');
      
      return (
        normalizedPartNumber.startsWith(normalizedQuery) ||
        normalizedCatalogNumber.startsWith(normalizedQuery) ||
        (part.nameUA && part.nameUA.toLowerCase().includes(normalizedQuery.toLowerCase())) ||
        (part.nameRU && part.nameRU.toLowerCase().includes(normalizedQuery.toLowerCase())) ||
        (part.crossNumbers && part.crossNumbers.some((cross: string) => 
          normalizePartNumber(cross).startsWith(normalizedQuery)
        ))
      );
    });
    
    // Перетворюємо результати в формат OEPartData
    const formattedResults = filteredResults.map(part => ({
      partNumber: part.partNumber,
      name: part.nameUA || part.nameRU || '',
      catalogNumber: part.catalogNumber || '',
      crossNumbers: part.crossNumbers || [],
      mountingSide: part.mountingSide || '',
      engineCode: part.engineCode || '',
      gearboxCode: part.transmissionCode || '',
      category: part.subgroup || part.category || '',
      subgroup: part.group || ''
    }));
    
    // Сортуємо результати за пріоритетом
    formattedResults.sort((a, b) => {
      const aPartNumber = normalizePartNumber(a.partNumber);
      const bPartNumber = normalizePartNumber(b.partNumber);
      const aCatalogNumber = normalizePartNumber(a.catalogNumber);
      const bCatalogNumber = normalizePartNumber(b.catalogNumber);
      
      // Пріоритет 1: початок номера запчастини
      const aStartsWithPart = aPartNumber.startsWith(normalizedQuery);
      const bStartsWithPart = bPartNumber.startsWith(normalizedQuery);
      
      if (aStartsWithPart && !bStartsWithPart) return -1;
      if (!aStartsWithPart && bStartsWithPart) return 1;
      
      // Пріоритет 2: початок каталожного номера
      const aStartsWithCatalog = aCatalogNumber.startsWith(normalizedQuery);
      const bStartsWithCatalog = bCatalogNumber.startsWith(normalizedQuery);
      
      if (aStartsWithCatalog && !bStartsWithCatalog) return -1;
      if (!aStartsWithCatalog && bStartsWithCatalog) return 1;
      
      // Пріоритет 3: алфавітне сортування
      return aPartNumber.localeCompare(bPartNumber);
    });
    
    // Обмежуємо кількість результатів
    const limitedResults = formattedResults.slice(0, limit);
    
    return limitedResults;
    
  } catch (error) {
    return [];
  }
}

// Функція для пошуку конкретної запчастини за номером
async function findOEPartByNumber(partNumber: string) {
  try {
    await connect();
    
    const normalizedNumber = normalizePartNumber(partNumber);
    
    // Отримуємо всі записи та шукаємо в JavaScript
    const allParts = await PartReference.find({}).lean();
    
    // Шукаємо точний збіг за нормалізованим номером
    let part = allParts.find(p => 
      normalizePartNumber(p.partNumber) === normalizedNumber
    );
    
    // Якщо не знайшли, шукаємо частковий збіг
    if (!part) {
      part = allParts.find(p => 
        normalizePartNumber(p.partNumber).startsWith(normalizedNumber)
      );
    }
    
    if (!part) {
      return null;
    }
    
    return {
      partNumber: part.partNumber,
      name: part.nameUA || part.nameRU || '',
      catalogNumber: part.catalogNumber || '',
      crossNumbers: part.crossNumbers || [],
      mountingSide: part.mountingSide || '',
      engineCode: part.engineCode || '',
      gearboxCode: part.transmissionCode || '',
      category: part.subgroup || part.category || '',
      subgroup: part.group || ''
    };
    
  } catch (error) {
    return null;
  }
}

export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Токен не знайдено' }, { status: 401 });
    }

    const user = await verifyToken(token);
    if (!user) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }

    // Перевіряємо дозволи
    if (!(user.permissions as any)?.incoming) {
      return NextResponse.json({ error: 'Недостатньо прав' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q');
    const limit = parseInt(searchParams.get('limit') || '10');

    if (!query) {
      return NextResponse.json({ error: 'Параметр пошуку обов\'язковий' }, { status: 400 });
    }

    const results = await searchOEParts(query, limit);
    
    return NextResponse.json({
      success: true,
      data: results,
      query: query,
      normalizedQuery: normalizePartNumber(query)
    });

  } catch (error) {
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}

// POST метод для отримання конкретної запчастини за номером
export async function POST(request: NextRequest) {
  try {
    const token = (await cookies()).get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Токен не знайдено' }, { status: 401 });
    }

    const user = await verifyToken(token);
    if (!user) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }

    // Перевіряємо дозволи
    if (!(user.permissions as any)?.incoming) {
      return NextResponse.json({ error: 'Недостатньо прав' }, { status: 403 });
    }

    const body = await request.json();
    const { partNumber } = body;

    if (!partNumber) {
      return NextResponse.json({ error: 'Номер запчастини обов\'язковий' }, { status: 400 });
    }

    // Нормалізуємо номер
    const normalizedNumber = normalizePartNumber(partNumber);
    
    // Знаходимо запчастину в реальній базі
    const part = await findOEPartByNumber(partNumber);
    
    if (!part) {
      return NextResponse.json({ 
        error: 'Запчастина не знайдена в OE базі',
        normalizedNumber 
      }, { status: 404 });
    }

    
    return NextResponse.json({
      success: true,
      data: part,
      originalNumber: partNumber,
      normalizedNumber: normalizedNumber
    });

  } catch (error) {
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}
