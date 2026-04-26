// Тест для перевірки виправлень відображення відсотків у профілі
const fetch = require('node-fetch');

async function testPercentageAPI() {
  console.log('=== Тест API для відсотків ===\n');
  
  // Симулюємо запит до API для користувача, якого немає в поточній відомості
  try {
    // Потрібно замінити на реальний токен і ID користувача
    const testUserId = '507f1f2c3d4e5f6a7b8c9'; // Приклад ID
    
    console.log('1. Тестуємо /api/payroll/percentage/user для березня 2026...');
    
    // Цей запит повинен створити запис для користувача, якщо його немає
    const response = await fetch(`http://localhost:3000/api/payroll/percentage/user?year=2026&month=3&userId=${testUserId}`, {
      method: 'GET',
      headers: {
        'Cookie': 'token=your-test-token-here' // Потрібен реальний токен
      }
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log('✅ API успішно відповіло');
      console.log('📊 Дані:', JSON.stringify(data, null, 2));
      
      if (data.userPercentage) {
        console.log('✅ Користувач створений/знайдений у відомості');
        console.log(`💰 Баланс: $${data.userPercentage.balance || 0}`);
        console.log(`📈 Нараховано: $${data.userPercentage.calculatedAmount || 0}`);
        console.log(`💸 Отримано: $${data.userPercentage.receivedAmount || 0}`);
      } else {
        console.log('❌ Користувач не знайдений');
      }
    } else {
      console.log('❌ Помилка API:', response.status, response.statusText);
    }
    
    console.log('\n2. Тестуємо /api/payroll/percentage/monthly-balance...');
    
    const balanceResponse = await fetch(`http://localhost:3000/api/payroll/percentage/monthly-balance?year=2026&month=3&userId=${testUserId}`, {
      method: 'GET',
      headers: {
        'Cookie': 'token=your-test-token-here' // Потрібен реальний токен
      }
    });
    
    if (balanceResponse.ok) {
      const balanceData = await balanceResponse.json();
      console.log('✅ Balance API успішно відповіло');
      console.log('📊 Дані балансу:', JSON.stringify(balanceData, null, 2));
      
      console.log(`💰 Фінальний баланс: $${balanceData.balance || 0}`);
      console.log(`📊 Деталі:`, balanceData.details || {});
    } else {
      console.log('❌ Помилка Balance API:', balanceResponse.status, balanceResponse.statusText);
    }
    
  } catch (error) {
    console.error('❌ Помилка тестування:', error.message);
  }
  
  console.log('\n=== Інструкції для тестування ===');
  console.log('1. Відкрийте профіль користувача, який не мав продажів у березні');
  console.log('2. Переконайтеся, що у нього є баланс з попередніх місяців');
  console.log('3. Перевірте, що:');
  console.log('   - Секція "Відсотки" відображається');
  console.log('   - Показується баланс з попередніх періодів');
  console.log('   - Є повідомлення про відсутність продажів у поточному місяці');
  console.log('4. Змініть місяць на той, де були продажі - дані повинні відображатися нормально');
}

testPercentageAPI();
