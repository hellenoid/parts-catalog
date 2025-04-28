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
    
    // Додаємо фільтри з параметрів запиту
    if (searchParams.has('brand')) query.brand = searchParams.get('brand');
    if (searchParams.has('model')) query.model = searchParams.get('model');
    if (searchParams.has('year')) query.year = searchParams.get('year');
    
    // Додаємо параметри пагінації
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');
    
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