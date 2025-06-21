import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Car from '../models/Car';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');
    const donorNumber = searchParams.get('donorNumber');

    let query: any = {};

    if (donorNumber) {
      query.donorNumber = donorNumber;
    }

    await connectDB();

    if (donorNumber) {
      const car = await Car.findOne(query).lean();
      if (!car) {
        return new NextResponse(JSON.stringify({ error: 'Автомобіль не знайдено' }), { status: 404 });
      }
      return NextResponse.json(car);
    }

    const cars = await Car.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Car.countDocuments(query);

    return NextResponse.json({
      cars,
      total,
      hasMore: skip + cars.length < total,
    });
  } catch (error) {
    console.error('Error in GET /api/cars:', error);
    return new NextResponse(
      JSON.stringify({
        error: 'Помилка при отриманні автомобілів',
        details: error instanceof Error ? error.message : 'Невідома помилка',
      }),
      {
        status: 500,
      }
    );
  }
} 