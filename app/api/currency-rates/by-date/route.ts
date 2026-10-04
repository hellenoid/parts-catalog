import { NextRequest, NextResponse } from 'next/server';
import connect from '@/app/api/lib/mongodb';
import CurrencyRate from '@/app/api/models/CurrencyRate';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');
    const forceUpdate = searchParams.get('forceUpdate') === 'true';
    
    if (!date) {
      return NextResponse.json(
        { error: 'Відсутній параметр date' },
        { status: 400 }
      );
    }
    
    // Парсимо дату та створюємо UTC дату для уникнення проблем з часовими поясами
    const targetDate = new Date(date);
    const startOfDay = new Date(targetDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setUTCHours(23, 59, 59, 999);
    
    // Шукаємо курси за вказану дату
    let rates = await CurrencyRate.find({
      date: {
        $gte: startOfDay,
        $lte: endOfDay
      }
    }).sort({ date: -1 });
    
    // Якщо курс не знайдено для вказаної дати, беремо останній доступний курс
    if (rates.length === 0) {
      const lastRates = await CurrencyRate.find({
        date: { $lte: endOfDay }
      }).sort({ date: -1 }).limit(1);
      
      if (lastRates.length > 0) {
        // Отримуємо всі курси на останню доступну дату
        const lastDate = lastRates[0].date;
        const lastStartOfDay = new Date(lastDate);
        lastStartOfDay.setUTCHours(0, 0, 0, 0);
        const lastEndOfDay = new Date(lastDate);
        lastEndOfDay.setUTCHours(23, 59, 59, 999);
        
        rates = await CurrencyRate.find({
          date: {
            $gte: lastStartOfDay,
            $lte: lastEndOfDay
          }
        }).sort({ date: -1 });
      }
    }
    
    // Формуємо об'єкт з курсами для зручної роботи
    const rateMap: any = {};
    rates.forEach(rate => {
      rateMap[rate.currency] = rate.sellRate; // Для всіх валют використовуємо курс продажу
    });
    
    return NextResponse.json({
      rates: rateMap,
      date: date,
      count: rates.length
    });
    
  } catch (error) {
    console.error('Error fetching currency rate by date:', error);
    return NextResponse.json(
      { error: 'Не вдалося завантажити курс за вказану дату' },
      { status: 500 }
    );
  }
}
