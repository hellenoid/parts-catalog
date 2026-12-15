import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import Payroll from '../../../models/Payroll';
import User from '../../../models/User';
import { verifyToken } from '../../../lib/auth';
import { isSuperadminRole, resolveUserRoles } from '@/lib/user-roles';

// GET - отримати баланс відсотків за обраний місяць з урахуванням балансу за попередній місяць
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
    const requestedUserId = searchParams.get('userId');
    const year = parseInt(searchParams.get('year') || '0');
    const month = parseInt(searchParams.get('month') || '0');
    
    if (!year || !month) {
      return NextResponse.json({ error: 'Не вказано рік або місяць' }, { status: 400 });
    }
    
    // Якщо вказано userId і поточний користувач - супер-адміністратор, використовуємо вказаний userId
    let targetUser = currentUser;
    if (requestedUserId && isSuperadminRole(resolveUserRoles(currentUser))) {
      const requestedUser = await User.findById(requestedUserId);
      if (!requestedUser) {
        return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
      }
      targetUser = requestedUser;
    }

    console.log(`Розрахунок місячного балансу для користувача ${targetUser._id} за ${year}-${month}`);

    // Функція для отримання балансу за попередній місяць
    const getPreviousMonthBalance = async (targetYear: number, targetMonth: number) => {
      // Розраховуємо попередній місяць
      let prevYear = targetYear;
      let prevMonth = targetMonth - 1;
      
      if (prevMonth === 0) {
        prevYear = targetYear - 1;
        prevMonth = 12;
      }

      console.log(`Пошук балансу за попередній місяць: ${prevYear}-${prevMonth}`);

      // Отримуємо всі зарплатні відомості до попереднього місяця (включно)
      const allPreviousPayrolls = await Payroll.find({
        $or: [
          { year: { $lt: prevYear } },
          { year: prevYear, month: { $lte: prevMonth } }
        ]
      }).sort({ year: 1, month: 1 }).lean();

      let totalPercentageBalance = 0;
      let totalPayments = 0;

      // Проходимо по всіх місяцях до попереднього і розраховуємо накопичений баланс
      for (const payroll of allPreviousPayrolls) {
        const userPercentage = payroll.percentageUsers?.find((u: any) => {
          const userId = typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId
            ? (u.userId as any)._id.toString()
            : String(u.userId);
          return userId === targetUser._id.toString();
        });

        if (userPercentage) {
          const manualPreviousBalance = userPercentage.manualPreviousBalance !== undefined && userPercentage.manualPreviousBalance !== null
            ? parseFloat(String(userPercentage.manualPreviousBalance)) || 0
            : 0;
          
          console.log(`Відомість ${payroll.year}-${payroll.month}: нараховано ${userPercentage.calculatedAmount || 0}, manualPreviousBalance ${manualPreviousBalance}, виплачено ${userPercentage.receivedAmount || 0}`);
          
          // Додаємо нараховану суму за місяць
          totalPercentageBalance += userPercentage.calculatedAmount || 0;
          
          // Додаємо manualPreviousBalance
          totalPercentageBalance += manualPreviousBalance;
          
          // Віднімаємо виплати
          if (userPercentage.payments && Array.isArray(userPercentage.payments)) {
            for (const payment of userPercentage.payments) {
              totalPayments += payment.amount || 0;
            }
          }
        }
      }

      const previousBalance = totalPercentageBalance - totalPayments;
      console.log(`Баланс за попередній місяць (${prevYear}-${prevMonth}): ${previousBalance}`);
      
      return previousBalance;
    };

    // Функція для отримання даних за обраний місяць
    const getCurrentMonthData = async (targetYear: number, targetMonth: number) => {
      console.log(`Пошук даних за обраний місяць: ${targetYear}-${targetMonth}`);

      const payroll = await Payroll.findOne({
        year: targetYear,
        month: targetMonth
      }).lean();

      if (!payroll) {
        console.log(`Відомість за ${targetYear}-${targetMonth} не знайдена`);
        return {
          calculatedAmount: 0,
          balance: 0,
          manualPreviousBalance: 0,
          payments: []
        };
      }

      const userPercentage = payroll.percentageUsers?.find((u: any) => {
        const userId = typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId
          ? (u.userId as any)._id.toString()
          : String(u.userId);
        return userId === targetUser._id.toString();
      });

      if (!userPercentage) {
        console.log(`Дані користувача не знайдені у відомості за ${targetYear}-${targetMonth}, створюємо запис`);
        
        // Якщо користувача немає у відомості, створюємо для нього запис з нульовими показниками
        const mongoose = await import('mongoose');
        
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
          { year: targetYear, month: targetMonth },
          { $push: { percentageUsers: newUserPercentage } }
        );
        
        console.log(`Створено запис для користувача ${targetUser._id} у відомості ${targetYear}-${targetMonth}`);
        
        return {
          calculatedAmount: 0,
          balance: 0,
          manualPreviousBalance: 0,
          payments: []
        };
      }

      // Перераховуємо баланс з урахуванням manualPreviousBalance та popереднього місяця
      const manualPreviousBalance = userPercentage.manualPreviousBalance !== undefined && userPercentage.manualPreviousBalance !== null
        ? parseFloat(String(userPercentage.manualPreviousBalance)) || 0
        : 0;
      
      const recalculatedBalance = (userPercentage.calculatedAmount || 0) + previousMonthBalance + manualPreviousBalance - (userPercentage.receivedAmount || 0);

      const currentMonthPayments = userPercentage.payments && Array.isArray(userPercentage.payments)
        ? userPercentage.payments.reduce((sum: number, payment: any) => sum + (payment.amount || 0), 0)
        : 0;

      console.log(`Дані за ${targetYear}-${targetMonth}: нараховано ${userPercentage.calculatedAmount || 0}, баланс у відомості ${userPercentage.balance || 0}, залишок за попередні періоди ${manualPreviousBalance}, виплати за місяць ${currentMonthPayments}, перерахований баланс ${recalculatedBalance}`);

      return {
        calculatedAmount: userPercentage.calculatedAmount || 0,
        balance: recalculatedBalance, // Використовуємо перерахований баланс
        manualPreviousBalance: manualPreviousBalance,
        payments: userPercentage.payments || [],
        currentMonthPayments
      };
    };

    // Отримуємо баланс за попередній місяць
    const previousMonthBalance = await getPreviousMonthBalance(year, month);

    // Отримуємо дані за обраний місяць
    const currentMonthData = await getCurrentMonthData(year, month);

    // Розраховуємо фінальний баланс
    // Якщо користувача немає в поточній відомості, використовуємо баланс з попереднього місяця
    let finalBalance = 0;
    
    if (currentMonthData.balance === 0 && previousMonthBalance > 0) {
      // Якщо в поточному місяці баланс 0, але є баланс за попередній місяць,
      // використовуємо попередній баланс як поточний
      finalBalance = previousMonthBalance;
      console.log(`Використовуємо баланс з попереднього місяця: ${previousMonthBalance}`);
    } else {
      // Інакше використовуємо balance з зарплатної відомості
      finalBalance = currentMonthData.balance;
    }

    console.log(`\nРозрахунок балансу для ${year}-${month}:`);
    console.log(`  Беремо balance з зарплатної відомості: ${currentMonthData.balance}`);
    console.log(`  Деталі для довідки:`);
    console.log(`    - Баланс за попередній місяць: ${previousMonthBalance}`);
    console.log(`    - Нараховано: ${currentMonthData.calculatedAmount}`);
    console.log(`    - Залишок за попередні періоди: ${currentMonthData.manualPreviousBalance}`);
    console.log(`    - Виплати: ${currentMonthData.currentMonthPayments}`);
    console.log(`  Фінальний баланс: ${finalBalance}`);

    return NextResponse.json({
      year,
      month,
      balance: finalBalance,
      finalBalance: finalBalance,
      // Деталі для довідки
      details: {
        previousMonthBalance,
        calculatedAmount: currentMonthData.calculatedAmount,
        manualPreviousBalance: currentMonthData.manualPreviousBalance,
        currentMonthPayments: currentMonthData.currentMonthPayments
      }
    });

  } catch (error: any) {
    console.error('Помилка отримання місячного балансу відсотків:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}
