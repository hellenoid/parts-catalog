import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';

async function addSalesPermissions() {
  try {
    console.log('🔧 Додавання прав доступу для продажів...');
    await connectToDatabase();
    console.log('✅ Підключення до БД успішне');
    
    // Оновлюємо всіх користувачів, додаючи права для продажів
    const result = await User.updateMany(
      {},
      {
        $set: {
          'permissions.sales': false,
          'permissions.salesView': false,
          'permissions.salesEdit': false
        }
      }
    );
    
    console.log(`✅ Оновлено ${result.modifiedCount} користувачів (додано поля)`);
    
    // Для супер-адмінів встановлюємо повні права
    const superadminResult = await User.updateMany(
      { role: 'superadmin' },
      {
        $set: {
          'permissions.sales': true,
          'permissions.salesView': true,
          'permissions.salesEdit': true
        }
      }
    );
    
    console.log(`✅ Оновлено ${superadminResult.modifiedCount} супер-адмінів (повні права)`);
    
    // Для адмінів встановлюємо базові права
    const adminResult = await User.updateMany(
      { role: 'admin' },
      {
        $set: {
          'permissions.sales': true,
          'permissions.salesView': true,
          'permissions.salesEdit': true
        }
      }
    );
    
    console.log(`✅ Оновлено ${adminResult.modifiedCount} адмінів (повні права)`);
    
    // Показуємо всіх користувачів з їх правами
    const users = await User.find({}).select('name role permissions.sales permissions.salesView permissions.salesEdit');
    console.log('\n📊 Користувачі та їх права для продажів:');
    users.forEach((user: any, index) => {
      console.log(`${index + 1}. ${user.name} (${user.role})`);
      console.log(`   sales: ${user.permissions?.sales || false}`);
      console.log(`   salesView: ${user.permissions?.salesView || false}`);
      console.log(`   salesEdit: ${user.permissions?.salesEdit || false}`);
    });
    
    console.log('\n✅ Готово! Тепер потрібно вийти та увійти знову, щоб оновити токен з новими правами.');
    
    process.exit(0);
  } catch (error: any) {
    console.error('❌ Помилка:', error.message);
    process.exit(1);
  }
}

addSalesPermissions();
