import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import PartNameDirectory from '../models/PartNameDirectory';
import { verifyToken } from '../lib/auth';
import { applyHierarchyToPartName, assertPartNameUnique, getDuplicateNameFields, toObjectId } from '../lib/classification';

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
    const groupId = searchParams.get('groupId') || '';
    const subgroupId = searchParams.get('subgroupId') || '';
    const componentId = searchParams.get('componentId') || '';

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
    
    const groupObjectId = toObjectId(groupId);
    const subgroupObjectId = toObjectId(subgroupId);
    const componentObjectId = toObjectId(componentId);

    if (componentObjectId) {
      const conditions: Record<string, unknown>[] = [{ componentId: componentObjectId }];
      if (component) conditions.push({ componentId: { $exists: false }, component });
      filters.$or = conditions;
    } else if (component) {
      filters.component = component;
    }

    if (subgroupObjectId) {
      const existingOr = Array.isArray(filters.$or) ? filters.$or : [];
      const subgroupConditions: Record<string, unknown>[] = [{ subgroupId: subgroupObjectId }];
      if (category) subgroupConditions.push({ subgroupId: { $exists: false }, category });
      filters.$and = [
        ...(filters.$and || []),
        ...(existingOr.length > 0 ? [{ $or: existingOr }] : []),
        { $or: subgroupConditions }
      ];
      delete filters.$or;
    } else if (category) {
      filters.category = category;
    }

    if (groupObjectId) {
      const existingAnd = Array.isArray(filters.$and) ? filters.$and : [];
      const existingOr = Array.isArray(filters.$or) ? filters.$or : [];
      const groupConditions: Record<string, unknown>[] = [{ groupId: groupObjectId }];
      if (group) groupConditions.push({ groupId: { $exists: false }, group });
      filters.$and = [
        ...existingAnd,
        ...(existingOr.length > 0 ? [{ $or: existingOr }] : []),
        { $or: groupConditions }
      ];
      delete filters.$or;
    } else if (group) {
      filters.group = group;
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
      groupId: 1,
      subgroupId: 1,
      componentId: 1,
      mountingSide: 1,
      createdAt: 1,
      updatedAt: 1
    })
      .collation({ locale: 'uk', strength: 2 })
      .sort({ nameUA: 1, _id: 1 });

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
    
    // Валідація обов'язкових полів (ID або legacy text cache для імпорту)
    if (!body.nameUA || (!body.componentId && !body.component) || (!body.subgroupId && !body.category) || (!body.groupId && !body.group)) {
      return NextResponse.json(
        { error: 'Missing required fields: nameUA, component, category, group' },
        { status: 400 }
      );
    }

    const duplicateFields = getDuplicateNameFields(body);
    if (duplicateFields.length > 0) {
      return NextResponse.json(
        { error: `Назви не можуть повторюватись в одному записі: ${duplicateFields.join(', ')}` },
        { status: 400 }
      );
    }

    const hierarchy = await applyHierarchyToPartName(body);
    if (!hierarchy.ok) {
      return NextResponse.json({ error: hierarchy.error }, { status: 400 });
    }

    const uniqueCheck = await assertPartNameUnique(body);
    if (!uniqueCheck.ok) {
      return NextResponse.json({ error: uniqueCheck.error }, { status: 400 });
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
