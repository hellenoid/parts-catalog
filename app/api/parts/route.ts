import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Part from '../models/Part';

export async function GET(request: Request) {
  console.log('GET /api/parts - Start');
  try {
    const { searchParams } = new URL(request.url);
    const query: any = {};
    
    // Додаємо фільтри з параметрів запиту
    if (searchParams.has('brand')) query['brand.name'] = searchParams.get('brand');
    if (searchParams.has('model')) query.model = searchParams.get('model');
    if (searchParams.has('year')) query.year = parseInt(searchParams.get('year')!);
    
    console.log('Connecting to MongoDB...');
    await connectDB();
    console.log('Connected to MongoDB');
    
    console.log('Executing query:', query);
    const parts = await Part.find(query).sort({ createdAt: -1 });
    
    if (!parts || parts.length === 0) {
      console.log('No parts found');
      return NextResponse.json([]);
    }
    
    console.log(`Found ${parts.length} parts`);
    return NextResponse.json(parts);
  } catch (error) {
    console.error('Error in GET /api/parts:', error);
    return NextResponse.json({ error: 'Помилка при отриманні запчастин' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  console.log('POST /api/parts - Start');
  try {
    const body = await request.json();
    console.log('Request body:', body);
    
    console.log('Connecting to MongoDB...');
    await connectDB();
    console.log('Connected to MongoDB');
    
    console.log('Creating new part...');
    const part = await Part.create(body);
    console.log('Part created:', part);
    
    return NextResponse.json(part, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/parts:', error);
    return NextResponse.json({ error: 'Помилка при створенні запчастини' }, { status: 500 });
  }
} 