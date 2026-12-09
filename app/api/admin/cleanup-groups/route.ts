import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Subgroup from '../../models/Subgroup';
import PartReference from '../../models/PartReference';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    
    // Не видаляємо підгрупи, які використовуються в номерах запчастин
    const usedNames = (await PartReference.distinct('category')).filter(Boolean);
    const filter = usedNames.length > 0
      ? {
          $nor: [
            { nameUA: { $in: usedNames } },
            { nameRU: { $in: usedNames } }
          ]
        }
      : {};
    
    const totalCount = await Subgroup.countDocuments({});
    
    // Видаляємо всі підгрупи, крім тих, що задіяні в номерах
    const deleteResult = await Subgroup.deleteMany(filter);
    const keptCount = totalCount - (deleteResult.deletedCount || 0);
    
    
    // Видаляємо всі індекси (крім _id)
    const db = Subgroup.db;
    const collection = db.collection('subgroups');
    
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
      message: `Видалено ${deleteResult.deletedCount} підкатегорій`
    });
    
  } catch (error) {
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cleanup groups' 
      },
      { status: 500 }
    );
  }
}
