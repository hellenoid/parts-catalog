import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartComponent from '../../models/PartComponent';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    const { components } = body;
    const author = await getRequestAuthor(request);
    
    if (!components || !Array.isArray(components)) {
      return NextResponse.json(
        { error: 'Invalid components data' },
        { status: 400 }
      );
    }
    
    let importedCount = 0;
    let skippedCount = 0;
    const errors = [];
    
    for (const componentData of components) {
      try {
        // Пропускаємо записи без обов'язкових полів
        if (!componentData.nameUA || !componentData.nameRU || !componentData.subgroup) {
          skippedCount++;
          continue;
        }
        
        // Перевіряємо чи запчастина вже існує в тій же підгрупі
        const existingComponent = await PartComponent.findOne({
          $or: [
            { nameUA: componentData.nameUA, subgroup: componentData.subgroup },
            { nameRU: componentData.nameRU, subgroup: componentData.subgroup }
          ]
        });
        
        if (existingComponent) {
          skippedCount++;
          continue;
        }
        
        // Створюємо новий запис
        const component = new PartComponent({
          nameUA: componentData.nameUA,
          nameRU: componentData.nameRU,
          description: componentData.description || '',
          group: componentData.group || '',
          subgroup: componentData.subgroup || '',
          sequenceNumber: componentData.sequenceNumber || 0,
          ...author
        });
        
        await component.save();
        importedCount++;
        
      } catch (error: any) {
        errors.push({
          nameUA: componentData.nameUA,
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
    console.error('Error importing part components:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to import part components' },
      { status: 500 }
    );
  }
}
