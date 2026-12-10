import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartComponent from '../../models/PartComponent';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    
    // Видаляємо всі записи
    const deleteResult = await PartComponent.deleteMany({});
    
    
    // Видаляємо всі індекси (крім _id)
    const db = PartComponent.db;
    const collection = db.collection('partcomponents');
    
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
      keptCount: 0,
      message: `Видалено ${deleteResult.deletedCount} записів`
    });
    
  } catch (error) {
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cleanup part components' 
      },
      { status: 500 }
    );
  }
}
