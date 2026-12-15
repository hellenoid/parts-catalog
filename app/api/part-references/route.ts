import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import connect from '../lib/mongodb';
import PartReference from '../models/PartReference';
import { findPartReferenceByNumber, findPartNumberConflict } from '../lib/part-reference-enrichment';
import { applyPartNameToReference, toObjectId } from '../lib/classification';
import { verifyToken } from '../lib/auth';

interface ImageData {
  url: string;
  publicId: string;
  width: number;
  height: number;
  size: number;
  format?: string;
  isMain?: boolean;
}

// Функція для автоматичного заповнення відсутніх даних через ID-зв'язки довідників
async function autoFillMissingData(partData: any) {
  await applyPartNameToReference(partData);
  return partData;
}

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '0');
    const limit = parseInt(searchParams.get('limit') || '50');
    const search = searchParams.get('search') || '';
    const partNumber = searchParams.get('partNumber') || '';
    const category = searchParams.get('category') || '';
    const brand = searchParams.get('brand') || '';
    const subgroup = searchParams.get('subgroup') || '';
    const component = searchParams.get('component') || '';
    const groupId = searchParams.get('groupId') || '';
    const subgroupId = searchParams.get('subgroupId') || '';
    const componentId = searchParams.get('componentId') || '';
    const partNameId = searchParams.get('partNameId') || '';
    const duplicateCheck = searchParams.get('duplicateCheck') === 'true';
    const excludeId = searchParams.get('excludeId') || '';
    const includeCrossNumbers = searchParams.get('includeCrossNumbers') !== 'false';

    // Легка перевірка дублікатів для живої валідації в діалозі
    if (duplicateCheck && partNumber) {
      const conflict = await findPartNumberConflict(partNumber, {
        excludeIds: excludeId ? [excludeId] : [],
        includeCrossNumbers,
      });

      return NextResponse.json({
        conflict: conflict
          ? {
              partNumber: conflict.part.partNumber || '',
              location: conflict.location,
            }
          : null,
      });
    }

    if (partNumber) {
      const match = await findPartReferenceByNumber(partNumber);

      return NextResponse.json({
        parts: match ? [match] : [],
        totalCount: match ? 1 : 0,
        hasMore: false,
      });
    }
    
    // Побудова фільтрів
    const filters: any = {};
    
    if (search) {
      const searchTrimmed = search.trim();
      const searchWords = searchTrimmed.split(/\s+/).filter(Boolean);
      const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      // Пошук по номерах — підрядок усього запиту (з урахуванням дефісів)
      const numberConditions = [
        { partNumber: { $regex: searchTrimmed, $options: 'i' } },
        { partNumber: { $regex: searchTrimmed.replace(/-/g, ''), $options: 'i' } },
        { partNumber: { $regex: searchTrimmed.split('').join('-?'), $options: 'i' } },
        { catalogNumber: { $regex: searchTrimmed, $options: 'i' } },
        { catalogNumber: { $regex: searchTrimmed.replace(/-/g, ''), $options: 'i' } },
        { catalogNumber: { $regex: searchTrimmed.split('').join('-?'), $options: 'i' } },
        { crossNumbers: { $regex: searchTrimmed, $options: 'i' } },
        { crossNumbers: { $regex: searchTrimmed.replace(/-/g, ''), $options: 'i' } },
        { crossNumbers: { $regex: searchTrimmed.split('').join('-?'), $options: 'i' } }
      ];

      // Пошук за словами: кожне слово має зустрічатись у будь-якому з текстових
      // полів (назви UA/RU, альтернативні назви, класифікація).
      // Це дозволяє знаходити "Скло задніх дверей ліве" за запитом "скло дверей".
      const textFields = [
        'nameUA',
        'alternativeNameUA',
        'nameRU',
        'alternativeNameRU',
        'component',
        'group',
        'category'
      ];

      const wordConditions = searchWords.map(word => ({
        $or: textFields.map(field => ({
          [field]: { $regex: escapeRegex(word), $options: 'i' }
        }))
      }));

      filters.$or = [
        { $or: numberConditions },
        ...(wordConditions.length > 0 ? [{ $and: wordConditions }] : [])
      ];
    }
    
    if (category) {
      filters.category = category;
    }
    
    if (brand) {
      filters.brand = brand;
    }
    
    if (subgroup) {
      filters.group = subgroup;
    }

    if (component) {
      filters.component = { $regex: `^${component.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
    }

    const groupIdValue = toObjectId(groupId);
    if (groupIdValue) {
      filters.groupId = groupIdValue;
    }

    const subgroupIdValue = toObjectId(subgroupId);
    if (subgroupIdValue) {
      filters.subgroupId = subgroupIdValue;
    }

    const componentIdValue = toObjectId(componentId);
    if (componentIdValue) {
      filters.componentId = componentIdValue;
    }

    const partNameIdValue = toObjectId(partNameId);
    if (partNameIdValue) {
      filters.partNameId = partNameIdValue;
    }

    const parts = await PartReference.find(filters)
      .sort({ createdAt: -1 })
      .skip(page * limit)
      .limit(limit);
    
        
    const totalCount = await PartReference.countDocuments(filters);
    
    return NextResponse.json({
      parts,
      totalCount,
      hasMore: (page + 1) * limit < totalCount
    });
    
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch part references' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: any = null;
  
  try {
    await connect();
    
    // Debug: перевіряємо змінні середовища
    console.log('Cloudinary env vars:', {
      CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME ? 'SET' : 'NOT SET',
      CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY ? 'SET' : 'NOT SET',
      CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET ? 'SET' : 'NOT SET'
    });
    
    const contentType = request.headers.get('content-type');
    
    // Обробка multipart/form-data для завантаження зображень
    if (contentType?.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File;
      const partId = formData.get('partId') as string;
      
      if (!file || !partId) {
        return NextResponse.json(
          { error: 'Missing file or partId' },
          { status: 400 }
        );
      }

      // Імпортуємо Cloudinary динамічно
      const { v2: cloudinary } = await import('cloudinary');
      
      cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
      });

      // Конвертація файлу в buffer
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      // Створення унікальної назви файлу
      const timestamp = Date.now();
      const publicId = `parts/${partId}_${timestamp}`;

      // Завантаження в Cloudinary
      const result = await new Promise((resolve, reject) => {
        cloudinary.uploader.upload_stream(
          {
            public_id: publicId,
            folder: 'parts-catalog',
            resource_type: 'image',
            format: 'webp',
            quality: 'auto:good',
            fetch_format: 'auto',
          },
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          }
        ).end(buffer);
      });

      const imageData = {
        url: (result as any).secure_url,
        publicId: (result as any).public_id,
        width: (result as any).width,
        height: (result as any).height,
        size: (result as any).bytes,
        format: 'webp',
        isMain: false
      };

      // Якщо запчастина ще не збережена в БД (наприклад, partId === 'new'),
      // повертаємо метадані зображення — воно буде збережене разом із запчастиною
      if (!ObjectId.isValid(partId)) {
        return NextResponse.json({
          success: true,
          image: imageData
        });
      }

      // Додавання зображення до запчастини
      const part = await PartReference.findById(partId);
      if (!part) {
        return NextResponse.json(
          { error: 'Part not found' },
          { status: 404 }
        );
      }

      // Якщо це перше зображення, робимо його головним
      if (!part.images || part.images.length === 0) {
        imageData.isMain = true;
      }

      part.images = part.images || [];
      part.images.push(imageData);
      await part.save();

      return NextResponse.json({
        success: true,
        image: imageData,
        part
      });
    }
    
    // Звичайна обробка JSON
    body = await request.json();
    
    console.log('POST received body:', JSON.stringify(body, null, 2));
    
    // Валідація тільки номера запчастини (мінімально необхідне поле)
    if (!body.partNumber) {
      return NextResponse.json(
        { error: 'Missing required field: partNumber' },
        { status: 400 }
      );
    }
    
    // Якщо це не копія, перевіряємо унікальність номера запчастини
    if (!body.isCopy) {
      const excludeIds = Array.isArray(body.duplicateCheckExcludeIds)
        ? body.duplicateCheckExcludeIds.filter((id: unknown) => typeof id === 'string')
        : [];
      const conflict = await findPartNumberConflict(body.partNumber, {
        excludeIds,
        includeCrossNumbers: true,
      });

      if (conflict) {
        const location =
          conflict.location === 'partNumber'
            ? `як основний номер (${conflict.part.partNumber})`
            : `в крос-номерах запчастини ${conflict.part.partNumber}`;
        return NextResponse.json(
          { error: `Номер запчастини "${body.partNumber}" вже існує ${location}` },
          { status: 400 }
        );
      }
    }
    
    // Автоматично заповнюємо відсутні дані
    const filledData = await autoFillMissingData(body);
    
    console.log('POST after autoFillMissingData:', JSON.stringify(filledData, null, 2));
    
    // Якщо nameUA порожнє, встановлюємо значення за замовчуванням
    if (!filledData.nameUA || filledData.nameUA.trim() === '') {
      filledData.nameUA = `Запчастина ${filledData.partNumber}`;
    }

    // Запчастина (component) обов'язкова для детальної класифікації
    if (!filledData.component || String(filledData.component).trim() === '') {
      return NextResponse.json(
        { error: 'Оберіть найменування з довідника: поле «Запчастина» є обов\'язковим' },
        { status: 400 }
      );
    }
    
    // Ініціалізуємо масив зображень, якщо його немає
    if (!filledData.images) {
      filledData.images = [];
    }

    // Фіксуємо, хто вніс запис (для звіту)
    const token = request.cookies.get('token')?.value;
    if (token) {
      const payload = await verifyToken(token);
      if (payload) {
        filledData.createdBy = (payload as any).userId || '';
        filledData.createdByName = (payload as any).name || '';
      }
    }

    const partReference = new PartReference(filledData);
    await partReference.save();
    
    console.log('POST saved part reference:', {
      _id: partReference._id,
      partNumber: partReference.partNumber,
      hasCompatibleCars: 'compatibleCars' in partReference,
      compatibleCarsLength: partReference.compatibleCars ? partReference.compatibleCars.length : 0,
      compatibleCarsPreview: partReference.compatibleCars ? partReference.compatibleCars.substring(0, 100) : ''
    });
    
    return NextResponse.json(partReference, { status: 201 });
    
  } catch (error) {
    
    // Обробка помилок MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      // Якщо це копія і є дублікат, це нормально, повертаємо існуючий запис
      if (body && body.isCopy) {
        const existingPart = await PartReference.findOne({ partNumber: body.partNumber });
        if (existingPart) {
          return NextResponse.json(existingPart, { status: 200 });
        }
      }
      return NextResponse.json(
        { error: 'Номер запчастини вже існує' },
        { status: 400 }
      );
    }
    
    // Обробка помилок валідації
    if (error && typeof error === 'object' && 'name' in error && error.name === 'ValidationError') {
      const validationErrors = Object.values((error as any).errors).map((err: any) => err.message);
      return NextResponse.json(
        { error: `Помилка валідації: ${validationErrors.join(', ')}` },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: (error as any)?.message || 'Failed to create part reference' },
      { status: 500 }
    );
  }
}

// DELETE метод для видалення зображень
export async function DELETE(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const partId = searchParams.get('partId');
    const imagePublicId = searchParams.get('imagePublicId');
    
    if (!partId || !imagePublicId) {
      return NextResponse.json(
        { error: 'Missing partId or imagePublicId' },
        { status: 400 }
      );
    }

    // Видалення з Cloudinary
    const { v2: cloudinary } = await import('cloudinary');
    
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });

    const deleteResult = await cloudinary.uploader.destroy(imagePublicId);

    // Якщо запчастина ще не збережена в БД (наприклад, partId === 'new'),
    // в БД нічого оновлювати — зображення існувало лише в стані форми
    if (!ObjectId.isValid(partId)) {
      return NextResponse.json({
        success: true,
        deleted: true,
        cloudinaryResult: deleteResult
      });
    }

    // Видалення з бази даних
    const part = await PartReference.findById(partId);
    if (!part) {
      return NextResponse.json(
        { error: 'Part not found' },
        { status: 404 }
      );
    }

    const originalImagesLength = part.images?.length || 0;
    part.images = part.images?.filter((img: ImageData) => img.publicId !== imagePublicId) || [];
    
    // Якщо видалено головне зображення, робимо перше зображення головним
    if (part.images.length > 0 && !part.images.some((img: ImageData) => img.isMain)) {
      part.images[0].isMain = true;
    }
    
    await part.save();

    return NextResponse.json({
      success: true,
      deleted: originalImagesLength > part.images.length,
      cloudinaryResult: deleteResult,
      part
    });

  } catch (error) {
    console.error('Delete image error:', error);
    return NextResponse.json(
      { error: 'Failed to delete image' },
      { status: 500 }
    );
  }
}

// PUT метод для оновлення зображень (наприклад, зміна головного зображення)
export async function PUT(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    const { partId, imageUpdates } = body;
    
    if (!partId || !imageUpdates) {
      return NextResponse.json(
        { error: 'Missing partId or imageUpdates' },
        { status: 400 }
      );
    }

    // Якщо запчастина ще не збережена в БД (наприклад, partId === 'new'),
    // оновлювати нічого — клієнт оновить свій локальний стан сам
    if (!ObjectId.isValid(partId)) {
      return NextResponse.json({ success: true });
    }

    const part = await PartReference.findById(partId);
    if (!part) {
      return NextResponse.json(
        { error: 'Part not found' },
        { status: 404 }
      );
    }

    // Оновлення зображень
    if (imageUpdates.setMainImage) {
      part.images = part.images?.map((img: ImageData) => ({
        ...img,
        isMain: img.publicId === imageUpdates.setMainImage
      }));
    }

    await part.save();

    return NextResponse.json({
      success: true,
      part
    });

  } catch (error) {
    console.error('Update image error:', error);
    return NextResponse.json(
      { error: 'Failed to update image' },
      { status: 500 }
    );
  }
}
