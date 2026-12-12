import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import Year from '../models/Year';
import { getRequestAuthor } from '../lib/report-author';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '0');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam) : null; // null означає без ліміту
    const search = searchParams.get('search') || '';
    
    // Побудова фільтрів
    const filters: any = {
      isActive: true // Показуємо тільки активні записи
    };
    
    if (search) {
      filters.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Отримуємо дані з пагінацією тільки якщо вказано limit
    let query = Year.find(filters)
      .collation({ locale: 'uk', strength: 2 })
      .sort({ name: 1, _id: 1 });

    if (limit !== null) {
      query = query.skip(page * limit).limit(limit);
    }

    const years = await query;

    const totalCount = await Year.countDocuments(filters);

    return NextResponse.json({
      years,
      totalCount,
      hasMore: limit !== null ? (page + 1) * limit < totalCount : false
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch years' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    
    // Перевіряємо, чи це масове додавання (масив) або одиночний запис
    if (Array.isArray(body)) {
      return await handleBulkCreation(body, await getRequestAuthor(request));
    }
    
    // Валідація обов'язкових полів для одиночного запису
    if (!body.name) {
      return NextResponse.json(
        { error: 'Missing required field: name' },
        { status: 400 }
      );
    }
    
    // Валідація формату року (тільки 4 цифри)
    const yearPattern = /^\d{4}$/;
    if (!yearPattern.test(body.name.trim())) {
      return NextResponse.json(
        { error: `Invalid year format: "${body.name}". Year must be exactly 4 digits.` },
        { status: 400 }
      );
    }
    
    // Перевіряємо унікальність назви
    const existingYear = await Year.findOne({
      name: body.name
    });
    
    if (existingYear) {
      return NextResponse.json(
        { error: `Year with name "${body.name}" already exists` },
        { status: 400 }
      );
    }
    
    
    // Завжди автоматично призначаємо порядковий номер
    const maxOrder = await Year.findOne(
      { sequenceNumber: { $gt: 0 } },
      {},
      { sort: { sequenceNumber: -1 } }
    );
    body.sequenceNumber = maxOrder ? maxOrder.sequenceNumber + 1 : 1;
    
    const year = new Year({ ...body, ...(await getRequestAuthor(request)) });
    await year.save();
    
    return NextResponse.json(year, { status: 201 });
    
  } catch (error) {
    
    if (error instanceof Error && error.message.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Year with this name already exists' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'Failed to create year' },
      { status: 500 }
    );
  }
}

// Функція для обробки масового створення років
async function handleBulkCreation(yearsData: any[], author: { createdBy?: string; createdByName?: string }) {
  try {
    
    // Валідація всіх записів
    for (const yearData of yearsData) {
      if (!yearData.name) {
        return NextResponse.json(
          { error: 'Missing required field: name in one of the records' },
          { status: 400 }
        );
      }
      
      // Валідація формату року (тільки 4 цифри)
      const yearPattern = /^\d{4}$/;
      if (!yearPattern.test(yearData.name.trim())) {
        return NextResponse.json(
          { error: `Invalid year format: "${yearData.name}". Year must be exactly 4 digits.` },
          { status: 400 }
        );
      }
    }
    
    // Отримуємо існуючі роки для перевірки дублікатів
    const existingYears = await Year.find({}, { name: 1 });
    const existingNames = new Set(existingYears.map(year => year.name));
    
    // Фільтруємо унікальні записи
    const uniqueYears = yearsData.filter(yearData => !existingNames.has(yearData.name));
    const duplicateYears = yearsData.filter(yearData => existingNames.has(yearData.name));
    
    if (uniqueYears.length === 0) {
      return NextResponse.json(
        { error: 'All years already exist' },
        { status: 400 }
      );
    }
    
    // Отримуємо максимальний порядковий номер
    const maxOrder = await Year.findOne(
      { sequenceNumber: { $gt: 0 } },
      {},
      { sort: { sequenceNumber: -1 } }
    );
    let currentOrder = maxOrder ? maxOrder.sequenceNumber : 0;
    
    // Додаємо порядкові номери до унікальних записів
    const yearsToCreate = uniqueYears.map((yearData, index) => ({
      ...yearData,
      sequenceNumber: currentOrder + index + 1,
      isActive: yearData.isActive !== undefined ? yearData.isActive : true,
      createdBy: author.createdBy,
      createdByName: author.createdByName
    }));
    
    
    // Створюємо всі роки
    const createdYears = await Year.insertMany(yearsToCreate);
    
    
    return NextResponse.json({
      message: `Successfully created ${createdYears.length} years`,
      created: createdYears.length,
      skipped: duplicateYears.length,
      skippedYears: duplicateYears.map(y => y.name),
      years: createdYears
    }, { status: 201 });
    
  } catch (error) {
    
    if (error instanceof Error && error.message.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Some years already exist' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'Failed to create years' },
      { status: 500 }
    );
  }
}
