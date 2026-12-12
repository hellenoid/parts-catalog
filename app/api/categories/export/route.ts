import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Category from '../../models/Category';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    // Отримуємо ВСІ записи без будь-яких фільтрів
    const categories = await Category.find({})
      .collation({ locale: 'uk', strength: 2 })
      .sort({ nameUA: 1, _id: 1 });
    
    return NextResponse.json({
      categories,
      totalCount: categories.length
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to export categories' },
      { status: 500 }
    );
  }
}
