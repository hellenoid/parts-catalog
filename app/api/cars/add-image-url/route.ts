import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyToken } from '../../lib/auth';
import connectDB from '../../lib/mongodb';
import Car from '../../models/Car';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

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

    // Отримуємо дані з тіла запиту
    const body = await request.json();
    const { imageUrl, carId } = body;

    if (!imageUrl) {
      return NextResponse.json({ error: 'URL зображення не надано' }, { status: 400 });
    }

    if (!carId) {
      return NextResponse.json({ error: 'ID автомобіля не надано' }, { status: 400 });
    }

    // Отримуємо дані автомобіля для VIN
    await connectDB();
    const car = await Car.findById(carId);
    
    if (!car) {
      return NextResponse.json({ error: 'Автомобіль не знайдено' }, { status: 404 });
    }

    // Генеруємо назву файлу на основі типу автомобіля
    let fileNameSuffix = '00000'; // Значення за замовчуванням
    
    // Для донорів використовуємо donorNumber
    if (car.carType === 'donor' && car.donorNumber) {
      fileNameSuffix = car.donorNumber;
    }
    // Для restored автомобілів також пробуємо donorNumber
    else if (car.carType === 'restored' && car.donorNumber) {
      fileNameSuffix = car.donorNumber;
    }
    // Якщо немає donorNumber, пробуємо VIN
    else if (car.vin) {
      fileNameSuffix = car.vin.slice(-5); // Останні 5 символів VIN
    }
    // Якщо немає VIN, використовуємо останні 5 символів _id
    else if (car._id) {
      fileNameSuffix = car._id.slice(-5);
    }

    // Визначаємо номер фотографії (кількість існуючих фото + 1)
    const photoNumber = (car.images?.length || 0) + 1;

    // Формуємо назву файлу
    const fileName = `${fileNameSuffix}_${photoNumber}.jpg`;

    // Очищуємо URL від параметрів (наприклад, ?retry=0)
    let cleanImageUrl = imageUrl.split('?')[0];
    
    // Конвертуємо deepzoom URL в пряме посилання на зображення
    if (imageUrl.includes('anvis.iaai.com/deepzoom')) {
      const urlParams = new URL(imageUrl);
      const imageKey = urlParams.searchParams.get('imageKey');
      
      if (imageKey) {
        // Спробуємо стандартне посилання на зображення IAAI
        cleanImageUrl = `https://anvis.iaai.com/images?imageKey=${imageKey}`;
      }
    }
    // Обробляємо Copart URL з параметрами
    else if (imageUrl.includes('cs.copart.com')) {
      // Copart URL вже є прямим посиланням на зображення, просто очищуємо від параметрів
    }
    // Обробляємо інші IAAI URL
    else if (imageUrl.includes('iaai.com')) {
      // Для інших IAAI URL намагаємось отримати пряме посилання
      if (imageUrl.includes('imageKey=')) {
        const urlParams = new URL(imageUrl);
        const imageKey = urlParams.searchParams.get('imageKey');
        if (imageKey) {
          cleanImageUrl = `https://anvis.iaai.com/images?imageKey=${imageKey}`;
        }
      }
    }

    // Додаємо нове зображення до автомобіля
    // Завантажуємо та зберігаємо зображення з правильною назвою
    try {
      // Завантажуємо зображення
      const imageResponse = await fetch(cleanImageUrl);
      if (!imageResponse.ok) {
        throw new Error(`Failed to fetch image: ${imageResponse.status} ${imageResponse.statusText}`);
      }
      
      const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
      
      // Створюємо папку uploads якщо вона не існує
      const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
      try {
        await mkdir(uploadsDir, { recursive: true });
      } catch (error) {
        // Папка вже існує, це нормально
      }
      
      // Зберігаємо зображення з правильною назвою
      const filePath = path.join(uploadsDir, fileName);
      await writeFile(filePath, imageBuffer);
      
      // Формуємо URL для збереженого файлу
      const savedImageUrl = `/uploads/${fileName}`;
      
      // Додаємо зображення до бази даних
      const updatedCar = await Car.findByIdAndUpdate(
        carId,
        { 
          $push: { images: savedImageUrl },
          updatedAt: new Date()
        },
        { new: true }
      );

      return NextResponse.json({
        success: true,
        url: savedImageUrl,
        originalUrl: imageUrl,
        fileName,
        photoNumber,
        totalImages: updatedCar?.images?.length || 0,
        message: `Зображення ${fileName} успішно завантажено та додано`
      });
    } catch (imageError) {
      // Якщо не вдалося завантажити, просто додаємо оригінальний URL
      
      const updatedCar = await Car.findByIdAndUpdate(
        carId,
        { 
          $push: { images: cleanImageUrl },
          updatedAt: new Date()
        },
        { new: true }
      );

      return NextResponse.json({
        success: true,
        url: cleanImageUrl,
        originalUrl: imageUrl,
        fileName,
        photoNumber,
        totalImages: updatedCar?.images?.length || 0,
        message: `Зображення додано (оригінальний URL) - помилка: ${(imageError as Error).message}`
      });
    }
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Помилка додавання зображення', details: error.message },
      { status: 500 }
    );
  }
}
