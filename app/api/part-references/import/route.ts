import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';
import PartNameDirectory from '../../models/PartNameDirectory';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    const { partReferences } = body;
    
    console.log('Import request received:', { count: partReferences?.length });
    
    if (!partReferences || !Array.isArray(partReferences)) {
      return NextResponse.json(
        { error: 'Invalid part references data' },
        { status: 400 }
      );
    }
    
    if (partReferences.length === 0) {
      return NextResponse.json(
        { error: 'No part references to import' },
        { status: 400 }
      );
    }
    
    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (const partData of partReferences) {
      try {
        // Валідація обов'язкових полів
        if (!partData.partNumber || partData.partNumber.trim() === '') {
          errors.push(`Пропущено номер запчастини для рядка ${importedCount + skippedCount + 1}`);
          skippedCount++;
          continue;
        }
        
        // Дозаповнюємо класифікацію з довідника найменувань, якщо її немає
        if (partData.nameUA) {
          const directoryName = await PartNameDirectory.findOne(
            { nameUA: partData.nameUA.trim() },
            { category: 1, group: 1, component: 1, mountingSide: 1 }
          );
          if (directoryName) {
            if (!partData.category) partData.category = directoryName.category || '';
            if (!partData.group) partData.group = directoryName.group || '';
            if (!partData.component) partData.component = directoryName.component || '';
            if (!partData.mountingSide) partData.mountingSide = directoryName.mountingSide || '';
          }
        }

        // Перевіряємо чи запчастина вже існує
        const existingPart = await PartReference.findOne({
          partNumber: partData.partNumber.trim()
        });
        
        if (existingPart) {
          // Оновлюємо існуючий запис
          await PartReference.findByIdAndUpdate(existingPart._id, {
            ...partData,
            partNumber: partData.partNumber.trim(),
            // Встановлюємо значення за замовчуванням для обов'язкових полів
            nameUA: partData.nameUA || `Запчастина ${partData.partNumber}`,
            crossNumbers: partData.crossNumbers || [],
            updatedAt: new Date()
          });
          console.log(`Successfully updated part: ${partData.partNumber}`);
          updatedCount++;
        } else {
          // Створюємо новий запис
          const partReference = new PartReference({
            ...partData,
            partNumber: partData.partNumber.trim(),
            // Встановлюємо значення за замовчуванням для обов'язкових полів
            nameUA: partData.nameUA || `Запчастина ${partData.partNumber}`,
            crossNumbers: partData.crossNumbers || []
          });
          
          await partReference.save();
          console.log(`Successfully imported part: ${partData.partNumber}`);
          importedCount++;
        }
        
      } catch (error) {
        console.error(`Error importing part ${partData.partNumber}:`, error);
        errors.push(`Помилка імпорту ${partData.partNumber}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        skippedCount++;
      }
    }
    
    console.log(`Import completed: ${importedCount} imported, ${updatedCount} updated, ${skippedCount} skipped`);
    
    return NextResponse.json({
      success: true,
      imported: importedCount,
      updated: updatedCount,
      skipped: skippedCount,
      total: partReferences.length,
      errors: errors.length > 0 ? errors : undefined
    });
    
  } catch (error) {
    console.error('Import API error:', error);
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to import part references' 
      },
      { status: 500 }
    );
  }
}
