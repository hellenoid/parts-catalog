import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import BrandModel from '../../models/BrandModel';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const { brandModels } = await request.json();
    const author = await getRequestAuthor(request);
    
    if (!brandModels || !Array.isArray(brandModels)) {
      return NextResponse.json({ error: 'Невірний формат даних' }, { status: 400 });
    }

    let successCount = 0;
    let errorCount = 0;
    const errors: string[] = [];

    for (const brandModelData of brandModels) {
      try {
        // Перевіряємо чи існує вже така марка та модель
        const existing = await BrandModel.findOne({ 
          name: { $regex: new RegExp(`^${brandModelData.name}$`, 'i') } 
        });

        if (existing) {
          // Оновлюємо існуючий запис
          await BrandModel.findByIdAndUpdate(existing._id, {
            ...brandModelData,
            updatedAt: new Date()
          });
          successCount++;
        } else {
          // Створюємо новий запис
          const newBrandModel = new BrandModel({ ...brandModelData, ...author });
          await newBrandModel.save();
          successCount++;
        }
      } catch (error) {
        errorCount++;
        errors.push(`Помилка при обробці "${brandModelData.name}": ${error instanceof Error ? error.message : 'Невідома помилка'}`);
      }
    }

    return NextResponse.json({
      success: true,
      successCount,
      errorCount,
      errors: errors.length > 0 ? errors : undefined,
      message: `Імпорт завершено. Успішно: ${successCount}, помилок: ${errorCount}`
    });

  } catch (error) {
    return NextResponse.json({ 
      error: 'Помилка імпорту даних' 
    }, { status: 500 });
  }
}
