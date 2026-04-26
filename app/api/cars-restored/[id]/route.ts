import { NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';
import CarRestored from '../../models/CarRestored';

export async function PUT(request: Request) {
  try {
    await connectDB();
    const id = new URL(request.url).pathname.split('/').pop() as string;
    const body = await request.json();
    const { brand, modelName, bodyType, restoredNumber, equipment, engine, year, mileage, mileageUnit, color, vin, note, images, videos, expenses, status, responsible, rewardAmount, createdAt } = body;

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

    // Функція для перевірки чи поле порожнє
    const isEmpty = (value: any) => {
      return value === null || value === undefined || value === '' || value.toString().trim() === '';
    };

    const updateData: any = {
      brand: brand.trim(),
      modelName: modelName.trim(),
      bodyType: bodyType?.trim() || '',
      restoredNumber: restoredNumber.trim(),
      images: Array.isArray(images) ? images.filter(img => img?.trim()) : [],
      videos: Array.isArray(videos) ? videos.filter(video => video?.trim()) : [],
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
      updateData.equipment = equipment.trim();
    }
    if (!isEmpty(engine)) {
      updateData.engine = engine.trim();
    }
    if (!isEmpty(year)) {
      updateData.year = year.trim();
    }
    if (!isEmpty(mileage) && !isNaN(Number(mileage))) {
      updateData.mileage = Number(mileage);
    }
    if (!isEmpty(mileageUnit)) {
      updateData.mileageUnit = mileageUnit.trim();
    }
    if (!isEmpty(color)) {
      updateData.color = color.trim();
    }
    if (!isEmpty(vin)) {
      updateData.vin = vin.trim();
    }
    if (!isEmpty(note)) {
      updateData.note = note.trim();
    }
    if (!isEmpty(responsible)) {
      updateData.responsible = responsible.trim();
    }
    if (!isEmpty(rewardAmount) && !isNaN(Number(rewardAmount))) {
      updateData.rewardAmount = Number(rewardAmount);
    }

    // Якщо приходить createdAt з імпорту, оновлюємо його
    console.log('📅 Обробка дати створення в API:', {
      'createdAt з запиту': createdAt,
      'Тип даних': typeof createdAt,
      'Валідна дата': createdAt ? !isNaN(new Date(createdAt).getTime()) : false
    });
    
    if (createdAt) {
      const newDate = new Date(createdAt);
      console.log('📅 Встановлюємо нову дату створення:', {
        'Сире значення': createdAt,
        'Парсована дата': newDate,
        'ISO строка': newDate.toISOString()
      });
      updateData.createdAt = newDate;
    }
    
    // Завжди оновлюємо updatedAt при зміні запису
    updateData.updatedAt = new Date();
    
    // Завжди використовуємо $set для примусового оновлення всіх полів, включаючи createdAt
    const updateQuery = { $set: updateData };
    
    console.log('📅 Запит на оновлення:', {
      'ID автомобіля': id,
      'Дані для оновлення': updateData,
      'createdAt в запиті': updateData.createdAt
    });
    
    // Використовуємо прямий MongoDB запит для примусового оновлення createdAt
    try {
      const db = (CarRestored as any).db;
      const collection = db.collection('car_restoreds');
      
      const result = await collection.updateOne(
        { _id: new (require('mongoose').Types.ObjectId)(id) }, 
        updateQuery
      );
      
      console.log('📅 Результат прямого MongoDB оновлення:', {
        'matchedCount': result.matchedCount,
        'modifiedCount': result.modifiedCount
      });
    } catch (dbError) {
      console.log('📅 Fallback до Mongoose оновлення:', dbError);
      // Fallback до звичайного Mongoose оновлення
      const result = await CarRestored.findByIdAndUpdate(id, updateQuery, { 
        new: true, 
        runValidators: true,
        timestamps: false
      });
      
      console.log('📅 Результат Mongoose оновлення:', {
        'Оновлений документ': result ? 'знайдено' : 'не знайдено',
        'createdAt': result?.createdAt
      });
    }
    
    // Потім отримуємо оновлений документ
    const updatedCar = await CarRestored.findById(id);

    if (!updatedCar) {
      return NextResponse.json({ error: 'Автомобіль на продаж не знайдено' }, { status: 404 });
    }

    return NextResponse.json(updatedCar);
  } catch (error) {
    console.error('Error updating restored car:', error);
    return NextResponse.json({ error: 'Помилка при оновленні автомобіля на продаж' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    await connectDB();
    const id = new URL(request.url).pathname.split('/').pop() as string;

    const deletedCar = await CarRestored.findByIdAndDelete(id);

    if (!deletedCar) {
      return NextResponse.json({ error: 'Автомобіль на продаж не знайдено' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Автомобіль на продаж успішно видалено' });
  } catch (error) {
    console.error('Error deleting restored car:', error);
    return NextResponse.json({ error: 'Помилка при видаленні автомобіля на продаж' }, { status: 500 });
  }
}
