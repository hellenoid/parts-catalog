import mongoose from 'mongoose';
import { Sale } from '@/app/api/models/Sale';
import { User } from '@/app/api/models/User';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import {
  processSaleItems,
  createEmptySalesData,
  SalesData,
  SALES_REPORT_WEBSITE_ROW_KEY,
  accumulateWebsiteSplitRowFromItems,
  sumExtraAndPercentPartsFromItems,
} from './sales-calculations';

export interface MonthlyEarningData extends SalesData {
  userId: string;
  userName: string;
  websiteSplitPercentSum: number;
}

const NO_RESPONSIBLE_KEY = '__no_responsible__';

function resolveResponsibleId(sale: any): string {
  if (!sale.responsibleUserId) return NO_RESPONSIBLE_KEY;

  if (typeof sale.responsibleUserId === 'object') {
    if (sale.responsibleUserId._id) {
      return sale.responsibleUserId._id.toString();
    }
    if (sale.responsibleUserId.toString) {
      return sale.responsibleUserId.toString();
    }
  }

  return String(sale.responsibleUserId);
}

export async function calculateMonthlyEarnings(
  yearNum: number,
  monthNum: number
): Promise<MonthlyEarningData[]> {
  await connectToDatabase();

  const startDate = new Date(yearNum, monthNum - 1, 1);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(yearNum, monthNum, 0, 23, 59, 59, 999);

  const sales = await Sale.find({
    saleDate: {
      $gte: startDate,
      $lte: endDate,
    },
  }).lean();

  const users = await User.find({ isActive: true }).select('_id name').lean();
  const groupedByUser = new Map<string, MonthlyEarningData>();

  users.forEach((user: any) => {
    groupedByUser.set(user._id.toString(), {
      userId: user._id.toString(),
      userName: user.name,
      ...createEmptySalesData(),
      websiteSplitPercentSum: 0,
    });
  });

  if (!groupedByUser.has(NO_RESPONSIBLE_KEY)) {
    groupedByUser.set(NO_RESPONSIBLE_KEY, {
      userId: NO_RESPONSIBLE_KEY,
      userName: 'Не обрано',
      ...createEmptySalesData(),
      websiteSplitPercentSum: 0,
    });
  }

  groupedByUser.set(SALES_REPORT_WEBSITE_ROW_KEY, {
    userId: SALES_REPORT_WEBSITE_ROW_KEY,
    userName: 'Сайт',
    ...createEmptySalesData(),
    websiteSplitPercentSum: 0,
  });

  const missingUserIds = new Set<string>();
  sales.forEach((sale: any) => {
    const responsibleId = resolveResponsibleId(sale);

    if (responsibleId !== NO_RESPONSIBLE_KEY && !groupedByUser.has(responsibleId)) {
      const normalizedResponsibleId = responsibleId.trim();
      const foundUser = users.find((u: any) => {
        if (!u._id) return false;
        const userIdStr = u._id.toString ? u._id.toString() : String(u._id);
        return userIdStr.trim() === normalizedResponsibleId;
      });

      if (!foundUser) {
        missingUserIds.add(normalizedResponsibleId);
      }
    }
  });

  const allUsersMap = new Map<string, string>();
  if (missingUserIds.size > 0) {
    const validUserIds = Array.from(missingUserIds).filter(
      (id) => id !== NO_RESPONSIBLE_KEY && id.trim() !== '' && mongoose.Types.ObjectId.isValid(id)
    );

    if (validUserIds.length > 0) {
      const allUsers = await User.find({
        _id: { $in: validUserIds.map((id) => new mongoose.Types.ObjectId(id)) },
      })
        .select('_id name')
        .lean();

      allUsers.forEach((u: any) => {
        if (u._id) {
          const userIdStr = u._id.toString ? u._id.toString() : String(u._id);
          allUsersMap.set(userIdStr.trim(), u.name || 'Невідомий');
        }
      });
    }
  }

  sales.forEach((sale: any) => {
    const responsibleId = resolveResponsibleId(sale);

    let userData = groupedByUser.get(responsibleId);
    if (!userData) {
      let userName = 'Невідомий';
      if (responsibleId !== NO_RESPONSIBLE_KEY) {
        const normalizedResponsibleId = responsibleId.trim();
        const foundUser = users.find((u: any) => {
          if (!u._id) return false;
          const userIdStr = u._id.toString ? u._id.toString() : String(u._id);
          return userIdStr.trim() === normalizedResponsibleId;
        });

        if (foundUser?.name) {
          userName = foundUser.name;
        } else {
          const foundName = allUsersMap.get(normalizedResponsibleId);
          if (foundName) {
            userName = foundName;
          }
        }
      } else {
        userName = 'Не обрано';
      }

      const newUserData: MonthlyEarningData = {
        userId: responsibleId,
        userName,
        ...createEmptySalesData(),
        websiteSplitPercentSum: 0,
      };
      groupedByUser.set(responsibleId, newUserData);
      userData = newUserData;
    }

    const data = groupedByUser.get(responsibleId)!;
    const lineItems =
      sale.saleItems?.length > 0
        ? sale.saleItems
        : sale.manualItems?.length > 0
          ? sale.manualItems
          : [];

    if (sale.websiteSalesSplit) {
      const siteData = groupedByUser.get(SALES_REPORT_WEBSITE_ROW_KEY)!;
      siteData.ordersCount += 1;
      accumulateWebsiteSplitRowFromItems(lineItems as any, siteData);
      siteData.total = siteData.sum1 + siteData.sum2;
      siteData.extra = 0;
      siteData.zarobitok = 0;

      const { extraSum, percentSum } = sumExtraAndPercentPartsFromItems(lineItems as any);
      data.extra += extraSum;
      data.websiteSplitPercentSum += percentSum;

      const totalSum = data.sum1 + data.sum2;
      if (totalSum > 0) {
        const ratio1 = data.sum1 / totalSum;
        const ratio2 = data.sum2 / totalSum;
        data.percent1Amount += percentSum * ratio1;
        data.percent2Amount += percentSum * ratio2;
      } else {
        data.percent1Amount += percentSum / 2;
        data.percent2Amount += percentSum / 2;
      }

      data.total = data.sum1 + data.sum2;
      data.zarobitok = data.percent1Amount + data.percent2Amount + data.extra;
      return;
    }

    data.ordersCount += 1;

    if (sale.saleItems && Array.isArray(sale.saleItems)) {
      processSaleItems(sale.saleItems, data);
    }

    if ((!sale.saleItems || sale.saleItems.length === 0) && sale.manualItems && Array.isArray(sale.manualItems)) {
      processSaleItems(sale.manualItems, data);
    }

    data.total = data.sum1 + data.sum2;
    data.zarobitok = data.percent1Amount + data.percent2Amount + data.extra;
  });

  return Array.from(groupedByUser.values())
    // Включаємо відповідальних лише з нарахуванням з угод «Сайт» (ordersCount = 0).
    .filter((data) => data.ordersCount > 0 || data.zarobitok > 0)
    .sort((a, b) => {
      if (a.userId === SALES_REPORT_WEBSITE_ROW_KEY && b.userId !== SALES_REPORT_WEBSITE_ROW_KEY) return -1;
      if (b.userId === SALES_REPORT_WEBSITE_ROW_KEY && a.userId !== SALES_REPORT_WEBSITE_ROW_KEY) return 1;
      if (a.userId === NO_RESPONSIBLE_KEY) return 1;
      if (b.userId === NO_RESPONSIBLE_KEY) return -1;
      return a.userName.localeCompare(b.userName, 'uk');
    });
}
