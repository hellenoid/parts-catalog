import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Group from '../../models/Group';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    
    // Видаляємо всі підкатегорії
    const deleteResult = await Group.deleteMany({});
    
    
    // Видаляємо всі індекси (крім _id)
    const db = Group.db;
    const collection = db.collection('groups');
    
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
