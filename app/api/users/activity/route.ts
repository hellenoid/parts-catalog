import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import UserActivity from '@/app/api/models/UserActivity';
import User from '@/app/api/models/User';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Логування активності користувача
export async function POST(req: NextRequest) {
  try {
    const token = req.cookies.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Токен відсутній' }, { status: 401 });
    }

    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    
    // TypeScript fix: properly type the userId from JWT payload
    const userId = typeof payload.userId === 'string' ? payload.userId : String(payload.userId);

    const { path, method, query } = await req.json();

    if (!path || !method) {
      return NextResponse.json({ error: 'Необхідно вказати path та method' }, { status: 400 });
    }

    await connectToDatabase();

    // Зберігаємо активність користувача
    const activity = new UserActivity({
      userId,
      path,
      method,
      query: query || {},
      ip: req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || null,
      userAgent: req.headers.get('user-agent') || null
    });

    await activity.save();

    // Видаляємо старі записи (залишаємо тільки останні 1000 для кожного користувача)
    const userActivities = await UserActivity.find({ userId })
      .sort({ timestamp: -1 })
      .skip(1000)
      .select('_id');
    
    if (userActivities.length > 0) {
      const idsToDelete = userActivities.map(a => a._id);
      await UserActivity.deleteMany({ _id: { $in: idsToDelete } });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Помилка логування активності:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера' }, { status: 500 });
  }
}

// Отримання історії активності користувача
export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Токен відсутній' }, { status: 401 });
    }

    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    
    // TypeScript fix: properly type the userId from JWT payload
    const userId = typeof payload.userId === 'string' ? payload.userId : String(payload.userId);

    await connectToDatabase();

    // Перевіряємо, чи користувач має права адміністратора
    const currentUser = await User.findById(userId).select('-password');
    
    if (!currentUser || !currentUser.permissions?.admin) {
      return NextResponse.json({ error: 'Недостатньо прав доступу' }, { status: 403 });
    }

    // Отримуємо userId з query параметрів
    const { searchParams } = new URL(req.url);
    const targetUserId = searchParams.get('userId');

    if (!targetUserId) {
      return NextResponse.json({ error: 'Необхідно вказати userId' }, { status: 400 });
    }

    // Отримуємо останні 20 записів активності користувача
    const activities = await UserActivity.find({ userId: targetUserId })
      .sort({ timestamp: -1 })
      .limit(20)
      .select('path method query timestamp ip userAgent')
      .lean();

    return NextResponse.json({ 
      activities: activities.map(activity => ({
        ...activity,
        timestamp: activity.timestamp.toISOString()
      }))
    });
  } catch (error: any) {
    console.error('Помилка отримання активності:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера' }, { status: 500 });
  }
}
