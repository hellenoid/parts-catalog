import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '../../lib/auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    // Перевірка авторизації
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }

    // Отримуємо дані форми
    const formData = await request.formData();
    const file = formData.get('image') as File;

    if (!file) {
      return NextResponse.json({ error: 'Файл не надано' }, { status: 400 });
    }

    // Перевірка типу файлу
    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ error: 'Файл повинен бути зображенням' }, { status: 400 });
    }

    // Перевірка розміру (максимум 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return NextResponse.json({ error: 'Розмір файлу перевищує 10MB' }, { status: 400 });
    }

    // Конвертуємо файл в base64 для зберігання (тимчасово)
    // Пізніше можна інтегрувати Cloudinary
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString('base64');
    const dataUrl = `data:${file.type};base64,${base64}`;

    // Генеруємо унікальне ім'я файлу
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const fileExtension = file.name.split('.').pop() || 'jpg';
    const fileName = `part-${timestamp}-${randomString}.${fileExtension}`;

    // Тимчасово повертаємо base64 URL
    // Пізніше тут буде завантаження на Cloudinary
    return NextResponse.json({
      success: true,
      url: dataUrl, // Тимчасово base64, пізніше буде Cloudinary URL
      fileName,
      size: file.size,
      type: file.type,
    });
  } catch (error: any) {
    console.error('Помилка завантаження зображення:', error);
    return NextResponse.json(
      { error: 'Помилка завантаження зображення', details: error.message },
      { status: 500 }
    );
  }
}

