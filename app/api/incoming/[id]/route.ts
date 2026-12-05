import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '../../lib/auth';
import { getIncomingById, updateIncoming, deleteIncoming } from '../data';
import {
  syncIncomingPartsDiff,
  postIncomingPartsToCatalog,
  revertIncomingPartsFromCatalog,
  cleanupIncomingPartsFromCatalog,
  restoreCatalogPartsForIncoming
} from '../../lib/incoming-catalog-sync';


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

    // Для чернеток гарантуємо, що всі запчастини відображаються в каталозі
    // (покриває чернетки, створені до появи синхронізації)
    if (incoming && incoming.status === 'draft' && incoming.parts?.length) {
      try {
        await restoreCatalogPartsForIncoming(id, incoming.parts);
      } catch (syncError) {
        console.error('Помилка синхронізації надходження з каталогом:', syncError);
      }
    }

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

    const oldIncoming = await getIncomingById(id);

    // Повернення проведеного надходження в чернетки: спочатку перевіряємо,
    // що всі товари ще в каталозі та не розпродані
    const isRevertToDraft = updates.status === 'draft' && oldIncoming?.status === 'completed';
    if (isRevertToDraft && oldIncoming) {
      const check = await revertIncomingPartsFromCatalog(oldIncoming, false);
      if (!check.ok) {
        return NextResponse.json(
          { error: 'Неможливо повернути надходження в чернетки', problems: check.problems },
          { status: 409 }
        );
      }
    }

    const updatedIncoming = await updateIncoming(id, updates);
    if (!updatedIncoming) {
      return NextResponse.json(
        { error: 'Надходження не знайдено' },
        { status: 404 }
      );
    }

    // Синхронізація запчастин з каталогом
    try {
      if (Array.isArray(updates.parts)) {
        await syncIncomingPartsDiff(id, oldIncoming?.parts || [], updates.parts);
      }
      if (updates.status === 'completed' && oldIncoming?.status !== 'completed') {
        await postIncomingPartsToCatalog(updatedIncoming);
      } else if (updates.status === 'cancelled' && oldIncoming?.status !== 'cancelled') {
        await cleanupIncomingPartsFromCatalog(id, updatedIncoming.parts || []);
      } else if (updates.status === 'draft' && oldIncoming?.status === 'cancelled') {
        await restoreCatalogPartsForIncoming(id, updatedIncoming.parts || []);
      } else if (isRevertToDraft) {
        // completed -> draft: повертаємо кількість товарів у каталозі
        await revertIncomingPartsFromCatalog(updatedIncoming, true);
      }
    } catch (syncError) {
      console.error('Помилка синхронізації надходження з каталогом:', syncError);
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

    const incoming = await getIncomingById(id);
    const success = await deleteIncoming(id);
    if (!success) {
      return NextResponse.json(
        { error: 'Надходження не знайдено' },
        { status: 404 }
      );
    }

    // Прибираємо зі створених цим надходженням позицій каталогу (не чіпає проведені в stock)
    if (incoming) {
      try {
        await cleanupIncomingPartsFromCatalog(id, incoming.parts || []);
      } catch (syncError) {
        console.error('Помилка очищення каталогу після видалення надходження:', syncError);
      }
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
