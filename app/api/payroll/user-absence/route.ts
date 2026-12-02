import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Payroll from '../../models/Payroll';
import User from '../../models/User';
import { verifyToken } from '../../lib/auth';
import { hasToolAccess } from '@/app/lib/tools-permissions';
import mongoose from 'mongoose';

/**
 * GET /api/payroll/user-absence?year=...&month=...&userId=...
 * Повертає { isAbsent: boolean } — чи був користувач відсутній у вказаному місяці
 * (відсутній = є у відомості, але workedDays === 0).
 */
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

    await connectToDatabase();
    const currentUser = await User.findById(decoded.userId).select('permissions');
    if (!currentUser || !hasToolAccess(currentUser.permissions, 'payroll')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');
    const userId = searchParams.get('userId');

    if (!year || !month || !userId) {
      return NextResponse.json(
        { error: 'Необхідні параметри: year, month, userId' },
        { status: 400 }
      );
    }

    const yearNum = parseInt(year, 10);
    const monthNum = parseInt(month, 10);
    if (isNaN(yearNum) || isNaN(monthNum)) {
      return NextResponse.json({ error: 'Невірні year або month' }, { status: 400 });
    }

    const payroll = await Payroll.findOne({
      year: yearNum,
      month: monthNum,
    }).lean();

    if (!payroll || !payroll.users || !Array.isArray(payroll.users)) {
      return NextResponse.json({ isAbsent: false });
    }

    const normalizedUserId = userId.trim();
    
    // Якщо це спеціальне значення, яке не є ObjectId, повертаємо false
    if (normalizedUserId === '__no_responsible__' || normalizedUserId.startsWith('temp_')) {
      return NextResponse.json({ isAbsent: false });
    }
    
    const userEntry = (payroll.users as any[]).find((u: any) => {
      if (!u.userId) return false;
      let uId: string;
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
      } else {
        uId = String(u.userId);
      }
      return uId.trim() === normalizedUserId;
    });

    if (!userEntry) {
      return NextResponse.json({ isAbsent: false });
    }

    const workedDays = parseFloat(String(userEntry.workedDays ?? 0)) || 0;
    const isAbsent = workedDays === 0;

    return NextResponse.json({ isAbsent });
  } catch (error: unknown) {
    console.error('Помилка перевірки відсутності користувача:', error);
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}
