const mongoose = require('mongoose');

// Використовуємо рядок підключення з env
const MONGODB_URI = process.env.MONGODB_URI || process.env.DATABASE_URL;

if (!MONGODB_URI) {
  throw new Error('Please define MONGODB_URI or DATABASE_URL environment variable');
}

async function connectToDatabase() {
  if (mongoose.connection.readyState >= 1) {
    return mongoose.connection.db;
  }

  await mongoose.connect(MONGODB_URI);
  return mongoose.connection.db;
}

async function checkAprilData() {
  try {
    await connectToDatabase();
    
    // Імпортуємо моделі
    const Sale = require('./app/api/models/Sale').default;
    const Payroll = require('./app/api/models/Payroll').default;
    
    console.log('=== ПЕРЕВІРКА ДАНИХ ЗА КВІТЕНЬ 2026 ===');
    
    // 1. Перевіряємо продажі за квітень 2026
    const startDate = new Date(2026, 3, 1); // Квітень = 3 (0-indexed)
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(2026, 4, 0, 23, 59, 59, 999); // Останній день квітня
    
    console.log(`\n🔍 Шукаємо продажі з ${startDate.toISOString()} до ${endDate.toISOString()}`);
    
    const sales = await Sale.find({
      saleDate: {
        $gte: startDate,
        $lte: endDate
      }
    }).lean();
    
    console.log(`📊 Знайдено продажів: ${sales.length}`);
    
    if (sales.length > 0) {
      console.log('📋 Приклади продажів:');
      sales.slice(0, 3).forEach((sale, index) => {
        console.log(`  ${index + 1}. ID: ${sale._id}, Дата: ${sale.saleDate}, Відповідальний: ${sale.responsibleUserId}, Сума: ${sale.totalAmount || sale.total || 0}`);
      });
    }
    
    // 2. Перевіряємо payroll за квітень 2026
    const payroll = await Payroll.findOne({ year: 2026, month: 4 });
    console.log(`\n💰 Payroll за квітень 2026: ${payroll ? 'знайдено' : 'не знайдено'}`);
    
    if (payroll) {
      console.log(`  - Кількість users: ${payroll.users?.length || 0}`);
      console.log(`  - Кількість percentageUsers: ${payroll.percentageUsers?.length || 0}`);
      
      if (payroll.percentageUsers && payroll.percentageUsers.length > 0) {
        console.log('  - Дані percentageUsers:');
        payroll.percentageUsers.slice(0, 3).forEach((user, index) => {
          console.log(`    ${index + 1}. ${user.userName}: calculatedAmount=${user.calculatedAmount}, balance=${user.balance}, ordersCount=${user.ordersCount}`);
        });
      }
    }
    
    // 3. Перевіряємо earnings API (симуляція)
    console.log(`\n💼 Симуляція запиту до /api/payroll/earnings?year=2026&month=4`);
    
    // Групуємо продажі по користувачах
    const groupedByUser = new Map();
    
    sales.forEach((sale) => {
      let responsibleId = '__no_responsible__';
      if (sale.responsibleUserId) {
        if (typeof sale.responsibleUserId === 'object') {
          if (sale.responsibleUserId._id) {
            responsibleId = sale.responsibleUserId._id.toString();
          } else {
            responsibleId = sale.responsibleUserId.toString();
          }
        } else {
          responsibleId = String(sale.responsibleUserId);
        }
      }
      
      if (!groupedByUser.has(responsibleId)) {
        groupedByUser.set(responsibleId, {
          userId: responsibleId,
          userName: responsibleId === '__no_responsible__' ? 'Не обрано' : `User_${responsibleId}`,
          ordersCount: 0,
          sum1: 0,
          sum2: 0,
          extra: 0,
          total: 0,
          percent1Amount: 0,
          percent2Amount: 0,
          zarobitok: 0,
        });
      }
      
      const data = groupedByUser.get(responsibleId);
      data.ordersCount += 1;
      
      // Обробляємо saleItems
      if (sale.saleItems && Array.isArray(sale.saleItems)) {
        sale.saleItems.forEach((item) => {
          const price1 = item.price1 ?? item.price ?? 0;
          const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
          data.sum1 += price1 * Math.max(0, effectiveQuantity);
          
          const price2 = item.price2 ?? 0;
          data.sum2 += price2 * Math.max(0, effectiveQuantity);
          
          const priceExtra = item.priceExtra ?? 0;
          data.extra += priceExtra * Math.max(0, effectiveQuantity);
          
          const percentValue = item.pricePercent ?? 7;
          const percent = percentValue / 100;
          data.percent1Amount += price1 * percent * Math.max(0, effectiveQuantity);
          data.percent2Amount += price2 * percent * Math.max(0, effectiveQuantity);
        });
      }
      
      data.total = data.sum1 + data.sum2;
      data.zarobitok = data.percent1Amount + data.percent2Amount + data.extra;
    });
    
    const earnings = Array.from(groupedByUser.values())
      .filter((data) => data.ordersCount > 0);
    
    console.log(`📈 Розрахований earnings: ${earnings.length} користувачів`);
    
    if (earnings.length > 0) {
      console.log('  - Приклади earnings:');
      earnings.slice(0, 3).forEach((earning, index) => {
        console.log(`    ${index + 1}. ${earning.userName}: zarobitok=${earning.zarobitok}, ordersCount=${earning.ordersCount}`);
      });
    }
    
    console.log('\n=== ВИСНОВКИ ===');
    if (sales.length === 0) {
      console.log('❌ Немає продажів за квітень 2026 - це основна проблема!');
      console.log('💡 Рішення: Потрібно додати тестові продажі або перевірити період');
    } else if (earnings.length === 0) {
      console.log('❌ Продажі є, але earnings порожній - проблема в логіці розрахунку');
    } else if (!payroll) {
      console.log('❌ Earnings є, але payroll відсутній - проблема в створенні payroll');
    } else {
      console.log('✅ Всі дані є, проблема в синхронізації');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Помилка:', error);
    process.exit(1);
  }
}

checkAprilData();
