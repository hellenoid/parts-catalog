import { NextRequest, NextResponse } from 'next/server';
import connect from '@/app/api/lib/mongodb';
import CurrencyRate from '@/app/api/models/CurrencyRate';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '0');
    const limit = parseInt(searchParams.get('limit') || '50');
    const search = searchParams.get('search') || '';
    const currency = searchParams.get('currency') || '';
    const date = searchParams.get('date') || '';
    const dateFrom = searchParams.get('dateFrom') || '';
    const dateTo = searchParams.get('dateTo') || '';
    const rateType = searchParams.get('rateType') || 'sell'; // 'buy' або 'sell', за замовчуванням 'sell'
    
    // Якщо вказана конкретна дата, повертаємо курс за цю дату
    if (date) {
      try {
        const targetDate = new Date(date);
        const rates = await CurrencyRate.find({
          date: {
            $gte: new Date(targetDate.setHours(0, 0, 0, 0)),
            $lt: new Date(targetDate.setHours(23, 59, 59, 999))
          }
        }).sort({ date: -1 });
        
        // Формуємо об'єкт з курсами для зручної роботи
        const rateMap: any = {};
        rates.forEach(rate => {
          // Вибираємо тип курсу на основі параметра rateType
          if (rateType === 'buy') {
            rateMap[rate.currency] = rate.buyRate;
          } else {
            rateMap[rate.currency] = rate.sellRate;
          }
        });
        
        return NextResponse.json({
          rates: rateMap,
          date: date
        });
      } catch (error) {
        console.error('Error fetching currency rate for date:', error);
        return NextResponse.json(
          { error: 'Не вдалося завантажити курс за вказану дату' },
          { status: 500 }
        );
      }
    }
    
    // Побудова фільтрів
    const filters: any = {};
    
    if (currency) {
      filters.currency = currency;
    }
    
    if (dateFrom || dateTo) {
      filters.date = {};
      if (dateFrom) {
        filters.date.$gte = new Date(dateFrom);
      }
      if (dateTo) {
        filters.date.$lte = new Date(dateTo);
      }
    }
    
    if (search) {
      filters.$or = [
        { currency: { $regex: search, $options: 'i' } }
      ];
    }
    
    const rates = await CurrencyRate.find(filters)
      .sort({ date: -1, currency: 1 })
      .skip(page * limit)
      .limit(limit);
    
    const totalCount = await CurrencyRate.countDocuments(filters);
    
    return NextResponse.json({
      rates,
      totalCount,
      hasMore: (page + 1) * limit < totalCount
    });
    
  } catch (error: any) {
    console.error('Error fetching currency rates:', error);

    // Обробка помилок з'єднань
    if (error.message?.includes('connection') || error.message?.includes('Connection') || error.name === 'MongooseServerSelectionError') {
      return NextResponse.json(
        { error: 'Перевищено ліміт з\'єднань з базою даних. Зачекайте кілька секунд і оновіть сторінку.' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: 'Не вдалося завантажити курси валют' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log('🔍 POST /api/currency-rates started');
    await connect();
    
    const body = await request.json();
    console.log('📝 Request body:', body);
    
    // Валідація обов'язкових полів
    if (!body.date || !body.currency || body.buyRate === undefined || body.sellRate === undefined) {
      console.log('❌ Validation failed: missing fields', {
        hasDate: !!body.date,
        hasCurrency: !!body.currency,
        hasBuyRate: body.buyRate !== undefined,
        hasSellRate: body.sellRate !== undefined
      });
      return NextResponse.json(
        { error: 'Відсутні обов\'язкові поля: date, currency, buyRate, sellRate' },
        { status: 400 }
      );
    }
    
    // Валідація валюти
    const validCurrencies = ['USD', 'EUR', 'EUR/USD'];
    if (!validCurrencies.includes(body.currency)) {
      console.log('❌ Validation failed: invalid currency', body.currency);
      return NextResponse.json(
        { error: `Невалідна валюта: ${body.currency}. Дозволені: ${validCurrencies.join(', ')}` },
        { status: 400 }
      );
    }
    
    // Валідація курсів
    if (body.buyRate < 0 || body.sellRate < 0) {
      console.log('❌ Validation failed: negative rates', { buyRate: body.buyRate, sellRate: body.sellRate });
      return NextResponse.json(
        { error: 'Курси валют не можуть бути від\'ємними' },
        { status: 400 }
      );
    }
    
    console.log('✅ Basic validation passed');
    
    // Перевіряємо унікальність комбінації дати та валюти
    // Парсимо дату та створюємо UTC дату для уникнення проблем з часовими поясами
    let date: Date;
    console.log('📅 Processing date:', body.date, 'type:', typeof body.date);
    
    if (typeof body.date === 'string' && body.date.includes('-')) {
      // Формат YYYY-MM-DD
      const [year, month, day] = body.date.split('-').map(Number);
      console.log('📅 Parsed date parts:', { year, month, day });
      date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    } else {
      const parsedDate = new Date(body.date);
      console.log('📅 Fallback date parsing:', parsedDate);
      date = new Date(Date.UTC(
        parsedDate.getUTCFullYear(),
        parsedDate.getUTCMonth(),
        parsedDate.getUTCDate(),
        0, 0, 0, 0
      ));
    }
    
    console.log('📅 Final UTC date:', date, 'toISOString:', date.toISOString());
    
    const startOfDay = new Date(date);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setUTCHours(23, 59, 59, 999);
    
    console.log('📅 Date range for check:', { 
      startOfDay: startOfDay.toISOString(), 
      endOfDay: endOfDay.toISOString() 
    });
    
    const existingRate = await CurrencyRate.findOne({
      date: {
        $gte: startOfDay,
        $lte: endOfDay
      },
      currency: body.currency
    });
    
    console.log('🔍 Checking for existing rate:', {
      dateRange: { startOfDay, endOfDay },
      currency: body.currency,
      existing: existingRate ? existingRate._id : null
    });
    
    if (existingRate) {
      console.log('❌ Duplicate rate found');
      return NextResponse.json(
        { error: `Курс валют для ${body.currency} на дату ${date.toLocaleDateString('uk-UA')} вже існує` },
        { status: 400 }
      );
    }
    
    console.log('✅ No duplicate found, creating new rate');
    
    const currencyRate = new CurrencyRate({
      date: date,
      currency: body.currency,
      buyRate: parseFloat(body.buyRate),
      sellRate: parseFloat(body.sellRate)
    });
    
    console.log('💾 Saving currency rate:', {
      date: currencyRate.date,
      currency: currencyRate.currency,
      buyRate: currencyRate.buyRate,
      sellRate: currencyRate.sellRate
    });
    
    await currencyRate.save();
    
    console.log('✅ Currency rate saved successfully:', currencyRate._id);
    
    return NextResponse.json(currencyRate, { status: 201 });
    
  } catch (error: any) {
    console.error('Error creating currency rate:', error);

    // Обробка SSL/TLS помилок MongoDB
    if (error.message?.includes('SSL') || error.message?.includes('ssl') || error.message?.includes('TLS') || error.message?.includes('tls')) {
      return NextResponse.json(
        { error: 'Помилка з\'єднання з базою даних (SSL/TLS). Спробуйте пізніше.' },
        { status: 500 }
      );
    }

    // Обробка помилок з'єднань
    if (error.message?.includes('connection') || error.message?.includes('Connection') || error.name === 'MongooseServerSelectionError') {
      return NextResponse.json(
        { error: 'Перевищено ліміт з\'єднань з базою даних. Зачекайте кілька секунд і спробуйте знову.' },
        { status: 503 }
      );
    }

    // Обробка помилок MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json(
        { error: 'Курс валют для цієї дати та валюти вже існує' },
        { status: 400 }
      );
    }

    // Обробка помилок валідації
    if (error && typeof error === 'object' && 'name' in error && error.name === 'ValidationError') {
      const validationErrors = Object.values((error as any).errors).map((err: any) => err.message);
      return NextResponse.json(
        { error: `Помилка валідації: ${validationErrors.join(', ')}` },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: error?.message || 'Не вдалося створити курс валют' },
      { status: 500 }
    );
  }
}

