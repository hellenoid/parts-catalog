import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import PartNameDirectory from '../models/PartNameDirectory';

export async function GET(request: NextRequest) {
  try {
    console.log('Part names API: Starting request');
    await connect();
    console.log('Part names API: Connected to database');
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '1000'); // Великий розмір сторінки
    const search = searchParams.get('search') || '';
    const category = searchParams.get('category') || '';
    const group = searchParams.get('group') || '';
    
    console.log('Part names API: Search params:', { page, limit, search, category, group });
    
    // Побудова фільтрів
    const filters: any = {};
    
    if (search) {
      filters.$or = [
        { nameUA: { $regex: search, $options: 'i' } },
        { nameRU: { $regex: search, $options: 'i' } },
        { alternativeNameUA: { $regex: search, $options: 'i' } },
        { alternativeNameRU: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (category) {
      filters.category = category;
    }
    
    if (group) {
      filters.group = group;
    }
    
    console.log('Part names API: Filters:', filters);
    
    // Завантажуємо дані з пагінацією, але тільки необхідні поля для оптимізації
    const names = await PartNameDirectory.find(filters, {
      nameUA: 1,
      alternativeNameUA: 1,
      nameRU: 1,
      alternativeNameRU: 1,
      category: 1,
      group: 1,
      mountingSide: 1,
      createdAt: 1,
      updatedAt: 1
    })
      .sort({ nameUA: 1 })
      .skip((page - 1) * limit)
      .limit(limit);
    
    console.log('Part names API: Found names:', names.length);
    
    const totalCount = await PartNameDirectory.countDocuments(filters);
    
    console.log('Part names API: Total count:', totalCount);
    
    return NextResponse.json({
      names,
      totalCount,
      hasMore: page * limit < totalCount,
      currentPage: page,
      totalPages: Math.ceil(totalCount / limit)
    }, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      }
    });
    
  } catch (error) {
    console.error('Part names API: Error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch part names', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    
    // Валідація обов'язкових полів
    if (!body.nameUA || !body.category || !body.group) {
      return NextResponse.json(
        { error: 'Missing required fields: nameUA, category, group' },
        { status: 400 }
      );
    }
    
    const partName = new PartNameDirectory(body);
    await partName.save();
    
    return NextResponse.json(partName, { status: 201 });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create part name' },
      { status: 500 }
    );
  }
}
