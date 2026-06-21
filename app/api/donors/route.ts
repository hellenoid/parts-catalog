import { NextResponse } from 'next/server';
import connect from '../lib/mongodb';
import Car from '../models/Car';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const donorNumber = searchParams.get('donorNumber');

    if (!donorNumber) {
      return NextResponse.json({ error: 'Donor number is required' }, { status: 400 });
    }

    await connect();

    // Шукаємо донора в колекції cars (автомобілі-донори)
    // Оптимізовано: замінено Prisma на Mongoose для зменшення кількості з'єднань
    const donor = await Car.findOne({
      donorNumber: donorNumber,
      status: 'donor' // Тільки донори
    }).lean();

    if (!donor) {
      return NextResponse.json({ error: 'Donor not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      data: {
        _id: donor._id,
        donorNumber: donor.donorNumber,
        brand: donor.brand,
        modelName: donor.modelName,
        year: donor.year,
        vin: donor.vin,
        engine: donor.engine,
        body: donor.body,
        color: donor.color,
        mileage: donor.mileage,
        images: donor.images,
        price: donor.price,
        storage: donor.storage, // Поставка
        note: donor.note
      }
    });
  } catch (error) {
    console.error('Error fetching donor:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
