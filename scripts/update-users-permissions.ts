import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';

async function updateExistingUsers() {
  try {
    await connectToDatabase();
    console.log('Підключено до бази даних');

    // Знаходимо всіх користувачів, які не мають нових дозволів
    const users = await User.find({
      $or: [
        { 'permissions.incoming': { $exists: false } },
        { 'permissions.incomingEdit': { $exists: false } }
      ]
    });

    console.log(`Знайдено ${users.length} користувачів для оновлення`);

    for (const user of users) {
      console.log(`Оновлюємо користувача: ${user.name}`);
      
      // Оновлюємо дозволи, додаючи нові поля якщо їх немає
      const updateData: any = {};
      
      if (!user.permissions || user.permissions.incoming === undefined) {
        updateData['permissions.incoming'] = false;
      }
      
      if (!user.permissions || user.permissions.incomingEdit === undefined) {
        updateData['permissions.incomingEdit'] = false;
      }

      if (Object.keys(updateData).length > 0) {
        await User.findByIdAndUpdate(user._id, { $set: updateData });
        console.log(`✅ Користувач ${user.name} оновлений`);
      }
    }

    console.log('Оновлення завершено');
    process.exit(0);
  } catch (error) {
    console.error('Помилка оновлення користувачів:', error);
    process.exit(1);
  }
}

updateExistingUsers();