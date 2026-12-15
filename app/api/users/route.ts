import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import User from '@/app/api/models/User';
import { verifyToken } from '@/app/api/lib/auth';
import bcrypt from 'bcryptjs';
import { getRolesFromPayload, hasAnyRole, resolveUserRoles } from '@/lib/user-roles';

const ADMIN_ROLES = ['superadmin', 'super-admin', 'admin'];

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded || !hasAnyRole(getRolesFromPayload(decoded), ADMIN_ROLES)) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    await connectToDatabase();
    // Вибираємо всі поля, крім пароля
    const users = await User.find({}, { password: 0 }).sort({ createdAt: -1 });
    const usersWithResolvedRoles = users.map((u) => {
      const obj = u.toObject();
      return { ...obj, roles: resolveUserRoles(obj) };
    });
    return NextResponse.json({ users: usersWithResolvedRoles });
  } catch (error) {
    return NextResponse.json({ error: 'Внутрішня помилка сервера' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded || !hasAnyRole(getRolesFromPayload(decoded), ADMIN_ROLES)) {
      return NextResponse.json({ error: 'Доступ заборонено' }, { status: 403 });
    }

    const body = await request.json();
    const { name, email, phone, password, roles, permissions } = body;

    if (!name || !phone || !password) {
      return NextResponse.json({ error: 'Обовʼязкові поля: імʼя, телефон, пароль' }, { status: 400 });
    }

    await connectToDatabase();

    const existingUserByPhone = await User.findOne({ phone });
    if (existingUserByPhone) {
      return NextResponse.json({ error: 'Користувач з таким телефоном вже існує' }, { status: 400 });
    }

    // Нормалізуємо email: перетворюємо порожні рядки, null, undefined на undefined
    const normalizedEmail = email && typeof email === 'string' && email.trim() !== '' 
      ? email.trim().toLowerCase() 
      : undefined;

    // Перевіряємо email тільки якщо він не порожній
    if (normalizedEmail) {
      const existingUserByEmail = await User.findOne({ email: normalizedEmail });
      if (existingUserByEmail) {
        return NextResponse.json({ error: 'Користувач з таким email вже існує' }, { status: 400 });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const { syncShipmentsLegacyFlag } = await import('@/app/lib/shipments-permissions');

    // Створюємо об'єкт користувача, додаючи email тільки якщо він не порожній
    const userData: any = {
      name,
      phone,
      password: hashedPassword,
      roles: Array.isArray(roles) && roles.length > 0 ? roles : ['admin'],
      permissions: syncShipmentsLegacyFlag(
        permissions || {
          catalog: true,
          catalogEdit: false,
          carsDonors: true,
          carsRestored: true,
          createRestored: false,
          admin: false,
          users: false,
          reports: false,
          settings: false,
          tools: false,
          profile: true,
          manageRoles: false,
          telegram: false,
          incoming: false,
          incomingEdit: false,
          shipments: false,
          shipmentsView: false,
          shipmentsEdit: false,
          sales: false,
          salesView: false,
          salesEdit: false,
          toolsAccess: null
        }
      ),
      active: true
    };

    // Додаємо email тільки якщо він нормалізований (не undefined)
    if (normalizedEmail) {
      userData.email = normalizedEmail;
    }

    try {
      const newUser = new User(userData);
      await newUser.save();

      const userResponse = newUser.toObject();
      const { password, ...userWithoutPassword } = userResponse;

      return NextResponse.json({ user: userWithoutPassword }, { status: 201 });
    } catch (saveError: any) {
      // Автоматичне виправлення індексу при помилці duplicate key для email
      if (saveError.code === 11000 && saveError.keyPattern && saveError.keyPattern.email) {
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
            
            // Повторюємо спробу створення користувача
            const newUser = new User(userData);
            await newUser.save();
            const userResponse = newUser.toObject();
            const { password: _, ...userWithoutPassword } = userResponse;
            return NextResponse.json({ user: userWithoutPassword }, { status: 201 });
          }
        } catch (fixError: any) {
          return NextResponse.json({ 
            error: 'Помилка виправлення індексу email: ' + fixError.message 
          }, { status: 500 });
        }
      }
      throw saveError;
    }
  } catch (error: any) {
    return NextResponse.json({ error: 'Внутрішня помилка сервера: ' + error.message }, { status: 500 });
  }
}
