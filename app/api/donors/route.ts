import { NextResponse } from 'next/server';
import { db } from '../../../lib/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const donorNumber = searchParams.get('donorNumber');

    if (!donorNumber) {
      return NextResponse.json({ error: 'Donor number is required' }, { status: 400 });
    }

    // Шукаємо донора в колекції cars (автомобілі-донори)
    const donor = await db.car.findFirst({ 
      where: {
        donorNumber: donorNumber,
        status: 'donor' // Тільки донори
      }
    });

    if (!donor) {
      return NextResponse.json({ error: 'Donor not found' }, { status: 404 });
    }

    return NextResponse.json({ 
      success: true, 
      data: {
        _id: donor.id,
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
