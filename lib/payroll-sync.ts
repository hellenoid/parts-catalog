import mongoose from 'mongoose';
import Payroll from '@/app/api/models/Payroll';
import User from '@/app/api/models/User';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import { calculateMonthlyEarnings } from './monthly-earnings';
import { SALES_REPORT_WEBSITE_ROW_KEY } from './sales-calculations';

const NO_RESPONSIBLE_KEY = '__no_responsible__';

function normalizeUserId(userId: unknown): string {
  if (!userId) return '';
  if (typeof userId === 'object' && userId !== null && '_id' in (userId as object)) {
    return String((userId as { _id: unknown })._id).trim();
  }
  if (userId instanceof mongoose.Types.ObjectId) {
    return userId.toString().trim();
  }
  return String(userId).trim();
}

function calculateReceivedAmount(payments: any[] | undefined): number {
  if (!payments || !Array.isArray(payments)) return 0;
  return payments.reduce((sum, payment) => sum + (parseFloat(String(payment.amount)) || 0), 0);
}

function getPreviousPeriod(year: number, month: number) {
  let previousMonth = month - 1;
  let previousYear = year;
  if (previousMonth === 0) {
    previousMonth = 12;
    previousYear = year - 1;
  }
  return { year: previousYear, month: previousMonth };
}

export async function syncPayrollPercentageForMonth(year: number, month: number): Promise<void> {
  await connectToDatabase();

  const earnings = await calculateMonthlyEarnings(year, month);
  const eligibleEarnings = earnings.filter(
    (earning) =>
      earning.userId &&
      earning.userId !== NO_RESPONSIBLE_KEY &&
      earning.userId !== SALES_REPORT_WEBSITE_ROW_KEY
  );

  const { year: previousYear, month: previousMonth } = getPreviousPeriod(year, month);
  const previousPayroll = await Payroll.findOne({ year: previousYear, month: previousMonth }).lean();
  let payroll = await Payroll.findOne({ year, month });

  if (!payroll && eligibleEarnings.length === 0) {
    return;
  }

  if (!payroll) {
    payroll = new Payroll({
      year,
      month,
      users: [],
      percentageUsers: [],
    });
  }

  const previousPayrollData: any = previousPayroll;
  const earningsUserIds = eligibleEarnings.map((earning) => String(earning.userId).trim());

  for (const earning of eligibleEarnings) {
    const earningUserId = String(earning.userId).trim();
    const calculatedAmount = earning.zarobitok || 0;

    let previousBalance = 0;
    const previousUserData = previousPayrollData?.percentageUsers?.find((pu: any) => {
      return normalizeUserId(pu.userId) === earningUserId;
    });
    if (previousUserData) {
      previousBalance = parseFloat(String(previousUserData.balance)) || 0;
    }

    const existingIndex = (payroll.percentageUsers || []).findIndex((user: any) => {
      return normalizeUserId(user.userId) === earningUserId;
    });

    if (existingIndex !== -1) {
      const existingUser = payroll.percentageUsers[existingIndex];
      const manualPreviousBalance =
        existingUser.manualPreviousBalance !== undefined && existingUser.manualPreviousBalance !== null
          ? parseFloat(String(existingUser.manualPreviousBalance)) || 0
          : 0;
      const payments =
        existingUser.payments && Array.isArray(existingUser.payments) ? existingUser.payments : [];
      const receivedAmount = calculateReceivedAmount(payments);
      const totalAmount = calculatedAmount + previousBalance + manualPreviousBalance;
      const balance = totalAmount - receivedAmount;

      payroll.percentageUsers[existingIndex] = {
        ...existingUser.toObject?.() ?? existingUser,
        userId: existingUser.userId,
        userName: earning.userName || existingUser.userName,
        calculatedAmount,
        receivedAmount,
        balance,
        payments,
        isActive: existingUser.isActive !== undefined ? existingUser.isActive : true,
        ordersCount: earning.ordersCount || 0,
        percent1Amount: earning.percent1Amount || 0,
        percent2Amount: earning.percent2Amount || 0,
        extra: earning.extra || 0,
        manualPreviousBalance,
      };
      continue;
    }

    const dbUser = await User.findById(earning.userId).select('_id name');
    if (!dbUser) continue;

    const totalAmount = calculatedAmount + previousBalance;
    payroll.percentageUsers.push({
      userId: dbUser._id,
      userName: dbUser.name || earning.userName || `User_${dbUser._id}`,
      calculatedAmount,
      receivedAmount: 0,
      balance: totalAmount,
      payments: [],
      isActive: true,
      ordersCount: earning.ordersCount || 0,
      percent1Amount: earning.percent1Amount || 0,
      percent2Amount: earning.percent2Amount || 0,
      extra: earning.extra || 0,
      manualPreviousBalance: 0,
    });
  }

  payroll.percentageUsers = (payroll.percentageUsers || []).filter((user: any) => {
    const userId = normalizeUserId(user.userId);
    if (earningsUserIds.includes(userId)) {
      return true;
    }

    const hasPayments = user.payments && Array.isArray(user.payments) && user.payments.length > 0;
    const hasManualBalance = (user.manualPreviousBalance || 0) > 0;
    const hasReceivedAmount = (user.receivedAmount || 0) > 0;
    return hasPayments || hasManualBalance || hasReceivedAmount;
  });

  payroll.updatedAt = new Date();
  payroll.markModified('percentageUsers');
  await payroll.save();
}

export async function syncPayrollForSaleDates(
  ...saleDates: Array<Date | string | null | undefined>
): Promise<void> {
  const periods = new Set<string>();

  for (const saleDate of saleDates) {
    if (!saleDate) continue;
    const date = new Date(saleDate);
    if (Number.isNaN(date.getTime())) continue;
    periods.add(`${date.getFullYear()}_${date.getMonth() + 1}`);
  }

  for (const period of periods) {
    const [year, month] = period.split('_').map(Number);
    try {
      await syncPayrollPercentageForMonth(year, month);
    } catch (error) {
      console.error(`Помилка синхронізації payroll для ${year}-${month}:`, error);
    }
  }
}
