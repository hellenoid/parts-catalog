import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { connectToDatabase } from '../../lib/mongodb';
import User from '../../models/User';
import bcrypt from 'bcryptjs';
import { getRolesFromPayload, isSuperadminRole, resolveUserRoles } from '@/lib/user-roles';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Токен відсутній' }, { status: 401 });
    }

    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);

    await connectToDatabase();
    
    // Перевіряємо, чи це супер-адміністратор і чи вказано userId
    const { searchParams } = new URL(req.url);
    const requestedUserId = searchParams.get('userId');
    
    // Приводимо payload до правильного типу
    const payloadData = payload as { userId?: string; phone?: string; name?: string };
    
    // Якщо вказано userId і поточний користувач - супер-адміністратор, використовуємо вказаний userId
    let targetUserId = payloadData.userId;
    if (requestedUserId && isSuperadminRole(getRolesFromPayload(payload))) {
      targetUserId = requestedUserId;
    }
    
    // Знаходимо користувача за ID
    let user: any = targetUserId ? await User.findById(targetUserId).select('-password') : null;
    
    // Якщо не знайдено за userId і це не супер-адміністратор з requestedUserId, спробуємо інші способи
    if (!user && !requestedUserId) {
      if (payloadData.phone) {
        // Спробуємо знайти за телефоном
        const phoneValue = String(payloadData.phone);
        user = await User.findOne({ phone: phoneValue }).select('-password');
      }
      
      if (!user && payloadData.name) {
        // Спробуємо знайти за ім'ям
        const nameValue = String(payloadData.name);
        user = await User.findOne({ name: nameValue }).select('-password');
      }
    }
    
    // Якщо користувач знайдений — лише доповнюємо відсутні ключі, без overwrite ролі admin
    if (user) {
      const { syncShipmentsLegacyFlag } = await import('@/app/lib/shipments-permissions');
      const permissionDefaults: Record<string, boolean | string | null> = {
        catalog: true,
        catalogEdit: false,
        carsDonors: true,
        carsDonorsEdit: false,
        carsRestored: true,
        createRestored: false,
        admin: false,
        users: false,
        reports: false,
        settings: false,
        tools: false,
        toolsAccess: null,
        profile: true,
        manageRoles: false,
        telegram: false,
        incoming: false,
        incomingEdit: false,
        shipments: false,
        shipmentsView: false,
        shipmentsEdit: false,
        shipmentsViewScope: 'all',
        sales: false,
        salesView: false,
        salesEdit: false
      };

      const current = { ...(user.permissions?.toObject?.() ?? user.permissions ?? {}) };
      let needsUpdate = false;

      for (const [key, defaultValue] of Object.entries(permissionDefaults)) {
        if (current[key] === undefined) {
          current[key] = defaultValue;
          needsUpdate = true;
        }
      }

      const synced = syncShipmentsLegacyFlag(current);
      if (synced.shipments !== current.shipments) {
        Object.assign(current, synced);
        needsUpdate = true;
      }

      if (isSuperadminRole(resolveUserRoles(user))) {
        const superDefaults = {
          catalogEdit: true,
          createRestored: true,
          admin: true,
          users: true,
          reports: true,
          settings: true,
          tools: true,
          manageRoles: true,
          telegram: true,
          incoming: true,
          incomingEdit: true,
          shipments: true,
          shipmentsView: true,
          shipmentsEdit: true,
          sales: true,
          salesView: true,
          salesEdit: true
        };
        for (const [key, value] of Object.entries(superDefaults)) {
          if (current[key] !== value) {
            current[key] = value;
            needsUpdate = true;
          }
        }
      }

      if (needsUpdate) {
        user.permissions = current;
        await user.save();
      }
    }
    
    if (user) {
      // Користувач знайдено
    }

    if (!user) {
      return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
    }

    return NextResponse.json(user);

  } catch (error) {
    return NextResponse.json({ error: 'Помилка отримання профілю' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const token = req.cookies.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Токен відсутній' }, { status: 401 });
    }

    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);

    const body = await req.json();
    const { name, email, phone, newPassword } = body;

    await connectToDatabase();
    
    // Отримуємо userId з payload (може бути userId або _id)
    const userId = (payload as any).userId || (payload as any)._id || (payload as any).id;
    
    if (!userId) {
      return NextResponse.json({ error: 'ID користувача не знайдено в токені' }, { status: 401 });
    }

    // Знаходимо користувача для перевірки
    let currentUser = await User.findById(userId);
    if (!currentUser) {
      // Спробуємо знайти за телефоном
      const payloadData = payload as { phone?: string; name?: string };
      if (payloadData.phone) {
        currentUser = await User.findOne({ phone: String(payloadData.phone) });
      }
    }
    if (!currentUser) {
      // Спробуємо знайти за ім'ям
      const payloadData = payload as { phone?: string; name?: string };
      if (payloadData.name) {
        currentUser = await User.findOne({ name: String(payloadData.name) });
      }
    }

    if (!currentUser) {
      return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
    }

    const actualUserId = currentUser._id.toString();
    
    // Нормалізуємо email: перетворюємо порожні рядки, null, undefined на undefined
    const normalizedEmail = email && typeof email === 'string' && email.trim() !== '' 
      ? email.trim().toLowerCase() 
      : undefined;
    
    // Перевіряємо, чи email не зайнятий іншим користувачем (тільки якщо email вказано)
    if (normalizedEmail) {
      const existingUser = await User.findOne({ email: normalizedEmail, _id: { $ne: actualUserId } });
      if (existingUser) {
        return NextResponse.json({ error: 'Email вже використовується' }, { status: 400 });
      }
    }

    // Забороняємо зміну телефону
    if (phone && phone !== currentUser.phone) {
      return NextResponse.json({ error: 'Номер телефону не можна змінити (зверніться до адміністратора)' }, { status: 400 });
    }

    // Формуємо дані для оновлення (використовуємо поточний телефон користувача)
    const updateQuery: any = {
      $set: {
        name,
        phone: currentUser.phone // Використовуємо поточний телефон, не дозволяємо змінювати
      }
    };

    // Обробка email: якщо порожній - видаляємо поле, якщо не порожній - встановлюємо
    if (normalizedEmail) {
      updateQuery.$set.email = normalizedEmail;
    } else {
      updateQuery.$unset = { email: '' };
    }

    // Якщо вказано новий пароль, хешуємо його
    if (newPassword && newPassword.trim() !== '') {
      if (newPassword.length < 6) {
        return NextResponse.json({ error: 'Пароль повинен містити мінімум 6 символів' }, { status: 400 });
      }
      const saltRounds = 10;
      updateQuery.$set.password = await bcrypt.hash(newPassword, saltRounds);
    }

    const user = await User.findByIdAndUpdate(
      actualUserId,
      updateQuery,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return NextResponse.json({ error: 'Користувача не знайдено' }, { status: 404 });
    }

    return NextResponse.json(user);

  } catch (error: any) {
    console.error('Помилка оновлення профілю:', error);
    return NextResponse.json({ 
      error: error.message || 'Помилка оновлення профілю' 
    }, { status: 500 });
  }
}
