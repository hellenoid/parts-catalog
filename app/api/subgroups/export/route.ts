import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Subgroup from '../../models/Subgroup';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    // Отримуємо ВСІ записи без будь-яких фільтрів
    const subgroups = await Subgroup.find({})
      .collation({ locale: 'uk', strength: 2 })
      .sort({ nameUA: 1, _id: 1 });
    
    return NextResponse.json({
      subgroups,
      totalCount: subgroups.length
    });
    
  } catch (error) {
    console.error('Error exporting subgroups:', error);
    return NextResponse.json(
      { error: 'Failed to export subgroups' },
      { status: 500 }
    );
  }
}
