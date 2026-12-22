import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Part from '../../models/Part';
import PartReference from '../../models/PartReference';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Функція для нормалізації номерів (видалення дефісів та пробілів, перетворення у верхній регістр)
const normalizePartNumber = (partNumber: string): string => {
  if (!partNumber) return '';
  return partNumber.replace(/[-\s]/g, '').toUpperCase();
};

// Кешування результату: обчислення потребує сканування всієї колекції parts
// (десятки тисяч документів), тому повторюємо його лише при зміні даних.
const CACHE_COLLECTION = 'missingNumbersCache';
const MAX_CACHE_PAYLOAD_BYTES = 15 * 1024 * 1024; // ліміт документа MongoDB — 16MB

const maxUpdatedAt = async (collectionName: string): Promise<string> => {
  const db = await connectToDatabase();
  const doc = await db
    .collection(collectionName)
    .findOne({}, { projection: { updatedAt: 1 }, sort: { updatedAt: -1 } });
  const value = doc?.updatedAt;
  return value instanceof Date ? value.toISOString() : value ? String(value) : '';
};

// Сигнатура покриває всі колекції, що впливають на результат
const getCacheSignature = async (): Promise<string> => {
  const db = await connectToDatabase();
  const [partsCount, refsCount, translationsCount, partsMax, refsMax, translationsMax] =
    await Promise.all([
      db.collection('parts').estimatedDocumentCount(),
      db.collection('partreferences').estimatedDocumentCount(),
      db.collection('translations').estimatedDocumentCount(),
      maxUpdatedAt('parts'),
      maxUpdatedAt('partreferences'),
      maxUpdatedAt('translations'),
    ]);

  return [
    `parts:${partsCount}:${partsMax}`,
    `refs:${refsCount}:${refsMax}`,
    `translations:${translationsCount}:${translationsMax}`,
  ].join('|');
};

export async function GET(request: Request) {
  try {
    const db = await connectToDatabase();

    // Перевіряємо кеш — повторне обчислення займає десятки секунд
    const signature = await getCacheSignature();
    const cacheCollection = db.collection(CACHE_COLLECTION);
    const cached = await cacheCollection.findOne({ signature });
    if (cached?.payload) {
      return new NextResponse(JSON.stringify(cached.payload), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, max-age=0'
        }
      });
    }

    // Отримуємо всі унікальні manufacturerNumber з каталогу
    const catalogParts = await Part.aggregate([
      {
        $match: {
          manufacturerNumber: { $exists: true, $nin: [null, ''] }
        }
      },
      {
        $group: {
          _id: '$manufacturerNumber',
          name: { $first: '$name' },
          nameUa: { $first: '$nameUa' },
          inStock: { $max: { $gt: ['$availability.free', 0] } }
        }
      }
    ]);

    // Отримуємо всі partNumber з part-references
    const partReferences = await PartReference.aggregate([
      {
        $match: {
          partNumber: { $exists: true, $nin: [null, ''] }
        }
      },
      {
        $group: {
          _id: '$partNumber'
        }
      }
    ]);

    // Створюємо Set з нормалізованих номерів part-references для швидкого пошуку
    const partReferenceNumbers = new Set(
      partReferences.map((pr: any) => normalizePartNumber(pr._id))
    );

    // Знаходимо номери з каталогу, яких немає в part-references
    const missingNumbersRaw = catalogParts
      .filter((cp: any) => {
        const normalizedCatalogNumber = normalizePartNumber(cp._id);
        return !partReferenceNumbers.has(normalizedCatalogNumber);
      })
      .map((cp: any) => ({
        manufacturerNumber: cp._id,
        name: cp.name || '-', // Російська назва (обов'язкове поле)
        nameUa: cp.nameUa || '', // Українська назва (може бути порожньою)
        inStock: cp.inStock || false
      }));

    // Отримуємо переклади для російських назв (name -> ua)
    // Колекція translations невелика — ефективніше завантажити її повністю,
    // ніж виконувати $in із ~20 тис. значень
    const translations = await db.collection('translations').find({}).toArray();
    const translationsMap: Record<string, string> = {};
    translations.forEach((t: any) => {
      if (t.ru && t.ua) {
        translationsMap[t.ru.toLowerCase()] = t.ua;
      }
    });

    // Додаємо українські назви до результату
    const missingNumbers = missingNumbersRaw.map((item: any) => ({
      manufacturerNumber: item.manufacturerNumber,
      nameRu: item.name,
      nameUa: item.nameUa || translationsMap[item.name.toLowerCase()] || item.name,
      inStock: item.inStock
    })).sort((a: any, b: any) => a.manufacturerNumber.localeCompare(b.manufacturerNumber));

    const payload = {
      missingNumbers,
      total: missingNumbers.length,
      catalogTotal: catalogParts.length,
      partReferencesTotal: partReferences.length
    };

    // Зберігаємо результат у кеш (захист від перевищення ліміту документа 16MB)
    try {
      if (JSON.stringify(payload).length < MAX_CACHE_PAYLOAD_BYTES) {
        await cacheCollection.updateOne(
          { signature },
          { $set: { payload, computedAt: new Date() } },
          { upsert: true }
        );
      }
    } catch (cacheError) {
      console.error('Failed to cache missing numbers:', cacheError);
    }

    return new NextResponse(JSON.stringify(payload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Невідома помилка';
    
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при отриманні відсутніх номерів',
      details: errorMessage
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
}
