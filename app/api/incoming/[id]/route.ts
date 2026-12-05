import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '../../lib/auth';
import { getIncomingById, updateIncoming, deleteIncoming } from '../data';


export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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

    const incoming = await getIncomingById(id);
    return NextResponse.json({
      success: true,
      data: incoming
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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
    const { name, comment, status, parts } = body;

    const updates: any = {};
    if (name) updates.name = name.trim();
    if (comment !== undefined) updates.comment = comment?.trim() || undefined;
    if (status) updates.status = status;
    if (parts) updates.parts = parts;

    const updatedIncoming = await updateIncoming(id, updates);
    if (!updatedIncoming) {
      return NextResponse.json(
        { error: 'Надходження не знайдено' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: updatedIncoming
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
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

    const success = await deleteIncoming(id);
    if (!success) {
      return NextResponse.json(
        { error: 'Надходження не знайдено' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Надходження видалено'
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}
