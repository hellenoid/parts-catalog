import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Year from '../../models/Year';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const { years } = await request.json();
    const author = await getRequestAuthor(request);
    
    if (!years || !Array.isArray(years)) {
      return NextResponse.json({ error: 'Невірний формат даних' }, { status: 400 });
    }

    let successCount = 0;
    let errorCount = 0;
    const errors: string[] = [];

    for (const yearData of years) {
      try {
        // Перевіряємо чи існує вже такий рік
        const existing = await Year.findOne({ 
          name: { $regex: new RegExp(`^${yearData.name}$`, 'i') } 
        });

        if (existing) {
          // Оновлюємо існуючий запис
          await Year.findByIdAndUpdate(existing._id, {
            ...yearData,
            updatedAt: new Date()
          });
          successCount++;
        } else {
          // Створюємо новий запис
          const newYear = new Year({ ...yearData, ...author });
          await newYear.save();
          successCount++;
        }
      } catch (error) {
        errorCount++;
        errors.push(`Помилка при обробці "${yearData.name}": ${error instanceof Error ? error.message : 'Невідома помилка'}`);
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
