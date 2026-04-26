import { MongoClient } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || '';

async function checkData() {
  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    console.log('Підключено до MongoDB');

    const db = client.db('parts-catalog');
    
    // Перевіряємо кількість записів
    const partsCount = await db.collection('parts').countDocuments();
    const brandsCount = await db.collection('brands').countDocuments();

    console.log(`Кількість запчастин: ${partsCount}`);
    console.log(`Кількість брендів: ${brandsCount}`);

    // Отримуємо останній доданий запис
    const lastPart = await db.collection('parts').findOne({}, { sort: { _id: -1 } });
    console.log('\nОстанній доданий запис:');
    console.log(JSON.stringify(lastPart, null, 2));

  } catch (error) {
    console.error('Помилка:', error);
  } finally {
    await client.close();
  }
}

checkData(); 