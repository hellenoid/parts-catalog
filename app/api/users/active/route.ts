import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { connectToDatabase } from '../../lib/mongodb';
import User from '../../models/User';
import { resolveUserRoles } from '@/lib/user-roles';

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
    
    const currentUser = await User.findById(payload.userId).select('-password');
    const p = currentUser?.permissions;
    const canListUsers =
      !!p?.admin || !!p?.sales || !!p?.salesView;

    if (!currentUser || !canListUsers) {
      return NextResponse.json({ error: 'Недостатньо прав доступу' }, { status: 403 });
    }

    // Отримуємо всіх користувачів з часом останнього входу
    const allUsers = await User.find({})
    .select('name phone email roles role lastLoginAt createdAt active')
    .sort({ lastLoginAt: -1 });

    const resolvedUsers = allUsers.map((u) => ({
      ...u.toObject(),
      roles: resolveUserRoles(u)
    }));

    // Додаємо інформацію про поточного користувача
    const currentUserInfo = {
      _id: currentUser._id,
      name: currentUser.name,
      phone: currentUser.phone,
      email: currentUser.email,
      roles: resolveUserRoles(currentUser),
      lastLoginAt: currentUser.lastLoginAt,
      createdAt: currentUser.createdAt,
      active: currentUser.active,
      isCurrentUser: true
    };

    // Об'єднуємо поточного користувача з іншими користувачами
    const usersWithCurrentUser = [currentUserInfo, ...resolvedUsers.filter(user => 
      user._id.toString() !== currentUser._id.toString()
    )];

    return NextResponse.json({ 
      users: usersWithCurrentUser,
      total: usersWithCurrentUser.length
    });

  } catch (error) {
    return NextResponse.json({ error: 'Внутрішня помилка сервера' }, { status: 500 });
  }
}
