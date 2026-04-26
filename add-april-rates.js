require('dotenv').config({ path: require('path').resolve(process.cwd(), '.env.local') });
const mongoose = require('mongoose');

async function addAprilRates() {
  const MONGODB_URI = process.env.MONGODB_URI || process.env.DATABASE_URL || '';

  if (!MONGODB_URI) {
    console.error('❌ MONGODB_URI не знайдено в змінних середовища');
    return;
  }

  try {
    // Пряме підключення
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
    
    // Додаємо курси за Квітень 2026
    const aprilRates = [
      {
        date: new Date('2026-04-01T00:00:00.000Z'),
        currency: 'USD',
        buyRate: 43.5,
        sellRate: 44.3,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        date: new Date('2026-04-01T00:00:00.000Z'),
        currency: 'EUR',
        buyRate: 50.4,
        sellRate: 51.2,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        date: new Date('2026-04-02T00:00:00.000Z'),
        currency: 'USD',
        buyRate: 43.6,
        sellRate: 44.4,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        date: new Date('2026-04-02T00:00:00.000Z'),
        currency: 'EUR',
        buyRate: 50.5,
        sellRate: 51.3,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        date: new Date('2026-04-03T00:00:00.000Z'),
        currency: 'USD',
        buyRate: 43.7,
        sellRate: 44.5,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        date: new Date('2026-04-03T00:00:00.000Z'),
        currency: 'EUR',
        buyRate: 50.6,
        sellRate: 51.4,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ];
    
    console.log('\n➕ Додаю курси за Квітень 2026...');
    
    for (const rate of aprilRates) {
      try {
        // Перевіряємо чи існує такий курс
        const existing = await collection.findOne({
          date: rate.date,
          currency: rate.currency
        });
        
        if (existing) {
          console.log(`⚠️ Курс за ${rate.date.toISOString().split('T')[0]} - ${rate.currency} вже існує`);
          continue;
        }
        
        // Додаємо новий курс
        const result = await collection.insertOne(rate);
        console.log(`✅ Додано курс: ${rate.date.toISOString().split('T')[0]} - ${rate.currency} (ID: ${result.insertedId})`);
      } catch (error) {
        console.error(`❌ Помилка додавання курсу ${rate.currency} за ${rate.date.toISOString().split('T')[0]}:`, error.message);
      }
    }
    
    // Перевіряємо результат
    const aprilStart = new Date('2026-04-01T00:00:00.000Z');
    const aprilEnd = new Date('2026-04-30T23:59:59.999Z');
    
    const finalAprilRates = await collection.find({
      date: { $gte: aprilStart, $lte: aprilEnd }
    }).sort({ date: 1 }).toArray();
    
    console.log('\n📊 Після додавання - курсів за Квітень:', finalAprilRates.length);
    
    if (finalAprilRates.length > 0) {
      console.log('📋 Курси за Квітень:');
      finalAprilRates.forEach((rate, index) => {
        console.log(`${index + 1}. ${rate.date.toISOString().split('T')[0]} - ${rate.currency}: купівля ${rate.buyRate}, продаж ${rate.sellRate}`);
      });
    }
    
    await mongoose.disconnect();
    console.log('\n✅ Роботу завершено');
    
  } catch (error) {
    console.error('❌ Помилка:', error);
    await mongoose.disconnect();
  }
}

addAprilRates();
