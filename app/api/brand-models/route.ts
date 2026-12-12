import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import BrandModel from '../models/BrandModel';
import { getRequestAuthor } from '../lib/report-author';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '0');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam) : null; // null означає без ліміту
    const search = searchParams.get('search') || '';
    const type = searchParams.get('type') || '';
    const parentId = searchParams.get('parentId') || '';
    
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
    
    if (type) {
      filters.type = type;
    }
    
    if (parentId) {
      filters.parentId = parentId;
    }
    
    // Отримуємо дані з пагінацією тільки якщо вказано limit
    let query = BrandModel.find(filters)
      .collation({ locale: 'uk', strength: 2 })
      .sort({ name: 1, _id: 1 });

    if (limit !== null) {
      query = query.skip(page * limit).limit(limit);
    }

    const brandModels = await query;

    const totalCount = await BrandModel.countDocuments(filters);

    return NextResponse.json({
      brandModels,
      totalCount,
      hasMore: limit !== null ? (page + 1) * limit < totalCount : false
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch brand models' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    
    // Валідація обов'язкових полів
    if (!body.name || !body.type) {
      return NextResponse.json(
        { error: 'Missing required fields: name, type' },
        { status: 400 }
      );
    }
    
    // Перевіряємо унікальність назви
    const existingBrandModel = await BrandModel.findOne({
      name: body.name,
      type: body.type,
      parentId: body.parentId || null
    });
    
    if (existingBrandModel) {
      return NextResponse.json(
        { error: `Brand/Model with name "${body.name}" already exists` },
        { status: 400 }
      );
    }
    
    
    // Автоматичне призначення порядкового номера
    if (!body.sequenceNumber || body.sequenceNumber === 0) {
      const maxOrder = await BrandModel.findOne(
        { type: body.type, parentId: body.parentId || null, sequenceNumber: { $gt: 0 } },
        {},
        { sort: { sequenceNumber: -1 } }
      );
      body.sequenceNumber = maxOrder ? maxOrder.sequenceNumber + 1 : 1;
    }
    
    const brandModel = new BrandModel({ ...body, ...(await getRequestAuthor(request)) });
    await brandModel.save();
    
    return NextResponse.json(brandModel, { status: 201 });
    
  } catch (error) {
    
    if (error instanceof Error && error.message.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Brand/Model with this name already exists' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'Failed to create brand model' },
      { status: 500 }
    );
  }
}
