import { NextRequest, NextResponse } from 'next/server';
import { Sale } from '../../models/Sale';
import { User } from '../../models/User';
import {
  processSaleItems,
  createEmptySalesData,
  SalesData,
  SALES_REPORT_WEBSITE_ROW_KEY,
  accumulateWebsiteSplitRowFromItems,
  sumExtraAndPercentPartsFromItems,
} from '../../../../lib/sales-calculations';
import { verifyToken } from '../../lib/auth';
import { connectToDatabase } from '../../../lib/mongodb';
import mongoose from 'mongoose';

interface ReportData extends SalesData {
  userId: string;
  userName: string;
  websiteSplitPercentSum: number;
} // Заробіток = % #1 + % #2 + Екстра (+ відсотки з «Сайт» поза колонками %)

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
    if (!user || !user.permissions?.tools) {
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

    // Визначаємо діапазон дат для місяця
    const startDate = new Date(yearNum, monthNum - 1, 1);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(yearNum, monthNum, 0, 23, 59, 59, 999);

    // Отримуємо всі продажі за період
    const sales = await Sale.find({
      saleDate: {
        $gte: startDate,
        $lte: endDate
      }
    }).lean();

    // Отримуємо всіх активних користувачів
    const users = await User.find({ isActive: true }).select('_id name').lean();

    // Групуємо дані по користувачах
    const groupedByUser = new Map<string, ReportData>();

    // Ініціалізуємо дані для всіх користувачів
    users.forEach((user: any) => {
      groupedByUser.set(user._id.toString(), {
        userId: user._id.toString(),
        userName: user.name,
        ...createEmptySalesData(),
        websiteSplitPercentSum: 0,
      });
    });

    // Додаємо запис для замовлень без відповідального
    const noResponsibleKey = '__no_responsible__';
    if (!groupedByUser.has(noResponsibleKey)) {
      groupedByUser.set(noResponsibleKey, {
        userId: noResponsibleKey,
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

    // Спочатку збираємо всі унікальні responsibleUserId, яких немає в активних користувачах
    const missingUserIds = new Set<string>();
    sales.forEach((sale: any) => {
      let responsibleId: string = noResponsibleKey;
      if (sale.responsibleUserId) {
        if (typeof sale.responsibleUserId === 'object') {
          if (sale.responsibleUserId._id) {
            responsibleId = sale.responsibleUserId._id.toString();
          } else if (sale.responsibleUserId.toString) {
            responsibleId = sale.responsibleUserId.toString();
          }
        } else {
          responsibleId = String(sale.responsibleUserId);
        }
      }
      
      if (responsibleId !== noResponsibleKey && !groupedByUser.has(responsibleId)) {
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
    
    // Завантажуємо всіх користувачів, яких не знайдено в активних
    const allUsersMap = new Map<string, string>();
    if (missingUserIds.size > 0) {
      // Фільтруємо ID, щоб уникнути __no_responsible__ та інших не-ObjectId значень
      const validUserIds = Array.from(missingUserIds).filter(id => 
        id !== noResponsibleKey && 
        id.trim() !== '' && 
        mongoose.Types.ObjectId.isValid(id)
      );
      
      let allUsers: any[] = [];
      if (validUserIds.length > 0) {
        allUsers = await User.find({ 
          _id: { $in: validUserIds.map(id => new mongoose.Types.ObjectId(id)) }
        }).select('_id name').lean();
      }
      
      allUsers.forEach((u: any) => {
        if (u._id) {
          const userIdStr = u._id.toString ? u._id.toString() : String(u._id);
          allUsersMap.set(userIdStr.trim(), u.name || 'Невідомий');
        }
      });
    }

    // Обробляємо продажі
    sales.forEach((sale: any) => {
      let responsibleId: string = noResponsibleKey;
      if (sale.responsibleUserId) {
        if (typeof sale.responsibleUserId === 'object') {
          if (sale.responsibleUserId._id) {
            responsibleId = sale.responsibleUserId._id.toString();
          } else if (sale.responsibleUserId.toString) {
            responsibleId = sale.responsibleUserId.toString();
          }
        } else {
          responsibleId = String(sale.responsibleUserId);
        }
      }

      let userData = groupedByUser.get(responsibleId);
      if (!userData) {
        // Якщо користувача немає в списку, додаємо його
        let userName = 'Невідомий';
        if (responsibleId !== noResponsibleKey) {
          // Нормалізуємо responsibleId для порівняння
          const normalizedResponsibleId = responsibleId.trim();
          
          // Шукаємо користувача в списку активних, нормалізуючи порівняння
          const foundUser = users.find((u: any) => {
            if (!u._id) return false;
            const userIdStr = u._id.toString ? u._id.toString() : String(u._id);
            return userIdStr.trim() === normalizedResponsibleId;
          });
          
          if (foundUser && foundUser.name) {
            userName = foundUser.name;
          } else {
            // Шукаємо в завантажених користувачах
            const foundName = allUsersMap.get(normalizedResponsibleId);
            if (foundName) {
              userName = foundName;
            }
          }
        } else {
          userName = 'Не обрано';
        }
        
        const newUserData: ReportData = {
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
        // Розподіляємо відсотки з Сайт замовлень між percent1Amount та percent2Amount
        // для коректного відображення в профілі
        const totalSum = data.sum1 + data.sum2;
        if (totalSum > 0) {
          const ratio1 = data.sum1 / totalSum;
          const ratio2 = data.sum2 / totalSum;
          data.percent1Amount += percentSum * ratio1;
          data.percent2Amount += percentSum * ratio2;
        } else {
          // Якщо sum1 та sum2 порожні, додаємо порівну
          data.percent1Amount += percentSum / 2;
          data.percent2Amount += percentSum / 2;
        }
        data.total = data.sum1 + data.sum2;
        data.zarobitok =
          data.percent1Amount +
          data.percent2Amount +
          data.extra;
        return;
      }

      data.ordersCount += 1;

      // Обробляємо saleItems з використанням утиліт (така ж логіка як у SalesReportModal)
      if (sale.saleItems && Array.isArray(sale.saleItems)) {
        processSaleItems(sale.saleItems, data);
      }

      // Якщо saleItems немає або порожнє, використовуємо manualItems (для старих замовлень)
      if ((!sale.saleItems || sale.saleItems.length === 0) && sale.manualItems && Array.isArray(sale.manualItems)) {
        processSaleItems(sale.manualItems, data);
      }

      // Всього = Сума #1 + Сума #2 (без Екстра)
      data.total = data.sum1 + data.sum2;
      
      // Заробіток = % #1 + % #2 + Екстра (відсотки з Сайт замовлень вже включені в percent1Amount та percent2Amount)
      data.zarobitok =
        data.percent1Amount + data.percent2Amount + data.extra;
    });

    // Фільтруємо тільки тих, хто має замовлення
    const result = Array.from(groupedByUser.values())
      .filter((data) => data.ordersCount > 0)
      .sort((a, b) => {
        const siteKey = SALES_REPORT_WEBSITE_ROW_KEY;
        if (a.userId === siteKey && b.userId !== siteKey) return -1;
        if (b.userId === siteKey && a.userId !== siteKey) return 1;
        if (a.userId === noResponsibleKey) return 1;
        if (b.userId === noResponsibleKey) return -1;
        return a.userName.localeCompare(b.userName, 'uk');
      });

    return NextResponse.json({ earnings: result });
  } catch (error: any) {
    console.error('Помилка отримання заробітку:', error);
    return NextResponse.json(
      { error: error.message || 'Помилка отримання заробітку' },
      { status: 500 }
    );
  }
}
