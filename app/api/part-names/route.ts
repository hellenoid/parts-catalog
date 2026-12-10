import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import PartNameDirectory from '../models/PartNameDirectory';
import { verifyToken } from '../lib/auth';

export async function GET(request: NextRequest) {
  try {
    console.log('Part names API: Starting request');
    await connect();
    console.log('Part names API: Connected to database');
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam) : null; // null означає без ліміту
    const search = searchParams.get('search') || '';
    const category = searchParams.get('category') || '';
    const group = searchParams.get('group') || '';
    const component = searchParams.get('component') || '';

    console.log('Part names API: Search params:', { page, limit, search, category, group });
    
    // Побудова фільтрів
    const filters: any = {};
    
    if (search) {
      // Кожне слово запиту має знайтись в одному з полів (порядок слів не важливий)
      const tokens = search.trim().split(/\s+/).filter(Boolean);
      const searchFields = ['nameUA', 'nameRU', 'alternativeNameUA', 'alternativeNameRU'];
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
    
    if (group) {
      filters.group = group;
    }

    if (component) {
      filters.component = component;
    }
    
    console.log('Part names API: Filters:', filters);
    
    // Завантажуємо дані з пагінацією, але тільки необхідні поля для оптимізації
    let query = PartNameDirectory.find(filters, {
      nameUA: 1,
      alternativeNameUA: 1,
      nameRU: 1,
      alternativeNameRU: 1,
      category: 1,
      group: 1,
      component: 1,
      mountingSide: 1,
      createdAt: 1,
      updatedAt: 1
    })
      .sort({ nameUA: 1 });

    // Додаємо пагінацію тільки якщо вказано limit
    if (limit !== null) {
      query = query.skip((page - 1) * limit).limit(limit);
    }

    const names = await query;
    
    console.log('Part names API: Found names:', names.length);
    
    const totalCount = await PartNameDirectory.countDocuments(filters);
    
    console.log('Part names API: Total count:', totalCount);
    
    return NextResponse.json({
      names,
      totalCount,
      hasMore: limit !== null ? page * limit < totalCount : false,
      currentPage: page,
      totalPages: limit !== null ? Math.ceil(totalCount / limit) : 1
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
    if (!body.nameUA || !body.category || !body.group || !body.component) {
      return NextResponse.json(
        { error: 'Missing required fields: nameUA, category, group, component' },
        { status: 400 }
      );
    }
    
    // Фіксуємо, хто вніс запис (для звіту)
    const token = request.cookies.get('token')?.value;
    if (token) {
      const payload = await verifyToken(token);
      if (payload) {
        body.createdBy = (payload as any).userId || '';
        body.createdByName = (payload as any).name || '';
      }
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
