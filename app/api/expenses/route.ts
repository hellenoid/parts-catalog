import { NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import Expense from '../models/Expense';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const carId = searchParams.get('carId');
    
    await connect();
    
    let query: any = {};
    if (carId) {
      query.carId = carId;
    }
    
    const expenses = await Expense.find(query)
      .sort({ createdAt: 1 })
      .lean();
    
    return NextResponse.json({ expenses });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при отриманні витрат' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { carId, date, amount, currency, amountInUSD, description } = body;

    if (!carId || !date || !amount || !currency || amountInUSD === undefined || amountInUSD === null) {
      return NextResponse.json({ error: 'Всі обов\'язкові поля мають бути заповнені' }, { status: 400 });
    }

    // Валідуємо код валюти
    const validCurrencies = ['USD', 'EUR', 'UAH'];
    if (!validCurrencies.includes(currency)) {
      return NextResponse.json({ error: `Невалідний код валюти: ${currency}. Дозволені: ${validCurrencies.join(', ')}` }, { status: 400 });
    }

    await connect();

    const newExpense = new Expense({
      carId,
      date: new Date(date),
      amount: parseFloat(amount),
      currency,
      amountInUSD: parseFloat(amountInUSD),
      description: description || ''
    });

    const savedExpense = await newExpense.save();

    return NextResponse.json(savedExpense, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при створенні витрати' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const carId = searchParams.get('carId');
    
    if (!carId) {
      return NextResponse.json({ error: 'carId обов\'язковий для видалення' }, { status: 400 });
    }

    await connect();
    
    // Видаляємо всі витрати для цього автомобіля
    const result = await Expense.deleteMany({ carId });
    
    return NextResponse.json({ 
      success: true, 
      deletedCount: result.deletedCount,
      message: `Видалено ${result.deletedCount} витрат для автомобіля ${carId}`
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при видаленні витрат' },
      { status: 500 }
    );
  }
}
