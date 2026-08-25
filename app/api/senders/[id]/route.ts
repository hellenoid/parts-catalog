import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Sender from '@/app/api/models/Sender';

// GET - отримати відправника за ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    
    const { id } = await params;
    const sender = await Sender.findById(id);
    
    if (!sender) {
      return NextResponse.json(
        { error: 'Відправника не знайдено' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(sender);
  } catch (error: any) {
    console.error('Помилка отримання відправника:', error);
    return NextResponse.json(
      { error: 'Помилка отримання відправника', details: error.message },
      { status: 500 }
    );
  }
}

// PUT - оновити відправника
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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
    
    const { id } = await params;
    const body = await request.json();

    const sender = await Sender.findById(id);

    if (!sender) {
      return NextResponse.json(
        { error: 'Відправника не знайдено' },
        { status: 404 }
      );
    }

    if (body.name !== undefined) {
      sender.name = body.name.trim();
    }
    if (body.apiKey !== undefined) {
      sender.apiKey = body.apiKey.trim();
    }
    if (body.phoneNumber !== undefined) {
      sender.phoneNumber = body.phoneNumber.trim();
    }
    if (body.documentNumbers !== undefined) {
      sender.documentNumbers = body.documentNumbers;
    }
    if (body.isActive !== undefined) {
      sender.isActive = body.isActive;
    }
    if (body.syncIntervalMinutes !== undefined) {
      sender.syncIntervalMinutes = body.syncIntervalMinutes;
    }
    if (body.useAutoFetch !== undefined) {
      sender.useAutoFetch = body.useAutoFetch;
    }

    await sender.save();

    // Отримуємо свіжий об'єкт з бази з усіма полями
    const updatedSender = await Sender.findById(id).lean();

    return NextResponse.json(updatedSender);
  } catch (error: any) {
    console.error('Помилка оновлення відправника:', error);
    return NextResponse.json(
      { error: 'Помилка оновлення відправника', details: error.message },
      { status: 500 }
    );
  }
}

// DELETE - видалити відправника
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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
    
    const { id } = await params;
    const sender = await Sender.findByIdAndDelete(id);
    
    if (!sender) {
      return NextResponse.json(
        { error: 'Відправника не знайдено' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Відправника видалено' });
  } catch (error: any) {
    console.error('Помилка видалення відправника:', error);
    return NextResponse.json(
      { error: 'Помилка видалення відправника', details: error.message },
      { status: 500 }
    );
  }
}

