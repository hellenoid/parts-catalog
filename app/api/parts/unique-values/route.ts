import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Part from '../../models/Part';

export const dynamic = 'force-dynamic';

// Додаю функцію для екранування спецсимволів у RegExp
function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
    } else {
      values = await Part.distinct(field, query);
    }

    // Фільтруємо та сортуємо значення
    let sortedValues = values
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
          
          // Для довших значень використовуємо часткове співпадіння
          return valueLower.includes(searchLower);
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
          
          // Якщо обидва не точні збіги, сортуємо за довжиною
          if (aLower.includes(searchLower) && bLower.includes(searchLower)) {
            return a.length - b.length;
          }
        }
        
        // Потім за алфавітом
        return a.localeCompare(b, 'uk');
      });

    return new NextResponse(JSON.stringify({ 
      values: sortedValues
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
