import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    // Отримуємо ВСІ записи без будь-яких фільтрів
    const partNames = await PartNameDirectory.find({})
      .collation({ locale: 'uk', strength: 2 })
      .sort({ nameUA: 1, _id: 1 });
    
    return NextResponse.json({
      partNames,
      totalCount: partNames.length
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to export part names' },
      { status: 500 }
    );
  }
}
