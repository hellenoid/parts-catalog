import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import Payroll from '../../../models/Payroll';
import User from '../../../models/User';
import { verifyToken } from '../../../lib/auth';
import { hasToolAccess } from '@/app/lib/tools-permissions';

// PUT - оновити додаткову суму залишку для працівника з відсотком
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
    const { year, month, userId, manualPreviousBalance } = body;

    if (!year || !month || !userId || manualPreviousBalance === undefined) {
      return NextResponse.json({ 
        error: 'Необхідні поля: year, month, userId, manualPreviousBalance' 
      }, { status: 400 });
    }

    // Перевіряємо, чи є записи за попередній місяць
    let previousMonth = month - 1;
    let previousYear = year;
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = year - 1;
    }

    const previousPayroll = await Payroll.findOne({ 
      year: previousYear, 
      month: previousMonth 
    }).lean();

    const mongoose = await import('mongoose');
    const userIdObjectId = new mongoose.Types.ObjectId(userId);
    const normalizedUserId = String(userId).trim();

    // Перевіряємо, чи є запис для цього користувача за попередній місяць
    if (previousPayroll && previousPayroll.percentageUsers && previousPayroll.percentageUsers.length > 0) {
      const prevUser = previousPayroll.percentageUsers.find((u: any) => {
        let uId: string;
        if (!u.userId) return false;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else if (u.userId instanceof mongoose.Types.ObjectId) {
          uId = u.userId.toString();
        } else {
          uId = String(u.userId);
        }
        return uId.trim() === normalizedUserId;
      });

      if (prevUser) {
        // Дозволяємо додавання залишку, якщо нарахування відсутні або дорівнюють нулю
        const hasAccruals = prevUser.calculatedAmount !== undefined && 
                          prevUser.calculatedAmount !== null && 
                          prevUser.calculatedAmount > 0;
        
        if (hasAccruals) {
          return NextResponse.json({ 
            error: 'Неможливо додати додаткову суму залишку, оскільки є нарахування за попередній місяць' 
          }, { status: 400 });
        }
      }
    }

    const payroll = await Payroll.findOne({ year, month });
    if (!payroll) {
      return NextResponse.json({ error: 'Відомість не знайдена' }, { status: 404 });
    }

    if (!payroll.percentageUsers || payroll.percentageUsers.length === 0) {
      return NextResponse.json({ error: 'Працівник не знайдений' }, { status: 404 });
    }

    const userIndex = payroll.percentageUsers.findIndex((u: any) => {
      let uId: string;
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
        uId = (u.userId as any)._id.toString();
      } else if (u.userId instanceof mongoose.Types.ObjectId) {
        uId = u.userId.toString();
      } else {
        uId = String(u.userId);
      }
      return uId === normalizedUserId;
    });

    if (userIndex === -1) {
      return NextResponse.json({ error: 'Працівник не знайдений' }, { status: 404 });
    }

    const userPayroll = payroll.percentageUsers[userIndex];
    
    // Оновлюємо manualPreviousBalance
    // Нормалізуємо значення: замінюємо кому на крапку для коректного парсингу
    const normalizedValue = String(manualPreviousBalance).replace(',', '.');
    const parsedBalance = parseFloat(normalizedValue);
    
    if (isNaN(parsedBalance)) {
      return NextResponse.json({ 
        error: 'Невірний формат числа для додаткової суми залишку' 
      }, { status: 400 });
    }
    
    userPayroll.manualPreviousBalance = parsedBalance || 0;

    // Перераховуємо баланс з урахуванням manualPreviousBalance
    // previousBalance з попереднього місяця + manualPreviousBalance + calculatedAmount - receivedAmount
    let previousBalance = 0;
    if (previousPayroll && previousPayroll.percentageUsers) {
      const prevUser = previousPayroll.percentageUsers.find((pu: any) => {
        let puId: string;
        if (!pu.userId) return false;
        if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
          puId = (pu.userId as any)._id.toString();
        } else if (pu.userId instanceof mongoose.Types.ObjectId) {
          puId = pu.userId.toString();
        } else {
          puId = String(pu.userId);
        }
        return puId === normalizedUserId;
      });
      
      if (prevUser) {
        previousBalance = prevUser.balance || 0;
      }
    }

    const totalAmount = (userPayroll.calculatedAmount || 0) + previousBalance + userPayroll.manualPreviousBalance;
    userPayroll.balance = totalAmount - (userPayroll.receivedAmount || 0);

    payroll.updatedAt = new Date();
    payroll.markModified('percentageUsers');
    await payroll.save();

    // Повертаємо оновлений payroll з правильно обробленим manualPreviousBalance
    const updatedPayroll = await Payroll.findById(payroll._id)
      .populate('percentageUsers.userId', 'name phone email')
      .lean();
    
    // Переконуємося, що manualPreviousBalance правильно обробляється
    if (updatedPayroll && updatedPayroll.percentageUsers) {
      updatedPayroll.percentageUsers = updatedPayroll.percentageUsers.map((u: any) => ({
        ...u,
        manualPreviousBalance: u.manualPreviousBalance !== undefined && u.manualPreviousBalance !== null
          ? parseFloat(u.manualPreviousBalance) || 0
          : 0
      }));
    }

    return NextResponse.json({ payroll: updatedPayroll });
  } catch (error: any) {
    console.error('Помилка оновлення додаткової суми залишку:', error);
    return NextResponse.json(
      { error: error.message || 'Помилка оновлення додаткової суми залишку' },
      { status: 500 }
    );
  }
}
