const mongoose = require('mongoose');

async function testAtlasConnection() {
  try {
    console.log('🔗 Намагаємось підключитись до MongoDB Atlas...');
    await mongoose.connect('mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0');
    console.log('✅ Підключення до MongoDB Atlas успішне!');
    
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
        console.log('📦 Приклад документа (перші поля):', {
          _id: sample._id,
          saleNumber: sample.saleNumber,
          saleDate: sample.saleDate,
          createdAt: sample.createdAt
        });
      }
    }
    
    await mongoose.disconnect();
    console.log('🔌 Відключено від MongoDB Atlas');
  } catch (error) {
    console.error('❌ Помилка підключення:', error.message);
  }
}

testAtlasConnection();
