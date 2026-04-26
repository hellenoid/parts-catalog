require('dotenv').config({ path: require('path').resolve(process.cwd(), '.env.local') });
const mongoose = require('mongoose');

async function testAPI() {
  const MONGODB_URI = process.env.MONGODB_URI || process.env.DATABASE_URL || '';
  if (!MONGODB_URI) {
    console.error('❌ MONGODB_URI не знайдено');
    return;
  }

  try {
    let connectionUri = MONGODB_URI;
    if (MONGODB_URI.startsWith('mongodb+srv://')) {
      const match = MONGODB_URI.match(/mongodb\+srv:\/\/([^:]+):([^@]+)@([^/]+)\/([^?]+)(\?.*)?/);
      if (match) {
        const [, username, password, hostname, database, queryString] = match;
        connectionUri = `mongodb://${username}:${password}@ac-vlewxpj-shard-00-00.mgcijwx.mongodb.net:27017,ac-vlewxpj-shard-00-01.mgcijwx.mongodb.net:27017,ac-vlewxpj-shard-00-02.mgcijwx.mongodb.net:27017/${database}?retryWrites=true&w=majority&authSource=admin&tls=true`;
      }
    }

    await mongoose.connect(connectionUri);
    console.log('✅ Підключено до MongoDB');
    
    const db = mongoose.connection.db;
    const collection = db.collection('currencyrates');
    
    // Тестуємо API логіку для 2026-04-01
    const targetDate = new Date('2026-04-01');
    const startOfDay = new Date(targetDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setUTCHours(23, 59, 59, 999);
    
    console.log('\n🔍 Тестуємо API логіку для 2026-04-01...');
    console.log('Діапазон:', startOfDay.toISOString(), 'до', endOfDay.toISOString());
    
    const rates = await collection.find({
      date: { $gte: startOfDay, $lte: endOfDay }
    }).sort({ date: -1 }).toArray();
    
    console.log('📊 Знайдено курсів:', rates.length);
    
    if (rates.length > 0) {
      console.log('📋 Курси:');
      rates.forEach((rate, index) => {
        console.log(`${index + 1}. ${rate.currency}: купівля ${rate.buyRate}, продаж ${rate.sellRate}`);
      });
      
      // Формуємо rateMap як в API
      const rateMap = {};
      rates.forEach(rate => {
        if (rate.currency === 'USD') {
          rateMap[rate.currency] = rate.buyRate;
        } else {
          rateMap[rate.currency] = rate.sellRate;
        }
      });
      
      console.log('\n📋 RateMap для API відповіді:');
      console.log(JSON.stringify(rateMap, null, 2));
    }
    
    await mongoose.disconnect();
    console.log('\n✅ Тест завершено');
    
  } catch (error) {
    console.error('❌ Помилка:', error);
    await mongoose.disconnect();
  }
}

testAPI();
