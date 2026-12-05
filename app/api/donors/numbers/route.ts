import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import connectDB from '../../lib/mongodb';
import Car from '../../models/Car';
import { verifyToken } from '../../lib/auth';

export const dynamic = 'force-dynamic';

// Повертає список номерів донорів для автокомпліту
export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const user = await verifyToken(token);
    if (!user) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }

    await connectDB();

    const donors = await Car.find({
      donorNumber: { $exists: true, $nin: [null, ''] },
      $or: [
        { carType: 'donor' },
        { carType: { $exists: false } },
        { carType: null }
      ]
    })
      .select('donorNumber brand modelName year')
      .sort({ donorNumber: 1 })
      .lean();

    const seen = new Set<string>();
    const data = donors
      .filter((car: any) => {
        const num = (car.donorNumber || '').trim();
        if (!num || seen.has(num)) return false;
        seen.add(num);
        return true;
      })
      .map((car: any) => {
        const description = [car.brand, car.modelName, car.year].filter(Boolean).join(' ');
        return {
          value: car.donorNumber.trim(),
          label: description ? `${car.donorNumber.trim()} — ${description}` : car.donorNumber.trim()
        };
      });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('Помилка отримання списку донорів:', error);
    return NextResponse.json({ error: 'Внутрішня помилка сервера' }, { status: 500 });
  }
}
