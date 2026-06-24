import Sale from '@/app/api/models/Sale';
import SystemConfig from '@/app/api/models/SystemConfig';

function readOrdCounter(config: Record<string, unknown> | null | undefined, year: number): number | undefined {
  if (!config) {
    return undefined;
  }

  const yearKey = String(year);
  const counters = config.lastOrdNumbers as Record<string, number> | Map<string, number> | undefined;

  if (counters instanceof Map) {
    const value = counters.get(yearKey);
    return typeof value === 'number' ? value : undefined;
  }

  if (counters && typeof counters === 'object') {
    const value = counters[yearKey];
    return typeof value === 'number' ? value : undefined;
  }

  return undefined;
}

export async function getMaxOrdNumberFromSales(year: number): Promise<number> {
  const sales = await Sale.find({
    saleNumber: { $regex: `^#?${year}-ORD\\d+$`, $options: 'i' },
  })
    .select('saleNumber')
    .lean();

  let max = 0;
  for (const sale of sales) {
    const match = String(sale.saleNumber).match(/ORD(\d+)$/i);
    if (match) {
      max = Math.max(max, parseInt(match[1], 10));
    }
  }

  return max;
}

export async function generateUniqueSaleNumber(year: number): Promise<string> {
  const counterKey = `lastOrdNumbers.${year}`;
  const maxFromSales = await getMaxOrdNumberFromSales(year);

  await SystemConfig.updateOne(
    {},
    { $max: { [counterKey]: maxFromSales } },
    { upsert: true }
  );

  const updatedConfig = await SystemConfig.findOneAndUpdate(
    {},
    { $inc: { [counterKey]: 1 } },
    { new: true, lean: true, upsert: true }
  );

  let nextNum = readOrdCounter(updatedConfig, year);

  if (typeof nextNum !== 'number' || nextNum <= maxFromSales) {
    nextNum = maxFromSales + 1;
    await SystemConfig.updateOne(
      {},
      { $set: { [counterKey]: nextNum } }
    );
  }

  return `#${year}-ORD${nextNum}`;
}

export async function bumpOrdCounterAfterDuplicate(year: number, duplicateMessage: string): Promise<void> {
  const match = duplicateMessage.match(/ORD(\d+)/i);
  if (!match) {
    return;
  }

  const conflictNum = parseInt(match[1], 10);
  await SystemConfig.updateOne(
    {},
    { $set: { [`lastOrdNumbers.${year}`]: conflictNum } }
  );
}
