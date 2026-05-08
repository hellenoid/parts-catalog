/**
 * Утиліти для розрахунків даних продажів
 * Використовується в SalesReportModal та API payroll/earnings
 */

export interface SaleItem {
  price1?: number;
  price2?: number;
  price?: number;
  quantity?: number;
  returnedQuantity?: number;
  priceExtra?: number;
  priceExtraPlus?: number;
  pricePercent?: number;
}

export interface SalesData {
  ordersCount: number;
  sum1: number;
  sum2: number;
  extra: number;
  total: number;
  percent1Amount: number;
  percent2Amount: number;
  zarobitok: number;
}

/**
 * Розраховує ефективну кількість товару з урахуванням повернень
 */
export function getEffectiveQuantity(item: SaleItem): number {
  return (item.quantity || 1) - (item.returnedQuantity || 0);
}

/**
 * Розраховує суму #1 для товару
 */
export function calculateSum1(item: SaleItem): number {
  const price1 = item.price1 ?? item.price ?? 0;
  const effectiveQuantity = getEffectiveQuantity(item);
  return price1 * Math.max(0, effectiveQuantity);
}

/**
 * Розраховує суму #2 для товару
 */
export function calculateSum2(item: SaleItem): number {
  const price2 = item.price2 ?? 0;
  const effectiveQuantity = getEffectiveQuantity(item);
  return price2 * Math.max(0, effectiveQuantity);
}

/**
 * Розраховує екстра для товару
 */
export function calculateExtra(item: SaleItem): number {
  const priceExtra = item.priceExtra ?? 0;
  const effectiveQuantity = getEffectiveQuantity(item);
  return priceExtra * Math.max(0, effectiveQuantity);
}

/**
 * Розраховує екстра плюс для товару
 */
export function calculateExtraPlus(item: SaleItem): number {
  const priceExtraPlus = item.priceExtraPlus ?? 0;
  const effectiveQuantity = getEffectiveQuantity(item);
  return priceExtraPlus * Math.max(0, effectiveQuantity);
}

/**
 * Розраховує відсоток #1 для товару
 */
export function calculatePercent1Amount(item: SaleItem): number {
  const price1 = item.price1 ?? item.price ?? 0;
  const pricePercent = item.pricePercent ?? 7;
  const percent = pricePercent / 100;
  const effectiveQuantity = getEffectiveQuantity(item);
  return price1 * percent * Math.max(0, effectiveQuantity);
}

/**
 * Розраховує відсоток #2 для товару
 */
export function calculatePercent2Amount(item: SaleItem): number {
  const price2 = item.price2 ?? 0;
  const pricePercent = item.pricePercent ?? 7;
  const percent = pricePercent / 100;
  const effectiveQuantity = getEffectiveQuantity(item);
  return price2 * percent * Math.max(0, effectiveQuantity); // ВАЖЛИВО: як у замовленні - від price2
}

/**
 * Розраховує заробіток для товару
 */
export function calculateZarobitok(item: SaleItem): number {
  const effectiveQuantity = getEffectiveQuantity(item);
  return 10 * Math.max(0, effectiveQuantity); // 10 грн за одиницю
}

/**
 * Розраховує загальну суму для товару
 */
export function calculateTotal(item: SaleItem): number {
  return calculateSum1(item) + calculateSum2(item) + calculateExtra(item) + calculateExtraPlus(item);
}

/**
 * Обробляє масив товарів і оновлює дані продажів
 */
export function processSaleItems(items: SaleItem[], data: SalesData): void {
  if (!items || !Array.isArray(items)) return;

  items.forEach((item) => {
    data.sum1 += calculateSum1(item);
    data.sum2 += calculateSum2(item);
    data.extra += calculateExtra(item);
    data.total += calculateTotal(item);
    data.percent1Amount += calculatePercent1Amount(item);
    data.percent2Amount += calculatePercent2Amount(item);
    data.zarobitok += calculateZarobitok(item);
  });
}

/**
 * Створює порожній об'єкт даних продажів
 */
export function createEmptySalesData(): SalesData {
  return {
    ordersCount: 0,
    sum1: 0,
    sum2: 0,
    extra: 0,
    total: 0,
    percent1Amount: 0,
    percent2Amount: 0,
    zarobitok: 0,
  };
}

/** Ключ агрегації «Сайт» у звіті по продажах (розподіл сайт / відповідальний) */
export const SALES_REPORT_WEBSITE_ROW_KEY = '__website__';

/**
 * Накопичує для рядка «Сайт»: Сума #1, #2, % #1, % #2 (без Екстра та Заробітку).
 * Після виклику встановіть total = sum1 + sum2, extra = 0, zarobitok = 0.
 */
export function accumulateWebsiteSplitRowFromItems(
  items: SaleItem[] | undefined | null,
  data: SalesData
): void {
  if (!items || !Array.isArray(items)) return;
  items.forEach((item) => {
    data.sum1 += calculateSum1(item);
    data.sum2 += calculateSum2(item);
    data.percent1Amount += calculatePercent1Amount(item);
    data.percent2Amount += calculatePercent2Amount(item);
  });
}

/**
 * Екстра та сума відсотків (#%1 + #%2) по рядках товару — для розподілу «Сайт» / відповідальний.
 */
export function sumExtraAndPercentPartsFromItems(
  items: SaleItem[] | undefined | null
): { extraSum: number; percentSum: number } {
  let extraSum = 0;
  let percentSum = 0;
  if (!items || !Array.isArray(items)) {
    return { extraSum: 0, percentSum: 0 };
  }
  items.forEach((item) => {
    extraSum += calculateExtra(item);
    percentSum += calculatePercent1Amount(item) + calculatePercent2Amount(item);
  });
  return { extraSum, percentSum };
}
