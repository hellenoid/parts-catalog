import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Category from '../../models/Category';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    const { categories } = body;
    
    if (!categories || !Array.isArray(categories)) {
      return NextResponse.json(
        { error: 'Invalid categories data' },
        { status: 400 }
      );
    }
    
    
    let importedCount = 0;
    let skippedCount = 0;
    
    for (const categoryData of categories) {
      try {
        // Перевіряємо чи категорія вже існує
        const existingCategory = await Category.findOne({
          $or: [
            { nameUA: categoryData.nameUA },
            { nameRU: categoryData.nameRU }
          ]
        });
        
        if (existingCategory) {
          skippedCount++;
          continue;
        }
        
        // Автоматичне призначення порядкового номера
        if (!categoryData.sequenceNumber || categoryData.sequenceNumber === 0) {
          const maxOrder = await Category.findOne({ sequenceNumber: { $gt: 0 } }).sort({ sequenceNumber: -1 });
          categoryData.sequenceNumber = maxOrder ? maxOrder.sequenceNumber + 1 : 1;
        }
        
        const category = new Category(categoryData);
        await category.save();
        
        importedCount++;
        
      } catch (error) {
        skippedCount++;
      }
    }
    
    
    return NextResponse.json({
      success: true,
      imported: importedCount,
      skipped: skippedCount,
      total: categories.length
    });
    
  } catch (error) {
    return NextResponse.json(
      { 
        success: false,
        error: error instanceof Error ? error.message : 'Failed to import categories' 
      },
      { status: 500 }
    );
  }
}
