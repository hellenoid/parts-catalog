import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Part from '../models/Part';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  console.log('GET /api/parts - Start');
  try {
    const { searchParams } = new URL(request.url);
    const query: any = {};
    
    // Додаємо фільтри з параметрів запиту (розширено)
    const stringFields = [
      'name', 'brand', 'model', 'body', 'equipment', 'engine', 'year',
      'itemNumber', 'delivery', 'color', 'manufacturer', 'manufacturerNumber', 'condition', 'note', 'comment', 'marking'
    ];
    stringFields.forEach(field => {
      if (searchParams.has(field)) {
        const value = searchParams.get(field);
        if (value) query[field] = { $regex: value, $options: 'i' };
      }
    });
    // Спеціальна обробка для itemNumber (нормалізація)
    if (searchParams.has('itemNumber')) {
      const value = searchParams.get('itemNumber');
      if (value) {
        const normalized = value.replace(/-/g, '');
        query.itemNumber = { $regex: normalized, $options: 'i' };
      }
    }
    // Пошук по manufacturerNumber (нормалізуємо і шукаємо по підрядку)
    if (searchParams.has('manufacturerNumber')) {
      const value = searchParams.get('manufacturerNumber');
      if (value) {
        const normalized = value.replace(/[^a-zA-Z0-9]/g, '');
        query.manufacturerNumber = { $regex: normalized, $options: 'i' };
      }
    }
    // Пошук по crossNumbers (масив, підтримка часткового збігу)
    if (searchParams.has('crossNumbers')) {
      const value = searchParams.get('crossNumbers');
      if (value) {
        query.crossNumbers = { $elemMatch: { $regex: value, $options: 'i' } };
      }
    }
    // Позиція (об'єкт)
    if (searchParams.has('position')) {
      const value = searchParams.get('position');
      if (value) {
        query['$or'] = [
          { 'position.frontRear': { $regex: value, $options: 'i' } },
          { 'position.leftRight': { $regex: value, $options: 'i' } }
        ];
      }
    }
    // Ціна (точне співпадіння або діапазон)
    if (searchParams.has('price')) {
      const value = searchParams.get('price');
      if (value && !isNaN(Number(value))) query.price = Number(value);
    }
    
    // Додаємо параметри пагінації
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');
    
    // --- УНІВЕРСАЛЬНИЙ ПОШУК ПО manufacturerNumber + crossNumbers ---
    if (searchParams.has('numberSearch')) {
      const value = searchParams.get('numberSearch');
      if (value) {
        const normalized = value.replace(/[^a-zA-Z0-9]/g, '');
        query['$or'] = [
          { manufacturerNumber: { $regex: normalized, $options: 'i' } },
          { crossNumbers: { $elemMatch: { $regex: value, $options: 'i' } } }
        ];
      }
    }
    
    console.log('Connecting to MongoDB...');
    await connectDB();
    console.log('Connected to MongoDB');
    
    console.log('Executing query:', JSON.stringify(query));
    
    // Отримуємо загальну кількість документів
    const total = await Part.countDocuments(query);
    
    // Отримуємо документи з пагінацією
    const parts = await Part.find(query)
      .skip(skip)
      .limit(limit)
      .lean()
      .exec();
    
    if (!parts) {
      console.log('Query returned null');
      return NextResponse.json({ parts: [], total: 0 });
    }
    
    console.log(`Found ${parts.length} parts (${skip}-${skip + parts.length} of ${total})`);
    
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
