import { NextRequest, NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const { restoredNumber, vin } = body;

    await connectDB();

    const CarRestored = require('../../models/CarRestored').default;
    
    // Перевіряємо по номеру
    let existingCar = await CarRestored.findOne({ restoredNumber });
    if (existingCar) {
      return NextResponse.json({
        exists: true,
        carId: existingCar._id,
        matchField: 'restoredNumber'
      });
    }

    // Перевіряємо по VIN якщо він є
    if (vin && vin.trim()) {
      existingCar = await CarRestored.findOne({ vin: vin.trim() });
      if (existingCar) {
        return NextResponse.json({
          exists: true,
          carId: existingCar._id,
          matchField: 'vin'
        });
      }
    }


    return NextResponse.json({
      exists: false
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при перевірці дублікатів' },
      { status: 500 }
    );
  }
}
