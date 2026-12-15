import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import { ObjectId } from 'mongodb';
import Auction from '@/app/api/models/Auction';
import User from '@/app/api/models/User';
import { Buffer } from 'buffer';
import { hasAnyRole, resolveUserRoles } from '@/lib/user-roles';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    await connectToDatabase();

    let query: any = {};

    // Якщо userId не передано, отримуємо поточного користувача з сесії
    if (userId) {
      query.userId = new ObjectId(userId);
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
        query.userId = currentUser._id;
      } else if (!currentUser) {
        // Якщо користувач не автентифікований, повертаємо порожній результат
        return NextResponse.json({ 
          auctions: [],
          totalRewardAmount: 0,
          count: 0
        });
      }
      // Адміни бачать всі дані, коли userId не передано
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
