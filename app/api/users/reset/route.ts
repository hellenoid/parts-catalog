import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { connectToDatabase } from '../../lib/mongodb';
import User from '../../models/User';
import bcrypt from 'bcryptjs';
import { getRolesFromPayload, isSuperadminRole } from '@/lib/user-roles';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

export async function POST(req: NextRequest) {
  try {
    // Перевіряємо, чи користувач має права на це
    const token = req.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Токен відсутній' }, { status: 401 });
    }

    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    
    // Тільки супер-адміни можуть скидати користувачів
    if (!isSuperadminRole(getRolesFromPayload(payload))) {
      return NextResponse.json({ error: 'Недостатньо прав' }, { status: 403 });
    }

    await connectToDatabase();
    
    // Видаляємо всіх користувачів
    const deleteResult = await User.deleteMany({});
    
    // Створюємо нового супер-адміна
    const hashedPassword = await bcrypt.hash('123456', 10);
    
    const superadmin = new User({
      name: 'Супер-Адміністратор',
      phone: '0501234567',
      email: 'admin@example.com',
      password: hashedPassword,
      roles: ['superadmin'],
      permissions: {
        catalog: true,
        catalogEdit: true,
        carsDonors: true,
        carsRestored: true,
        createRestored: true,
        admin: true,
        users: true,
        reports: true,
        settings: true,
        tools: true,
        profile: true,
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
      },
      active: true
    });
    
    await superadmin.save();
    
    // Створюємо тестового користувача
    const testUser = new User({
      name: 'Тестовий Користувач',
      phone: '0507654321',
      email: 'test@example.com',
      password: hashedPassword,
      roles: ['manager'],
      permissions: {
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
        salesEdit: false
      },
      active: true
    });
    
    await testUser.save();
    
    return NextResponse.json({ 
      message: 'Користувачі скинуті успішно',
      created: {
        superadmin: {
          phone: '0501234567',
          password: '123456'
        },
        testUser: {
          phone: '0507654321',
          password: '123456'
        }
      }
    });

  } catch (error) {
    return NextResponse.json({ error: 'Помилка скидання користувачів' }, { status: 500 });
  }
}
