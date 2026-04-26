import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';

async function checkUsers() {
  try {
    await connectToDatabase();
    console.log('Підключення до бази даних успішне');
    
    const users = await User.find({}).select('_id name phone email role active');
    console.log(`Знайдено ${users.length} користувачів:`);
    
    users.forEach((user, index) => {
      console.log(`${index + 1}. ID: ${user._id}`);
      console.log(`   Ім'я: ${user.name}`);
      console.log(`   Телефон: ${user.phone}`);
      console.log(`   Email: ${user.email || 'Не вказано'}`);
      console.log(`   Роль: ${user.role}`);
      console.log(`   Активний: ${user.active}`);
      console.log('---');
    });
    
    if (users.length === 0) {
      console.log('Користувачів не знайдено!');
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Помилка перевірки користувачів:', error);
    process.exit(1);
  }
}

checkUsers();
