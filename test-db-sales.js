const { connectToDatabase } = require('./app/api/lib/mongodb');
const Sale = require('./app/api/models/Sale');

async function testDatabaseConnection() {
  try {
    console.log('🧪 Тестуємо підключення до бази даних...');
    
    await connectToDatabase();
    console.log('✅ Підключення до бази даних успішне');
    
    console.log('🔍 Пошук продажів у базі даних...');
    const sales = await Sale.find({}).limit(5).lean();
    console.log(`📦 Знайдено продажів: ${sales.length}`);
    
    if (sales.length > 0) {
      console.log('📋 Перші записи:');
      sales.forEach((sale, index) => {
        console.log(`  ${index + 1}. ${sale.saleNumber} - ${sale.amount}$ - ${sale.saleDate}`);
      });
    }
    
    console.log('✅ Тест завершено успішно');
    
  } catch (error) {
    console.error('❌ Помилка тесту:', error);
  }
}

testDatabaseConnection();
