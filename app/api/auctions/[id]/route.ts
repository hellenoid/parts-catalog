import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import { ObjectId } from 'mongodb';
import Auction from '@/app/api/models/Auction';
import User from '@/app/api/models/User';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    await connectToDatabase();

    // Get user information if userId changed
    let userName = undefined;
    if (body.userId) {
      try {
        const userObjectId = typeof body.userId === 'string' ? new ObjectId(body.userId) : body.userId;
        const user = await User.findById(userObjectId);
        if (user) {
          userName = user.name;
        }
      } catch (error) {
        console.error('Error converting userId to ObjectId:', error);
      }
    }

    const updateData: any = {
      updatedAt: new Date()
    };

    // Only include fields that are provided in request
    if (body.carMake !== undefined) updateData.carMake = body.carMake;
    if (body.carModel !== undefined) updateData.carModel = body.carModel;
    if (body.carYear !== undefined) updateData.carYear = body.carYear;
    if (body.carVin !== undefined) updateData.carVin = body.carVin;
    if (body.auctionName !== undefined) updateData.auctionName = body.auctionName;
    if (body.lotNumber !== undefined) updateData.lotNumber = body.lotNumber;
    if (body.winDate !== undefined) updateData.winDate = new Date(body.winDate);
    if (body.winPrice !== undefined) updateData.winPrice = body.winPrice;
    if (body.userId !== undefined) {
      try {
        updateData.userId = typeof body.userId === 'string' ? new ObjectId(body.userId) : body.userId;
      } catch (error) {
        console.error('Error converting userId for update:', error);
      }
    }
    if (userName !== undefined) updateData.userName = userName;
    if (body.rewardAmount !== undefined) updateData.rewardAmount = body.rewardAmount;
    if (body.rewardCurrency !== undefined) updateData.rewardCurrency = body.rewardCurrency;
    if (body.containerNumber !== undefined) updateData.containerNumber = body.containerNumber;
    if (body.engineVolume !== undefined) updateData.engineVolume = body.engineVolume;

    const auction = await Auction.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).populate('userId', 'name email');

    if (!auction) {
      return NextResponse.json(
        { error: 'Auction not found' },
        { status: 404 }
      );
    }

    // Convert dates to strings for JSON serialization
    const formattedAuction = {
      ...auction.toObject(),
      // Переконуємось що userId є рядком
      userId: auction.userId?._id?.toString() || auction.userId?.toString() || auction.userId,
      winDate: auction.winDate ? auction.winDate.toISOString() : null,
      paidDate: auction.paidDate ? auction.paidDate.toISOString() : null,
      createdAt: auction.createdAt ? auction.createdAt.toISOString() : null,
      updatedAt: auction.updatedAt ? auction.updatedAt.toISOString() : null,
    };

    return NextResponse.json({
      message: 'Auction updated successfully',
      auction: formattedAuction
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to update auction' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await connectToDatabase();

    const auction = await Auction.findByIdAndDelete(id);

    if (!auction) {
      return NextResponse.json(
        { error: 'Auction not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: 'Auction deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting auction:', error);
    return NextResponse.json(
      { error: 'Failed to delete auction' },
      { status: 500 }
    );
  }
}
