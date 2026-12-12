import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartComponent from '../../models/PartComponent';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    // Отримуємо ВСІ записи без будь-яких фільтрів
    const components = await PartComponent.find({})
      .collation({ locale: 'uk', strength: 2 })
      .sort({ group: 1, subgroup: 1, nameUA: 1, _id: 1 });
    
    return NextResponse.json({
      components,
      totalCount: components.length
    });
    
  } catch (error) {
    console.error('Error exporting part components:', error);
    return NextResponse.json(
      { error: 'Failed to export part components' },
      { status: 500 }
    );
  }
}
