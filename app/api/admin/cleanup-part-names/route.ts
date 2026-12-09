import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';
import PartReference from '../../models/PartReference';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    
    // Не видаляємо найменування, які використовуються в номерах запчастин
    const usedNames = [
      ...(await PartReference.distinct('nameUA')),
      ...(await PartReference.distinct('nameRU')),
      ...(await PartReference.distinct('alternativeNameUA')),
      ...(await PartReference.distinct('alternativeNameRU'))
    ].filter(Boolean);
    
    const usedSet = new Set(usedNames);
    const filter = usedSet.size > 0
      ? {
          $nor: [
            { nameUA: { $in: [...usedSet] } },
            { nameRU: { $in: [...usedSet] } },
            { alternativeNameUA: { $in: [...usedSet] } },
            { alternativeNameRU: { $in: [...usedSet] } }
          ]
        }
      : {};
    
    const totalCount = await PartNameDirectory.countDocuments({});
    
    // Видаляємо всі найменування, крім тих, що задіяні в номерах
    const deleteResult = await PartNameDirectory.deleteMany(filter);
    const keptCount = totalCount - (deleteResult.deletedCount || 0);
    
    
    // Видаляємо всі індекси (крім _id)
    const db = PartNameDirectory.db;
    const collection = db.collection('partnamedirectories');
    
    try {
      const indexes = await collection.indexes();
      for (const index of indexes) {
        if (index.name && index.name !== '_id_') {
          await collection.dropIndex(index.name);
        }
      }
    } catch (error) {
    }
    
    
    return NextResponse.json({
      success: true,
      deletedCount: deleteResult.deletedCount,
      keptCount,
      message: `Видалено ${deleteResult.deletedCount} найменувань`
    });
    
  } catch (error) {
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cleanup part names' 
      },
      { status: 500 }
    );
  }
}
