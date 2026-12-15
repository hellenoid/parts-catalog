import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import Payroll from '../../../models/Payroll';
import User from '../../../models/User';
import { verifyToken } from '../../../lib/auth';
import { isSuperadminRole, resolveUserRoles } from '@/lib/user-roles';

// GET - отримати інформацію про відсотки поточного користувача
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

    // Якщо вказано рік і місяць, повертаємо дані за цей період
    if (year && month) {
      const payroll: any = await Payroll.findOne({
        year: parseInt(year),
        month: parseInt(month)
      }).lean();

      if (!payroll) {
        return NextResponse.json({
          payroll: null,
          userPercentage: null
        });
      }

      // Знаходимо дані цільового користувача в percentageUsers
      let userPercentage = payroll.percentageUsers?.find((u: any) => {
        const userId = typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId
          ? (u.userId as any)._id.toString()
          : String(u.userId);
        return userId === targetUser._id.toString();
      });

      if (!userPercentage) {
        // Якщо користувача немає у відомості, створюємо для нього запис з нульовими показниками
        // Це дозволяє показувати баланс з попередніх періодів навіть якщо немає продажів за поточний місяць
        console.log(`Користувач ${targetUser._id} не знайдений у відомості за ${year}-${month}, створюємо запис`);
        
        const mongoose = await import('mongoose');
        
        // Оновлюємо відомість, додаючи користувача
        const newUserPercentage = {
          userId: new mongoose.Types.ObjectId(targetUser._id),
          calculatedAmount: 0,
          receivedAmount: 0,
          balance: 0,
          payments: [],
          sales: [],
          previousBalance: 0,
          manualPreviousBalance: 0
        };
        
        await Payroll.updateOne(
          { year: parseInt(year), month: parseInt(month) },
          { $push: { percentageUsers: newUserPercentage } }
        );
        
        userPercentage = newUserPercentage;
        console.log(`Створено запис для користувача ${targetUser._id} у відомості ${year}-${month}`);
      }

      // Перераховуємо баланс з урахуванням попереднього місяця та manualPreviousBalance
      let previousBalance = 0;
      let previousMonth = parseInt(month) - 1;
      let previousYear = parseInt(year);
      if (previousMonth === 0) {
        previousMonth = 12;
        previousYear = year ? parseInt(year) - 1 : previousYear - 1;
      }

      const previousPayroll = await Payroll.findOne({
        year: previousYear,
        month: previousMonth
      }).lean();

      if (previousPayroll && previousPayroll.percentageUsers) {
        const targetUserId = targetUser._id.toString();
        const previousUserData = previousPayroll.percentageUsers.find((pu: any) => {
          const puId = typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId
            ? (pu.userId as any)._id.toString()
            : String(pu.userId);
          return puId === targetUserId;
        });

        if (previousUserData) {
          previousBalance = previousUserData.balance || 0;
        }
      }

      // Перераховуємо баланс: previousBalance + manualPreviousBalance + calculatedAmount - receivedAmount
      const manualPreviousBalance = userPercentage.manualPreviousBalance !== undefined && userPercentage.manualPreviousBalance !== null
        ? parseFloat(String(userPercentage.manualPreviousBalance)) || 0
        : 0;
      const recalculatedBalance = (userPercentage.calculatedAmount || 0) + previousBalance + manualPreviousBalance - (userPercentage.receivedAmount || 0);

      // Оновлюємо баланс в об'єкті, який повертаємо
      userPercentage = {
        ...userPercentage,
        balance: recalculatedBalance,
        manualPreviousBalance: manualPreviousBalance
      };

      return NextResponse.json({
        payroll: {
          year: payroll.year,
          month: payroll.month
        },
        userPercentage: userPercentage
      });
    }

    // Якщо не вказано рік і місяць, повертаємо дані за поточний місяць
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth() + 1;

    const payroll: any = await Payroll.findOne({
      year: currentYear,
      month: currentMonth
    }).lean();

    if (!payroll) {
      return NextResponse.json({
        payroll: {
          year: currentYear,
          month: currentMonth
        },
        userPercentage: null
      });
    }

    // Знаходимо дані поточного користувача в percentageUsers
    let userPercentage = payroll.percentageUsers?.find((u: any) => {
      const userId = typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId
        ? (u.userId as any)._id.toString()
        : String(u.userId);
      return userId === currentUser._id.toString();
    });

    if (!userPercentage) {
        // Якщо користувача немає у відомості, створюємо для нього запис з нульовими показниками
        // Це дозволяє показувати баланс з попередніх періодів навіть якщо немає продажів за поточний місяць
        console.log(`Користувач ${currentUser._id} не знайдений у відомості за ${currentYear}-${currentMonth}, створюємо запис`);
        
        const mongoose = await import('mongoose');
        
        // Оновлюємо відомість, додаючи користувача
        const newUserPercentage = {
          userId: new mongoose.Types.ObjectId(currentUser._id),
          calculatedAmount: 0,
          receivedAmount: 0,
          balance: 0,
          payments: [],
          sales: [],
          previousBalance: 0,
          manualPreviousBalance: 0
        };
        
        await Payroll.updateOne(
          { year: currentYear, month: currentMonth },
          { $push: { percentageUsers: newUserPercentage } }
        );
        
        userPercentage = newUserPercentage;
        console.log(`Створено запис для користувача ${currentUser._id} у відомості ${currentYear}-${currentMonth}`);
      }

    // Перераховуємо баланс з урахуванням попереднього місяця та manualPreviousBalance
    let previousBalance = 0;
    let previousMonth = currentMonth - 1;
    let previousYear = currentYear;
    if (previousMonth === 0) {
      previousMonth = 12;
      previousYear = currentYear - 1;
    }

    const previousPayroll = await Payroll.findOne({
      year: previousYear,
      month: previousMonth
    }).lean();

    if (previousPayroll && previousPayroll.percentageUsers) {
      const currentUserId = currentUser._id.toString();
      const previousUserData = previousPayroll.percentageUsers.find((pu: any) => {
        const puId = typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId
          ? (pu.userId as any)._id.toString()
          : String(pu.userId);
        return puId === currentUserId;
      });

      if (previousUserData) {
        previousBalance = previousUserData.balance || 0;
      }
    }

    // Перераховуємо баланс: previousBalance + manualPreviousBalance + calculatedAmount - receivedAmount
    const manualPreviousBalance = userPercentage.manualPreviousBalance !== undefined && userPercentage.manualPreviousBalance !== null
      ? parseFloat(String(userPercentage.manualPreviousBalance)) || 0
      : 0;
    const recalculatedBalance = (userPercentage.calculatedAmount || 0) + previousBalance + manualPreviousBalance - (userPercentage.receivedAmount || 0);

    // Оновлюємо баланс в об'єкті, який повертаємо
    userPercentage = {
      ...userPercentage,
      balance: recalculatedBalance,
      manualPreviousBalance: manualPreviousBalance
    };

    return NextResponse.json({
      payroll: {
        year: currentYear,
        month: currentMonth
      },
      userPercentage: userPercentage
    });
  } catch (error: any) {
    console.error('Помилка отримання інформації про відсотки:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}
