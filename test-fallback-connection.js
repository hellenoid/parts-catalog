const mongoose = require('mongoose');

async function testFallbackConnection() {
  try {
    console.log('🔗 Намагаємось підключитись через fallback...');
    
    // Використовуємо fallback URI з mongodb.ts
    const fallbackUri = 'mongodb://hellenoid:a8zsCDF2DQcPJC.@ac-vlewxpj-shard-00-00.mgcijwx.mongodb.net:27017,ac-vlewxpj-shard-00-01.mgcijwx.mongodb.net:27017,ac-vlewxpj-shard-00-02.mgcijwx.mongodb.net:27017/parts-catalog?retryWrites=true&w=majority&authSource=admin&tls=true&tlsAllowInvalidCertificates=false&directConnection=false';
    
    await mongoose.connect(fallbackUri);
    console.log('✅ Підключення через fallback успішне!');
    
    // Перевіримо доступні колекції
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('📋 Доступні колекції:', collections.map(c => c.name));
    
    // Перевіримо чи є колекція sales
    const hasSales = collections.some(c => c.name === 'sales');
    console.log('🛒 Колекція sales існує:', hasSales);
    
    if (hasSales) {
      const db = mongoose.connection.db;
      const count = await db.collection('sales').countDocuments();
      console.log('📊 Кількість документів у sales:', count);
      
      if (count > 0) {
        const sample = await db.collection('sales').findOne();
        console.log('📦 Приклад документа:', {
          _id: sample._id,
          saleNumber: sample.saleNumber,
          saleDate: sample.saleDate,
          createdAt: sample.createdAt
        });
      } else {
        console.log('⚠️ Колекція sales порожня');
      }
    }
    
    await mongoose.disconnect();
    console.log('🔌 Відключено від MongoDB');
  } catch (error) {
    console.error('❌ Помилка підключення:', error.message);
  }
}

testFallbackConnection();
