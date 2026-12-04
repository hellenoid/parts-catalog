import Sale from '../api/models/Sale';
import User from '../api/models/User';
import { calculateSum1, calculateSum2, sumExtraAndPercentPartsFromItems } from '../../lib/sales-calculations';

interface ReportData {
  userId: string;
  userName: string;
  ordersCount: number;
  sum1: number;
  sum2: number;
  extra: number;
  total: number;
  percent1Amount: number; // Сума % #1 в доларах
  percent2Amount: number; // Сума % #2 в доларах
  zapobitok: number; // Запобіток = % #1 + % #2 + Екстра
}

export async function calculateUserReportData(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<ReportData | null> {
  try {
    // Отримуємо всі продажі за період з пагінацією для отримання всіх записів
    let allSales: any[] = [];
    let skip = 0;
    const pageSize = 1000;
    let hasMore = true;
    
    while (hasMore) {
      const sales = await Sale.find({
        saleDate: {
          $gte: startDate,
          $lte: endDate
        }
      })
      .skip(skip)
      .limit(pageSize)
      .lean();

      if (sales.length === 0) {
        hasMore = false;
      } else {
        allSales = allSales.concat(sales);
        skip += pageSize;
        
        // Якщо отримали менше записів, ніж розмір сторінки, це остання сторінка
        if (sales.length < pageSize) {
          hasMore = false;
        }
      }
    }

    // Нормалізуємо userId для порівняння
    const normalizedUserId = userId.trim();

    // Ініціалізуємо дані
    let ordersCount = 0;
    let sum1 = 0;
    let sum2 = 0;
    let extra = 0;
    let total = 0;
    let percent1Amount = 0;
    let percent2Amount = 0;
    let zapobitok = 0;

    let percentPartsFromWebsiteSplitSales = 0;

    // Обробляємо продажі (ТОЧНО як у звітах)
    allSales.forEach((sale: any) => {
      // Нормалізуємо responsibleUserId (ТОЧНО як у звітах)
      let responsibleId: string = '__no_responsible__';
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

      // Перевіряємо, чи цей продаж належить користувачеві
      if (responsibleId.trim() !== normalizedUserId) {
        return;
      }

      const lineItems =
        sale.saleItems?.length > 0
          ? sale.saleItems
          : sale.manualItems?.length > 0
            ? sale.manualItems
            : [];

      if (sale.websiteSalesSplit) {
        const { extraSum, percentSum } = sumExtraAndPercentPartsFromItems(lineItems as any);
        extra += extraSum;
        percentPartsFromWebsiteSplitSales += percentSum;

        // Додаємо суми продажів (#1 та #2) до профілю відповідального,
        // щоб "Продано на суму" відображало й суми з угод «Сайт»
        lineItems.forEach((item: any) => {
          sum1 += calculateSum1(item);
          sum2 += calculateSum2(item);
        });
        // Додаємо відсотки з Сайт замовлень до загальних відсотків для коректного відображення в профілі
        // Розподіляємо пропорційно між percent1Amount та percent2Amount на основі sum1 та sum2
        const totalSum = sum1 + sum2;
        if (totalSum > 0) {
          const ratio1 = sum1 / totalSum;
          const ratio2 = sum2 / totalSum;
          percent1Amount += percentSum * ratio1;
          percent2Amount += percentSum * ratio2;
        } else {
          // Якщо sum1 та sum2 порожні, додаємо порівну
          percent1Amount += percentSum / 2;
          percent2Amount += percentSum / 2;
        }
        return;
      }

      ordersCount += 1;

      // Обробляємо saleItems (використовуємо ТОЧНО таку ж логіку як у звітах)
      // ВАЖЛИВО: saleItems вже містить всі товари, включно з доданими вручну
      // manualItems - це тільки копія для сумісності, тому не обробляємо їх окремо
      if (sale.saleItems && Array.isArray(sale.saleItems)) {
        sale.saleItems.forEach((item: any) => {
          // Сума #1 (ТОЧНО як у звітах)
          const price1 = item.price1 ?? item.price ?? 0;
          const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
          sum1 += price1 * Math.max(0, effectiveQuantity);

          // Сума #2 (ТОЧНО як у звітах)
          const price2 = item.price2 ?? 0;
          sum2 += price2 * Math.max(0, effectiveQuantity);

          // Екстра (ТОЧНО як у звітах)
          const priceExtra = item.priceExtra ?? 0;
          extra += priceExtra * Math.max(0, effectiveQuantity);

          // % від продажу #1 (ТОЧНО як у звітах)
          const percentValue = item.pricePercent ?? 7;
          const percent = percentValue / 100;
          percent1Amount += price1 * percent * Math.max(0, effectiveQuantity);

          // % від продажу #2 (ТОЧНО як у звітах)
          percent2Amount += price2 * percent * Math.max(0, effectiveQuantity);
        });
      }

      // Якщо saleItems немає або порожнє, використовуємо manualItems (для старих замовлень)
      // Але перевіряємо, щоб не рахувати двічі
      if ((!sale.saleItems || sale.saleItems.length === 0) && sale.manualItems && Array.isArray(sale.manualItems)) {
        sale.manualItems.forEach((item: any) => {
          // Сума #1
          const price1 = item.price1 ?? item.price ?? 0;
          const qty = item.quantity || 1;
          sum1 += price1 * qty;

          // Сума #2
          const price2 = item.price2 ?? 0;
          sum2 += price2 * qty;

          // Екстра
          const priceExtra = item.priceExtra ?? 0;
          extra += priceExtra * qty;

          // % від продажу #1
          const percentValue = item.pricePercent ?? 7;
          const percent = percentValue / 100;
          percent1Amount += price1 * percent * qty;

          // % від продажу #2
          percent2Amount += price2 * percent * qty;
        });
      }
    });

    // Розраховуємо total та zapobitok (ТОЧНО як у звітах)
    total = sum1 + sum2;
    // Відсотки з Сайт замовлень тепер включені в percent1Amount та percent2Amount,
    // тому не додаємо percentPartsFromWebsiteSplitSales окремо
    zapobitok = percent1Amount + percent2Amount + extra;

    // Немає ні власних замовлень, ні нарахування з угод «Сайт»
    if (ordersCount === 0 && zapobitok === 0) {
      return null;
    }

    return {
      userId: normalizedUserId,
      userName: '', // Буде заповнено на рівні API
      ordersCount,
      sum1,
      sum2,
      extra,
      total,
      percent1Amount,
      percent2Amount,
      zapobitok
    };
  } catch (error) {
    console.error('Помилка розрахунку даних звіту для користувача:', error);
    throw error;
  }
}
