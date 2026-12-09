import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Subgroup from '../models/Subgroup';
import { getRequestAuthor } from '../lib/report-author';

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const category = searchParams.get('category') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam) : null; // null означає без ліміту
    
    // Побудова фільтрів
    const filters: any = {};
    
    if (search) {
      // Кожне слово запиту має знайтись в одному з полів (порядок слів не важливий)
      const tokens = search.trim().split(/\s+/).filter(Boolean);
      const searchFields = ['nameUA', 'nameRU', 'description'];
      filters.$and = tokens.map(token => {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return {
          $or: searchFields.map(field => ({
            [field]: { $regex: escaped, $options: 'i' }
          }))
        };
      });
    }
    
    if (category) {
      filters.category = category;
    }
    
    // Отримуємо загальну кількість записів
    const totalCount = await Subgroup.countDocuments(filters);

    // Отримуємо дані з пагінацією тільки якщо вказано limit
    let query = Subgroup.find(filters)
      .sort({ sequenceNumber: 1, nameUA: 1 });

    if (limit !== null) {
      query = query.skip((page - 1) * limit).limit(limit);
    }

    const subgroups = await query;

    return NextResponse.json({
      subgroups,
      totalCount,
      page,
      limit,
      hasMore: limit !== null ? page * limit < totalCount : false
    });
    
  } catch (error) {
    console.error('Error fetching subgroups:', error);
    return NextResponse.json(
      { error: 'Failed to fetch subgroups' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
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
    
    // Перевірка чи підгрупа вже існує в тій же групі
    const existingSubgroup = await Subgroup.findOne({
      $or: [
        { nameUA: body.nameUA, category: body.category },
        { nameRU: body.nameRU, category: body.category }
      ]
    });
    
    if (existingSubgroup) {
      return NextResponse.json(
        { 
          error: `Підгрупа з назвою "${body.nameUA}" / "${body.nameRU}" вже існує в групі "${body.category}"`,
          existingSubgroup: {
            nameUA: existingSubgroup.nameUA,
            nameRU: existingSubgroup.nameRU,
            category: existingSubgroup.category
          }
        },
        { status: 400 }
      );
    }
    
    const subgroup = new Subgroup({ ...body, ...(await getRequestAuthor(request)) });
    await subgroup.save();
    
    return NextResponse.json(subgroup, { status: 201 });
    
  } catch (error: any) {
    
    // Обробка помилок валідації MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      let errorMessage = 'Підгрупа з такими назвами вже існує в цій групі.';
      
      // Визначаємо, яке поле викликало конфлікт
      if (error.keyPattern && error.keyPattern.nameUA && error.keyPattern.category) {
        errorMessage = `Підгрупа з назвою UA "${error.keyValue.nameUA}" вже існує в групі "${error.keyValue.category}".`;
      } else if (error.keyPattern && error.keyPattern.nameRU && error.keyPattern.category) {
        errorMessage = `Підгрупа з назвою RU "${error.keyValue.nameRU}" вже існує в групі "${error.keyValue.category}".`;
      }
      
      return NextResponse.json(
        { error: errorMessage },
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
      { error: error.message || 'Failed to create subgroup' },
      { status: 500 }
    );
  }
}
