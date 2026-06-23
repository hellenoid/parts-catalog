import { NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import Part from '../models/Part';
import PartReference from '../models/PartReference';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Функція для нормалізації пошукового запиту
const normalizeSearchValue = (value: string) => {
  return value.replace(/[-\s]/g, '').toUpperCase();
};

// Функція для валідації параметрів пагінації
const validatePaginationParams = (limit: number, skip: number) => {
  return {
    limit: Math.min(Math.max(1, limit), 100), // Обмежуємо limit від 1 до 100
    skip: Math.max(0, skip) // skip не може бути від'ємним
  };
};

// Функція для створення регулярного виразу для часткового співпадіння
const createPartialMatchRegex = (value: string) => {
  const escapedValue = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escapedValue.split('').join('[-\\s]*'), 'i');
};

// Функція для екранування спецсимволів у регулярних виразах
function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Функція для відновлення дефісів з нормалізованого номера
function restoreDashesFromNormalized(normalized: string): string {
  if (!normalized || normalized.length < 4) return normalized;
  
  // Спробуємо знайти патерн для відновлення: ABC123456789A -> ABC-123-456-789-A
  const match = normalized.match(/^([A-Z0-9]+)([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]+)$/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}-${match[4]}`;
  }
  
  // Спробуємо інший паттерн: ABC12345678 -> ABC-123-456-78
  const match2 = normalized.match(/^([A-Z0-9]+)([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]*)$/);
  if (match2) {
    return `${match2[1]}-${match2[2]}-${match2[3]}${match2[4] ? '-' + match2[4] : ''}`;
  }
  
  return normalized; // Якщо не можемо відновити, повернути оригінал
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    
    // Валідуємо параметри пагінації
    const limit = parseInt(searchParams.get('limit') || '20');
    let skip = parseInt(searchParams.get('skip') || '0');
    const lastCreatedAt = searchParams.get('lastCreatedAt'); // Для курсор-базованої пагінації
    
    if (isNaN(limit) || isNaN(skip) || limit < 1 || skip < 0) {
      return new NextResponse(JSON.stringify({ 
        error: 'Невірні параметри пагінації'
      }), {
        status: 400,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }

    // Визначаємо поріг для використання курсор-базованої пагінації
    // Для skip > 1000 використовуємо курсор-базовану пагінацію (швидше і масштабується до будь-якої кількості рядків)
    const CURSOR_PAGINATION_THRESHOLD = 1000;
    const useCursorPagination = skip > CURSOR_PAGINATION_THRESHOLD;

    // Базовий запит
    let query: any = {};

    // Обробка текстових фільтрів
    const textFilters = ['brand', 'model', 'body', 'equipment', 'engine', 'year', 'position', 'side', 'condition', 'supply', 'manufacturer', 'color'];
    textFilters.forEach(field => {
      const value = searchParams.get(field);
      if (value) {
        // Перевіряємо, чи значення в лапках для точного збігу
        if (value.startsWith('"') && value.endsWith('"')) {
          // Точний збіг - видаляємо лапки і шукаємо точне співпадіння
          const exactValue = value.slice(1, -1);
          query[field] = new RegExp('^' + escapeRegExp(exactValue) + '$', 'i');
        } else {
          // Частковий збіг - як раніше
          query[field] = new RegExp(escapeRegExp(value), 'i');
        }
      }
    });

    // Спеціальна обробка для conditionAssessment з підтримкою перекладів RU ↔ UA
    const conditionAssessmentValue = searchParams.get('conditionAssessment');
    if (conditionAssessmentValue) {
      const regex = conditionAssessmentValue.startsWith('"') && conditionAssessmentValue.endsWith('"')
        ? new RegExp('^' + escapeRegExp(conditionAssessmentValue.slice(1, -1)) + '$', 'i')
        : new RegExp(escapeRegExp(conditionAssessmentValue), 'i');
      
      // Мапінг перекладів для conditionAssessment
      const conditionAssessmentTranslations: Record<string, string[]> = {
        'Має дефекти': ['Має дефекти', 'С дефектами', 'с дефектами'],
        'Потребує ремонту': ['Потребує ремонту', 'Требует ремонта', 'требует ремонта'],
        'С дефектами': ['Має дефекти', 'С дефектами', 'с дефектами'],
        'Требует ремонта': ['Потребує ремонту', 'Требует ремонта', 'требует ремонта']
      };
      
      const searchValue = conditionAssessmentValue.startsWith('"') && conditionAssessmentValue.endsWith('"')
        ? conditionAssessmentValue.slice(1, -1)
        : conditionAssessmentValue;
      
      // Отримуємо всі варіанти перекладів для пошуку
      const searchVariants = conditionAssessmentTranslations[searchValue] || [searchValue];
      
      // Формуємо умову для пошуку по всіх варіантах
      // Використовуємо один RegExp, який шукає будь-який з варіантів
      const pattern = searchVariants.map(v => escapeRegExp(v)).join('|');
      query.conditionAssessment = new RegExp(`^(${pattern})$`, 'i');
    }

    // Спеціальна обробка для поля name - пошук по українській та російській назвах
    const nameValue = searchParams.get('name');
    let nameConditions: any[] = [];
    if (nameValue) {
      const regex = nameValue.startsWith('"') && nameValue.endsWith('"')
        ? new RegExp('^' + escapeRegExp(nameValue.slice(1, -1)) + '$', 'i')
        : new RegExp(escapeRegExp(nameValue), 'i');
      
      // Отримуємо переклади для пошуку по російській назві
      let ukrainianNamesForSearch: string[] = [];
      
      try {
        const db = await connectToDatabase();
        const searchText = nameValue.startsWith('"') && nameValue.endsWith('"')
          ? nameValue.slice(1, -1).toLowerCase()
          : nameValue.toLowerCase();
        
        // Шукаємо переклади, де російська назва відповідає запиту
        const translations = await db.collection('translations').find({
          $or: [
            { ru: { $regex: searchText, $options: 'i' } },
            { ru: regex }
          ]
        }).toArray();
        
        // Збираємо всі українські назви з перекладів
        ukrainianNamesForSearch = translations
          .map((t: any) => t.ua)
          .filter(Boolean);
      } catch (error) {
        // Помилка при отриманні перекладів
      }
      
      // Формуємо масив умов для пошуку
      nameConditions = [
        { name: regex },
        { nameUa: regex }
      ];
      
      // Додаємо умови для українських назв з перекладів
      if (ukrainianNamesForSearch.length > 0) {
        ukrainianNamesForSearch.forEach((uaName: string) => {
          const uaRegex = nameValue.startsWith('"') && nameValue.endsWith('"')
            ? new RegExp('^' + escapeRegExp(uaName) + '$', 'i')
            : new RegExp(escapeRegExp(uaName), 'i');
          nameConditions.push({ nameUa: uaRegex });
          nameConditions.push({ name: uaRegex });
        });
      }
    }

    // Обробка числових фільтрів
    if (searchParams.has('price')) {
      const price = parseFloat(searchParams.get('price') || '0');
      if (!isNaN(price)) {
        query.price = price;
      }
    }

    // Фільтр для manufacturerNumber (OE номер)
    let manufacturerNumberCondition: any = null;
    if (searchParams.has('manufacturerNumber')) {
      const value = searchParams.get('manufacturerNumber');
      if (value) {
        // Розбиваємо на масив значень, якщо є коми
        const values = value.split(',').map(v => v.trim()).filter(v => v);
        if (values.length > 1) {
          // Якщо кілька значень, використовуємо $or
          const searchConditions = values.map(val => {
            const normalizedValue = normalizeSearchValue(val);
            const searchRegex = new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
            return { manufacturerNumber: searchRegex };
          });
          manufacturerNumberCondition = { $or: searchConditions };
        } else {
          // Одне значення - як раніше
          const normalizedValue = normalizeSearchValue(values[0] || value);
          const searchRegex = new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
          manufacturerNumberCondition = { manufacturerNumber: searchRegex };
        }
      }
    }

    // Фільтр для crossNumbers
    let crossNumbersCondition: any = null;
    if (searchParams.has('crossNumbers')) {
      const value = searchParams.get('crossNumbers');
      if (value) {
        // Розбиваємо на масив значень, якщо є коми
        const values = value.split(',').map(v => v.trim()).filter(v => v);
        if (values.length > 1) {
          // Якщо кілька значень, створюємо масив regex для кожного
          const searchRegexes = values.map(val => {
            const normalizedValue = normalizeSearchValue(val);
            return new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
          });
          crossNumbersCondition = { crossNumbers: { $in: searchRegexes } };
        } else {
          // Одне значення - як раніше
          const normalizedValue = normalizeSearchValue(values[0] || value);
          const searchRegex = new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
          crossNumbersCondition = { crossNumbers: { $in: [searchRegex] } };
        }
      }
    }

    // Універсальний пошук по номерах (OE + крос)
    let numberSearchConditions: any[] = [];
    if (searchParams.has('numberSearch')) {
      const value = searchParams.get('numberSearch');
      const exactMatch = searchParams.get('exactMatch') === 'true';

      if (value) {
        // Розбиваємо на масив значень, якщо є коми
        const values = value.split(',').map(v => v.trim()).filter(v => v);
        
        if (values.length > 1) {
          // Кілька значень - створюємо умови для кожного
          values.forEach(val => {
            const normalizedValue = normalizeSearchValue(val);
            if (exactMatch) {
              // Точний пошук тільки по manufacturerNumber
              const searchRegex = new RegExp('^' + normalizedValue.split('').join('[-\\s]*') + '$', 'i');
              numberSearchConditions.push({ manufacturerNumber: searchRegex });
            } else {
              // Стандартний пошук по OE та крос-номерах
              const searchRegex = new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
              numberSearchConditions.push(
                { manufacturerNumber: searchRegex },
                { crossNumbers: { $in: [searchRegex] } }
              );
            }
          });
        } else {
          // Одне значення - як раніше
          const normalizedValue = normalizeSearchValue(values[0] || value);
        
          if (exactMatch) {
            // Точний пошук тільки по manufacturerNumber
            const searchRegex = new RegExp('^' + normalizedValue.split('').join('[-\\s]*') + '$', 'i');
            numberSearchConditions.push({ manufacturerNumber: searchRegex });
          } else {
            // Стандартний пошук по OE та крос-номерах
            const searchRegex = new RegExp(normalizedValue.split('').join('[-\\s]*'), 'i');
            numberSearchConditions.push(
              { manufacturerNumber: searchRegex },
              { crossNumbers: { $in: [searchRegex] } }
            );
          }
        }
      }
    }

    // Фільтр для itemNumber (точне співпадіння)
    let itemNumberCondition: any = null;
    if (searchParams.has('itemNumber')) {
      const value = searchParams.get('itemNumber');
      if (value) {
        // Розбиваємо на масив значень, якщо є коми
        const values = value.split(',').map(v => v.trim().replace(/\D/g, '')).filter(v => v);
        if (values.length > 1) {
          // Якщо кілька значень, використовуємо $in
          itemNumberCondition = { itemNumber: { $in: values } };
        } else {
          // Одне значення - як раніше
          const normalizedValue = values[0] || value.replace(/\D/g, '');
          itemNumberCondition = { itemNumber: normalizedValue };
        }
      }
    }

    // Об'єднуємо всі умови правильно: якщо є name і numberSearch/itemNumber/manufacturerNumber/crossNumbers, використовуємо $and
    const andConditions: any[] = [];
    
    // Додаємо умови для name, якщо вони є
    if (nameConditions.length > 0) {
      andConditions.push({ $or: nameConditions });
    }
    
    // Додаємо умови для numberSearch, якщо вони є
    if (numberSearchConditions.length > 0) {
      andConditions.push({ $or: numberSearchConditions });
    }
    
    // Додаємо умову для itemNumber, якщо вона є
    if (itemNumberCondition) {
      andConditions.push(itemNumberCondition);
    }
    
    // Додаємо умову для manufacturerNumber, якщо вона є
    if (manufacturerNumberCondition) {
      andConditions.push(manufacturerNumberCondition);
    }
    
    // Додаємо умову для crossNumbers, якщо вона є
    if (crossNumbersCondition) {
      andConditions.push(crossNumbersCondition);
    }
    
    // Якщо є name і хоча б одна інша умова (numberSearch/itemNumber/manufacturerNumber/crossNumbers), об'єднуємо через $and
    if (nameConditions.length > 0 && andConditions.length > 1) {
      query.$and = andConditions;
    } else if (andConditions.length > 1) {
      // Якщо є кілька умов без name, також об'єднуємо через $and
      query.$and = andConditions;
    } else if (andConditions.length === 1) {
      // Якщо тільки одна умова, додаємо її безпосередньо до query
      if (andConditions[0].$or) {
        query.$or = andConditions[0].$or;
      } else {
        Object.assign(query, andConditions[0]);
      }
    }

    // Фільтр для donorNumber
    if (searchParams.has('donorNumber')) {
      const value = searchParams.get('donorNumber');
      if (value) {
        query.donorNumber = new RegExp(value, 'i');
      }
    }

    // Додаю фільтр по наявності (inStockOnly)
    if (searchParams.get('inStockOnly') === 'true') {
      query['availability.free'] = { $gt: 0 };
    }

    await connectToDatabase();
    
    // Отримуємо загальну кількість документів
    const total = await Part.countDocuments(query);
    
    // Якщо skip більше загальної кількості, повертаємо порожній результат
    if (skip >= total) {
      return new NextResponse(JSON.stringify({
        parts: [],
        total,
        hasMore: false
      }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, max-age=0'
        }
      });
    }
    
    let parts: any[];
    
    if (useCursorPagination) {
      // Курсор-базована пагінація для великих skip (швидше і масштабується до будь-якої кількості рядків)
      let cursorDate: Date | null = null;
      
      if (lastCreatedAt) {
        // Якщо є курсор з клієнта, використовуємо його
        cursorDate = new Date(lastCreatedAt);
      } else {
        // Якщо немає курсора, використовуємо оптимізований підхід
        // Для дуже великих skip використовуємо бінарний пошук або отримуємо курсор з меншої позиції
        const MAX_SKIP_FOR_CURSOR_LOOKUP = 5000;
        
        if (skip <= MAX_SKIP_FOR_CURSOR_LOOKUP) {
          // Для малих skip отримуємо курсор з попередньої позиції
          const previousSkip = Math.max(0, skip - limit);
          const previousParts = await Part.aggregate([
            { $match: query },
            { $sort: { createdAt: -1 } },
            { $skip: previousSkip },
            { $limit: 1 },
            { $project: { createdAt: 1 } }
          ], { allowDiskUse: true });
          
          if (previousParts.length > 0) {
            cursorDate = previousParts[0].createdAt;
          }
        } else {
          // Для дуже великих skip використовуємо звичайний skip з allowDiskUse
          // Це може бути повільніше, але працюватиме для будь-якої кількості рядків
          parts = await Part.aggregate([
            { $match: query },
            { $sort: { createdAt: -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $addFields: {
                availability: {
                  $mergeObjects: [
                    { free: 0, reserved: 0, expected: 0 },
                    { $ifNull: [ '$availability', {} ] }
                  ]
                },
                nameUa: { $ifNull: ["$nameUa", ""] }
              }
            }
          ], { allowDiskUse: true });
          
          // Пропускаємо решту коду і повертаємо результат
          const lastCreatedAtValue = parts.length > 0 ? parts[parts.length - 1].createdAt : null;
          
          return new NextResponse(JSON.stringify({
            parts,
            total,
            hasMore: skip + parts.length < total,
            lastCreatedAt: lastCreatedAtValue
          }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store, max-age=0'
            }
          });
        }
        
        // Якщо не вдалося отримати курсор, використовуємо звичайний skip
        if (!cursorDate) {
          parts = await Part.aggregate([
            { $match: query },
            { $sort: { createdAt: -1 } },
            { $skip: skip },
            { $limit: limit },
            {
              $addFields: {
                availability: {
                  $mergeObjects: [
                    { free: 0, reserved: 0, expected: 0 },
                    { $ifNull: [ '$availability', {} ] }
                  ]
                },
                nameUa: { $ifNull: ["$nameUa", ""] }
              }
            }
          ], { allowDiskUse: true });
          
          const lastCreatedAtValue = parts.length > 0 ? parts[parts.length - 1].createdAt : null;
          
          return new NextResponse(JSON.stringify({
            parts,
            total,
            hasMore: skip + parts.length < total,
            lastCreatedAt: lastCreatedAtValue
          }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store, max-age=0'
            }
          });
        }
      }
      
      // Використовуємо курсор для завантаження даних
      const cursorQuery = {
        ...query,
        createdAt: { $lt: cursorDate }
      };
      
      parts = await Part.aggregate([
        { $match: cursorQuery },
        { $sort: { createdAt: -1 } },
        { $limit: limit },
        {
          $addFields: {
            availability: {
              $mergeObjects: [
                { free: 0, reserved: 0, expected: 0 },
                { $ifNull: [ '$availability', {} ] }
              ]
            },
            nameUa: { $ifNull: ["$nameUa", ""] }
          }
        }
      ], { allowDiskUse: true });
    } else {
      // Звичайна пагінація для малих skip
      // Індекс на createdAt значно покращить продуктивність
      parts = await Part.aggregate([
        { $match: query },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $addFields: {
            availability: {
              $mergeObjects: [
                { free: 0, reserved: 0, expected: 0 },
                { $ifNull: [ '$availability', {} ] }
              ]
            },
            nameUa: { $ifNull: ["$nameUa", ""] }
          }
        }
      ], { allowDiskUse: true });
    }
    
    // Автоматичне заповнення назв з part-references, якщо manufacturerNumber відповідає partNumber
    if (parts.length > 0) {
      const manufacturerNumbers = parts
        .filter(p => p.manufacturerNumber && (!p.nameUa || !p.name))
        .map(p => p.manufacturerNumber);

      if (manufacturerNumbers.length > 0) {
        try {
          const partReferences = await PartReference.find({
            partNumber: { $in: manufacturerNumbers }
          }).select('partNumber nameUA nameRU').lean();

          const partRefMap = new Map(
            partReferences.map(pr => [pr.partNumber, pr])
          );

          parts.forEach(part => {
            if (part.manufacturerNumber && partRefMap.has(part.manufacturerNumber)) {
              const ref = partRefMap.get(part.manufacturerNumber);
              if (ref) {
                if (!part.nameUa && ref.nameUA) {
                  part.nameUa = ref.nameUA;
                }
                if (!part.name && ref.nameUA) {
                  part.name = ref.nameUA;
                }
              }
            }
          });
        } catch (error) {
          console.error('Error fetching part references for name auto-fill:', error);
        }
      }
    }

    // Визначаємо lastCreatedAt для наступного запиту (якщо використовується курсор-пагінація)
    const lastCreatedAtValue = parts.length > 0 ? parts[parts.length - 1].createdAt : null;
    
    return new NextResponse(JSON.stringify({
      parts,
      total,
      hasMore: skip + parts.length < total,
      lastCreatedAt: lastCreatedAtValue // Для курсор-базованої пагінації
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Невідома помилка';
    const errorStack = error instanceof Error ? error.stack : undefined;
    
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при отриманні запчастин',
      details: errorMessage,
      ...(process.env.NODE_ENV === 'development' && { stack: errorStack })
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    await connectToDatabase();
    
    // Нормалізація даних перед збереженням
    if (body.crossNumbers) {
      body.normalizedCrossNumbers = body.crossNumbers.map(normalizeSearchValue);
    }
    if (body.manufacturerNumber) {
      body.normalizedManufacturerNumber = normalizeSearchValue(body.manufacturerNumber);
      // originalManufacturerNumber зберігає дефіси!
    }
    
    const part = await Part.create(body);
    
    return new NextResponse(JSON.stringify(part), {
      status: 201,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  } catch (error) {
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при створенні запчастини',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
} 
