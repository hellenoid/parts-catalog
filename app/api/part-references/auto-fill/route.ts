import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';
import PartNameDirectory from '../../models/PartNameDirectory';

// Функція для автоматичного заповнення відсутніх даних
async function autoFillMissingData(partData: any) {
  // Якщо є назва UA, спробуємо знайти відповідні дані в довіднику
  if (partData.nameUA && !partData.alternativeNameUA) {
    const partName = await PartNameDirectory.findOne({ nameUA: partData.nameUA });
    if (partName) {
      partData.alternativeNameUA = partName.alternativeNameUA || '';
      partData.nameRU = partName.nameRU || '';
      partData.alternativeNameRU = partName.alternativeNameRU || '';
      partData.category = partName.category || '';
      partData.group = partName.group || '';
      partData.mountingSide = partName.mountingSide || '';
    }
  }
  
  return partData;
}

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    // Знаходимо всі запчастини з відсутніми даними
    const partsToUpdate = await PartReference.find({
      $or: [
        { alternativeNameUA: { $exists: false } },
        { alternativeNameUA: '' },
        { nameRU: { $exists: false } },
        { nameRU: '' },
        { category: { $exists: false } },
        { category: '' },
        { group: { $exists: false } },
        { group: '' }
      ]
    });
    
    let updatedCount = 0;
    let filledCount = 0;
    
    for (const part of partsToUpdate) {
      const originalData = part.toObject();
      const filledData = await autoFillMissingData(originalData);
      
      // Перевіряємо, чи були додані нові дані
      const hasNewData = 
        (filledData.alternativeNameUA && !originalData.alternativeNameUA) ||
        (filledData.nameRU && !originalData.nameRU) ||
        (filledData.category && !originalData.category) ||
        (filledData.group && !originalData.group);
      
      if (hasNewData) {
        await PartReference.findByIdAndUpdate(part._id, filledData);
        filledCount++;
      }
      
      updatedCount++;
    }
    
    return NextResponse.json({
      message: 'Auto-fill completed',
      totalChecked: updatedCount,
      filled: filledCount
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to auto-fill part references' },
      { status: 500 }
    );
  }
}
