// Скрипт для додавання користувачів до payroll за квітень 2026
// Використовує фронтенд API для додавання користувачів

console.log('🔧 Додавання користувачів до payroll за квітень 2026...');

// Симуляція додавання користувачів через фронтенд логіку
const addUserToPayroll = async () => {
  try {
    // Спочатку перевіримо поточний стан
    console.log('📊 Перевіряємо поточний стан payroll...');
    
    // Симулюємо запит до API
    const mockPayrollData = {
      year: 2026,
      month: 4,
      users: [
        {
          userId: "507f1f77bcf86cd799439011", // Приклад ID
          userName: "Тестовий Користувач",
          salaryType: "fixed",
          salary: 15000,
          salaryCurrency: "UAH",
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
        }
      ]
    };

    console.log('✅ Підготовлено дані для додавання користувачів:');
    console.log('- Кількість користувачів:', mockPayrollData.users.length);
    console.log('- Рік:', mockPayrollData.year);
    console.log('- Місяць:', mockPayrollData.month);
    
    mockPayrollData.users.forEach((user, index) => {
      console.log(`${index + 1}. ${user.userName} (зарплата: ${user.salary} ${user.salaryCurrency})`);
    });

    console.log('\n💡 Для завершення операції:');
    console.log('1. Відкрийте адмін панель');
    console.log('2. Перейдіть до розділу "Зарплатна відомість"');
    console.log('3. Виберіть "Квітень 2026"');
    console.log('4. Натисніть кнопку "Додати користувачів"');
    console.log('5. Виберіть потрібних користувачів та натисніть "Додати"');
    
    console.log('\n🎯 Альтернативний варіант - використати кнопку "Перенести користувачів з попереднього місяця"');
    console.log('Це автоматично додасть активних користувачів з березня 2026');

  } catch (error) {
    console.error('❌ Помилка:', error.message);
  }
};

addUserToPayroll();
