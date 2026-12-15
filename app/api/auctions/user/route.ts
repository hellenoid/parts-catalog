import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import { ObjectId } from 'mongodb';
import Auction from '@/app/api/models/Auction';
import { getCurrentUser } from '@/app/api/lib/auth';
import { hasAnyRole, resolveUserRoles } from '@/lib/user-roles';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    await connectToDatabase();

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
      if (!ObjectId.isValid(userId)) {
        return NextResponse.json({ error: 'Invalid userId' }, { status: 400 });
      }
      if (!canViewAll && userId !== currentUserId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      query.userId = new ObjectId(userId);
    } else {
      query.userId = currentUser._id;
    }

    // Фільтр за датою (winDate)
    if (startDate && endDate) {
      query.winDate = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const auctions = await Auction.find(query)
      .sort({ winDate: -1 })
      .populate('userId', '_id name email')
      .lean();

    // Convert dates to strings for JSON serialization
    const formattedAuctions = auctions.map((auction: any) => ({
      ...auction,
      userId: auction.userId?._id?.toString() || auction.userId?.toString() || auction.userId,
      winDate: auction.winDate ? auction.winDate.toISOString() : null,
      paidDate: auction.paidDate ? auction.paidDate.toISOString() : null,
      createdAt: auction.createdAt ? auction.createdAt.toISOString() : null,
      updatedAt: auction.updatedAt ? auction.updatedAt.toISOString() : null,
    }));

    // Розраховуємо загальну суму винагород (всі, незалежно від статусу для профілю)
    const totalRewardAmount = formattedAuctions.reduce((sum: number, auction: any) => {
      if (auction.rewardAmount) {
        return sum + auction.rewardAmount;
      }
      return sum;
    }, 0);

    return NextResponse.json({
      auctions: formattedAuctions,
      totalRewardAmount,
      count: formattedAuctions.length
    });
  } catch (error: any) {
    console.error('Error fetching user auctions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user auctions', details: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}
