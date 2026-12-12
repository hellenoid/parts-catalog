import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import Category from '../models/Category';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '1000');
    const skip = (page - 1) * limit;
    
    // Побудова фільтрів
    const filters: any = {};
    
    if (search) {
      filters.$or = [
        { nameUA: { $regex: search, $options: 'i' } },
        { nameRU: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Отримуємо загальну кількість записів
    const totalCount = await Category.countDocuments(filters);
    
    // Отримуємо дані з пагінацією
    const categories = await Category.find(filters)
      .collation({ locale: 'uk', strength: 2 })
      .sort({ nameUA: 1, _id: 1 })
      .skip(skip)
      .limit(limit);
    
    return NextResponse.json({
      categories,
      totalCount,
      page,
      limit,
      hasMore: page * limit < totalCount
    });
    
  } catch (error) {
    return NextResponse.json(
        { error: 'Failed to fetch groups' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    
    // Валідація обов'язкових полів
    const missingFields = [];
    if (!body.nameUA) missingFields.push('Назва UA');
    if (!body.nameRU) missingFields.push('Назва RU');
    
    if (missingFields.length > 0) {
      return NextResponse.json(
        { error: `Заповніть обов'язкові поля: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }
    
    // Перевірка чи група вже існує
    const existingCategory = await Category.findOne({
      nameUA: body.nameUA,
      nameRU: body.nameRU
    });
    
    if (existingCategory) {
      return NextResponse.json(
        { 
          error: `Група з назвами "${body.nameUA}" / "${body.nameRU}" вже існує`,
          existingCategory: {
            nameUA: existingCategory.nameUA,
            nameRU: existingCategory.nameRU
          }
        },
        { status: 400 }
      );
    }
    
    // Автоматичне призначення порядкового номера
    if (!body.sequenceNumber || body.sequenceNumber === 0) {
      const maxOrder = await Category.findOne({ sequenceNumber: { $gt: 0 } }).sort({ sequenceNumber: -1 });
      body.sequenceNumber = maxOrder ? maxOrder.sequenceNumber + 1 : 1;
    }
    
    const category = new Category(body);
    await category.save();
    
    return NextResponse.json(category, { status: 201 });
    
  } catch (error: any) {
    
    // Обробка помилок валідації MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json(
        { error: 'Група з такими назвами вже існує' },
        { status: 400 }
      );
    }
    
    // Обробка помилок валідації Mongoose
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map((err: any) => err.message);
      return NextResponse.json(
        { error: `Помилка валідації: ${validationErrors.join(', ')}` },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: error.message || 'Failed to create group' },
      { status: 500 }
    );
  }
}
