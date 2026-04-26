const { MongoClient } = require('mongodb');

async function checkAprilRates() {
  const client = new MongoClient(process.env.MONGODB_URI || 'mongodb+srv://hellen:iq4B3aXgQh@atlascluster.8mrmrek.mongodb.net/catalog');
  
  try {
    await client.connect();
    const db = client.db('catalog');
    const collection = db.collection('currencyrates');
    
    // Квітень 2026
    const aprilStart = new Date('2026-04-01T00:00:00.000Z');
    const aprilEnd = new Date('2026-04-30T23:59:59.999Z');
    
    console.log('🔍 Перевіряю курси за Квітень 2026...');
    console.log('Діапазон:', aprilStart.toISOString(), 'до', aprilEnd.toISOString());
    
    const aprilRates = await collection.find({
      date: { $gte: aprilStart, $lte: aprilEnd }
    }).sort({ date: 1 }).toArray();
    
    console.log('📊 Знайдено курсів за Квітень:', aprilRates.length);
    
    if (aprilRates.length > 0) {
      console.log('📋 Список курсів:');
      aprilRates.forEach((rate, index) => {
        console.log(`${index + 1}. ${rate.date.toISOString().split('T')[0]} - ${rate.currency}: купівля ${rate.buyRate}, продаж ${rate.sellRate}`);
      });
    } else {
      console.log('❌ Курсів за Квітень не знайдено');
    }
    
    // Перевіримо всі курси в базі
    const allRates = await collection.find({}).sort({ date: -1 }).limit(10).toArray();
    console.log('\n📊 Останні курси в базі:');
    allRates.forEach((rate, index) => {
      console.log(`${index + 1}. ${rate.date.toISOString().split('T')[0]} - ${rate.currency}`);
    });
    
    // Перевіримо чи є взагалі якісь курси
    const totalCount = await collection.countDocuments();
    console.log('\n📊 Загальна кількість курсів у базі:', totalCount);
    
  } catch (error) {
    console.error('❌ Помилка:', error);
  } finally {
    await client.close();
  }
}

checkAprilRates();
