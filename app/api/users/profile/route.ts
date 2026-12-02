import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { connectToDatabase } from '../../lib/mongodb';
import User from '../../models/User';
import bcrypt from 'bcryptjs';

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
    const payloadData = payload as { userId?: string; phone?: string; name?: string; role?: string };
    
    // Якщо вказано userId і поточний користувач - супер-адміністратор, використовуємо вказаний userId
    let targetUserId = payloadData.userId;
    if (requestedUserId && payloadData.role === 'superadmin') {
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
    
    // Якщо користувач знайдений, перевіряємо та виправляємо permissions
    if (user) {
      
      // Перевіряємо, чи є всі необхідні поля permissions
      const requiredPermissions = [
        'catalog', 'catalogEdit', 'carsDonors', 'carsRestored', 'createRestored',
        'admin', 'users', 'reports', 'settings', 'tools', 'toolsAccess', 'profile', 'manageRoles',
        'telegram', 'incoming', 'incomingEdit', 'shipments', 'shipmentsView',
        'shipmentsEdit', 'sales', 'salesView', 'salesEdit'
      ];
      let needsUpdate = false;
      
      // Перевіряємо, чи існує permissions об'єкт
      if (!user.permissions) {
        needsUpdate = true;
      } else {
        for (const perm of requiredPermissions) {
          if (user.permissions[perm as keyof typeof user.permissions] === undefined) {
            needsUpdate = true;
          }
        }
      }
      
      // Якщо потрібно оновити permissions
      if (needsUpdate) {
        
        // Встановлюємо значення за замовчуванням
        const defaultPermissions = {
          catalog: user.permissions?.catalog ?? true,
          catalogEdit: user.permissions?.catalogEdit ?? false,
          carsDonors: user.permissions?.carsDonors ?? true,
          carsRestored: user.permissions?.carsRestored ?? true,
          createRestored: user.permissions?.createRestored ?? false,
          admin: user.permissions?.admin ?? false,
          users: user.permissions?.users ?? false,
          reports: user.permissions?.reports ?? false,
          settings: user.permissions?.settings ?? false,
          tools: user.permissions?.tools ?? false,
          toolsAccess: user.permissions?.toolsAccess ?? null,
          profile: user.permissions?.profile ?? true,
          manageRoles: user.permissions?.manageRoles ?? false,
          telegram: user.permissions?.telegram ?? false,
          incoming: user.permissions?.incoming ?? false,
          incomingEdit: user.permissions?.incomingEdit ?? false,
          shipments: user.permissions?.shipments ?? false,
          shipmentsView: user.permissions?.shipmentsView ?? false,
          shipmentsEdit: user.permissions?.shipmentsEdit ?? false,
          sales: user.permissions?.sales ?? false,
          salesView: user.permissions?.salesView ?? false,
          salesEdit: user.permissions?.salesEdit ?? false
        };
        
        // Для супер-адмінів встановлюємо додаткові дозволи
        if (user.role === 'superadmin') {
          defaultPermissions.catalogEdit = true;
          defaultPermissions.createRestored = true;
          defaultPermissions.admin = true;
          defaultPermissions.users = true;
          defaultPermissions.reports = true;
          defaultPermissions.settings = true;
          defaultPermissions.tools = true;
          defaultPermissions.manageRoles = true;
          defaultPermissions.telegram = true;
          defaultPermissions.incoming = true;
          defaultPermissions.incomingEdit = true;
          defaultPermissions.shipments = true;
          defaultPermissions.shipmentsView = true;
          defaultPermissions.shipmentsEdit = true;
        } else if (user.role === 'admin') {
          defaultPermissions.catalogEdit = true;
          defaultPermissions.createRestored = true;
          defaultPermissions.admin = true;
          defaultPermissions.users = true;
          defaultPermissions.reports = true;
          defaultPermissions.tools = true;
          defaultPermissions.telegram = true;
          defaultPermissions.incoming = true;
          defaultPermissions.incomingEdit = true;
          defaultPermissions.shipments = true;
          defaultPermissions.shipmentsView = true;
          defaultPermissions.shipmentsEdit = true;
          defaultPermissions.sales = true;
          defaultPermissions.salesView = true;
          defaultPermissions.salesEdit = true;
        }
        
        // Оновлюємо користувача
        user.permissions = defaultPermissions;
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
