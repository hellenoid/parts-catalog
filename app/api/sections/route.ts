import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Section from '../models/Section';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const category = searchParams.get('category');

    await connectDB();

    let query: any = { isActive: true };
    
    if (type) {
      query.type = type;
    }
    
    if (category) {
      query.category = category;
    }

    const sections = await Section.find(query).sort({ order: 1, name: 1 });

    return NextResponse.json({ sections });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при отриманні розділів' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, displayName, description, type, category, order } = body;

    if (!name || !displayName || !type) {
      return NextResponse.json(
        { error: 'Назва, відображувана назва та тип є обов\'язковими полями' },
        { status: 400 }
      );
    }

    await connectDB();

    const newSection = new Section({
      name,
      displayName,
      description,
      type,
      category,
      order: order || 0
    });

    const savedSection = await newSection.save();

    return NextResponse.json(savedSection, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при створенні розділу' },
      { status: 500 }
    );
  }
}
