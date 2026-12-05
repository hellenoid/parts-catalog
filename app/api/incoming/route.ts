import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '../lib/auth';
import { getIncomings, createIncoming } from './data';


export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Не авторизований' }, { status: 401 });
    }

    const user = await verifyToken(token);
    if (!user) {
      return NextResponse.json({ error: 'Не авторизований' }, { status: 401 });
    }

    // Перевіряємо права доступу
    if (!(user.permissions as any)?.incoming) {
      return NextResponse.json({ error: 'Немає прав доступу' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    const incomings = await getIncomings(status || undefined);

    return NextResponse.json({
      success: true,
      data: incomings
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Не авторизований' }, { status: 401 });
    }

    const user = await verifyToken(token);
    if (!user) {
      return NextResponse.json({ error: 'Не авторизований' }, { status: 401 });
    }

    // Перевіряємо права доступу
    if (!(user.permissions as any)?.incoming) {
      return NextResponse.json({ error: 'Немає прав доступу' }, { status: 403 });
    }

    const body = await request.json();
    const { name, comment } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: 'Назва надходження обов\'язкова' },
        { status: 400 }
      );
    }

    // Створюємо нове надходження
    const newIncoming = await createIncoming({
      name: name.trim(),
      status: 'draft',
      comment: comment?.trim() || undefined,
      parts: [],
      createdBy: user.userId as string
    });

    return NextResponse.json({
      success: true,
      data: newIncoming
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}
