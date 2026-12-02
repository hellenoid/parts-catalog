import { NextRequest, NextResponse } from 'next/server';
import { User } from '../../models/User';
import { calculateMonthlyEarnings } from '../../../../lib/monthly-earnings';
import { verifyToken } from '../../lib/auth';
import { hasToolAccess } from '@/app/lib/tools-permissions';
import { connectToDatabase } from '../../../lib/mongodb';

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
    const user = await User.findById(decoded.userId).select('permissions');
    if (!user || !hasToolAccess(user.permissions, 'payroll')) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const year = searchParams.get('year');
    const month = searchParams.get('month');

    if (!year || !month) {
      return NextResponse.json({ 
        error: 'Необхідні параметри: year, month' 
      }, { status: 400 });
    }

    const yearNum = parseInt(year);
    const monthNum = parseInt(month);
    const result = await calculateMonthlyEarnings(yearNum, monthNum);

    return NextResponse.json({ earnings: result });
  } catch (error: any) {
    console.error('Помилка отримання заробітку:', error);
    return NextResponse.json(
      { error: error.message || 'Помилка отримання заробітку' },
      { status: 500 }
    );
  }
}
