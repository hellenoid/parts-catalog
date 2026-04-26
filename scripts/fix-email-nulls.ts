import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';

async function fixEmailNulls() {
  try {
    await connectToDatabase();
    console.log('Підключено до бази даних');

    // Знаходимо всіх користувачів з null або порожнім email
    const usersWithNullEmail = await User.find({
      $or: [
        { email: null },
        { email: '' },
        { email: { $exists: false } }
      ]
    });

    console.log(`Знайдено ${usersWithNullEmail.length} користувачів з проблемними email`);

    // Видаляємо поле email для цих користувачів
    const result = await User.updateMany(
      {
        $or: [
          { email: null },
          { email: '' },
          { email: { $exists: false } }
        ]
      },
      {
        $unset: { email: 1 }
      }
    );

    console.log(`Оновлено ${result.modifiedCount} користувачів`);

    // Перевіряємо, чи залишилися проблемні email
    const remainingProblems = await User.find({
      $or: [
        { email: null },
        { email: '' }
      ]
    });

    if (remainingProblems.length === 0) {
      console.log('✅ Всі проблемні email виправлено!');
    } else {
      console.log(`❌ Залишилося ${remainingProblems.length} проблемних email`);
    }

  } catch (error) {
    console.error('Помилка при виправленні email:', error);
  } finally {
    process.exit(0);
  }
}

fixEmailNulls();
