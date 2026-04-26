const mongoose = require('mongoose');

// Простий тест без залежностей від проекту
async function testMongoConnection() {
  try {
    console.log('🧪 Тестуємо підключення до MongoDB...');
    
    // Використовуємо connection string з env або стандартний
    const mongoUri = process.env.MONGODB_URI || 'mongodb+srv://username:password@cluster.mongodb.net/catalog';
    
    await mongoose.connect(mongoUri);
    console.log('✅ Підключення до MongoDB успішне');
    
    // Спроба отримати список колекцій
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    console.log('📋 Колекції в базі даних:');
    collections.forEach((collection, index) => {
      console.log(`  ${index + 1}. ${collection.name}`);
    });
    
    // Перевіримо чи є колекція sales
    const salesCollection = collections.find(c => c.name === 'sales');
    if (salesCollection) {
      console.log('✅ Колекція "sales" існує');
      
      const salesCount = await db.collection('sales').countDocuments();
      console.log(`📦 Кількість документів у колекції "sales": ${salesCount}`);
      
      if (salesCount > 0) {
        const sales = await db.collection('sales').find({}).limit(3).toArray();
        console.log('📋 Перші 3 записи:');
        sales.forEach((sale, index) => {
          console.log(`  ${index + 1}. ${sale.saleNumber} - ${sale.amount}$ - ${sale.saleDate}`);
        });
      }
    } else {
      console.log('❌ Колекція "sales" не знайдена');
    }
    
    await mongoose.disconnect();
    console.log('✅ Тест завершено успішно');
    
  } catch (error) {
    console.error('❌ Помилка тесту:', error);
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
  }
}

testMongoConnection();
