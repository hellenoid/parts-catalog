import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import Group from '../models/Group';
import { getRequestAuthor } from '../lib/report-author';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam) : null; // null означає без ліміту
    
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
    const totalCount = await Group.countDocuments(filters);

    // Отримуємо дані з пагінацією тільки якщо вказано limit
    let query = Group.find(filters)
      .collation({ locale: 'uk', strength: 2 })
      .sort({ nameUA: 1, _id: 1 });

    if (limit !== null) {
      query = query.skip((page - 1) * limit).limit(limit);
    }

    const groups = await query;

    return NextResponse.json({
      groups,
      totalCount,
      page,
      limit,
      hasMore: limit !== null ? page * limit < totalCount : false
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
    
    // Перевірка чи назва групи вже існує (назви мають бути унікальними глобально)
    const existingGroup = await Group.findOne({
      $or: [
        { nameUA: body.nameUA },
        { nameRU: body.nameRU }
      ]
    });
    
    if (existingGroup) {
      return NextResponse.json(
        { 
          error: `Група з назвою "${existingGroup.nameUA}" / "${existingGroup.nameRU}" вже існує`,
          existingGroup: {
            nameUA: existingGroup.nameUA,
            nameRU: existingGroup.nameRU
          }
        },
        { status: 400 }
      );
    }
    
    // Автоматичне призначення порядкового номера
    if (!body.sequenceNumber || body.sequenceNumber === 0) {
      const maxOrder = await Group.findOne({ sequenceNumber: { $gt: 0 } }).sort({ sequenceNumber: -1 });
      body.sequenceNumber = maxOrder ? maxOrder.sequenceNumber + 1 : 1;
    }
    
    const group = new Group({ ...body, ...(await getRequestAuthor(request)) });
    await group.save();
    
    return NextResponse.json(group, { status: 201 });
    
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
