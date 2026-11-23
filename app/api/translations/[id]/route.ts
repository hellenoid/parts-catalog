import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { ObjectId } from 'mongodb';

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Некоректний ідентифікатор' }, { status: 400 });
    }

    const body = await request.json();
    const ru = typeof body.ru === 'string' ? body.ru.trim() : undefined;
    const ua = typeof body.ua === 'string' ? body.ua.trim() : undefined;

    if (ru === undefined && ua === undefined) {
      return NextResponse.json({ error: 'Немає даних для оновлення' }, { status: 400 });
    }
    if ((ru !== undefined && !ru) || (ua !== undefined && !ua)) {
      return NextResponse.json({ error: 'Поля ru та ua не можуть бути порожніми' }, { status: 400 });
    }

    const db = await connectToDatabase();
    const translations = db.collection('translations');

    if (ru) {
      const duplicate = await translations.findOne({ ru, _id: { $ne: new ObjectId(id) } });
      if (duplicate) {
        return NextResponse.json({ error: 'Переклад для цього російського тексту вже існує' }, { status: 400 });
      }
    }

    const update: Record<string, string | Date> = { updatedAt: new Date() };
    if (ru !== undefined) update.ru = ru;
    if (ua !== undefined) update.ua = ua;

    const result = await translations.updateOne({ _id: new ObjectId(id) }, { $set: update });
    if (result.matchedCount === 0) {
      return NextResponse.json({ error: 'Переклад не знайдено' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Помилка оновлення перекладу' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Некоректний ідентифікатор' }, { status: 400 });
    }

    const db = await connectToDatabase();
    const translations = db.collection('translations');

    const result = await translations.deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: 'Переклад не знайдено' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Помилка видалення перекладу' }, { status: 500 });
  }
}
