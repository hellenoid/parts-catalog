import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';

async function fixUserPermissions() {
  try {
    console.log('🔧 Виправлення permissions користувачів...');
    await connectToDatabase();
    console.log('✅ Підключення до БД успішне');
    
    // Оновлюємо всіх користувачів, додаючи відсутні поля permissions
    const result = await User.updateMany(
      {},
      {
        $set: {
          'permissions.manageRoles': false,
          'permissions.telegram': false,
          'permissions.sales': false,
          'permissions.salesView': false,
          'permissions.salesEdit': false
        }
      }
    );
    
    console.log(`✅ Оновлено ${result.modifiedCount} користувачів`);
    
    // Для супер-адмінів встановлюємо повні права
    const superadminResult = await User.updateMany(
      { role: 'superadmin' },
      {
        $set: {
          'permissions.manageRoles': true,
          'permissions.telegram': true,
          'permissions.sales': true,
          'permissions.salesView': true,
          'permissions.salesEdit': true
        }
      }
    );
    
    console.log(`✅ Оновлено ${superadminResult.modifiedCount} супер-адмінів`);
    
    // Для адмінів встановлюємо базові права
    const adminResult = await User.updateMany(
      { role: 'admin' },
      {
        $set: {
          'permissions.telegram': true,
          'permissions.sales': true,
          'permissions.salesView': true,
          'permissions.salesEdit': true
        }
      }
    );
    
    console.log(`✅ Оновлено ${adminResult.modifiedCount} адмінів`);
    
    // Показуємо оновлених користувачів
    const users = await User.find({}).select('name role permissions');
    console.log('\n📊 Оновлені користувачі:');
    users.forEach((user, index) => {
      console.log(`${index + 1}. ${user.name} (${user.role})`);
      console.log(`   Permissions:`, user.permissions);
    });
    
    process.exit(0);
  } catch (error: any) {
    console.error('❌ Помилка:', error.message);
    process.exit(1);
  }
}

fixUserPermissions();
