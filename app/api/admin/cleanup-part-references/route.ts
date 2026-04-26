import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    
    // Видаляємо всі OEM запчастини
    const deleteResult = await PartReference.deleteMany({});
    
    
    // Видаляємо всі індекси (крім _id)
    const db = PartReference.db;
    const collection = db.collection('partreferences');
    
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
      message: `Видалено ${deleteResult.deletedCount} OEM запчастин`
    });
    
  } catch (error) {
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cleanup part references' 
      },
      { status: 500 }
    );
  }
}
