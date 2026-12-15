import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import Payroll from '../../../models/Payroll';
import User from '../../../models/User';
import { verifyToken } from '../../../lib/auth';
import { isSuperadminRole, resolveUserRoles } from '@/lib/user-roles';

// GET - отримати повний баланс з урахуванням усіх попередніх місяців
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
    
    // Якщо вказано userId і поточний користувач - супер-адміністратор, використовуємо вказаний userId
    let targetUser = currentUser;
    if (requestedUserId && isSuperadminRole(resolveUserRoles(currentUser))) {
      const requestedUser = await User.findById(requestedUserId);
      if (!requestedUser) {
        return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
      }
      targetUser = requestedUser;
    }

    // Отримуємо всі зарплатні відомості до поточного місяця (включно)
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth() + 1;

    // Знаходимо всі зарплатні відомості до поточного місяця
    const allPayrolls = await Payroll.find({
      $or: [
        { year: { $lt: currentYear } },
        { year: currentYear, month: { $lte: currentMonth } }
      ]
    }).sort({ year: 1, month: 1 }).lean();

    let totalPercentageBalance = 0;
    let totalAuctionRewards = 0;
    let totalPayments = 0;

    console.log(`Розрахунок повного балансу для користувача ${targetUser._id}`);
    console.log(`Знайдено ${allPayrolls.length} зарплатних відомостей`);

    // Отримуємо дані про аукціони для користувача (тільки до поточного місяця)
    const auctionResponse = await fetch(`${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/auctions/rewards?userId=${targetUser._id}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    if (auctionResponse.ok) {
      const auctionData = await auctionResponse.json();
      totalAuctionRewards = auctionData.totalRewardAmount || 0;
      console.log(`Отримано дані про аукціони: ${totalAuctionRewards} USD`);
    }

    // Проходимо по всіх місяцях і розраховуємо накопичений баланс
    let cumulativeBalance = 0;
    for (const payroll of allPayrolls) {
      console.log(`\nОбробка відомості за ${payroll.year}-${payroll.month}`);
      
      const userPercentage = payroll.percentageUsers?.find((u: any) => {
        const userId = typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId
          ? (u.userId as any)._id.toString()
          : String(u.userId);
        return userId === targetUser._id.toString();
      });

      if (userPercentage) {
        console.log(`Знайдено дані користувача:`);
        console.log(`  Calculated: ${userPercentage.calculatedAmount || 0}`);
        console.log(`  Balance: ${userPercentage.balance || 0}`);
        console.log(`  ManualPreviousBalance: ${userPercentage.manualPreviousBalance || 0}`);
        console.log(`  Payments: ${userPercentage.payments?.length || 0} записів`);
        
        // Перераховуємо баланс з урахуванням накопиченого балансу та manualPreviousBalance
        const manualPreviousBalance = userPercentage.manualPreviousBalance !== undefined && userPercentage.manualPreviousBalance !== null
          ? parseFloat(String(userPercentage.manualPreviousBalance)) || 0
          : 0;
        
        const calculatedAmount = userPercentage.calculatedAmount || 0;
        const receivedAmount = userPercentage.receivedAmount || 0;
        
        // Накопичений баланс + нараховано + manualPreviousBalance - виплати
        const monthlyBalance = cumulativeBalance + calculatedAmount + manualPreviousBalance - receivedAmount;
        
        // Оновлюємо накопичений баланс для наступного місяця
        cumulativeBalance = monthlyBalance;
        
        console.log(`  Monthly balance calculation: ${cumulativeBalance} + ${calculatedAmount} + ${manualPreviousBalance} - ${receivedAmount} = ${monthlyBalance}`);
        
        // Додаємо нараховану суму за місяць до загального підрахунку
        totalPercentageBalance += calculatedAmount;
        
        // Додаємо manualPreviousBalance до загального підрахунку
        totalPercentageBalance += manualPreviousBalance;
        
        // Віднімаємо виплати
        if (userPercentage.payments && Array.isArray(userPercentage.payments)) {
          for (const payment of userPercentage.payments) {
            totalPayments += payment.amount || 0;
          }
          console.log(`  Total payments: ${totalPayments}`);
        }
      } else {
        console.log(`Дані користувача не знайдено у цій відомості`);
      }
    }

    // Додаємо загальні винагороди за аукціони (за весь час)
    // totalAuctionRewards вже отримано вище

    const totalBalance = totalPercentageBalance + totalAuctionRewards - totalPayments;

    console.log(`\nФінальний розрахунок:`);
    console.log(`  Total Percentage Balance: ${totalPercentageBalance}`);
    console.log(`  Total Auction Rewards: ${totalAuctionRewards}`);
    console.log(`  Total Payments: ${totalPayments}`);
    console.log(`  Final Balance: ${totalBalance}`);

    return NextResponse.json({
      totalPercentageBalance,
      totalAuctionRewards,
      totalPayments,
      totalBalance,
      currentYear,
      currentMonth
    });

  } catch (error: any) {
    console.error('Помилка отримання повного балансу:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}
