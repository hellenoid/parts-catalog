import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Part from '../../models/Part';
import PartNameDirectory from '../../models/PartNameDirectory';
import PartReference from '../../models/PartReference';
import { normalizePartNumber, buildFlexibleNumberRegex } from '../../lib/part-reference-enrichment';

export const dynamic = 'force-dynamic';

// Додаю функцію для екранування спецсимволів у RegExp
function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Функція для транслітерації латинських літер в кирилицю
function transliterateToCyrillic(text: string): string {
  const transliterationMap: Record<string, string> = {
    'a': 'а', 'b': 'б', 'v': 'в', 'g': 'г', 'd': 'д', 'e': 'е', 'ye': 'є', 'zh': 'ж', 'z': 'з',
    'y': 'и', 'i': 'і', 'yi': 'ї', 'k': 'к', 'l': 'л', 'm': 'м', 'n': 'н', 'o': 'о', 'p': 'п',
    'r': 'р', 's': 'с', 't': 'т', 'u': 'у', 'f': 'ф', 'kh': 'х', 'ts': 'ц', 'ch': 'ч', 'sh': 'ш',
    'shch': 'щ', 'yu': 'ю', 'ya': 'я',
    'A': 'А', 'B': 'Б', 'V': 'В', 'G': 'Г', 'D': 'Д', 'E': 'Е', 'Ye': 'Є', 'Zh': 'Ж', 'Z': 'З',
    'Y': 'И', 'I': 'І', 'Yi': 'Ї', 'K': 'К', 'L': 'Л', 'M': 'М', 'N': 'Н', 'O': 'О', 'P': 'П',
    'R': 'Р', 'S': 'С', 'T': 'Т', 'U': 'У', 'F': 'Ф', 'Kh': 'Х', 'Ts': 'Ц', 'Ch': 'Ч', 'Sh': 'Ш',
    'Shch': 'Щ', 'Yu': 'Ю', 'Ya': 'Я'
  };

  let result = text;
  // Спочатку замінюємо складні комбінації (kh, ts, ch, sh, shch, ye, zh, yi, yu, ya)
  const complexKeys = Object.keys(transliterationMap).filter(k => k.length > 1).sort((a, b) => b.length - a.length);
  for (const key of complexKeys) {
    result = result.replace(new RegExp(key, 'gi'), (match) => {
      const isUpper = match[0] === match[0].toUpperCase();
      const replacement = transliterationMap[key];
      return isUpper ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement;
    });
  }
  // Потім замінюємо окремі літери
  const singleKeys = Object.keys(transliterationMap).filter(k => k.length === 1);
  for (const key of singleKeys) {
    result = result.replace(new RegExp(key, 'g'), transliterationMap[key]);
  }
  
  return result;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const field = searchParams.get('field');
    const searchValue = searchParams.get('search');

    if (!field) {
      return new NextResponse(JSON.stringify({ 
        error: 'Поле не вказано'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    await connectToDatabase();

    // Базовий запит
    let query: any = {};

    // Додаємо всі активні фільтри, крім того, для якого отримуємо унікальні значення
    for (const [key, value] of searchParams.entries()) {
      if (key !== 'field' && key !== 'search' && value) {
        if (key === 'name') {
          // Спеціальна обробка для поля name - пошук по українській та російській назвах
          const regex = value.startsWith('"') && value.endsWith('"')
            ? new RegExp('^' + escapeRegExp(value.slice(1, -1)) + '$', 'i')
            : new RegExp(escapeRegExp(value), 'i');
          
          // Отримуємо переклади для пошуку по російській назві
          let ukrainianNamesForSearch: string[] = [];
          const oeNumberRegexes: RegExp[] = [];

          try {
            const db = await connectToDatabase();
            const searchText = value.startsWith('"') && value.endsWith('"')
              ? value.slice(1, -1).toLowerCase()
              : value.toLowerCase();
            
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

            // Шукаємо збіги в довіднику найменувань (включно з альтернативними назвами)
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
            const oeNameOrConditions = [
              { nameUA: regex },
              { alternativeNameUA: regex },
              { nameRU: regex },
              { alternativeNameRU: regex }
            ];

            // Для багатослівних запитів кожне слово може збігатися з будь-яким полем назви
            const nameTokens = searchText.split(/\s+/).filter(Boolean);
            const isExactNameSearch = value.startsWith('"') && value.endsWith('"');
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
          const searchConditions: any[] = [
            { name: regex },
            { nameUa: regex }
          ];
          
          // Додаємо умови для українських назв з перекладів
          if (ukrainianNamesForSearch.length > 0) {
            ukrainianNamesForSearch.forEach((uaName: string) => {
              const uaRegex = value.startsWith('"') && value.endsWith('"')
                ? new RegExp('^' + escapeRegExp(uaName) + '$', 'i')
                : new RegExp(escapeRegExp(uaName), 'i');
              searchConditions.push({ nameUa: uaRegex });
              searchConditions.push({ name: uaRegex });
            });
          }

          // Додаємо умови пошуку за номерами OE-запчастин, чиї назви збіглися із запитом
          oeNumberRegexes.forEach((numRegex) => {
            searchConditions.push({ manufacturerNumber: numRegex });
            searchConditions.push({ crossNumbers: { $in: [numRegex] } });
          });

          query.$and = query.$and || [];
          query.$and.push({ $or: searchConditions });
        } else if (key === 'conditionAssessment') {
          // Спеціальна обробка для conditionAssessment з підтримкою перекладів RU ↔ UA
          const conditionAssessmentValue = value;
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
          const pattern = searchVariants.map(v => escapeRegExp(v)).join('|');
          query[key] = new RegExp(`^(${pattern})$`, 'i');
        } else {
          // Якщо значення в лапках, шукаємо точний збіг
          if (value.startsWith('"') && value.endsWith('"')) {
            query[key] = value.slice(1, -1);
          } else {
            query[key] = new RegExp(escapeRegExp(value), 'i');
          }
        }
      }
    }

    // Отримуємо унікальні значення
    let values: string[];
    let valuesWithDescription: Array<{ value: string; description: string }> | null = null;
    
    if (field === 'name') {
      // Для назв отримуємо українські назви, якщо вони є
      // Виключаємо фільтр name з запиту, щоб отримати всі можливі назви
      const queryWithoutName = { ...query };
      delete queryWithoutName.name;
      
      // Використовуємо агрегацію для отримання унікальних назв
      const pipeline: any[] = [
        { $match: queryWithoutName },
        {
          $project: {
            displayName: {
              $cond: {
                if: { $and: [{ $ne: ["$nameUa", null] }, { $ne: ["$nameUa", ""] }] },
                then: "$nameUa",
                else: "$name"
              }
            }
          }
        },
        { $group: { _id: "$displayName" } },
        { $project: { _id: 0, name: "$_id" } },
        { $sort: { name: 1 } }
        // Прибрано ліміт для отримання всіх назв
      ];
      
      const result = await Part.aggregate(pipeline);
      // Капіталізуємо назви (перша літера велика, решта без змін)
      values = result.map(item => {
        const name = item.name || '';
        if (name.length > 0) {
          return name.charAt(0).toUpperCase() + name.slice(1);
        }
        return name;
      }).filter(Boolean);
    } else if (field === 'donorNumber') {
      // Для donorNumber повертаємо номер з описом автомобіля
      const queryWithoutDonorNumber = { ...query };
      delete queryWithoutDonorNumber.donorNumber;
      
      const pipeline: any[] = [
        { $match: { ...queryWithoutDonorNumber, donorNumber: { $nin: [null, ''] } } },
        {
          $group: {
            _id: "$donorNumber",
            description: {
              $first: {
                $concat: [
                  { $ifNull: ["$brand", ""] },
                  " ",
                  { $ifNull: ["$model", ""] },
                  " ",
                  { $ifNull: ["$body", ""] },
                  " ",
                  { $ifNull: ["$year", ""] },
                  " ",
                  { $ifNull: ["$engine", ""] }
                ]
              }
            }
          }
        },
        {
          $project: {
            _id: 0,
            value: "$_id",
            description: 1
          }
        },
        { $sort: { value: 1 } }
      ];
      
      const result = await Part.aggregate(pipeline);
      valuesWithDescription = result.map((item: any) => ({
        value: item.value,
        description: item.description.trim()
      }));
      values = result.map((item: any) => item.value);
    } else {
      values = await Part.distinct(field, query);
    }

    // Фільтруємо та сортуємо значення
    let sortedValues: string[];
    let sortedValuesWithDescription: Array<{ value: string; description: string }> | null = null;
    
    if (field === 'donorNumber' && valuesWithDescription) {
      // Спеціальна обробка для donorNumber з описом
      sortedValuesWithDescription = valuesWithDescription
        .filter((item) => item.value && item.value.trim())
        .filter((item, index, array) => {
          // Видаляємо дублікати за value
          return array.findIndex(i => i.value === item.value) === index;
        })
        .filter((item) => {
          // Якщо є пошуковий запит, фільтруємо за ним
          if (searchValue) {
            const searchLower = searchValue.toLowerCase();
            const valueLower = item.value.toLowerCase();
            const descLower = item.description.toLowerCase();
            
            // Пошук по номеру або опису
            return valueLower.includes(searchLower) || descLower.includes(searchLower);
          }
          return true;
        })
        .sort((a, b) => {
          // Сортування за точним збігом, якщо є пошуковий запит
          if (searchValue) {
            const searchLower = searchValue.toLowerCase();
            const aLower = a.value.toLowerCase();
            const bLower = b.value.toLowerCase();
            
            const aExact = aLower === searchLower;
            const bExact = bLower === searchLower;
            
            if (aExact && !bExact) return -1;
            if (!aExact && bExact) return 1;
          }
          
          // Потім за алфавітом
          return a.value.localeCompare(b.value, 'uk');
        });
      
      sortedValues = sortedValuesWithDescription.map(item => item.value);
    } else {
      sortedValues = values
        .filter(Boolean) // Видаляємо пусті значення
        .filter((value: string, index: number, array: string[]) => {
          // Видаляємо дублікати
          return array.indexOf(value) === index;
        })
        .filter((value: string) => {
          // Якщо є пошуковий запит, фільтруємо за ним
          if (searchValue) {
            const searchLower = searchValue.toLowerCase();
            const valueLower = value.toLowerCase();
            
            // Точний пошук для коротких значень (наприклад, Q5)
            if (searchLower.length <= 3) {
              return valueLower === searchLower;
            }
            
            // Розбиваємо пошуковий запит на слова для нечіткого пошуку
            const searchWords = searchLower.split(/\s+/).filter(word => word.length > 0);
            
            // Перевіряємо, чи всі слова з запиту присутні в назві
            const allWordsPresent = searchWords.every(word => valueLower.includes(word));
            
            // Якщо всі слова присутні - це збіг
            if (allWordsPresent) {
              return true;
            }
            
            // Якщо не всі слова присутні, пробуємо транслітерацію
            const searchTransliterated = transliterateToCyrillic(searchLower);
            if (searchTransliterated !== searchLower) {
              const searchWordsTransliterated = searchTransliterated.split(/\s+/).filter(word => word.length > 0);
              const allWordsPresentTransliterated = searchWordsTransliterated.every(word => valueLower.includes(word));
              
              if (allWordsPresentTransliterated) {
                return true;
              }
            }
            
            // Якщо не всі слова присутні, перевіряємо часткове співпадіння (для сумісності)
            return valueLower.includes(searchLower) || valueLower.includes(searchTransliterated);
          }
          return true;
        })
        .sort((a: string, b: string) => {
          // Спочатку сортуємо за точним збігом, якщо є пошуковий запит
          if (searchValue) {
            const searchLower = searchValue.toLowerCase();
            const aLower = a.toLowerCase();
            const bLower = b.toLowerCase();
            
            const aExact = aLower === searchLower;
            const bExact = bLower === searchLower;
            
            if (aExact && !bExact) return -1;
            if (!aExact && bExact) return 1;
            
            // Розбиваємо пошуковий запит на слова
            const searchWords = searchLower.split(/\s+/).filter(word => word.length > 0);
            const searchTransliterated = transliterateToCyrillic(searchLower);
            const searchWordsTransliterated = searchTransliterated.split(/\s+/).filter(word => word.length > 0);
            
            // Підраховуємо кількість співпадінь слів для кожного результату
            const aMatches = searchWords.filter(word => aLower.includes(word)).length;
            const bMatches = searchWords.filter(word => bLower.includes(word)).length;
            
            // Підраховуємо співпадіння з транслітерацією
            const aMatchesTransliterated = searchWordsTransliterated.filter(word => aLower.includes(word)).length;
            const bMatchesTransliterated = searchWordsTransliterated.filter(word => bLower.includes(word)).length;
            
            // Беремо максимум з звичайних та транслітерованих співпадінь
            const aTotalMatches = Math.max(aMatches, aMatchesTransliterated);
            const bTotalMatches = Math.max(bMatches, bMatchesTransliterated);
            
            // Більше співпадінь слів = вище в списку
            if (aTotalMatches !== bTotalMatches) {
              return bTotalMatches - aTotalMatches;
            }
            
            // Якщо однакова кількість співпадінь, сортуємо за довжиною
            if (aLower.includes(searchLower) && bLower.includes(searchLower)) {
              return a.length - b.length;
            }
          }
          
          // Потім за алфавітом
          return a.localeCompare(b, 'uk');
        });
    }

    return new NextResponse(JSON.stringify({ 
      values: sortedValues,
      valuesWithDescription: sortedValuesWithDescription
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (error) {
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при отриманні унікальних значень',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
} 
