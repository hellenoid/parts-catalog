import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';

async function deleteAllUsers() {
  try {
    console.log('🗑️ Видалення всіх користувачів...');
    await connectToDatabase();
    console.log('✅ Підключення до БД успішне');
    
    // Показуємо поточних користувачів
    const users = await User.find({}).select('name phone role');
    console.log(`\n📊 Поточні користувачі (${users.length}):`);
    users.forEach((user, index) => {
      console.log(`${index + 1}. ${user.name} (${user.phone}) - ${user.role}`);
    });
    
    if (users.length === 0) {
      console.log('✅ Користувачів немає, нічого видаляти');
      process.exit(0);
    }
    
    // Видаляємо всіх користувачів
    const result = await User.deleteMany({});
    console.log(`\n✅ Видалено ${result.deletedCount} користувачів`);
    
    // Створюємо нового супер-адміна
    console.log('\n🔧 Створення нового супер-адміна...');
    const bcrypt = require('bcryptjs');
    const hashedPassword = await bcrypt.hash('123456', 10);
    
    const superadmin = new User({
      name: 'Супер-Адміністратор',
      phone: '0501234567',
      email: 'admin@example.com',
      password: hashedPassword,
      role: 'superadmin',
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
    
    await superadmin.save();
    console.log('✅ Супер-адміністратор створений!');
    console.log('📱 Телефон: 0501234567');
    console.log('🔑 Пароль: 123456');
    
    // Створюємо тестового користувача
    console.log('\n🔧 Створення тестового користувача...');
    const testUser = new User({
      name: 'Тестовий Користувач',
      phone: '0507654321',
      email: 'test@example.com',
      password: hashedPassword,
      role: 'manager',
      permissions: {
        catalog: true,
        cars: true,
        admin: false,
        users: false,
        reports: false,
        settings: false,
        profile: true,
        manageRoles: false,
        telegram: false
      },
      active: true
    });
    
    await testUser.save();
    console.log('✅ Тестовий користувач створений!');
    console.log('📱 Телефон: 0507654321');
    console.log('🔑 Пароль: 123456');
    
    // Показуємо створених користувачів
    const newUsers = await User.find({}).select('name phone role permissions');
    console.log('\n📊 Нові користувачі:');
    newUsers.forEach((user, index) => {
      console.log(`${index + 1}. ${user.name} (${user.phone}) - ${user.role}`);
      console.log(`   Permissions:`, user.permissions);
    });
    
    process.exit(0);
  } catch (error: any) {
    console.error('❌ Помилка:', error.message);
    process.exit(1);
  }
}

deleteAllUsers();
