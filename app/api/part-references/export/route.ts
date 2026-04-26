import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    // Отримуємо ВСІ записи без будь-яких фільтрів з правильним сортуванням
    const parts = await PartReference.aggregate([
      {
        $addFields: {
          sortOrder: {
            $cond: [
              { $regexMatch: { input: "$partNumber", regex: /A10/ } },
              1,
              { $cond: [
                { $regexMatch: { input: "$partNumber", regex: /A11/ } },
                2,
                3
              ]}
            ]
          }
        }
      },
      { $sort: { sortOrder: 1, createdAt: -1 } },
      { $project: { sortOrder: 0 } } // Видаляємо тимчасове поле
    ]);
    
    return NextResponse.json({
      parts,
      totalCount: parts.length
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to export part references' },
      { status: 500 }
    );
  }
}
