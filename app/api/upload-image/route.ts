import { NextRequest, NextResponse } from 'next/server';
import { v2 as cloudinary } from 'cloudinary';

// Налаштування Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const carNumber = formData.get('carNumber') as string;
    const carType = formData.get('carType') as string; // 'donor' або 'restored'
    const imageIndex = formData.get('imageIndex') as string;

    if (!file) {
      return NextResponse.json(
        { error: 'Файл не надано' },
        { status: 400 }
      );
    }

    if (!carNumber) {
      return NextResponse.json(
        { error: 'Номер автомобіля не надано' },
        { status: 400 }
      );
    }

    if (!carType || !['donor', 'restored'].includes(carType)) {
      return NextResponse.json(
        { error: 'Тип автомобіля не вказано або некоректний (donor або restored)' },
        { status: 400 }
      );
    }

    // Перевірка типу файлу
    if (!file.type.startsWith('image/')) {
      return NextResponse.json(
        { error: 'Файл повинен бути зображенням' },
        { status: 400 }
      );
    }

    // Перевірка розміру (максимум 10MB)
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: 'Розмір файлу перевищує 10MB' },
        { status: 400 }
      );
    }

    // Конвертація файлу в buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Формуємо назву файлу: /cars/[тип]/[Номер автомобіля]/номер_автомобіля_01.jpg
    const index = imageIndex ? parseInt(imageIndex) : 1;
    const paddedIndex = String(index).padStart(2, '0');
    const folder = `cars/${carType}/${carNumber}`;
    const publicId = `${carNumber}_${paddedIndex}`;

    // Завантаження в Cloudinary
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        {
          public_id: publicId,
          folder: folder,
          resource_type: 'image',
          quality: 'auto:good',
          fetch_format: 'auto',
          overwrite: true, // Перезаписуємо якщо файл існує
        },
        (error, result) => {
          if (error) {
            reject(error);
          } else {
            resolve(result);
          }
        }
      ).end(buffer);
    });

    return NextResponse.json({
      success: true,
      imageUrl: (result as any).secure_url,
      publicId: (result as any).public_id,
      width: (result as any).width,
      height: (result as any).height,
      size: (result as any).bytes,
      format: (result as any).format,
    });

  } catch (error) {
    console.error('❌ Помилка завантаження зображення:', error);
    return NextResponse.json(
      { error: 'Помилка завантаження зображення', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

// Видалення зображення
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const publicId = searchParams.get('publicId');

    if (!publicId) {
      return NextResponse.json(
        { error: 'publicId не надано' },
        { status: 400 }
      );
    }

    const result = await cloudinary.uploader.destroy(publicId);

    return NextResponse.json({
      success: true,
      result,
    });

  } catch (error) {
    console.error('Помилка видалення зображення:', error);
    return NextResponse.json(
      { error: 'Помилка видалення зображення', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
