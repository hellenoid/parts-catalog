import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartComponent from '../models/PartComponent';
import { getRequestAuthor } from '../lib/report-author';
import { applyHierarchyToComponent, assertScopedNameUnique, toObjectId } from '../lib/classification';

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const group = searchParams.get('group') || '';
    const subgroup = searchParams.get('subgroup') || '';
    const groupId = searchParams.get('groupId') || '';
    const subgroupId = searchParams.get('subgroupId') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam) : null; // null означає без ліміту
    
    // Побудова фільтрів
    const filters: any = {};
    
    if (search) {
      // Кожне слово запиту має знайтись в одному з полів (порядок слів не важливий)
      const tokens = search.trim().split(/\s+/).filter(Boolean);
      const searchFields = ['nameUA', 'nameRU', 'description', 'group', 'subgroup'];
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

    if (subgroupObjectId) {
      const conditions: Record<string, unknown>[] = [{ subgroupId: subgroupObjectId }];
      if (subgroup) conditions.push({ subgroupId: { $exists: false }, subgroup });
      filters.$or = conditions;
    } else if (subgroup) {
      filters.subgroup = subgroup;
    }

    if (groupObjectId) {
      const existingOr = Array.isArray(filters.$or) ? filters.$or : [];
      const groupConditions: Record<string, unknown>[] = [{ groupId: groupObjectId }];
      if (group) groupConditions.push({ groupId: { $exists: false }, group });
      filters.$and = [
        ...(filters.$and || []),
        ...(existingOr.length > 0 ? [{ $or: existingOr }] : []),
        { $or: groupConditions }
      ];
      delete filters.$or;
    } else if (group) {
      filters.group = group;
    }
    
    // Отримуємо загальну кількість записів
    const totalCount = await PartComponent.countDocuments(filters);

    // Отримуємо дані з пагінацією тільки якщо вказано limit
    let query = PartComponent.find(filters)
      .collation({ locale: 'uk', strength: 2 })
      .sort({ nameUA: 1, _id: 1 });

    if (limit !== null) {
      query = query.skip((page - 1) * limit).limit(limit);
    }

    const components = await query;

    return NextResponse.json({
      components,
      totalCount,
      page,
      limit,
      hasMore: limit !== null ? page * limit < totalCount : false
    });
    
  } catch (error) {
    console.error('Error fetching part components:', error);
    return NextResponse.json(
      { error: 'Failed to fetch part components' },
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
    if (!body.groupId && !body.group) missingFields.push('Група');
    if (!body.subgroupId && !body.subgroup) missingFields.push('Підгрупа');
    
    if (missingFields.length > 0) {
      return NextResponse.json(
        { error: `Заповніть обов'язкові поля: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }
    
    const hierarchy = await applyHierarchyToComponent(body);
    if (!hierarchy.ok) {
      return NextResponse.json({ error: hierarchy.error }, { status: 400 });
    }

    const uniqueCheck = await assertScopedNameUnique(
      PartComponent,
      body,
      { idField: 'subgroupId', id: hierarchy.subgroup.id, nameField: 'subgroup', name: hierarchy.subgroup.nameUA }
    );
    if (!uniqueCheck.ok) {
      return NextResponse.json({ error: uniqueCheck.error }, { status: 400 });
    }

    // Автоматичне призначення порядкового номера в межах підгрупи
    if (!body.sequenceNumber || body.sequenceNumber === 0) {
      const maxOrder = await PartComponent.findOne(
        { subgroupId: hierarchy.subgroup.id, sequenceNumber: { $gt: 0 } },
        {},
        { sort: { sequenceNumber: -1 } }
      );
      body.sequenceNumber = maxOrder ? maxOrder.sequenceNumber + 1 : 1;
    }
    
    const component = new PartComponent({ ...body, ...(await getRequestAuthor(request)) });
    await component.save();
    
    return NextResponse.json(component, { status: 201 });
    
  } catch (error: any) {
    
    // Обробка помилок валідації MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      let errorMessage = 'Запчастина з такими назвами вже існує в цій підгрупі.';
      
      if (error.keyPattern && error.keyPattern.nameUA && error.keyPattern.subgroup) {
        errorMessage = `Запчастина з назвою UA "${error.keyValue.nameUA}" вже існує в підгрупі "${error.keyValue.subgroup}".`;
      } else if (error.keyPattern && error.keyPattern.nameRU && error.keyPattern.subgroup) {
        errorMessage = `Запчастина з назвою RU "${error.keyValue.nameRU}" вже існує в підгрупі "${error.keyValue.subgroup}".`;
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
      { error: error.message || 'Failed to create part component' },
      { status: 500 }
    );
  }
}
