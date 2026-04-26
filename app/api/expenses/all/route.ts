import { NextRequest, NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';
import Expense from '../../models/Expense';

export async function GET(request: NextRequest) {
  try {

    await connectDB();
    
    // Отримуємо всі витрати відсортовані за датою створення (нові спочатку)
    const expenses = await Expense.find()
      .sort({ createdAt: -1 })
      .lean();


    return NextResponse.json({
      expenses,
      total: expenses.length
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при отриманні всіх витрат' },
      { status: 500 }
    );
  }
}
