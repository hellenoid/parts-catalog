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

export async function GET(request: Request) {
  try {
    await connectToDatabase();

    // Отримуємо всі унікальні manufacturerNumber з каталогу
    const catalogParts = await Part.aggregate([
      {
        $match: {
          manufacturerNumber: { $exists: true, $ne: null, $ne: '' }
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
          partNumber: { $exists: true, $ne: null, $ne: '' }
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
    const nameRuList = missingNumbersRaw.map((item: any) => item.name).filter((name: string) => name !== '-');
    let translationsMap: Record<string, string> = {};

    if (nameRuList.length > 0) {
      const db = await connectToDatabase();
      const translations = await db.collection('translations')
        .find({ ru: { $in: nameRuList } })
        .toArray();
      
      translations.forEach((t: any) => {
        if (t.ru && t.ua) {
          translationsMap[t.ru.toLowerCase()] = t.ua;
        }
      });
    }

    // Додаємо українські назви до результату
    const missingNumbers = missingNumbersRaw.map((item: any) => ({
      manufacturerNumber: item.manufacturerNumber,
      nameRu: item.name,
      nameUa: item.nameUa || translationsMap[item.name.toLowerCase()] || item.name,
      inStock: item.inStock
    })).sort((a: any, b: any) => a.manufacturerNumber.localeCompare(b.manufacturerNumber));

    return new NextResponse(JSON.stringify({
      missingNumbers,
      total: missingNumbers.length,
      catalogTotal: catalogParts.length,
      partReferencesTotal: partReferences.length
    }), {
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
