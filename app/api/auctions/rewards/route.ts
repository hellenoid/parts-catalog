import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Auction from '@/app/api/models/Auction';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const year = searchParams.get('year');
    const month = searchParams.get('month');

    await connectToDatabase();

    // Build filter
    const filter: any = {};
    
    if (userId) {
      filter.userId = userId;
    }
    
    // Filter by year and month if provided
    if (year && month) {
      const startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
      const endDate = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59, 999);
      
      filter.winDate = {
        $gte: startDate,
        $lte: endDate
      };
    } else if (year) {
      const startDate = new Date(parseInt(year), 0, 1);
      const endDate = new Date(parseInt(year), 11, 31, 23, 59, 59, 999);
      
      filter.winDate = {
        $gte: startDate,
        $lte: endDate
      };
    }

    // Агрегація для отримання загальної суми винагороди
    const result = await Auction.aggregate([
      {
        $match: {
          ...filter,
          rewardAmount: { $exists: true, $gt: 0 }
        }
      },
      {
        $group: {
          _id: '$userId',
          totalRewardAmount: { $sum: '$rewardAmount' },
          carCount: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    // Якщо вказано userId, повертаємо тільки дані для цього користувача
    if (userId) {
      const userReward = result.find(item => item._id === userId);
      return NextResponse.json({
        userId,
        totalRewardAmount: userReward ? userReward.totalRewardAmount : 0,
        carCount: userReward ? userReward.carCount : 0
      });
    }

    // Якщо userId не вказано, повертаємо дані для всіх користувачів
    return NextResponse.json({
      rewards: result
    });

  } catch (error) {
    console.error('Помилка при отриманні даних про винагороди:', error);
    return NextResponse.json(
      { error: 'Помилка при отриманні даних про винагороди' },
      { status: 500 }
    );
  }
}
