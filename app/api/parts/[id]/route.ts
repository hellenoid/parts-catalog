import { NextResponse, NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ObjectId } from 'mongodb';

export async function GET(
  request: NextRequest,
  context: { params: { id: string } }
) {
  try {
    // Перевіряємо, чи є переданий ID валідним ObjectId
    if (!ObjectId.isValid(context.params.id)) {
       return NextResponse.json(
        { error: 'Невірний формат ID запчастини' },
        { status: 400 }
      );
    }

    const part = await db.part.findUnique({ where: { id: context.params.id } });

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
