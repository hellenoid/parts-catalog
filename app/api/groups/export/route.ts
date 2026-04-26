import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Group from '../../models/Group';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    // Отримуємо ВСІ записи без будь-яких фільтрів
    const groups = await Group.find({})
      .sort({ nameUA: 1 });
    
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
