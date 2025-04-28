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
    
    console.log('Connecting to MongoDB...');
    await connectDB();
    console.log('Connected to MongoDB');
    
    console.log('Executing query:', JSON.stringify(query));
    
    // Отримуємо всі документи без обмежень
    const parts = await Part.find(query)
      .lean()
      .exec();
    
    if (!parts) {
      console.log('Query returned null');
      return NextResponse.json({ parts: [] });
    }
    
    console.log(`Found ${parts.length} parts`);
    
    // Додаємо додаткове логування для перевірки кількості записів
    if (parts.length > 0) {
      console.log('First part:', JSON.stringify(parts[0]));
      console.log('Last part:', JSON.stringify(parts[parts.length - 1]));
    }
    
    return new NextResponse(JSON.stringify({ parts }), {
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