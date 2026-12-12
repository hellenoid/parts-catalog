import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Group from '../../models/Group';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    // Отримуємо ВСІ записи без будь-яких фільтрів
    const groups = await Group.find({})
      .collation({ locale: 'uk', strength: 2 })
      .sort({ nameUA: 1, _id: 1 });
    
    return NextResponse.json({
      groups,
      totalCount: groups.length
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to export groups' },
      { status: 500 }
    );
  }
}
