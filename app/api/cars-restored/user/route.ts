import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/app/api/lib/mongodb';
import CarRestored from '@/app/api/models/CarRestored';
import User from '@/app/api/models/User';
import { Buffer } from 'buffer';
import { hasAnyRole, resolveUserRoles } from '@/lib/user-roles';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    await connectDB();

    let query: any = {};

    // Якщо userId не передано, отримуємо поточного користувача з сесії
    if (userId) {
      query.responsible = userId;
    } else {
      // Отримуємо поточного користувача з cookies
      const cookieHeader = request.headers.get('cookie');
      let currentUser = null;
      
      if (cookieHeader) {
        try {
          const sessionCookie = cookieHeader.split(';').find(cookie => cookie.trim().startsWith('session='));
          if (sessionCookie) {
            const sessionValue = sessionCookie.split('=')[1];
            const decodedSession = Buffer.from(sessionValue, 'base64').toString('utf-8');
            const sessionData = JSON.parse(decodedSession);
            
            if (sessionData && sessionData.userId) {
              currentUser = await User.findById(sessionData.userId);
            }
          }
        } catch (error) {
          console.error('Error parsing session:', error);
        }
      }
      
      // Фільтруємо за користувачем, якщо не адмін
      if (currentUser && !hasAnyRole(resolveUserRoles(currentUser), ['admin'])) {
        query.responsible = currentUser._id;
      } else if (!currentUser) {
        // Якщо користувач не автентифікований, повертаємо порожній результат
        return NextResponse.json({ 
          cars: [],
          totalRewardAmount: 0,
          count: 0
        });
      }
      // Адміни бачать всі дані, коли userId не передано
    }

    // Фільтр за датою (createdAt)
    if (startDate && endDate) {
      query.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const cars = await CarRestored.find(query)
      .sort({ createdAt: -1 })
      .lean();

    // Convert dates to strings for JSON serialization
    const formattedCars = cars.map((car: any) => ({
      ...car,
      createdAt: car.createdAt ? car.createdAt.toISOString() : null,
      updatedAt: car.updatedAt ? car.updatedAt.toISOString() : null,
    }));

    // Розраховуємо загальну суму винагород
    const totalRewardAmount = formattedCars.reduce((sum: number, car: any) => {
      if (car.rewardAmount && car.rewardAmount > 0) {
        return sum + car.rewardAmount;
      }
      return sum;
    }, 0);

    return NextResponse.json({ 
      cars: formattedCars,
      totalRewardAmount,
      count: formattedCars.length
    });
  } catch (error: any) {
    console.error('Error fetching user restored cars:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user restored cars', details: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}
