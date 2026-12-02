import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import Payroll from '../../../models/Payroll';
import User from '../../../models/User';
import { verifyToken } from '../../../lib/auth';
import { hasToolAccess } from '@/app/lib/tools-permissions';

// PUT - оновити курс обміну для виплати
export async function PUT(request: NextRequest) {
  try {
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !hasToolAccess(user.permissions, 'payroll')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { year, month, userId, paymentId, exchangeRate } = body;

    if (!year || !month || !userId || !paymentId || !exchangeRate) {
      return NextResponse.json({ 
        error: 'Необхідні поля: year, month, userId, paymentId, exchangeRate' 
      }, { status: 400 });
    }

    // Шукаємо відомість
    const payroll = await Payroll.findOne({ year, month });
    if (!payroll) {
      return NextResponse.json({ error: 'Відомість не знайдена' }, { status: 404 });
    }

    // Нормалізуємо userId
    const userIdStr = typeof userId === 'string' ? userId : String(userId);
    const normalizedUserId = userIdStr.trim();
    const mongoose = await import('mongoose');

    // Шукаємо користувача в відомості
    const userIndex = payroll.users.findIndex((u: any) => {
      const uId = typeof u.userId === 'string' 
        ? u.userId 
        : (u.userId && typeof u.userId === 'object' && '_id' in u.userId 
          ? (u.userId as any)._id.toString() 
          : String(u.userId));
      return uId === normalizedUserId;
    });

    if (userIndex === -1) {
      return NextResponse.json({ error: 'Користувач не знайдений у відомості' }, { status: 404 });
    }

    const userPayroll = payroll.users[userIndex];

    // Шукаємо виплату
    const paymentIndex = userPayroll.payments.findIndex((p: any) => {
      const pId = typeof p._id === 'object' && p._id !== null && '_id' in p._id
        ? (p._id as any)._id.toString()
        : String(p._id || '');
      return pId === paymentId;
    });

    if (paymentIndex === -1) {
      return NextResponse.json({ error: 'Виплата не знайдена' }, { status: 404 });
    }

    // Оновлюємо курс обміну
    const payment = userPayroll.payments[paymentIndex];
    (payment as any).exchangeRate = parseFloat(exchangeRate);

    payroll.markModified('users');
    await payroll.save();

    return NextResponse.json({ success: true, payroll });
  } catch (error: any) {
    console.error('Помилка оновлення курсу обміну:', error);
    return NextResponse.json(
      { error: error.message || 'Помилка оновлення курсу обміну' },
      { status: 500 }
    );
  }
}
