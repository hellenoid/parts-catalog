// Простий скрипт для перевірки стану payroll за квітень 2026
const fs = require('fs');
const path = require('path');

// Читаємо .env.local файл
const envPath = path.join(__dirname, '.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  const lines = envContent.split('\n');
  
  for (const line of lines) {
    if (line.startsWith('MONGODB_URI=')) {
      const uri = line.substring('MONGODB_URI='.length);
      process.env.MONGODB_URI = uri;
      console.log('✅ MONGODB_URI знайдено в .env.local');
      break;
    }
  }
}

if (!process.env.MONGODB_URI) {
  console.error('❌ MONGODB_URI не знайдено');
  process.exit(1);
}

async function checkPayrollStatus() {
  try {
    // Використовуємо fetch для перевірки API
    const response = await fetch('http://localhost:3000/api/payroll?year=2026&month=4', {
      headers: {
        'Cookie': 'token=your-token-here', // Потрібен реальний токен
        'Content-Type': 'application/json'
      }
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log('📊 Стан payroll за квітень 2026:');
      console.log('- Payroll існує:', !!data.payroll);
      
      if (data.payroll) {
        console.log('- Кількість users:', data.payroll.users?.length || 0);
        console.log('- Кількість percentageUsers:', data.payroll.percentageUsers?.length || 0);
        console.log('- ID:', data.payroll._id);
        console.log('- Створено:', data.payroll.createdAt);
        
        if (data.payroll.users && data.payroll.users.length > 0) {
          console.log('\n👥 Користувачі:');
          data.payroll.users.forEach((user, index) => {
            console.log(`${index + 1}. ${user.userName} (ID: ${user.userId})`);
          });
        } else {
          console.log('\n⚠️ Користувачі відсутні в масиві users!');
          console.log('💡 Рішення: Додайте користувачів через інтерфейс адміністратора');
        }
      }
    } else {
      console.error('❌ Помилка API:', response.status, response.statusText);
    }
  } catch (error) {
    console.error('❌ Помилка перевірки:', error.message);
  }
}

console.log('🔍 Перевіряємо стан payroll за квітень 2026...');
checkPayrollStatus();
