const mongoose = require('mongoose');
require('dotenv').config();

async function debugPayroll() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Підключено до MongoDB');
    
    const Payroll = mongoose.connection.collection('payrolls');
    
    // Шукаємо дані за березень 2026
    const payrollData = await Payroll.findOne({
      year: 2026,
      month: 3
    });
    
    if (!payrollData) {
      console.log('Не знайдено даних за березень 2026');
      return;
    }
    
    console.log('=== ДАНІ ЗА БЕРЕЗЕНЬ 2026 ===');
    console.log('Кількість користувачів:', payrollData.users?.length || 0);
    console.log('Кількість користувачів з відсотком:', payrollData.percentageUsers?.length || 0);
    
    // Перевіряємо користувачів з виплатами
    if (payrollData.users && payrollData.users.length > 0) {
      console.log('\n=== КОРИСТУВАЧІ З ВИПЛАТАМИ (SALARY) ===');
      payrollData.users.forEach((user, index) => {
        if (user.payments && user.payments.length > 0) {
          console.log(`${index + 1}. ${user.userName || user.userId}`);
          console.log(`   Кількість виплат: ${user.payments.length}`);
          user.payments.forEach((payment, pIndex) => {
            console.log(`   ${pIndex + 1}. Сума: ${payment.amount}, Дата: ${payment.paymentDate}, Валюта: ${payment.currency || 'UAH'}`);
          });
        }
      });
    }
    
    if (payrollData.percentageUsers && payrollData.percentageUsers.length > 0) {
      console.log('\n=== КОРИСТУВАЧІ З ВИПЛАТАМИ (PERCENTAGE) ===');
      payrollData.percentageUsers.forEach((user, index) => {
        if (user.payments && user.payments.length > 0) {
          console.log(`${index + 1}. ${user.userName || user.userId}`);
          console.log(`   Кількість виплат: ${user.payments.length}`);
          user.payments.forEach((payment, pIndex) => {
            console.log(`   ${pIndex + 1}. Сума: ${payment.amount}, Дата: ${payment.paymentDate}, Валюта: ${payment.currency || 'USD'}`);
          });
        }
      });
    }
    
    // Перевіряємо структуру першого користувача
    if (payrollData.users && payrollData.users.length > 0) {
      console.log('\n=== СТРУКТУРА ПЕРШОГО КОРИСТУВАЧА ===');
      const firstUser = payrollData.users[0];
      console.log('Поля:', Object.keys(firstUser));
      console.log('Payments поле:', firstUser.payments);
      console.log('Received Amount:', firstUser.receivedAmount);
    }
    
  } catch (error) {
    console.error('Помилка:', error);
  } finally {
    await mongoose.disconnect();
  }
}

debugPayroll();
