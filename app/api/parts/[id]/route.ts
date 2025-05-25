import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { ObjectId } from 'mongodb';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { db } = await connectToDatabase();
    
    // Перевіряємо, чи є переданий ID валідним ObjectId
    if (!ObjectId.isValid(params.id)) {
       return NextResponse.json(
        { error: 'Невірний формат ID запчастини' },
        { status: 400 }
      );
    }

    const part = await db.collection('parts').findOne({ _id: new ObjectId(params.id) });

    if (!part) {
      return NextResponse.json(
        { error: 'Запчастину не знайдено' },
        { status: 404 }
      );
    }

    return NextResponse.json(part);
  } catch (error) {
    console.error('Помилка при отриманні запчастини:', error);
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
} 