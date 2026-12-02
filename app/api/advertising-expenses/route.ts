import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import User from '../models/User';
import AdvertisingExpense from '../models/AdvertisingExpense';
import { verifyToken } from '../lib/auth';
import { hasToolAccess } from '@/app/lib/tools-permissions';

// GET - отримати витрати за рік/місяць
export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    // Перевіряємо дозвіл на доступ до інструментів
    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !hasToolAccess(user.permissions, 'advertisingExpenses')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');

    if (year && month) {
      const yearNum = parseInt(year);
      const monthNum = parseInt(month);
      
      await connectToDatabase();
      
      let expenses = await AdvertisingExpense.findOne({ year: yearNum, month: monthNum });
      
      if (!expenses) {
        // Створюємо новий запис, якщо не знайдено
        expenses = new AdvertisingExpense({
          year: yearNum,
          month: monthNum,
          users: [],
          totalSpent: 0
        });
        await expenses.save();
      }
      
      // Перетворюємо дати для фронтенду
      const formattedExpenses = expenses.users.map((user: any) => ({
        ...user.toObject(),
        expenses: user.expenses.map((expense: any) => ({
          ...expense.toObject(),
          expenseDate: expense.date.toISOString().split('T')[0] // Перетворюємо Date в string
        }))
      }));
      
      return NextResponse.json({
        ...expenses.toObject(),
        users: formattedExpenses
      });
    }

    return NextResponse.json({ error: 'Потрібно вказати рік та місяць' }, { status: 400 });
  } catch (error) {
    console.error('Error fetching advertising expenses:', error);
    return NextResponse.json({ error: 'Помилка завантаження даних' }, { status: 500 });
  }
}

// POST - створити або оновити витрати
export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    // Перевіряємо дозвіл на доступ до інструментів
    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !hasToolAccess(user.permissions, 'advertisingExpenses')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const data = await request.json();
    const { year, month, users } = data;

    // Перевірка обов'язкових полів
    if (!year || !month) {
      return NextResponse.json({ error: 'Рік та місяць є обов\'язковими полями' }, { status: 400 });
    }

    // Розрахунок загальних сум
    let totalSpent = 0;

    const processedUsers = users.map((user: any) => {
      // Конвертуємо expenses з формату фронтенду у формат моделі
      const convertedExpenses = user.expenses?.map((expense: any) => {
        const { _id, period, ...expenseData } = expense; // Видаляємо _id та period
        return {
          date: new Date(expenseData.expenseDate || expenseData.date), // Перетворюємо expenseDate в date
          amount: expenseData.amount,
          currency: expenseData.currency || 'UAH',
          originalCurrency: expenseData.originalCurrency || expenseData.currency || 'UAH',
          exchangeRate: expenseData.exchangeRate,
          description: expenseData.description || 'Витрата'
        };
      }) || [];
      
      const userSpent = convertedExpenses.reduce((sum: number, expense: any) => {
        if (expense.originalCurrency === 'USD') {
          const rate = expense.exchangeRate || 43.0; // Використовуємо збережений курс або типовий
          return sum + (expense.amount * rate);
        }
        return sum + expense.amount;
      }, 0) || 0;

      totalSpent += userSpent;

      return {
        userId: user.userId,
        userName: user.userName,
        expenses: convertedExpenses, // Використовуємо конвертовані витрати
        spentAmount: userSpent,
        isActive: user.isActive
      };
    });

    // Створення або оновлення запису в базі даних
    await connectToDatabase();
    
    const expenses = await AdvertisingExpense.findOneAndUpdate(
      { year, month },
      {
        year,
        month,
        users: processedUsers,
        totalSpent
      },
      { 
        new: true, 
        upsert: true,
        runValidators: true
      }
    );

    // Перетворюємо дати для фронтенду
    const formattedExpenses = expenses.users.map((user: any) => ({
      ...user.toObject(),
      expenses: user.expenses.map((expense: any) => ({
        ...expense.toObject(),
        expenseDate: expense.date.toISOString().split('T')[0] // Перетворюємо Date в string
      }))
    }));
    
    return NextResponse.json({
      ...expenses.toObject(),
      users: formattedExpenses
    });
  } catch (error) {
    console.error('Error saving advertising expenses:', error);
    return NextResponse.json({ error: 'Помилка збереження даних' }, { status: 500 });
  }
}
