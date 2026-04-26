const mongoose = require('mongoose');

async function testConnection() {
  try {
    console.log('🔗 Намагаємось підключитись до MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/catalog');
    console.log('✅ Підключення до MongoDB успішне!');
    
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
        console.log('📦 Приклад документа:', sample);
      }
    }
    
    await mongoose.disconnect();
    console.log('🔌 Відключено від MongoDB');
  } catch (error) {
    console.error('❌ Помилка підключення:', error.message);
  }
}

testConnection();
