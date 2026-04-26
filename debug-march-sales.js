const mongoose = require('mongoose');
require('dotenv').config();

async function debugMarchSales() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Підключено до MongoDB');
    
    const Sales = mongoose.connection.collection('sales');
    
    // Шукаємо дані за березень 2026
    const startDate = new Date(2026, 2, 1); // Березень = місяць 2 (0-indexed)
    const endDate = new Date(2026, 3, 0, 23, 59, 59, 999); // Кінець березня
    
    console.log('=== ПОШУК ПРОДАЖІВ ЗА БЕРЕЗЕНЬ 2026 ===');
    console.log('Період:', startDate.toISOString(), 'до', endDate.toISOString());
    
    const salesData = await Sales.find({
      createdAt: {
        $gte: startDate,
        $lte: endDate
      }
    }).limit(10).toArray();
    
    console.log('Знайдено продажів:', salesData.length);
    
    if (salesData.length > 0) {
      console.log('\n=== ПРИКЛАДИ ПРОДАЖІВ ===');
      salesData.forEach((sale, index) => {
        console.log(`${index + 1}. ID: ${sale._id}`);
        console.log(`   Дата: ${sale.createdAt}`);
        console.log(`   Користувач: ${sale.userId || sale.userName || 'Невідомо'}`);
        console.log(`   Сума: ${sale.totalAmount || sale.total || 0}`);
        console.log(`   Статус: ${sale.status || 'Немає статусу'}`);
        console.log(`   Товари: ${sale.saleItems ? sale.saleItems.length : (sale.manualItems ? sale.manualItems.length : 0)}`);
        console.log('');
      });
    }
    
    // Перевіряємо payroll за березень
    const Payroll = mongoose.connection.collection('payrolls');
    const payrollData = await Payroll.findOne({
      year: 2026,
      month: 3
    });
    
    console.log('=== ДАНІ PAYROLL ЗА БЕРЕЗЕНЬ 2026 ===');
    if (payrollData) {
      console.log('Payroll знайдено');
      console.log('Кількість користувачів з відсотком:', payrollData.percentageUsers?.length || 0);
      
      if (payrollData.percentageUsers && payrollData.percentageUsers.length > 0) {
        console.log('\n=== КОРИСТУВАЧІ З ВІДСОТКОМ ===');
        payrollData.percentageUsers.forEach((user, index) => {
          console.log(`${index + 1}. ${user.userName || user.userId || 'Невідомо'}`);
          console.log(`   Виплати: ${user.payments ? user.payments.length : 0}`);
          console.log(`   Отримано: ${user.receivedAmount || 0}`);
          console.log(`   Баланс: ${user.balance || 0}`);
          console.log(`   Розраховано: ${user.calculatedAmount || 0}`);
          if (user.payments && user.payments.length > 0) {
            user.payments.forEach((payment, pIndex) => {
              console.log(`     ${pIndex + 1}. ${payment.amount} ${payment.currency || 'UAH'} від ${payment.paymentDate}`);
            });
          }
          console.log('');
        });
      }
    } else {
      console.log('Payroll за березень 2026 не знайдено');
    }
    
  } catch (error) {
    console.error('Помилка:', error);
  } finally {
    await mongoose.disconnect();
  }
}

debugMarchSales();
