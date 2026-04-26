import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    
    // Видаляємо всі найменування
    const deleteResult = await PartNameDirectory.deleteMany({});
    
    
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
