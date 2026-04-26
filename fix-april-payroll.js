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

async function checkPayroll() {
  try {
    await connectToDatabase();
    
    // Імпортуємо моделі після підключення
    const Payroll = require('./app/api/models/Payroll').default;
    const User = require('./app/api/models/User').default;
    
    // Перевіряємо існуючу payroll за квітень 2026
    const payroll = await Payroll.findOne({ year: 2026, month: 4 });
    console.log('Payroll за квітень 2026:');
    if (payroll) {
      console.log('- ID:', payroll._id);
      console.log('- Кількість users:', payroll.users?.length || 0);
      console.log('- Кількість percentageUsers:', payroll.percentageUsers?.length || 0);
      console.log('- Створено:', payroll.createdAt);
    } else {
      console.log('Не знайдено');
    }
    
    if (payroll) {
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
        
        // Перевіряємо результат
        const updatedPayroll = await Payroll.findOne({ year: 2026, month: 4 });
        console.log('Оновлена кількість users:', updatedPayroll.users?.length || 0);
      }
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Помилка:', error);
    process.exit(1);
  }
}

checkPayroll();
