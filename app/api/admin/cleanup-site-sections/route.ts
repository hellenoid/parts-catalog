import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import SiteSection from '../../models/SiteSection';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    // Видаляємо всі записи
    const deleteResult = await SiteSection.deleteMany({});
    
    // Отримуємо колекцію для скидання індексів
    const mongoose = await import('mongoose');
    const db = mongoose.connection.db;
    
    if (!db) {
      throw new Error('Database connection not available');
    }
    
    const collection = db.collection('sitesections');
    
    // Отримуємо всі індекси крім _id
    const indexes = await collection.indexes();
    
    // Видаляємо всі індекси крім _id
    for (const index of indexes) {
      if (index.name && index.name !== '_id_') {
        try {
          await collection.dropIndex(index.name);
        } catch (error) {
        }
      }
    }
    
    return NextResponse.json({
      message: 'Site sections database cleaned successfully',
      deletedCount: deleteResult.deletedCount
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to clean site sections database' },
      { status: 500 }
    );
  }
}
