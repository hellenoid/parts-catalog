import { NextRequest, NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { carId, date, amount, currency, description } = body;

    await connectDB();

    const Expense = require('../../models/Expense').default;
    
    // Перевіряємо чи існує витрата з такими ж параметрами
    const existingExpense = await Expense.findOne({
      carId,
      date,
      amount,
      currency,
      description
    });

    if (existingExpense) {
      return NextResponse.json({
        exists: true,
        expenseId: existingExpense._id
      });
    }

    return NextResponse.json({
      exists: false
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при перевірці дублікатів витрат' },
      { status: 500 }
    );
  }
}
