import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import SiteSection from '../../models/SiteSection';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const { siteSections } = await request.json();
    const author = await getRequestAuthor(request);
    
    if (!siteSections || !Array.isArray(siteSections)) {
      return NextResponse.json({ error: 'Невірний формат даних' }, { status: 400 });
    }

    let successCount = 0;
    let errorCount = 0;
    const errors: string[] = [];

    for (const siteSectionData of siteSections) {
      try {
        // Перевіряємо чи існує вже такий розділ сайту
        const existing = await SiteSection.findOne({ 
          name: { $regex: new RegExp(`^${siteSectionData.name}$`, 'i') } 
        });

        if (existing) {
          // Оновлюємо існуючий запис
          await SiteSection.findByIdAndUpdate(existing._id, {
            ...siteSectionData,
            updatedAt: new Date()
          });
          successCount++;
        } else {
          // Створюємо новий запис
          const newSiteSection = new SiteSection({ ...siteSectionData, ...author });
          await newSiteSection.save();
          successCount++;
        }
      } catch (error) {
        errorCount++;
        errors.push(`Помилка при обробці "${siteSectionData.name}": ${error instanceof Error ? error.message : 'Невідома помилка'}`);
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
