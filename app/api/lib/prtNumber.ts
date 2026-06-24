import Sale from '@/app/api/models/Sale';
import SystemConfig from '@/app/api/models/SystemConfig';

function parsePrtNumber(itemNumber: string | undefined | null): number | null {
  if (!itemNumber) {
    return null;
  }
  const match = itemNumber.match(/^PRT-(\d+)$/i);
  if (!match) {
    return null;
  }
  return parseInt(match[1], 10);
}

export async function getMaxPrtNumberFromAllSales(): Promise<number> {
  const sales = await Sale.find({
    $or: [
      { 'saleItems.itemNumber': { $regex: /^PRT-\d+$/i } },
      { 'manualItems.itemNumber': { $regex: /^PRT-\d+$/i } },
    ],
  })
    .select('saleItems.itemNumber manualItems.itemNumber')
    .lean();

  let max = 0;
  for (const sale of sales) {
    const items = [...(sale.saleItems || []), ...(sale.manualItems || [])];
    for (const item of items) {
      const num = parsePrtNumber(item.itemNumber);
      if (num !== null) {
        max = Math.max(max, num);
      }
    }
  }

  return max;
}

export async function getGlobalMaxPrtNumber(): Promise<number> {
  const [fromSales, config] = await Promise.all([
    getMaxPrtNumberFromAllSales(),
    SystemConfig.findOne().lean(),
  ]);

  const fromConfig = config?.lastPrtNumber ?? 0;
  const max = Math.max(fromSales, fromConfig);

  if (max > fromConfig) {
    await SystemConfig.findOneAndUpdate(
      {},
      { $max: { lastPrtNumber: max } },
      { upsert: true }
    );
  }

  return max;
}
