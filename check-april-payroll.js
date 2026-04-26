const mongoose = require('mongoose');
const { connectToDatabase } = require('./app/api/lib/mongodb');

// Імпортуємо моделі після підключення до БД
let Payroll, User;

async function initModels() {
  const PayrollModel = require('./app/api/models/Payroll').default;
  const UserModel = require('./app/api/models/User').default;
  Payroll = PayrollModel;
  User = UserModel;
}

async function checkPayroll() {
  try {
    await connectToDatabase();
    await initModels();
    
    // Перевіряємо існуючу payroll за квітень 2026
    const payroll = await Payroll.findOne({ year: 2026, month: 4 });
    console.log('Payroll за квітень 2026:', JSON.stringify(payroll, null, 2));
    
    if (payroll) {
      console.log('Кількість users:', payroll.users?.length || 0);
      console.log('Кількість percentageUsers:', payroll.percentageUsers?.length || 0);
      
      // Отримуємо всіх користувачів для додавання
      const allUsers = await User.find({});
      console.log('Всього користувачів у системі:', allUsers.length);
      
      if (allUsers.length > 0 && (!payroll.users || payroll.users.length === 0)) {
        console.log('Додаємо користувачів до payroll...');
        
        // Підготовка даних користувачів
        const usersData = allUsers.map(user => ({
          userId: user._id,
          userName: user.name,
          salaryType: 'fixed',
          salary: 0,
          salaryCurrency: 'UAH',
          salaryUSD: 0,
          workingDays: 22,
          workedDays: 0,
          absentDays: 22,
          calculatedAmount: 0,
          receivedAmount: 0,
          balance: 0,
          payments: [],
          isActive: true,
          roundToTen: false
        }));
        
        payroll.users = usersData;
        await payroll.save();
        
        console.log('Користувачів додано:', usersData.length);
      }
    } else {
      console.log('Payroll за квітень 2026 не знайдено');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Помилка:', error);
    process.exit(1);
  }
}

checkPayroll();
