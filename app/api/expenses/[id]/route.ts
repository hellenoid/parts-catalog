import { NextRequest, NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: expenseId } = await params;
    const body = await request.json();
    

    const { carId, date, amount, currency, description } = body;

    // Валідація обов'язкових полів
    if (!carId || !date || !amount || !currency) {
      return NextResponse.json({ 
        error: 'carId, date, amount і currency є обов\'язковими полями' 
      }, { status: 400 });
    }

    await connectDB();

    // Розраховуємо amountInUSD
    const amountNum = parseFloat(amount);
    let amountInUSD = amountNum;
    
    // Отримуємо курси валют з тіла запиту
    const { exchangeRates } = body;
    
    if (currency === 'EUR' && exchangeRates?.EUR) {
      amountInUSD = amountNum * exchangeRates.EUR;
    } else if (currency === 'UAH' && exchangeRates?.UAH) {
      amountInUSD = amountNum * exchangeRates.UAH;
    }
    
    amountInUSD = Math.ceil(amountInUSD);

    // Оновлюємо витрату
    const Expense = require('../../models/Expense').default;
    
    const updatedExpense = await Expense.findByIdAndUpdate(
      expenseId,
      {
        carId,
        date: new Date(date),
        amount: amountNum,
        currency,
        amountInUSD,
        description: description?.trim() || undefined
      },
      { new: true }
    );

    if (!updatedExpense) {
      return NextResponse.json({ 
        error: 'Витрату не знайдено' 
      }, { status: 404 });
    }


    return NextResponse.json(updatedExpense);
  } catch (error) {
    console.error('Error updating expense:', error);
    return NextResponse.json(
      { error: 'Помилка при оновленні витрати' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: expenseId } = await params;
    

    await connectDB();

    const Expense = require('../../models/Expense').default;
    
    const deletedExpense = await Expense.findByIdAndDelete(expenseId);

    if (!deletedExpense) {
      return NextResponse.json({ 
        error: 'Витрату не знайдено' 
      }, { status: 404 });
    }


    return NextResponse.json({ message: 'Витрату успішно видалено' });
  } catch (error) {
    console.error('Error deleting expense:', error);
    return NextResponse.json(
      { error: 'Помилка при видаленні витрати' },
      { status: 500 }
    );
  }
}
