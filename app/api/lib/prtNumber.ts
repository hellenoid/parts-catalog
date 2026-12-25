import Sale from '@/app/api/models/Sale';
import SystemConfig from '@/app/api/models/SystemConfig';

const PRT_REGEX = '^PRT-\\d+$';

export async function getMaxPrtNumberFromAllSales(): Promise<number> {
  // Агрегація в MongoDB: рахуємо maximum прямо в базі, не вивантажуючи документи в Node.js
  const result = await Sale.aggregate([
    {
      $match: {
        $or: [
          { 'saleItems.itemNumber': { $regex: PRT_REGEX, $options: 'i' } },
          { 'manualItems.itemNumber': { $regex: PRT_REGEX, $options: 'i' } },
        ],
      },
    },
    {
      $project: {
        itemNumbers: {
          $concatArrays: [
            { $ifNull: ['$saleItems.itemNumber', []] },
            { $ifNull: ['$manualItems.itemNumber', []] },
          ],
        },
      },
    },
    { $unwind: '$itemNumbers' },
    { $match: { itemNumbers: { $regex: PRT_REGEX, $options: 'i' } } },
    {
      $project: {
        num: { $toInt: { $arrayElemAt: [{ $split: ['$itemNumbers', '-'] }, 1] } },
      },
    },
    { $group: { _id: null, max: { $max: '$num' } } },
  ]);

  return result[0]?.max ?? 0;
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
