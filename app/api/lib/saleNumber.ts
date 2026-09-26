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
  // Aggregation замість завантаження всіх saleNumber у пам'ять
  const result = await Sale.aggregate([
    {
      $match: {
        saleNumber: { $regex: `^#?${year}-ORD\\d+$`, $options: 'i' },
      },
    },
    {
      $project: {
        ordNum: {
          $convert: {
            input: {
              $arrayElemAt: [
                { $split: [{ $toUpper: '$saleNumber' }, 'ORD'] },
                1,
              ],
            },
            to: 'int',
            onError: 0,
            onNull: 0,
          },
        },
      },
    },
    {
      $group: {
        _id: null,
        max: { $max: '$ordNum' },
      },
    },
  ]);

  return result[0]?.max ?? 0;
}

export async function generateUniqueSaleNumber(year: number): Promise<string> {
  const counterKey = `lastOrdNumbers.${year}`;

  // Спочатку пробуємо інкремент існуючого лічильника — без повного скану sales
  const existingConfig = await SystemConfig.findOne({}).select('lastOrdNumbers').lean();
  const existingCounter = readOrdCounter(existingConfig as Record<string, unknown> | null, year);

  if (typeof existingCounter === 'number' && existingCounter > 0) {
    const updatedConfig = await SystemConfig.findOneAndUpdate(
      {},
      { $inc: { [counterKey]: 1 } },
      { new: true, lean: true, upsert: true }
    );
    const nextNum = readOrdCounter(updatedConfig as Record<string, unknown> | null, year);
    if (typeof nextNum === 'number' && nextNum > 0) {
      return `#${year}-ORD${nextNum}`;
    }
  }

  // Fallback: лічильника немає — один раз синхронізуємо з max у sales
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

  let nextNum = readOrdCounter(updatedConfig as Record<string, unknown> | null, year);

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
