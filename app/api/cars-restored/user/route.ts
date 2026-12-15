import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/app/api/lib/mongodb';
import CarRestored from '@/app/api/models/CarRestored';
import { getCurrentUser } from '@/app/api/lib/auth';
import { hasAnyRole, resolveUserRoles } from '@/lib/user-roles';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    await connectDB();

    const currentUser = await getCurrentUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const roles = resolveUserRoles(currentUser);
    const canViewAll = hasAnyRole(roles, ['admin', 'superadmin', 'super-admin']);
    const currentUserId = currentUser._id.toString();

    let query: any = {};

    if (userId === 'all') {
      if (!canViewAll) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else if (userId) {
      if (!canViewAll && userId !== currentUserId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      query.responsible = userId;
    } else {
      query.responsible = currentUserId;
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
