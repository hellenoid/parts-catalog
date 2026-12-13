import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Group from '../../models/Group';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    const { groups } = body;
    const author = await getRequestAuthor(request);
    
    if (!groups || !Array.isArray(groups)) {
      return NextResponse.json(
        { error: 'Invalid groups data' },
        { status: 400 }
      );
    }
    
    
    let importedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (const groupData of groups) {
      try {
        // Валідація обов'язкових полів
        if (!groupData.nameUA || !groupData.nameRU) {
          errors.push(`Пропущено групу "${groupData.nameUA || groupData.nameRU || '?'}": відсутня назва UA або RU`);
          skippedCount++;
          continue;
        }

        // Перевіряємо чи група вже існує
        const existingGroup = await Group.findOne({
          $or: [
            { nameUA: groupData.nameUA },
            { nameRU: groupData.nameRU }
          ]
        });

        if (existingGroup) {
          skippedCount++;
          continue;
        }

        const group = new Group({ ...groupData, ...author });
        await group.save();

        importedCount++;

      } catch (error) {
        errors.push(`Помилка імпорту "${groupData.nameUA || groupData.nameRU || '?'}": ${error instanceof Error ? error.message : 'Unknown error'}`);
        skippedCount++;
      }
    }


    return NextResponse.json({
      success: true,
      imported: importedCount,
      skipped: skippedCount,
      total: groups.length,
      errors: errors.length > 0 ? errors : undefined
    });
    
  } catch (error) {
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to import groups' 
      },
      { status: 500 }
    );
  }
}
