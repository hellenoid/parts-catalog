import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import { ObjectId } from 'mongodb';
import Auction from '@/app/api/models/Auction';
import User from '@/app/api/models/User';
import { Buffer } from 'buffer';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    
    // Отримуємо поточного користувача з cookies
    const cookieHeader = request.headers.get('cookie');
    let currentUser = null;
    
    if (cookieHeader) {
      try {
        // Знаходимо session cookie
        const sessionCookie = cookieHeader.split(';').find(cookie => cookie.trim().startsWith('session='));
        if (sessionCookie) {
          const sessionValue = sessionCookie.split('=')[1];
          // Декодуємо з base64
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
    
    let query: any = {};
    
    // Фільтруємо за користувачем, якщо не адмін
    if (currentUser && currentUser.role !== 'admin') {
      query.userId = currentUser._id;
      console.log('🔒 Фільтруємо аукціони для користувача:', currentUser._id);
    } else if (currentUser && currentUser.role === 'admin') {
      console.log('👑 Адмін бачить всі аукціони');
    } else {
      console.log('❌ Користувач не автентифікований, показуємо всі аукціони');
    }
    
    const auctions = await Auction.find(query)
      .sort({ winDate: -1 })
      .populate('userId', '_id name email')
      .lean();

    // Convert dates to strings for JSON serialization
    const formattedAuctions = auctions.map((auction: any) => ({
      ...auction,
      // Переконуємось що userId є рядком
      userId: auction.userId?._id?.toString() || auction.userId?.toString() || auction.userId,
      winDate: auction.winDate ? auction.winDate.toISOString() : null,
      paidDate: auction.paidDate ? auction.paidDate.toISOString() : null,
      createdAt: auction.createdAt ? auction.createdAt.toISOString() : null,
      updatedAt: auction.updatedAt ? auction.updatedAt.toISOString() : null,
    }));

    return NextResponse.json({ auctions: formattedAuctions });
  } catch (error: any) {
    console.error('Error fetching auctions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch auctions', details: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    console.log('POST request body:', body);
    console.log('POST request specific fields:', {
      carMake: body.carMake,
      carModel: body.carModel,
      carYear: body.carYear,
      engineVolume: body.engineVolume,
      auctionName: body.auctionName,
      carMakeType: typeof body.carMake,
      carModelType: typeof body.carModel,
      carYearType: typeof body.carYear,
      engineVolumeType: typeof body.engineVolume,
      auctionNameType: typeof body.auctionName
    });
    await connectToDatabase();

    // Get user information
    let user = null;
    if (body.userId) {
      try {
        const userObjectId = typeof body.userId === 'string' ? new ObjectId(body.userId) : body.userId;
        user = await User.findById(userObjectId);
      } catch (error) {
        console.error('Error converting userId to ObjectId:', error);
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    const auction = new Auction({
      carMake: body.carMake,
      carModel: body.carModel,
      carYear: body.carYear,
      carVin: body.carVin || '', // Дозволяємо порожнє значення
      auctionName: body.auctionName,
      lotNumber: body.lotNumber,
      winDate: new Date(body.winDate),
      winPrice: body.winPrice,
      userId: user._id,
      userName: user.name,
      rewardAmount: body.rewardAmount,
      rewardCurrency: body.rewardCurrency,
      rewardStatus: 'pending',
      containerNumber: body.containerNumber || '',
      engineVolume: body.engineVolume || ''
    });

    try {
      await auction.save();

      // Convert dates to strings for JSON serialization
      const formattedAuction = {
        ...auction.toObject(),
        winDate: auction.winDate ? auction.winDate.toISOString() : null,
        paidDate: auction.paidDate ? auction.paidDate.toISOString() : null,
        createdAt: auction.createdAt ? auction.createdAt.toISOString() : null,
        updatedAt: auction.updatedAt ? auction.updatedAt.toISOString() : null,
      };

      return NextResponse.json(
        { 
          message: 'Auction created successfully',
          auction: formattedAuction
        },
        { status: 201 }
      );
    } catch (validationError: any) {
      console.error('Validation error:', validationError);
      return NextResponse.json(
        { error: 'Validation failed', details: validationError.message || 'Unknown validation error' },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error('Error creating auction:', error);
    return NextResponse.json(
      { error: 'Failed to create auction' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    console.log('PUT request body:', body);
    console.log('PUT request specific fields:', {
      carMake: body.carMake,
      carModel: body.carModel,
      carYear: body.carYear,
      engineVolume: body.engineVolume,
      auctionName: body.auctionName,
      carMakeType: typeof body.carMake,
      carModelType: typeof body.carModel,
      carYearType: typeof body.carYear,
      engineVolumeType: typeof body.engineVolume,
      auctionNameType: typeof body.auctionName
    });
    
    const { id } = body;
    
    if (!id) {
      console.error('PUT error: Missing auction ID');
      return NextResponse.json(
        { error: 'Auction ID is required' },
        { status: 400 }
      );
    }

    await connectToDatabase();

    // Get user information
    let user = null;
    if (body.userId) {
      try {
        const userObjectId = typeof body.userId === 'string' ? new ObjectId(body.userId) : body.userId;
        user = await User.findById(userObjectId);
      } catch (error) {
        console.error('Error converting userId to ObjectId:', error);
      }
    }

    if (!user) {
      console.error('PUT error: User not found for userId:', body.userId);
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    console.log('Updating auction with data:', {
      carMake: body.carMake,
      carModel: body.carModel,
      carYear: body.carYear,
      engineVolume: body.engineVolume
    });

    // Підготовка даних для оновлення
    const updateData = {
      carMake: body.carMake,
      carModel: body.carModel,
      carYear: body.carYear,
      carVin: body.carVin || '', // Дозволяємо порожнє значення
      auctionName: body.auctionName,
      lotNumber: body.lotNumber,
      winDate: new Date(body.winDate),
      winPrice: body.winPrice,
      userId: user._id,
      userName: user.name,
      rewardAmount: body.rewardAmount,
      rewardCurrency: body.rewardCurrency,
      containerNumber: body.containerNumber || '',
      engineVolume: body.engineVolume || '',
      updatedAt: new Date()
    };

    try {
      // Використовуємо findByIdAndUpdate для атомарного оновлення
      const updatedAuction = await Auction.findByIdAndUpdate(
        id,
        updateData,
        { new: true, runValidators: true }
      );

      if (!updatedAuction) {
        console.error('PUT error: Auction not found for id:', id);
        return NextResponse.json(
          { error: 'Auction not found' },
          { status: 404 }
        );
      }

      console.log('Auction updated successfully:', updatedAuction);

      // Convert dates to strings for JSON serialization
      const formattedAuction = {
        ...updatedAuction.toObject(),
        userId: updatedAuction.userId?._id?.toString() || updatedAuction.userId?.toString() || updatedAuction.userId,
        winDate: updatedAuction.winDate ? updatedAuction.winDate.toISOString() : null,
        paidDate: updatedAuction.paidDate ? updatedAuction.paidDate.toISOString() : null,
        createdAt: updatedAuction.createdAt ? updatedAuction.createdAt.toISOString() : null,
        updatedAt: updatedAuction.updatedAt ? updatedAuction.updatedAt.toISOString() : null,
      };

      return NextResponse.json(
        { 
          message: 'Auction updated successfully',
          auction: formattedAuction
        },
        { status: 200 }
      );
    } catch (validationError: any) {
      console.error('Validation error during update:', validationError);
      return NextResponse.json(
        { error: 'Validation failed', details: validationError.message || 'Unknown validation error' },
        { status: 400 }
      );
    }
  } catch (error: any) {
    console.error('Error updating auction:', error);
    return NextResponse.json(
      { error: 'Failed to update auction', details: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'Auction ID is required' },
        { status: 400 }
      );
    }

    await connectToDatabase();
    
    const auction = await Auction.findById(id);
    
    if (!auction) {
      return NextResponse.json(
        { error: 'Auction not found' },
        { status: 404 }
      );
    }

    await Auction.findByIdAndDelete(id);

    return NextResponse.json(
      { message: 'Auction deleted successfully' },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('Error deleting auction:', error);
    return NextResponse.json(
      { error: 'Failed to delete auction', details: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}
