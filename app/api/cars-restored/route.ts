import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import CarRestored from '../models/CarRestored';
import User from '../models/User';
import { Buffer } from 'buffer';
import { hasAnyRole, resolveUserRoles } from '@/lib/user-roles';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const skip = parseInt(searchParams.get('skip') || '0');
    const limit = parseInt(searchParams.get('limit') || '20');
    const universalSearch = searchParams.get('universalSearch');
    const status = searchParams.get('status');

    await connectDB();
    
    // Отримуємо поточного користувача з cookies
    const cookieHeader = request.headers.get('cookie');
    let currentUser = null;
    
    if (cookieHeader) {
      try {
        // Знаходимо session cookie
        const sessionCookie = cookieHeader.split(';').find(cookie => cookie.trim().startsWith('session='));
        if (sessionCookie) {
          const sessionValue = sessionCookie.split('=')[1];
          // Декодуємо з base64
          const decodedSession = Buffer.from(sessionValue, 'base64').toString('utf-8');
          const sessionData = JSON.parse(decodedSession);
          
          if (sessionData && sessionData.userId) {
            currentUser = await User.findById(sessionData.userId);
          }
        }
      } catch (error) {
        console.error('Error parsing session:', error);
      }
    }

    let query: any = {};

    // Фільтруємо за користувачем, якщо не адмін
    if (currentUser && !hasAnyRole(resolveUserRoles(currentUser), ['admin'])) {
      query.responsible = currentUser._id;
    } else if (currentUser && hasAnyRole(resolveUserRoles(currentUser), ['admin'])) {
      // Адмін бачить всі автомобілі
    } else {
      // Користувач не автентифікований, показуємо всі автомобілі
    }

    // Фільтр за статусом
    if (status && status !== 'all') {
      query.status = status;
    }

    if (universalSearch) {
      // Розбиваємо пошуковий запит на слова
      const searchTerms = universalSearch.trim().split(/\s+/).filter(term => term.length > 0);
      
      if (searchTerms.length === 1) {
        // Для одного слова - простий regex як раніше
        const searchRegex = new RegExp(searchTerms[0], 'i');
        query.$or = [
          { brand: searchRegex },
          { modelName: searchRegex },
          { bodyType: searchRegex },
          { restoredNumber: searchRegex },
          { engine: searchRegex },
          { equipment: searchRegex },
          { year: searchRegex },
          { color: searchRegex },
          { vin: searchRegex },
          { note: searchRegex }
        ];
      } else {
        // Для кількох слів - шукаємо комбінації
        const searchRegex = new RegExp(universalSearch, 'i');
        query.$or = [
          { brand: searchRegex },
          { modelName: searchRegex },
          { bodyType: searchRegex },
          { restoredNumber: searchRegex },
          { engine: searchRegex },
          { equipment: searchRegex },
          { year: searchRegex },
          { color: searchRegex },
          { vin: searchRegex },
          { note: searchRegex },
          // Додатково шукаємо слова в різних полях
          { $and: [
            { brand: new RegExp(searchTerms[0], 'i') },
            { modelName: new RegExp(searchTerms[1], 'i') }
          ]},
          { $and: [
            { brand: new RegExp(searchTerms[1], 'i') },
            { modelName: new RegExp(searchTerms[0], 'i') }
          ]}
        ];
      }
    }

    const total = await CarRestored.countDocuments(query);
    const cars = await CarRestored.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const hasMore = skip + cars.length < total;

    return NextResponse.json({
      cars,
      total,
      hasMore
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при отриманні автомобілів на продаж' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    const { brand, modelName, bodyType, restoredNumber, equipment, engine, year, mileage, mileageUnit, color, vin, note, images, videos, cloudinaryImages, expenses, status, responsible, rewardAmount, createdAt } = body;

    // Валідація обов'язкових полів
    if (!brand?.trim()) {
      return NextResponse.json({ error: 'Марка є обов\'язковим полем' }, { status: 400 });
    }
    if (!modelName?.trim()) {
      return NextResponse.json({ error: 'Модель є обов\'язковим полем' }, { status: 400 });
    }
    if (!restoredNumber?.trim()) {
      return NextResponse.json({ error: 'Номер є обов\'язковим полем' }, { status: 400 });
    }

    await connectDB();

    // Перевіряємо чи автомобіль з таким номером вже існує
    const existingCar = await CarRestored.findOne({ 
      restoredNumber: restoredNumber.trim() 
    });
    
    if (existingCar) {
      return NextResponse.json(
        { error: 'Автомобіль з таким номером вже існує' },
        { status: 409 }
      );
    }

    // Перевіряємо VIN, якщо вказано
    if (vin && vin.trim()) {
      const existingVin = await CarRestored.findOne({ 
        vin: vin.trim() 
      });
      
      if (existingVin) {
        return NextResponse.json(
          { error: 'Автомобіль з таким VIN вже існує' },
          { status: 409 }
        );
      }
    }

    // Функція для перевірки чи поле порожнє
    const isEmpty = (value: any) => {
      return value === null || value === undefined || value === '' || value.toString().trim() === '';
    };

    const carData: any = {
      brand: brand.trim(),
      modelName: modelName.trim(),
      bodyType: bodyType?.trim() || '',
      restoredNumber: restoredNumber.trim(),
      images: Array.isArray(images) ? images.filter(img => img?.trim()) : [],
      videos: Array.isArray(videos) ? videos.filter(video => video?.trim()) : [],
      cloudinaryImages: Array.isArray(cloudinaryImages) ? cloudinaryImages : [],
      expenses: Array.isArray(expenses) ? expenses.map(expense => {
        // Перевіряємо чи дата валідна
        let expenseDate = new Date(expense.date);
        if (isNaN(expenseDate.getTime()) || expenseDate.getFullYear() === 1970) {
          // Якщо дата невалідна або 01.01.1970, використовуємо поточну дату
          expenseDate = new Date();
        }
        return {
          date: expenseDate,
          amount: Number(expense.amount),
          currency: expense.currency,
          amountInUSD: Number(expense.amountInUSD),
          description: expense.description?.trim() || ''
        };
      }) : [],
      status: status || 'available'
    };

    // Оновлюємо поля тільки якщо вони не порожні
    if (!isEmpty(equipment)) {
      carData.equipment = equipment.trim();
    }
    if (!isEmpty(engine)) {
      carData.engine = engine.trim();
    }
    if (!isEmpty(year)) {
      carData.year = year.trim();
    }
    if (!isEmpty(mileage) && !isNaN(Number(mileage))) {
      carData.mileage = Number(mileage);
    }
    if (!isEmpty(mileageUnit)) {
      carData.mileageUnit = mileageUnit.trim();
    }
    if (!isEmpty(color)) {
      carData.color = color.trim();
    }
    if (!isEmpty(vin)) {
      carData.vin = vin.trim();
    }
    if (!isEmpty(note)) {
      carData.note = note.trim();
    }
    if (!isEmpty(responsible)) {
      carData.responsible = responsible.trim();
    }
    if (!isEmpty(rewardAmount) && !isNaN(Number(rewardAmount))) {
      carData.rewardAmount = Number(rewardAmount);
    }

    // Якщо приходить createdAt з імпорту, використовуємо його
    if (createdAt) {
      const newDate = new Date(createdAt);
      carData.createdAt = newDate;
    }
    
    const newCar = new CarRestored(carData);

    const savedCar = await newCar.save();

    return NextResponse.json(savedCar, { status: 201 });
  } catch (error) {
    console.error('❌ Помилка при створенні автомобіля:', error);
    console.error('Stack trace:', error instanceof Error ? error.stack : 'No stack trace');
    
    // Перевіряємо чи це помилка дубліката
    if (error instanceof Error && error.message.includes('duplicate key')) {
      if (error.message.includes('restoredNumber')) {
        return NextResponse.json(
          { error: 'Автомобіль з таким номером вже існує' },
          { status: 409 }
        );
      }
      if (error.message.includes('vin')) {
        return NextResponse.json(
          { error: 'Автомобіль з таким VIN вже існує' },
          { status: 409 }
        );
      }
    }
    
    return NextResponse.json(
      { error: 'Помилка при створенні автомобіля на продаж' },
      { status: 500 }
    );
  }
}
