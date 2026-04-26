import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '../../lib/auth';
import connectDB from '../../lib/mongodb';
import Car from '../../models/Car';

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
    const carId = formData.get('carId') as string;

    if (!file) {
      return NextResponse.json({ error: 'Файл не надано' }, { status: 400 });
    }

    if (!carId) {
      return NextResponse.json({ error: 'ID автомобіля не надано' }, { status: 400 });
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

    // Отримуємо дані автомобіля для VIN
    await connectDB();
    
    // Якщо це тестовий ID, створюємо тестові дані
    if (carId === 'test-car-id') {
      // Створюємо тестове VIN з останніми 5 символами
      const testVinSuffix = '55444'; // Тестові останні 5 символів
      const photoNumber = 1; // Тестовий номер фото
      
      // Конвертуємо файл в base64
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const base64 = buffer.toString('base64');
      const dataUrl = `data:${file.type};base64,${base64}`;

      // Формуємо назву файлу
      const fileName = `${testVinSuffix}_${photoNumber}.jpg`;

      return NextResponse.json({
        success: true,
        url: dataUrl,
        fileName,
        photoNumber,
        totalImages: photoNumber,
        message: `Тестову фотографію ${fileName} успішно завантажено`
      });
    }
    
    const car = await Car.findById(carId);
    
    if (!car) {
      return NextResponse.json({ error: 'Автомобіль не знайдено' }, { status: 404 });
    }

    // Генеруємо назву файлу на основі VIN
    let vinSuffix = '00000'; // Значення за замовчуванням, якщо VIN відсутній
    if (car.vin && car.vin.length >= 5) {
      vinSuffix = car.vin.slice(-5); // Останні 5 символів VIN
    }

    // Визначаємо номер фотографії (кількість існуючих фото + 1)
    const photoNumber = (car.images?.length || 0) + 1;

    // Конвертуємо файл в base64
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString('base64');
    const dataUrl = `data:${file.type};base64,${base64}`;

    // Формуємо назву файлу
    const fileName = `${vinSuffix}_${photoNumber}.jpg`;

    // Додаємо нове зображення до автомобіля
    const updatedCar = await Car.findByIdAndUpdate(
      carId,
      { 
        $push: { images: dataUrl },
        updatedAt: new Date()
      },
      { new: true }
    );

    return NextResponse.json({
      success: true,
      url: dataUrl,
      fileName,
      photoNumber,
      totalImages: updatedCar?.images?.length || 0,
      message: `Фотографію ${fileName} успішно завантажено`
    });
  } catch (error: any) {
    console.error('Помилка завантаження фотографії авто:', error);
    return NextResponse.json(
      { error: 'Помилка завантаження фотографії', details: error.message },
      { status: 500 }
    );
  }
}
