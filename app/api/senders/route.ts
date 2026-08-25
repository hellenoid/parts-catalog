import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Sender from '@/app/api/models/Sender';

// GET - отримати всіх відправників
export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();

    const senders = await Sender.find().sort({ createdAt: -1 }).lean();

    // Переконуємося, що всі відправники мають поле useAutoFetch
    // Також оновлюємо документи в базі, якщо у них відсутнє це поле
    const normalizedSenders = await Promise.all(senders.map(async (sender) => {
      let needsUpdate = false;
      const updates: any = {};

      if (sender.useAutoFetch === undefined) {
        updates.useAutoFetch = false;
        needsUpdate = true;
      }

      if (needsUpdate) {
        await Sender.findByIdAndUpdate(sender._id, updates);
      }

      return {
        ...sender,
        useAutoFetch: sender.useAutoFetch !== undefined ? sender.useAutoFetch : false
      };
    }));

    return NextResponse.json({ senders: normalizedSenders });
  } catch (error: any) {
    console.error('Помилка отримання відправників:', error);
    return NextResponse.json(
      { error: 'Помилка отримання відправників', details: error.message },
      { status: 500 }
    );
  }
}

// POST - створити нового відправника
export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    
    // Перевірка дозволів
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }
    
    const { verifyToken } = await import('@/app/api/lib/auth');
    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }
    
    // Перевіряємо дозвіл на редагування
    const hasEditPermission = (decoded.permissions as any)?.shipmentsEdit || (decoded.permissions as any)?.shipments;
    if (!hasEditPermission) {
      return NextResponse.json({ error: 'Недостатньо дозволів' }, { status: 403 });
    }
    
    const body = await request.json();

    if (!body.name || !body.apiKey) {
      return NextResponse.json(
        { error: 'Назва та API ключ обов\'язкові' },
        { status: 400 }
      );
    }

    const sender = new Sender({
      name: body.name.trim(),
      apiKey: body.apiKey.trim(),
      phoneNumber: body.phoneNumber?.trim() || '',
      documentNumbers: body.documentNumbers || [],
      isActive: body.isActive !== undefined ? body.isActive : true,
      syncIntervalMinutes: body.syncIntervalMinutes !== undefined ? body.syncIntervalMinutes : 30,
      useAutoFetch: body.useAutoFetch !== undefined ? body.useAutoFetch : false
    });

    await sender.save();

    // Отримуємо свіжий об'єкт з бази з усіма полями
    const newSender = await Sender.findById(sender._id).lean();

    return NextResponse.json(newSender, { status: 201 });
  } catch (error: any) {
    console.error('Помилка створення відправника:', error);
    
    if (error.code === 11000) {
      return NextResponse.json(
        { error: 'Відправник з такою назвою вже існує' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'Помилка створення відправника', details: error.message },
      { status: 500 }
    );
  }
}

