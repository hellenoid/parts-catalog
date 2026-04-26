const mongoose = require('mongoose');
const Sale = require('./app/api/models/Sale');

async function checkSales() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/catalog');
    console.log('🔗 Підключено до MongoDB');
    
    const count = await Sale.countDocuments();
    console.log('📊 Загальна кількість продажів:', count);
    
    if (count > 0) {
      const sales = await Sale.find().limit(3).select('saleNumber saleDate createdAt').lean();
      console.log('📦 Останні продажі:');
      sales.forEach(sale => {
        console.log('- Номер:', sale.saleNumber, 'Дата:', sale.saleDate, 'Створено:', sale.createdAt);
      });
    } else {
      console.log('⚠️ Продажів не знайдено в базі даних');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Помилка:', error);
    process.exit(1);
  }
}

checkSales();
