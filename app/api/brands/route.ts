import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import CarBrand from '../models/CarBrand';

export async function GET() {
  try {
    await connectDB();
    const brands = await CarBrand.find({}).sort({ name: 1 });
    return NextResponse.json(brands);
  } catch (error) {
    return NextResponse.json({ error: 'Помилка при отриманні марок авто' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    await connectDB();
    
    const brand = await CarBrand.create(body);
    return NextResponse.json(brand, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Помилка при створенні марки авто' }, { status: 500 });
  }
} 