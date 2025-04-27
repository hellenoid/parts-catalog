import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Part from '../models/Part';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query: any = {};
    
    // Додаємо фільтри з параметрів запиту
    if (searchParams.has('brand')) query.brand = searchParams.get('brand');
    if (searchParams.has('model')) query.model = searchParams.get('model');
    if (searchParams.has('year')) query.year = parseInt(searchParams.get('year')!);
    
    await connectDB();
    const parts = await Part.find(query)
      .populate('brand', 'name')
      .sort({ createdAt: -1 });
      
    return NextResponse.json(parts);
  } catch (error) {
    return NextResponse.json({ error: 'Помилка при отриманні запчастин' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    await connectDB();
    
    const part = await Part.create(body);
    return NextResponse.json(part, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Помилка при створенні запчастини' }, { status: 500 });
  }
} 