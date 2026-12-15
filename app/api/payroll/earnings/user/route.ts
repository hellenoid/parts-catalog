import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import User from '../../../models/User';
import { verifyToken } from '../../../lib/auth';
import { isSuperadminRole, resolveUserRoles } from '@/lib/user-roles';
import { calculateUserReportData } from '../../../../lib/report-calculations';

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
    const currentUser = await User.findById(decoded.userId);
    if (!currentUser) {
      return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');
    const requestedUserId = searchParams.get('userId');
    
    // Якщо вказано userId і поточний користувач - супер-адміністратор, використовуємо вказаний userId
    let targetUser = currentUser;
    if (requestedUserId && isSuperadminRole(resolveUserRoles(currentUser))) {
      const requestedUser = await User.findById(requestedUserId);
      if (!requestedUser) {
        return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
      }
      targetUser = requestedUser;
    }

    if (!year || !month) {
      return NextResponse.json({ 
        error: 'Необхідні параметри: year, month' 
      }, { status: 400 });
    }

    const yearNum = parseInt(year);
    const monthNum = parseInt(month);

    // Визначаємо діапазон дат для місяця
    const startDate = new Date(yearNum, monthNum - 1, 1);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(yearNum, monthNum, 0, 23, 59, 59, 999);

    // Використовуємо ту саму логіку розрахунків, що і звіти
    const reportData = await calculateUserReportData(
      targetUser._id.toString(),
      startDate,
      endDate
    );

    // Якщо даних немає, повертаємо пустий результат
    if (!reportData) {
      return NextResponse.json({
        earnings: {
          userId: targetUser._id.toString(),
          userName: targetUser.name,
          ordersCount: 0,
          sum1: 0,
          sum2: 0,
          extra: 0,
          total: 0,
          percent1Amount: 0,
          percent2Amount: 0,
          zapobitok: 0
        }
      });
    }

    // Встановлюємо ім'я користувача
    reportData.userName = targetUser.name;

    return NextResponse.json({
      earnings: reportData
    });
  } catch (error: any) {
    console.error('Помилка отримання earnings для користувача:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}
