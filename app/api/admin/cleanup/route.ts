import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import mongoose from 'mongoose';
import PartReference from '../../models/PartReference';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('Database connection failed');
    }
    
    
    // Очищення колекцій
    const results = {
      categories: 0,
      groups: 0,
      groupsKept: 0,
      indexesDropped: 0
    };
    
    try {
      const categoryResult = await db.collection('categories').deleteMany({});
      results.categories = categoryResult.deletedCount || 0;
    } catch (error) {
    }
    
    try {
      // Не видаляємо групи, які використовуються в номерах запчастин
      const usedGroupNames = (await PartReference.distinct('group')).filter(Boolean);
      const groupsFilter = usedGroupNames.length > 0
        ? {
            $nor: [
              { nameUA: { $in: usedGroupNames } },
              { nameRU: { $in: usedGroupNames } }
            ]
          }
        : {};
      const groupsTotal = await db.collection('groups').countDocuments({});
      const groupResult = await db.collection('groups').deleteMany(groupsFilter);
      results.groups = groupResult.deletedCount || 0;
      results.groupsKept = groupsTotal - results.groups;
    } catch (error) {
    }
    
    // Видалення всіх індексів (крім _id_)
    try {
      const categoryIndexes = await db.collection('categories').listIndexes().toArray();
      for (const index of categoryIndexes) {
        if (index.name && index.name !== '_id_') {
          await db.collection('categories').dropIndex(index.name);
          results.indexesDropped++;
        }
      }
    } catch (error) {
    }
    
    try {
      const groupIndexes = await db.collection('groups').listIndexes().toArray();
      for (const index of groupIndexes) {
        if (index.name && index.name !== '_id_') {
          await db.collection('groups').dropIndex(index.name);
          results.indexesDropped++;
        }
      }
    } catch (error) {
    }
    
    
    return NextResponse.json({
      success: true,
      message: 'База даних очищена успішно',
      results
    });
    
  } catch (error) {
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cleanup database' 
      },
      { status: 500 }
    );
  }
}
