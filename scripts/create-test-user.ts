import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';
import bcrypt from 'bcryptjs';

async function createTestUser() {
  try {
    console.log('Спроба підключення до MongoDB...');
    await connectToDatabase();
    console.log('✅ Підключення успішне!');
    
    // Перевіряємо, чи існує тестовий користувач
    const existingUser = await User.findOne({ phone: '0501234567' });
    
    if (existingUser) {
      console.log('Тестовий користувач вже існує:', existingUser.name);
      console.log('📱 Телефон: 0501234567');
      console.log('🔑 Пароль: 123456');
      return;
    }
    
    // Створюємо тестового користувача
    const hashedPassword = await bcrypt.hash('123456', 10);
    
    const testUser = new User({
      name: 'Тестовий Користувач',
      phone: '0501234567',
      email: 'test@example.com',
      password: hashedPassword,
      role: 'admin',
      permissions: {
        catalog: true,
        cars: true,
        admin: true,
        users: true,
        reports: true,
        settings: true,
        profile: true,
        manageRoles: true,
        telegram: true
      },
      active: true
    });
    
    await testUser.save();
    console.log('✅ Тестовий користувач створений!');
    console.log('📱 Телефон: 0501234567');
    console.log('🔑 Пароль: 123456');
    
    process.exit(0);
  } catch (error: any) {
    console.error('❌ Помилка:', error.message);
    
    if (error.message.includes('ENOTFOUND')) {
      console.log('\n🔧 Можливі рішення:');
      console.log('1. Перевірте інтернет-з\'єднання');
      console.log('2. Перевірте налаштування MongoDB Atlas');
      console.log('3. Перевірте, чи не блокує файрвол підключення');
    }
    
    process.exit(1);
  }
}

createTestUser();
