import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';

async function testUserUpdate() {
  try {
    await connectToDatabase();
    console.log('Підключено до бази даних');

    // Знаходимо першого користувача
    const user = await User.findOne();
    if (!user) {
      console.log('Користувачів не знайдено');
      return;
    }

    console.log('Знайдено користувача:', {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone
    });

    // Тестуємо оновлення з email
    console.log('\n--- Тестуємо оновлення з email ---');
    const updatedWithEmail = await User.findByIdAndUpdate(
      user._id,
      { email: 'test@example.com' },
      { new: true, runValidators: true }
    ).select('-password');
    console.log('Оновлено з email:', updatedWithEmail);

    // Тестуємо видалення email
    console.log('\n--- Тестуємо видалення email ---');
    const updatedWithoutEmail = await User.findByIdAndUpdate(
      user._id,
      { $unset: { email: 1 } },
      { new: true, runValidators: true }
    ).select('-password');
    console.log('Оновлено без email:', updatedWithoutEmail);

    console.log('\n✅ Тест завершено успішно');

  } catch (error) {
    console.error('Помилка при тестуванні:', error);
  } finally {
    process.exit(0);
  }
}

testUserUpdate();
