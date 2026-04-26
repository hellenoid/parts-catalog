import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import CurrencyRate from '../../models/CurrencyRate';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const currencyRate = await CurrencyRate.findById(id);
    
    if (!currencyRate) {
      return NextResponse.json(
        { error: 'Курс валют не знайдено' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(currencyRate);
    
  } catch (error) {
    console.error('Error fetching currency rate:', error);
    return NextResponse.json(
      { error: 'Не вдалося завантажити курс валют' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    console.log('🔍 PUT /api/currency-rates/[id] started');
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    console.log('📝 Updating rate ID:', id);
    
    const body = await request.json();
    console.log('📝 Request body:', body);
    
    // Валідація валюти
    if (body.currency) {
      const validCurrencies = ['USD', 'EUR', 'EUR/USD'];
      if (!validCurrencies.includes(body.currency)) {
        return NextResponse.json(
          { error: `Невалідна валюта: ${body.currency}. Дозволені: ${validCurrencies.join(', ')}` },
          { status: 400 }
        );
      }
    }
    
    // Валідація курсів
    if (body.buyRate !== undefined && body.buyRate < 0) {
      return NextResponse.json(
        { error: 'Курс купівлі не може бути від\'ємним' },
        { status: 400 }
      );
    }
    
    if (body.sellRate !== undefined && body.sellRate < 0) {
      return NextResponse.json(
        { error: 'Курс продажу не може бути від\'ємним' },
        { status: 400 }
      );
    }
    
    // Якщо змінюється дата або валюта, перевіряємо унікальність
    if (body.date || body.currency) {
      const existingRate = await CurrencyRate.findById(id);
      if (existingRate) {
        const checkDate = body.date ? body.date : existingRate.date;
        const checkCurrency = body.currency || existingRate.currency;
        
        // Парсимо дату та створюємо UTC дату для уникнення проблем з часовими поясами
        let date: Date;
        if (typeof checkDate === 'string' && checkDate.includes('-')) {
          // Формат YYYY-MM-DD
          const [year, month, day] = checkDate.split('-').map(Number);
          date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
        } else {
          const parsedDate = new Date(checkDate);
          date = new Date(Date.UTC(
            parsedDate.getUTCFullYear(),
            parsedDate.getUTCMonth(),
            parsedDate.getUTCDate(),
            0, 0, 0, 0
          ));
        }
        
        const startOfDay = new Date(date);
        startOfDay.setUTCHours(0, 0, 0, 0);
        const endOfDay = new Date(date);
        endOfDay.setUTCHours(23, 59, 59, 999);
        
        const duplicate = await CurrencyRate.findOne({
          _id: { $ne: id },
          date: {
            $gte: startOfDay,
            $lte: endOfDay
          },
          currency: checkCurrency
        });
        
        if (duplicate) {
          return NextResponse.json(
            { error: `Курс валют для ${checkCurrency} на цю дату вже існує` },
            { status: 400 }
          );
        }
      }
    }
    
    // Підготовка даних для оновлення
    const updateData: any = {};
    if (body.date) {
      // Парсимо дату та створюємо UTC дату для уникнення проблем з часовими поясами
      if (typeof body.date === 'string' && body.date.includes('-')) {
        // Формат YYYY-MM-DD
        const [year, month, day] = body.date.split('-').map(Number);
        updateData.date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
      } else {
        const parsedDate = new Date(body.date);
        updateData.date = new Date(Date.UTC(
          parsedDate.getUTCFullYear(),
          parsedDate.getUTCMonth(),
          parsedDate.getUTCDate(),
          0, 0, 0, 0
        ));
      }
    }
    if (body.currency) updateData.currency = body.currency;
    if (body.buyRate !== undefined) updateData.buyRate = parseFloat(body.buyRate);
    if (body.sellRate !== undefined) updateData.sellRate = parseFloat(body.sellRate);
    
    console.log('🔄 Update data prepared:', updateData);
    
    const currencyRate = await CurrencyRate.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    );
    
    console.log('📄 Update result:', currencyRate ? currencyRate._id : null);
    
    if (!currencyRate) {
      console.log('❌ Currency rate not found for update');
      return NextResponse.json(
        { error: 'Курс валют не знайдено' },
        { status: 404 }
      );
    }
    
    console.log('✅ Currency rate updated successfully:', currencyRate._id);
    
    return NextResponse.json(currencyRate);
    
  } catch (error: any) {
    console.error('Error updating currency rate:', error);
    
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
      { error: error?.message || 'Не вдалося оновити курс валют' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const currencyRate = await CurrencyRate.findByIdAndDelete(id);
    
    if (!currencyRate) {
      return NextResponse.json(
        { error: 'Курс валют не знайдено' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Курс валют успішно видалено' });
    
  } catch (error) {
    console.error('Error deleting currency rate:', error);
    return NextResponse.json(
      { error: 'Не вдалося видалити курс валют' },
      { status: 500 }
    );
  }
}

