import { NextRequest, NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import SiteSection from '../models/SiteSection';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '0');
    const limit = parseInt(searchParams.get('limit') || '1000');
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
    
    const siteSections = await SiteSection.find(filters)
      .sort({ sequenceNumber: 1, name: 1 })
      .skip(page * limit)
      .limit(limit);
    
    console.log('GET /api/site-sections - перший запис:', siteSections[0]);
    
    const totalCount = await SiteSection.countDocuments(filters);
    
    return NextResponse.json({
      siteSections,
      totalCount,
      hasMore: (page + 1) * limit < totalCount
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch site sections' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    
    // Валідація обов'язкових полів
    if (!body.name) {
      return NextResponse.json(
        { error: 'Missing required field: name' },
        { status: 400 }
      );
    }
    
    // Перевіряємо унікальність назви
    const existingSiteSection = await SiteSection.findOne({
      name: body.name
    });
    
    if (existingSiteSection) {
      return NextResponse.json(
        { error: `Site section with name "${body.name}" already exists` },
        { status: 400 }
      );
    }
    
    // Автоматичне призначення порядкового номера
    if (!body.sequenceNumber || body.sequenceNumber === 0) {
      const maxOrder = await SiteSection.findOne(
        { sequenceNumber: { $gt: 0 } },
        {},
        { sort: { sequenceNumber: -1 } }
      );
      body.sequenceNumber = maxOrder ? maxOrder.sequenceNumber + 1 : 1;
    }
    
    const siteSection = new SiteSection(body);
    await siteSection.save();
    
    return NextResponse.json(siteSection, { status: 201 });
    
  } catch (error) {
    
    if (error instanceof Error && error.message.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Site section with this name already exists' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'Failed to create site section' },
      { status: 500 }
    );
  }
}
