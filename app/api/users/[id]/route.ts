import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { connectToDatabase } from '../../lib/mongodb';
import User from '../../models/User';
import { verifyToken } from '../../lib/auth';
import bcrypt from 'bcryptjs';

export async function PUT(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded || !['superadmin', 'admin'].includes(decoded.role as string)) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { name, email, phone, password, role, permissions, salaryUSD } = body;

    if (!name || !phone) {
      return NextResponse.json({ error: 'Обовʼязкові поля: імʼя, телефон' }, { status: 400 });
    }

    await connectToDatabase();

    // Витягуємо id зі шляху запиту
    const pathname = new URL(request.url).pathname;
    const id = pathname.split('/').pop() as string;

    // Нормалізуємо email: перетворюємо порожні рядки, null, undefined на undefined
    const normalizedEmail = email && typeof email === 'string' && email.trim() !== '' 
      ? email.trim().toLowerCase() 
      : undefined;

    // Перевіряємо, чи email не зайнятий іншим користувачем (тільки якщо email вказано і не порожній)
    if (normalizedEmail) {
      const existingUserByEmail = await User.findOne({ 
        email: normalizedEmail, 
        _id: { $ne: id } 
      });
      if (existingUserByEmail) {
        return NextResponse.json({ error: 'Користувач з таким email вже існує' }, { status: 400 });
      }
    }

    // Отримуємо поточного користувача для перевірки телефону
    const currentUser = await User.findById(id);
    if (!currentUser) {
      return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
    }

    // Забороняємо зміну телефону
    if (phone && phone !== currentUser.phone) {
      return NextResponse.json({ error: 'Номер телефону не можна змінити (зверніться до адміністратора)' }, { status: 400 });
    }

    // Об'єднуємо передані permissions з поточними, щоб зберегти всі поля
    // Важливо: currentUser.permissions вже є звичайним об'єктом
    const currentPermissions = currentUser.permissions || {};
    
    const mergedPermissions = permissions ? {
      ...currentPermissions,
      ...permissions
    } : currentPermissions;

    const updateData: any = {
      name,
      phone: currentUser.phone, // Використовуємо поточний телефон, не дозволяємо змінювати
      role: role || 'admin'
    };

    // Якщо вказано новий пароль, хешуємо його
    if (password && password.trim() !== '') {
      const hashedPassword = await bcrypt.hash(password, 12);
      updateData.password = hashedPassword;
    }

    // Обробка email: якщо порожній - видаляємо поле, якщо не порожній - встановлюємо
    const updateQuery: any = { $set: updateData };
    
    // Оновлюємо permissions окремо, щоб переконатися, що всі поля зберігаються
    // Використовуємо mergedPermissions, щоб зберегти всі поля, включаючи ті, що не були змінені
    Object.keys(mergedPermissions).forEach(key => {
      const value = mergedPermissions[key];
      // Явно встановлюємо значення, навіть якщо воно false
      updateQuery.$set[`permissions.${key}`] = value === undefined ? false : value;
    });
    
    if (normalizedEmail) {
      updateQuery.$set.email = normalizedEmail;
    } else {
      // Видаляємо поле email, якщо воно порожнє
      updateQuery.$unset = { email: '' };
    }

    try {
      const user = await User.findByIdAndUpdate(
        id, 
        updateQuery, 
        { new: true, runValidators: true }
      ).select('-password');

      if (!user) {
        return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
      }

      return NextResponse.json({ user });
    } catch (updateError: any) {
      // Автоматичне виправлення індексу при помилці duplicate key для email
      if (updateError.code === 11000 && updateError.keyPattern && updateError.keyPattern.email) {
        try {
          const mongoose = await import('mongoose');
          const db = mongoose.connection.db;
          if (db) {
            const collection = db.collection('users');
            
            // Видаляємо всі null значення email
            await collection.updateMany(
              { email: null },
              { $unset: { email: '' } }
            );
            
            // Видаляємо старий індекс
            try {
              await collection.dropIndex('email_1');
            } catch (e: any) {
              if (e.code !== 27) { // 27 = IndexNotFound
                // Silent fail for index drop errors
              }
            }
            
            // Створюємо новий індекс з sparse: true
            await collection.createIndex(
              { email: 1 },
              { 
                unique: true, 
                sparse: true,
                name: 'email_1'
              }
            );
            
            // Повторюємо спробу оновлення користувача
            const user = await User.findByIdAndUpdate(
              id, 
              updateQuery, 
              { new: true, runValidators: true }
            ).select('-password');

            if (!user) {
              return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
            }

            return NextResponse.json({ user });
          }
        } catch (fixError: any) {
          return NextResponse.json({ 
            error: 'Помилка виправлення індексу email: ' + fixError.message 
          }, { status: 500 });
        }
      }
      throw updateError;
    }
  } catch (error: any) {
    console.error('Error updating user:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded || !['superadmin', 'admin'].includes(decoded.role as string)) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { active } = body;

    if (typeof active !== 'boolean') {
      return NextResponse.json({ error: 'Невірне значення параметра active' }, { status: 400 });
    }

    await connectToDatabase();
    const pathname = new URL(request.url).pathname;
    const id = pathname.split('/').pop() as string;
    const user = await User.findById(id);
    if (!user) {
      return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
    }

    // Не дозволяємо деактивувати самого себе
    if (user._id.toString() === decoded.userId && !active) {
      return NextResponse.json({ error: 'Не можна деактивувати самого себе' }, { status: 400 });
    }

    user.active = active;
    await user.save();

    return NextResponse.json({ user: { ...user.toObject(), password: undefined } });
  } catch (error) {
    console.error('Error updating user status:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded || !['superadmin', 'admin'].includes(decoded.role as string)) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    await connectToDatabase();
    const pathname = new URL(request.url).pathname;
    const id = pathname.split('/').pop() as string;
    const user = await User.findById(id);
    if (!user) {
      return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
    }

    // Не дозволяємо видаляти самого себе
    if (user._id.toString() === decoded.userId) {
      return NextResponse.json({ error: 'Не можна видалити самого себе' }, { status: 400 });
    }

    await User.findByIdAndDelete(id);

    return NextResponse.json({ message: 'Користувача видалено успішно' });
  } catch (error) {
    console.error('Error deleting user:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера' }, { status: 500 });
  }
}
