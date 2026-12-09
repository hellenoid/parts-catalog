import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';
import { verifyToken } from '../../lib/auth';

export async function POST(request: NextRequest) {
  try {
    await connect();

    // Фіксуємо, хто виконав імпорт (для звіту по нових записах)
    let importedBy = '';
    let importedByName = '';
    const token = request.cookies.get('token')?.value;
    if (token) {
      const payload = await verifyToken(token);
      if (payload) {
        importedBy = (payload as any).userId || '';
        importedByName = (payload as any).name || '';
      }
    }

    const body = await request.json();
    const { partNames } = body;
    
    console.log('Import request received:', { count: partNames?.length });
    console.log('Sample data:', partNames?.[0]);
    
    if (!partNames || !Array.isArray(partNames)) {
      console.log('Invalid data format:', { partNames });
      return NextResponse.json(
        { error: 'Invalid data format' },
        { status: 400 }
      );
    }
    
    // Валідація обов'язкових полів
    for (let i = 0; i < partNames.length; i++) {
      const partName = partNames[i];
      if (!partName.nameUA || !partName.group || !partName.category) {
        console.log(`Missing required fields in row ${i + 1}:`, partName);
        return NextResponse.json(
          { error: `Missing required fields in row ${i + 1}: nameUA, group, category` },
          { status: 400 }
        );
      }
    }
    
    console.log('Validation passed, processing data...');
    
    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];
    
    // Обробляємо кожен запис окремо
    for (let i = 0; i < partNames.length; i++) {
      const partName = partNames[i];
      try {
        // Перевіряємо чи існує запис з такою назвою UA
        const existingPart = await PartNameDirectory.findOne({
          nameUA: partName.nameUA.trim()
        });
        
        if (existingPart) {
          // Оновлюємо існуючий запис
          await PartNameDirectory.findByIdAndUpdate(existingPart._id, {
            ...partName,
            nameUA: partName.nameUA.trim(),
            updatedAt: new Date()
          });
          console.log(`Updated part name: ${partName.nameUA}`);
          updatedCount++;
        } else {
          // Створюємо новий запис
          const newPartName = new PartNameDirectory({
            ...partName,
            nameUA: partName.nameUA.trim(),
            createdBy: importedBy,
            createdByName: importedByName
          });
          await newPartName.save();
          console.log(`Created new part name: ${partName.nameUA}`);
          importedCount++;
        }
      } catch (error) {
        console.error(`Error processing part name ${partName.nameUA}:`, error);
        errors.push(`Помилка обробки "${partName.nameUA}": ${error instanceof Error ? error.message : 'Unknown error'}`);
        skippedCount++;
      }
    }
    
    console.log(`Import completed: ${importedCount} imported, ${updatedCount} updated, ${skippedCount} skipped`);
    
    return NextResponse.json({
      message: `Successfully processed ${partNames.length} part names`,
      imported: importedCount,
      updated: updatedCount,
      skipped: skippedCount,
      total: partNames.length,
      errors: errors.length > 0 ? errors : undefined
    });
    
  } catch (error) {
    console.error('Import API error:', error);
    return NextResponse.json(
      { error: `Failed to import part names: ${error instanceof Error ? error.message : 'Unknown error'}` },
      { status: 500 }
    );
  }
}
