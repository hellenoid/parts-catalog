/**
 * Скрипт для перевірки та оновлення поля priceChangedAt в базі даних
 */

import { MongoClient } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('MONGODB_URI environment variable is not set');
  process.exit(1);
}

if (typeof MONGODB_URI !== 'string') {
  console.error('MONGODB_URI must be a string');
  process.exit(1);
}

async function main() {
  const client = new MongoClient(MONGODB_URI as string);
  try {
    await client.connect();
    console.log('Connected to MongoDB');

    const db = client.db();
    const partsCollection = db.collection('parts');

    // Перевіряємо наявність поля priceChangedAt в схемі
    console.log('\n=== Перевірка поля priceChangedAt ===');

    // Отримуємо приклад запису
    const samplePart = await partsCollection.findOne({});
    if (!samplePart) {
      console.log('Немає записів в колекції parts');
      return;
    }

    console.log('Приклад запису:', {
      _id: samplePart._id,
      itemNumber: samplePart.itemNumber,
      hasPriceChangedAt: 'priceChangedAt' in samplePart,
      priceChangedAt: samplePart.priceChangedAt,
      createdAt: samplePart.createdAt
    });

    // Підраховуємо записи з полем priceChangedAt
    const withPriceChangedAt = await partsCollection.countDocuments({
      priceChangedAt: { $exists: true, $ne: null }
    });
    const total = await partsCollection.countDocuments();

    console.log(`\nЗаписів з priceChangedAt: ${withPriceChangedAt} / ${total}`);

    // Отримуємо кілька записів для перегляду
    const parts = await partsCollection.find({}).limit(5).toArray();
    console.log('\nПерші 5 записів:');
    parts.forEach((part: any) => {
      console.log(`- ${part.itemNumber}: priceChangedAt = ${part.priceChangedAt || 'null'}`);
    });

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await client.close();
  }
}

main();
