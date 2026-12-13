import { NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import Part from '../models/Part';
import PartNameDirectory from '../models/PartNameDirectory';
import PartReference from '../models/PartReference';
import Car from '../models/Car';
import { enrichPartsWithOeNames, normalizePartNumber, buildFlexibleNumberRegex } from '../lib/part-reference-enrichment';
import { enrichPartsWithAvtoproLinks } from '../lib/avtopro-link-enrichment';
import { ObjectId } from 'mongodb';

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

async function buildPartsResponse(parts: any[], total: number, skip: number, limit: number) {
  const oeEnrichedParts = await enrichPartsWithOeNames(parts);
  const enrichedParts = await enrichPartsWithAvtoproLinks(oeEnrichedParts);
  const lastCreatedAt = enrichedParts.length > 0 ? enrichedParts[enrichedParts.length - 1].createdAt : null;

  return new NextResponse(JSON.stringify({
    parts: enrichedParts,
    total,
    hasMore: skip + enrichedParts.length < total,
    lastCreatedAt
  }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, max-age=0'
    }
  });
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
      const oeNumberRegexes: RegExp[] = [];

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

        // Шукаємо збіги в довіднику найменувань (включно з альтернативними назвами),
        // щоб пошук за альтернативною назвою знаходив запчастини з основною назвою
        const escapedSearchText = escapeRegExp(searchText);
        const nameDirectoryEntries = await PartNameDirectory.find({
          $or: [
            { nameUA: { $regex: escapedSearchText, $options: 'i' } },
            { alternativeNameUA: { $regex: escapedSearchText, $options: 'i' } },
            { nameRU: { $regex: escapedSearchText, $options: 'i' } },
            { alternativeNameRU: { $regex: escapedSearchText, $options: 'i' } }
          ]
        }).select('nameUA alternativeNameUA nameRU alternativeNameRU').lean();

        nameDirectoryEntries.forEach((entry: any) => {
          [entry.nameUA, entry.alternativeNameUA, entry.nameRU, entry.alternativeNameRU]
            .filter(Boolean)
            .forEach((variant: string) => {
              if (!ukrainianNamesForSearch.includes(variant)) {
                ukrainianNamesForSearch.push(variant);
              }
            });
        });

        // Відображувана назва каталогу береться з OE бази (PartReference),
        // тому пошук за назвою має враховувати і її, включно з альтернативними назвами.
        // Знаходжу OE-запчастини за назвою та збираю їх номери для пошуку по каталогу.
        const oeNameOrConditions = [
          { nameUA: regex },
          { alternativeNameUA: regex },
          { nameRU: regex },
          { alternativeNameRU: regex }
        ];

        // Для багатослівних запитів кожне слово може збігатися з будь-яким полем назви
        // (напр. "Проміжний кардан" → nameUA містить "Проміжний", alternativeNameUA — "кардан")
        const nameTokens = searchText.split(/\s+/).filter(Boolean);
        const isExactNameSearch = nameValue.startsWith('"') && nameValue.endsWith('"');
        const oeNameFilter = nameTokens.length > 1 && !isExactNameSearch
          ? {
              $or: [
                { $or: oeNameOrConditions },
                {
                  $and: nameTokens.map((token) => ({
                    $or: ['nameUA', 'alternativeNameUA', 'nameRU', 'alternativeNameRU'].map((field) => ({
                      [field]: { $regex: escapeRegExp(token), $options: 'i' }
                    }))
                  }))
                }
              ]
            }
          : { $or: oeNameOrConditions };

        const oeReferences = await PartReference.find(oeNameFilter)
          .select('partNumber crossNumbers')
          .limit(50)
          .lean();

        const seenOeNumbers = new Set<string>();
        oeReferences.forEach((ref: any) => {
          const numbers = [ref.partNumber, ...(Array.isArray(ref.crossNumbers) ? ref.crossNumbers : [])];
          numbers.forEach((num: string) => {
            const normalized = normalizePartNumber(num || '');
            if (normalized && !seenOeNumbers.has(normalized) && seenOeNumbers.size < 100) {
              seenOeNumbers.add(normalized);
              oeNumberRegexes.push(buildFlexibleNumberRegex(normalized));
            }
          });
        });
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

      // Додаємо умови пошуку за номерами OE-запчастин, чиї назви збіглися із запитом
      oeNumberRegexes.forEach((numRegex) => {
        nameConditions.push({ manufacturerNumber: numRegex });
        nameConditions.push({ crossNumbers: { $in: [numRegex] } });
      });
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
        // До кожного числового номера додаємо відповідник з префіксом PRT-
        // (товари, створені вручну або через надходження)
        const values = value.split(',')
          .map(v => v.trim().replace(/\D/g, ''))
          .filter(v => v)
          .flatMap(v => [v, new RegExp(`^PRT-${v}$`, 'i')]);
        itemNumberCondition = { itemNumber: { $in: values } };
      }
    }

    // Мобільний пошук по всьому каталогу: кожне слово має збігатися
    // з будь-яким із полів, порядок слів неважливий.
    // Відображувана назва often береться з OE-довідника (PartReference),
    // тому додатково резолвимо збіги назв OE в номери запчастин.
    const textSearchValue = searchParams.get('textSearch');
    const textSearchTokens = textSearchValue
      ? textSearchValue.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
      : [];

    // Об'єднуємо всі умови правильно: якщо є name і numberSearch/itemNumber/manufacturerNumber/crossNumbers, використовуємо $and
    const andConditions: any[] = [];

    // Додаємо умови для name, якщо вони є
    if (nameConditions.length > 0) {
      andConditions.push({ $or: nameConditions });
    }

    if (textSearchTokens.length > 0) {
      const tokenOrFields = [
        'name', 'nameUa', 'position', 'side',
        'manufacturerNumber', 'crossNumbers', 'itemNumber',
        'brand', 'model', 'body', 'equipment', 'engine', 'year'
      ];
      const oeNameFields = ['nameUA', 'alternativeNameUA', 'nameRU', 'alternativeNameRU'];
      const carFields = ['modelName', 'brand', 'body', 'equipment', 'engine', 'year', 'color'];

      // Скорочення сторін/розташування (Лів., Прав., Перед., Задн.) мають
      // матчити повні форми (ліві, передні, правий) і навпаки — шукаємо за основою слова
      const positionTokenStems = ['лів', 'прав', 'перед', 'задн', 'центральн'];
      const tokenRegexSource = (token: string): string => {
        const lower = token.toLowerCase();
        const stem = positionTokenStems.find((s) => lower.startsWith(s));
        return stem ?? escapeRegExp(token);
      };

      await connectToDatabase();

      // Кожен токен незалежно матчиться за трьома джерелами:
      // поля запчастини, номери OE-запчастин з відповідною назвою,
      // donorNumber донорських авто з відповідними атрибутами.
      // Додатково: назва-подібні токени матчимо в OE-назвах РАЗОМ (AND),
      // бо per-token резолв обмежений за кількістю номерів.
      const perTokenConditions: any[] = [];
      const nameLikeTokens: string[] = [];

      for (const token of textSearchTokens) {
        const tokenRegex = new RegExp(tokenRegexSource(token), 'i');
        const tokenConditions: any[] = tokenOrFields.map((field) => ({
          [field]: { $regex: tokenRegexSource(token), $options: 'i' }
        }));

        // Номероподібні токени (містять цифри, ASCII): дозволяємо дефіси/пробіли
        // між символами, щоб "11K867914A" знаходив "11K-867-914-A-5AP"
        const normalizedToken = normalizePartNumber(token);
        if (/^[A-Za-z0-9]+$/.test(token) && /\d/.test(token) && normalizedToken.length >= 3) {
          const flexibleNumRegex = buildFlexibleNumberRegex(normalizedToken);
          tokenConditions.push(
            { manufacturerNumber: flexibleNumRegex },
            { crossNumbers: { $in: [flexibleNumRegex] } },
            { itemNumber: flexibleNumRegex }
          );
        }

        // OE-довідник: назва токена → номери запчастин
        let tokenHasOeMatch = false;
        try {
          const oeRefs = await PartReference.find({
            $or: oeNameFields.map((field) => ({ [field]: tokenRegex }))
          })
            .select('partNumber crossNumbers')
            .limit(50)
            .lean();

          if (oeRefs.length > 0) {
            tokenHasOeMatch = true;
            nameLikeTokens.push(token);
          }

          const seenNumbers = new Set<string>();
          const oeNumberRegexes: RegExp[] = [];
          oeRefs.forEach((ref: any) => {
            const numbers = [ref.partNumber, ...(Array.isArray(ref.crossNumbers) ? ref.crossNumbers : [])];
            numbers.forEach((num: string) => {
              const normalized = normalizePartNumber(num || '');
              if (normalized && !seenNumbers.has(normalized) && seenNumbers.size < 100) {
                seenNumbers.add(normalized);
                oeNumberRegexes.push(buildFlexibleNumberRegex(normalized));
              }
            });
          });

          oeNumberRegexes.forEach((numRegex) => {
            tokenConditions.push(
              { manufacturerNumber: numRegex },
              { crossNumbers: { $in: [numRegex] } },
              { itemNumber: numRegex }
            );
          });
        } catch (error) {
          // Помилка пошуку в OE-довіднику — ігноруємо
        }

        // Донори: атрибути авто → donorNumber запчастин
        try {
          const cars = await Car.find({
            $or: carFields.map((field) => ({ [field]: tokenRegex }))
          })
            .select('donorNumber')
            .limit(300)
            .lean();
          const donorNumbers = cars
            .map((car: any) => car.donorNumber)
            .filter((dn: string | undefined): dn is string => Boolean(dn));
          if (donorNumbers.length > 0) {
            tokenConditions.push({ donorNumber: { $in: donorNumbers } });
          }
        } catch (error) {
          // Помилка пошуку в картках донорів — ігноруємо
        }

        perTokenConditions.push({ $or: tokenConditions });
      }

      const searchVariants: any[] = [{ $and: perTokenConditions }];

      // Якщо частина токенів схожа на назву — матчимо їх в OE-назвах РАЗОМ
      // і вимагаємо збігу з номерами цих OE-запчастин
      if (nameLikeTokens.length > 0) {
        try {
          const oeNameFilter = {
            $and: nameLikeTokens.map((token) => ({
              $or: oeNameFields.map((field) => ({
                [field]: { $regex: tokenRegexSource(token), $options: 'i' }
              }))
            }))
          };
          const oeRefs = await PartReference.find(oeNameFilter)
            .select('partNumber crossNumbers')
            .limit(50)
            .lean();

          const seenNumbers = new Set<string>();
          const numberConditions: any[] = [];
          oeRefs.forEach((ref: any) => {
            const numbers = [ref.partNumber, ...(Array.isArray(ref.crossNumbers) ? ref.crossNumbers : [])];
            numbers.forEach((num: string) => {
              const normalized = normalizePartNumber(num || '');
              if (normalized && !seenNumbers.has(normalized) && seenNumbers.size < 100) {
                seenNumbers.add(normalized);
                const numRegex = buildFlexibleNumberRegex(normalized);
                numberConditions.push(
                  { manufacturerNumber: numRegex },
                  { crossNumbers: { $in: [numRegex] } },
                  { itemNumber: numRegex }
                );
              }
            });
          });

          if (numberConditions.length > 0) {
            const otherTokenConditions = textSearchTokens
              .filter((t) => !nameLikeTokens.includes(t))
              .map((token) => {
                // для не-назви токенів достатньо полів запчастини + донорів
                const base = perTokenConditions[textSearchTokens.indexOf(token)];
                return base;
              });
            searchVariants.push({
              $and: [
                { $or: numberConditions },
                ...otherTokenConditions
              ]
            });
          }
        } catch (error) {
          // Помилка комбінованого пошуку в OE-довіднику — ігноруємо
        }
      }

      andConditions.push({ $or: searchVariants });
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
      let cursorCreatedAt: Date | null = null;

      if (lastCreatedAt) {
        // Якщо є курсор з клієнта, використовуємо його
        cursorCreatedAt = new Date(lastCreatedAt);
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
            cursorCreatedAt = previousParts[0].createdAt;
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
          return buildPartsResponse(parts, total, skip, limit);
        }

        // Якщо не вдалося отримати курсор, використовуємо звичайний skip
        if (!cursorCreatedAt) {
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

          return buildPartsResponse(parts, total, skip, limit);
        }
      }

      // Використовуємо курсор для завантаження даних
      const cursorQuery = {
        ...query,
        createdAt: { $lt: cursorCreatedAt }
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
      // Сортування за createdAt у порядку спадання (новіші перші)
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
    
    // Назви з OE бази мають пріоритет над збереженими в каталозі
    return buildPartsResponse(parts, total, skip, limit);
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
