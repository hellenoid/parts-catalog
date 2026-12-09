import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Subgroup from '../../models/Subgroup';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    const { subgroups } = body;
    const author = await getRequestAuthor(request);
    
    if (!subgroups || !Array.isArray(subgroups)) {
      return NextResponse.json(
        { error: 'Invalid subgroups data' },
        { status: 400 }
      );
    }
    
    let importedCount = 0;
    let skippedCount = 0;
    const errors = [];
    
    for (const subgroupData of subgroups) {
      try {
        // Перевіряємо чи підгрупа вже існує в тій же групі
        const existingSubgroup = await Subgroup.findOne({
          $or: [
            { nameUA: subgroupData.nameUA, category: subgroupData.category },
            { nameRU: subgroupData.nameRU, category: subgroupData.category }
          ]
        });
        
        if (existingSubgroup) {
          skippedCount++;
          continue;
        }
        
        // Створюємо нову підгрупу
        const subgroup = new Subgroup({
          nameUA: subgroupData.nameUA,
          nameRU: subgroupData.nameRU,
          description: subgroupData.description || '',
          category: subgroupData.category || '',
          sequenceNumber: subgroupData.sequenceNumber || 0,
          ...author
        });
        
        await subgroup.save();
        importedCount++;
        
      } catch (error: any) {
        errors.push({
          nameUA: subgroupData.nameUA,
          error: error.message
        });
      }
    }
    
    return NextResponse.json({
      message: `Імпорт завершено. Імпортовано: ${importedCount}, Пропущено: ${skippedCount}`,
      importedCount,
      skippedCount,
      errors: errors.slice(0, 10) // Повертаємо тільки перші 10 помилок
    });
    
  } catch (error: any) {
    console.error('Error importing subgroups:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to import subgroups' },
      { status: 500 }
    );
  }
}
