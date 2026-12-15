import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import User from '@/app/api/models/User';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import { resolveUserRoles } from '@/lib/user-roles';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

export async function POST(req: NextRequest) {
  try {
    const { phone, password, rememberMe } = await req.json();

    if (!phone || !password) {
      return NextResponse.json({ error: 'Введіть номер телефону та пароль' }, { status: 400 });
    }

    try {
      await connectToDatabase();
    } catch (dbError: any) {
      console.error('[LOGIN] Помилка підключення до БД:', dbError?.message);
      return NextResponse.json({
        error: 'Помилка підключення до бази даних',
        details: process.env.NODE_ENV === 'development' ? dbError?.message : undefined
      }, { status: 503 });
    }
    const user = await User.findOne({ phone: phone });

    if (!user) {
      return NextResponse.json({ error: 'Невірний номер телефону або пароль' }, { status: 401 });
    }

    if (!user.active) {
      return NextResponse.json({ error: 'Ваш акаунт деактивовано. Зверніться до адміністратора.' }, { status: 403 });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return NextResponse.json({ error: 'Невірний номер телефону або пароль' }, { status: 401 });
    }

    // Оновлюємо час останнього входу
    await User.findByIdAndUpdate(user._id, { lastLoginAt: new Date() });

    const secret = new TextEncoder().encode(JWT_SECRET);
    
    const shouldRemember = rememberMe === true;
    const expirationTime = shouldRemember ? '30d' : '1d';
    const maxAge = shouldRemember ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
    
    const token = await new SignJWT({
        userId: user._id.toString(),
        phone: user.phone,
        name: user.name,
        roles: resolveUserRoles(user),
        permissions: user.permissions,
      })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime(expirationTime)
      .sign(secret);

    const response = NextResponse.json({ 
      message: 'Вхід успішний',
      user: {
        _id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        roles: resolveUserRoles(user),
        permissions: user.permissions,
        active: user.active
      }
    });
    
    // Використовуємо тільки maxAge для коректної роботи cookie
    // maxAge вказується в секундах
    const cookieOptions: any = {
      httpOnly: true,
      secure: process.env.NODE_ENV !== 'development',
      sameSite: 'lax' as const,
      path: '/',
      maxAge: maxAge, // 30 днів (2592000 сек) або 1 день (86400 сек)
    };
    
    response.cookies.set('token', token, cookieOptions);

    return response;

  } catch (error: any) {
    console.error('[LOGIN] Помилка при вході:', error);
    return NextResponse.json({ 
      error: 'Внутрішня помилка сервера',
      details: process.env.NODE_ENV === 'development' ? error?.message : undefined
    }, { status: 500 });
  }
} 
