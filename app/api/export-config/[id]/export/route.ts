import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const { id } = params;
  try {
    const db = await connectToDatabase();
    
    // Отримуємо параметри з query string
    const { searchParams } = new URL(req.url);
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit') as string) : null;
    const startFrom = searchParams.get('startFrom');
    const endTo = searchParams.get('endTo');
    const filterBy = searchParams.get('filterBy') as 'partNumber' | 'crossNumber' | null;
    // Парсимо filterValue як масив або окреме значення
    const filterValue = searchParams.getAll('filterValue[]').length > 0 
      ? searchParams.getAll('filterValue[]')
      : searchParams.get('filterValue');
    // Парсимо itemNumbers як масив товарів
    const itemNumbers = searchParams.getAll('itemNumber[]').length > 0 
      ? searchParams.getAll('itemNumber[]')
      : null;
    // Парсимо прапорці для включення аналогічних товарів
    const includeSamePartNumber = searchParams.get('includeSamePartNumber') === 'true';
    const includeSameCrossNumber = searchParams.get('includeSameCrossNumber') === 'true';
    
    // Отримуємо конфігурацію
    const config = await db.collection('exportConfigs').findOne({ _id: new ObjectId(id) });

    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    // Логування конфігурації для діагностики

    // Отримуємо всі запчастини з бази запчастин
    // Спочатку пробуємо колекцію parts, потім partreferences
    let parts = await db.collection('parts').find({}).toArray();
    if (parts.length === 0) {
      parts = await db.collection('partreferences').find({}).toArray();
    }
    
    // Фільтруємо за критеріями, якщо вказано
    if (filterBy && filterValue) {
      // Перевіряємо чи filterValue - масив
      const searchValues = Array.isArray(filterValue) ? filterValue.filter(v => v) : [filterValue].filter(v => v);
      
      parts = parts.filter(part => {
        if (filterBy === 'partNumber') {
          // Шукаємо в manufacturerNumber (для parts) або partNumber (для partreferences)
          const manufacturerNumber = (part.manufacturerNumber || '').toLowerCase();
          const partNumber = (part.partNumber || '').toLowerCase();
          
          // Перевіряємо чи хоч один номер зі списку збігається
          return searchValues.some(value => {
            const searchValue = value.toLowerCase();
            return manufacturerNumber.includes(searchValue) || partNumber.includes(searchValue);
          });
        } else if (filterBy === 'crossNumber') {
          const crossNumbers = part.crossNumbers || [];
          
          // Перевіряємо чи хоч один крос-номер зі списку збігається
          return searchValues.some(value => {
            return crossNumbers.some((cn: string) => cn.toLowerCase().includes(value.toLowerCase()));
          });
        }
        return true;
      });
    }
    
    // Сортуємо за itemNumber від більшого до меншого
    parts.sort((a, b) => {
      const aNum = parseInt(a.itemNumber || a.catalogNumber || '0', 10);
      const bNum = parseInt(b.itemNumber || b.catalogNumber || '0', 10);
      return bNum - aNum; // Від більшого до меншого
    });
    
    // Фільтруємо за itemNumbers, якщо вказано
    if (itemNumbers && itemNumbers.length > 0) {
      // Знаходимо тільки товари з вказаними номерами
      const searchNums = itemNumbers.map(num => parseInt(num, 10));
      parts = parts.filter(part => {
        const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
        return searchNums.includes(partNum);
      });
    } else if (startFrom) {
      // Фільтруємо за startFrom, якщо вказано
      const startNum = parseInt(startFrom, 10);
      const startIndex = parts.findIndex(part => {
        const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
        return partNum <= startNum;
      });
      
      if (startIndex !== -1) {
        if (endTo) {
          // Діапазон: від startFrom до endTo
          const endNum = parseInt(endTo, 10);
          parts = parts.filter(part => {
            const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
            return partNum >= endNum && partNum <= startNum;
          });
        } else {
          // За номером: тільки ТОЙ товар з цим номером
          parts = parts.filter(part => {
            const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
            return partNum === startNum;
          });
        }
      } else {
        // Якщо не знайдено товар з таким номером, беремо пустий масив
        parts = [];
      }
    } else if (limit && limit > 0) {
      // Якщо вказано тільки limit без startFrom
      const initialParts = parts.slice(0, limit);
      
      // Якщо потрібно включити товари з такими самими partNumber або crossNumbers
      if (includeSamePartNumber || includeSameCrossNumber) {
        // Збираємо всі унікальні partNumber та crossNumbers зі зібраних товарів
        const partNumbers = new Set<string>();
        const crossNumbers = new Set<string>();
        
        initialParts.forEach(part => {
          if (includeSamePartNumber && part.manufacturerNumber) {
            partNumbers.add(part.manufacturerNumber);
          }
          if (includeSameCrossNumber && part.crossNumbers) {
            part.crossNumbers.forEach((cn: string) => crossNumbers.add(cn));
          }
        });
        
        // Знаходимо всі товари з такими самими номерами
        const additionalParts = parts.filter(part => {
          // Перевіряємо partNumber
          if (includeSamePartNumber && part.manufacturerNumber && partNumbers.has(part.manufacturerNumber)) {
            return true;
          }
          // Перевіряємо crossNumbers
          if (includeSameCrossNumber && part.crossNumbers && Array.isArray(part.crossNumbers)) {
            return part.crossNumbers.some((cn: string) => crossNumbers.has(cn));
          }
          return false;
        });
        
        // Об'єднуємо початкові товари з додатковими
        parts = [...new Map([...initialParts, ...additionalParts].map(part => [part.itemNumber || part.catalogNumber, part])).values()];
      } else {
        parts = initialParts;
      }
    }

    // Отримуємо всі запчастини з OE бази для матчінгу
    const oeParts = await db.collection('partreferences').find({}).toArray();
    
    // Отримуємо всі машини з бази для доповнення даних донора
    const cars = await db.collection('cars').find({}).toArray();
    
    // Створюємо мапу для швидкого пошуку машин за donorNumber
    const carsMap = new Map();
    cars.forEach(car => {
      if (car.donorNumber) {
        carsMap.set(car.donorNumber, car);
      }
    });
    
    // Функція для нормалізації номерів (ігнорує дефіси та пробіли)
    const normalizeNumber = (num: string): string => {
      if (!num) return '';
      return num.replace(/[-\s]/g, '').toUpperCase();
    };
    
    // Створюємо мапу для швидкого пошуку: нормалізований manufacturerNumber -> OE частина
    const oePartsMap = new Map();
    oeParts.forEach(part => {
      if (part.partNumber) {
        // Зберігаємо і за оригінальним, і за нормалізованим ключем
        const normalized = normalizeNumber(part.partNumber);
        if (!oePartsMap.has(normalized)) {
          oePartsMap.set(normalized, part);
        }
      }
    });

    // Отримуємо всі переклади з translations для матчінгу
    const translations = await db.collection('translations').find({}).toArray();
    // Створюємо мапу для швидкого пошуку: оригінальна назва -> переклад
    const translationsMap = new Map();
    translations.forEach(translation => {
      if (translation.ua) {
        translationsMap.set(translation.ua.toLowerCase(), translation);
      }
    });
    
    // Отримуємо всі розділи сайту для перевірки збігів
    const siteSections = await db.collection('sitesections').find({}).toArray();
    
    // Отримуємо довідники для перевірки груп та підгруп
    // В базі: groups - це Підгрупи, categories - це Групи
    const subgroups = await db.collection('groups').find({}).toArray(); // Підгрупи
    const groups = await db.collection('categories').find({}).toArray(); // Групи
    const groupNames = groups.map((g: any) => g.nameUA);
    const subgroupNames = subgroups.map((g: any) => g.nameUA);
    
    // Створюємо мапу: "Brand Model Year" -> SiteSection name
    const siteSectionMap = new Map();
    siteSections.forEach((section: any) => {
      if (section.cars) {
        const carList = section.cars.split('; ').map((car: string) => car.trim());
        carList.forEach((car: string) => {
          if (car && !siteSectionMap.has(car)) {
            siteSectionMap.set(car, section.name);
          }
        });
      }
    });

    // Застосовуємо маппінг
    const csvRows: string[][] = [];
    
    // Додаємо заголовки
    const headers = config.columnMappings.map((m: any) => m.targetColumn);
    csvRows.push(headers);

    // Універсальна функція для обробки стратегії "Резервне значення" (or)
    const processOrStrategy = (
      sourceColumns: string[], 
      values: string[], 
      orPriority?: string
    ): string => {
      // Визначаємо пріоритети джерел
      const priorityFields = orPriority 
        ? orPriority.split(',').map((f: string) => f.trim()).filter((f: string) => f)
        : sourceColumns;
      
      // Збираємо всі непорожні значення згідно з пріоритетами
      const foundValues: string[] = [];
      for (const field of priorityFields) {
        const fieldIndex = sourceColumns.indexOf(field);
        
        if (fieldIndex !== -1 && fieldIndex < values.length) {
          const fieldValue = values[fieldIndex];
          
          if (fieldValue && fieldValue.trim() !== '') {
            foundValues.push(fieldValue);
          }
        }
      }
      
      // Об'єднуємо всі знайдені значення пробілами
      return foundValues.join(' ');
    };

    // Функція для отримання значення з правильного джерела
    const getValue = (col: string, partData: any, oeData?: any, translationData?: any, siteSectionData?: { brand: string, model: string, year: string }, carsMap?: Map<string, any>) => {
      if (col === 'availability_status') {
        const free = partData.availability?.free ?? 0;
        return free > 0 ? 'В наявності' : 'Немає в наявності';
      }
      
      if (col === 'availability_quantity') {
        const free = partData.availability?.free ?? 0;
        return free;
      }
      
      if (col.startsWith('availability.')) {
        const field = col.replace('availability.', '');
        const value = partData.availability?.[field];
        return value !== undefined && value !== null ? value : 0;
      }
      
      if (col.startsWith('translated_')) {
        const actualCol = col.replace('translated_', '');
        const nameUA = oeData?.nameUA || partData.nameUA || partData.nameUa;
        if (nameUA && translationData && translationData[actualCol]) {
          const translatedValue = translationData[actualCol];
          return translatedValue.charAt(0).toUpperCase() + translatedValue.slice(1);
        }
        return '';
      }
      
      if (col === 'manufacturerNumberClean') {
        const value = partData.manufacturerNumber || partData.partNumber || '';
        return value ? value.replace(/[-\s]/g, '') : '';
      }
      
      if (col === 'crossNumbersClean') {
        const crossNumbers = partData.crossNumbers || [];
        if (Array.isArray(crossNumbers) && crossNumbers.length > 0) {
          return crossNumbers.map((num: string) => num.replace(/[-]/g, '')).join(', ');
        }
        return '';
      }
      
      if (col === 'images') {
        const images = partData.images || [];
        if (Array.isArray(images) && images.length > 0) {
          return images.join('; ');
        }
        return '';
      }
      
      if (col === 'createdAt') {
        if (partData.createdAt) {
          const date = new Date(partData.createdAt);
          if (isNaN(date.getTime())) return '';
          
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          const hours = String(date.getHours()).padStart(2, '0');
          const minutes = String(date.getMinutes()).padStart(2, '0');
          const seconds = String(date.getSeconds()).padStart(2, '0');
          
          return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
        }
        return '';
      }
      
      // Обробка condition_icon - іконка стану
      if (col === 'condition_icon') {
        const condition = partData.condition || '';
        const conditionLower = condition.toLowerCase();
        if (conditionLower.includes('бу') || conditionLower.includes('б/у')) {
          return 'Вживана';
        } else if (conditionLower.includes('нова') || conditionLower.includes('new')) {
          return 'Нова';
        }
        return condition; // Повертаємо оригінальне значення, якщо не знайдено збігів
      }
      
      // Обробка condition_2 - стан скорочений
      if (col === 'condition_2') {
        const condition = partData.condition || '';
        const conditionLower = condition.toLowerCase();
        if (conditionLower.includes('бу') || conditionLower.includes('б/у')) {
          return 'б/в';
        } else if (conditionLower.includes('нова') || conditionLower.includes('new')) {
          return 'Новий';
        }
        return condition; // Повертаємо оригінальне значення, якщо не знайдено збігів
      }
      
      // Обробка donorPlus
      if (col === 'donorPlus') {
        const donorNumber = partData.donorNumber || '';
        
        // Отримуємо дані про машину з колекції cars
        let carData = null;
        if (carsMap && donorNumber) {
          carData = carsMap.get(donorNumber);
        }
        
        // Спочатку пробуємо дані з cars, потім з partData
        const brand = carData?.brand || partData.brand || '';
        const model = carData?.modelName || partData.model || partData.modelName || '';
        const engine = carData?.engine || partData.engine || '';
        const year = carData?.year || partData.year || '';
        let driveTrain = carData?.driveTrain || partData.driveTrain || partData.drive || '';
        
        // Автоматичний маппінг driveTrain
        if (driveTrain) {
          const driveLower = String(driveTrain).toLowerCase();
          if (driveLower.includes('повний') || driveLower.includes('full') || driveLower.includes('awd')) {
            driveTrain = 'AWD';
          } else if (driveLower.includes('передній') || driveLower.includes('front') || driveLower.includes('fwd')) {
            driveTrain = 'FWD';
          } else if (driveLower.includes('задній') || driveLower.includes('rear') || driveLower.includes('rwd')) {
            driveTrain = 'RWD';
          }
        }
        
        // Формуємо масив компонентів
        const parts = [];
        if (donorNumber) parts.push(`[${donorNumber}]`);
        if (brand) parts.push(brand);
        if (model) parts.push(model);
        if (engine) parts.push(engine);
        if (year) parts.push(year);
        if (driveTrain) parts.push(driveTrain);
        
        return parts.join(' ');
      }
      
      // Обробка OE полів (з префіксом oe_)
      if (col.startsWith('oe_')) {
        const actualCol = col.replace('oe_', '');
        
        // Обробка clean версій (без дефісів)
        if (col === 'oe_partNumberClean') {
          // Якщо є в OE, використовуємо OE
          if (oeData?.partNumber) {
            return oeData.partNumber.replace(/[-\s]/g, '');
          }
          // Якщо немає, використовуємо manufacturerNumber з каталогу (clean версія)
          const manufacturerNum = partData.manufacturerNumber || partData.partNumber || '';
          return manufacturerNum.replace(/[-\s]/g, '');
        }
        
        if (col === 'oe_catalogNumberClean') {
          // Якщо є в OE, використовуємо OE
          const oeValue = oeData?.catalogNumber || '';
          return oeValue ? oeValue.replace(/[-\s]/g, '') : '';
        }
        
        if (col === 'oe_crossNumbersClean') {
          // Якщо є в OE, використовуємо OE
          if (Array.isArray(oeData?.crossNumbers) && oeData.crossNumbers.length > 0) {
            return oeData.crossNumbers.map((num: string) => num.replace(/[-]/g, '')).join(', ');
          }
          // Якщо немає в OE, використовуємо crossNumbers з каталогу (clean версія)
          const crossNumbers = partData.crossNumbers || [];
          if (Array.isArray(crossNumbers) && crossNumbers.length > 0) {
            // Видаляємо тільки "-", але зберігаємо пробіли
            return crossNumbers.map((num: string) => num.replace(/[-]/g, '')).join(', ');
          }
          return '';
        }
        
        // Спеціальна обробка для oe_siteSection
        if (col === 'oe_siteSection') {
          // Якщо є збіг в OE базі (oeData !== null)
          if (oeData) {
            const category = oeData.category || '';
            const siteSection = oeData.siteSection || '';
            // Замінюємо всі розриви рядків на "; " для правильного відображення в CSV
            let cleanSiteSection = siteSection;
            if (cleanSiteSection.includes('\n') || cleanSiteSection.includes('\r\n')) {
              // Розбиваємо по нових рядках і збираємо назад з "; "
              const lines = cleanSiteSection.split(/[\n\r\n]/).filter((line: string) => line.trim());
              cleanSiteSection = lines.join('; ');
            }
            
            // Якщо є дані, формуємо відповідно
            if (category && cleanSiteSection) {
              return `Всі запчастини/${category}; ${cleanSiteSection}`;
            } else if (cleanSiteSection) {
              return `Всі запчастини; ${cleanSiteSection}`;
            } else if (category) {
              return `Всі запчастини/${category}`;
            }
            
            // Якщо обидва порожні
            return 'Всі запчастини';
          }
          
          // Якщо НЕМАЄ збігу в OE базі (oeData === null) - перевіряємо за brand + model + year
          if (siteSectionData) {
            const { brand, model, year } = siteSectionData;
            if (brand && model && year) {
              // Обробка кількох років через "; "
              const years = year.split('; ').map(y => y.trim()).filter(Boolean);
              const matchedSections = new Set<string>();
              
              // Перевіряємо кожен рік окремо
              for (const singleYear of years) {
                const carKey = `${brand} ${model} ${singleYear}`;
              const matchedSection = siteSectionMap.get(carKey);
              if (matchedSection) {
                  matchedSections.add(matchedSection);
                }
              }
              
              // Якщо знайдено збіги, об'єднуємо їх через "; "
              if (matchedSections.size > 0) {
                return `Всі запчастини; ${Array.from(matchedSections).join('; ')}`;
              }
            }
          }
          
          // Якщо нічого не знайдено
          return 'Всі запчастини';
        }
        
        // Fallback для oe_nameRU і oe_nameUA якщо немає OE даних
        if (col === 'oe_nameRU' && !oeData?.nameRU) {
          return partData.name || partData.nameRU || '';
        }
        
        if (col === 'oe_nameUA' && !oeData?.nameUA) {
          // Використовуємо translated_ua якщо є
          const nameUAForTranslation = partData.nameUA || partData.nameUa;
          if (nameUAForTranslation && translationData) {
            const translatedValue = translationData.ua || '';
            return translatedValue ? translatedValue.charAt(0).toUpperCase() + translatedValue.slice(1) : '';
          }
          return partData.nameUA || partData.nameUa || '';
        }
        
        // Спеціальна обробка для oe_crossNumbers - якщо немає в OE, використовуємо crossNumbers з каталогу
        if (col === 'oe_crossNumbers') {
          // Спочатку перевіряємо OE дані
          if (oeData?.crossNumbers) {
            if (Array.isArray(oeData.crossNumbers) && oeData.crossNumbers.length > 0) {
              return oeData.crossNumbers.join(', ');
            }
            // Якщо це рядок (старий формат)
            if (typeof oeData.crossNumbers === 'string' && oeData.crossNumbers.trim() !== '') {
              const parts = oeData.crossNumbers.split(/[,;]\s*/).filter((p: string) => p.trim());
              return parts.length > 0 ? parts.join(', ') : '';
            }
          }
          // Якщо немає в OE, використовуємо crossNumbers з каталогу
          if (Array.isArray(partData.crossNumbers) && partData.crossNumbers.length > 0) {
            return partData.crossNumbers.join(', ');
          }
          if (typeof partData.crossNumbers === 'string' && partData.crossNumbers.trim() !== '') {
            const parts = partData.crossNumbers.split(/[,;]\s*/).filter((p: string) => p.trim());
            return parts.length > 0 ? parts.join(', ') : '';
          }
          return '';
        }
        
        // Обробка для oe_crossNumbers та інших полів з масивами
        const oeValue = oeData?.[actualCol];
        if (oeValue !== undefined && oeValue !== null) {
          // Спеціальна обробка для групи та категорії - виправляємо своп для відповідності новій структурі
          if (actualCol === 'group') {
            // oe_group має показувати Групу
            // Спочатку пробуємо oeData.group, потім oeData.category для сумісності
            const oeGroupValue = oeData?.group || oeData?.category;
            if (oeGroupValue) {
              return oeGroupValue;
            }
            return oeValue; // Інакше повертаємо group як є
          }
          if (actualCol === 'category') {
            // oe_category має показувати Підгрупу (але в базі це поле subgroup)
            // Спочатку пробуємо oeData.subgroup, потім oeData.category для сумісності
            const oeSubgroupValue = oeData?.subgroup || oeData?.category;
            if (oeSubgroupValue) {
              return oeSubgroupValue;
            }
            return oeValue; // Інакше повертаємо category як є
          }

          if (actualCol === 'subgroup') {
            // oe_subgroup має показувати Підгрупу
            // Спочатку пробуємо oeData.subgroup, потім oeData.category для сумісності
            const oeSubgroupValue = oeData?.subgroup || oeData?.category;
            if (oeSubgroupValue) {
              return oeSubgroupValue;
            }
            return oeValue; // Інакше повертаємо subgroup як є
          }
          
          // Спеціальна обробка для крос-номерів - використовуємо ", " (кома з пробілом)
          if (actualCol === 'crossNumbers') {
            if (Array.isArray(oeValue)) {
              return oeValue.length > 0 ? oeValue.join(', ') : '';
            }
            // Якщо це рядок (старий формат), спробуємо розбити
            if (typeof oeValue === 'string') {
              // Розбиваємо за ", " або "; " та об'єднуємо через ", "
              const parts = oeValue.split(/[,;]\s*/).filter((p: string) => p.trim());
              return parts.join(', ');
            }
            return String(oeValue);
          }
          // Для інших масивів використовуємо "; "
          if (Array.isArray(oeValue)) {
            return oeValue.length > 0 ? oeValue.join('; ') : '';
          }
          return oeValue;
        }
        return '';
      }
      
      // Спеціальна обробка для crossNumbers (тільки для звичайного поля без префіксу oe_)
      if (col === 'crossNumbers') {
        // Спочатку пробуємо OE дані
        if (oeData && oeData.crossNumbers) {
          if (Array.isArray(oeData.crossNumbers) && oeData.crossNumbers.length > 0) {
            return oeData.crossNumbers.join(', ');
          }
          // Якщо це рядок, розбиваємо і об'єднуємо правильно
          if (typeof oeData.crossNumbers === 'string') {
            const parts = oeData.crossNumbers.split(/[,;]\s*/).filter((p: string) => p.trim());
            return parts.join(', ');
          }
        }
        // Потім з каталогу
        if (Array.isArray(partData.crossNumbers) && partData.crossNumbers.length > 0) {
          return partData.crossNumbers.join(', ');
        }
        if (typeof partData.crossNumbers === 'string') {
          const parts = partData.crossNumbers.split(/[,;]\s*/).filter((p: string) => p.trim());
          return parts.join(', ');
        }
        return '';
      }
      
      // Для звичайних полів: спочатку пробуємо OE дані
      if (oeData && oeData[col]) {
        const value = oeData[col];

        // Спеціальна обробка для групи та категорії - виправляємо своп для відповідності новій структурі
        if (col === 'group') {
          // group має показувати Групу
          // Спочатку пробуємо oeData.group, потім oeData.category для сумісності
          const oeGroupValue = oeData?.group || oeData?.category;
          if (oeGroupValue) {
            return oeGroupValue;
          }
          return value; // Інакше повертаємо group як є
        }
        if (col === 'category') {
          // category має показувати Підгрупу (але в базі це поле subgroup)
          // Спочатку пробуємо oeData.subgroup, потім oeData.category для сумісності
          const oeSubgroupValue = oeData?.subgroup || oeData?.category;
          if (oeSubgroupValue) {
            return oeSubgroupValue;
          }
          return value; // Інакше повертаємо category як є
        }

        if (col === 'subgroup') {
          // subgroup має показувати Підгрупу
          // Спочатку пробуємо oeData.subgroup, потім oeData.category для сумісності
          const oeSubgroupValue = oeData?.subgroup || oeData?.category;
          if (oeSubgroupValue) {
            return oeSubgroupValue;
          }
          return value; // Інакше повертаємо subgroup як є
        }

        // Обробка масивів
        if (Array.isArray(value)) {
          return value.join('; ');
        }
        return value;
      }

      // Спеціальна обробка для group та category з каталогу (без OE)
      if (col === 'group') {
        // group має показувати Групу
        const catalogValue = partData[col];
        return catalogValue || '';
      }

      if (col === 'category') {
        // category має показувати Підгрупу (але в базі це поле subgroup)
        // Спочатку пробуємо partData.subgroup, потім partData.category для сумісності
        const catalogValue = partData.subgroup || partData.category || '';
        return catalogValue;
      }

      if (col === 'subgroup') {
        // subgroup має показувати Підгрупу
        // Спочатку пробуємо partData.subgroup, потім partData.category для сумісності
        const catalogValue = partData.subgroup || partData.category || '';
        return catalogValue;
      }

      // Спеціальна обробка для price - не може бути порожнім, має бути 0
      if (col === 'price') {
        const priceValue = partData[col];
        if (priceValue !== undefined && priceValue !== null) {
          return priceValue;
        }
        return 0;
      }
      
      // Інакше беремо з каталогу
      return partData[col];
    };

    // Обробляємо кожну запчастину
    for (const part of parts) {
      const row: string[] = [];
      
      // Шукаємо відповідність в OE базі за manufacturerNumber (з нормалізацією)
      // Беремо manufacturerNumber з каталогу або з parts
      const manufacturerNum = part.manufacturerNumber || part.partNumber;
      const normalizedManufacturerNum = normalizeNumber(manufacturerNum || '');
      const oePart = normalizedManufacturerNum ? oePartsMap.get(normalizedManufacturerNum) : null;
      
      // Шукаємо переклад: спочатку пробуємо nameUA з OE, потім з каталогу
      const nameUAForTranslation = oePart?.nameUA || part.nameUA || part.nameUa;
      // Переклади пов'язані за nameUA, тому шукаємо за нижньою назвою
      const translationData = nameUAForTranslation ? translationsMap.get(nameUAForTranslation.toLowerCase()) : null;
      
      // Підготавлюємо дані для перевірки збігів за brand + model + year
      // Обробляємо випадки, коли brandModel, а не окремі brand та model
      const brandModel = part.brandModel || part.brandModelClean || '';
      let brand = part.brand || '';
      let model = part.model || part.carModel || '';
      
      // Якщо є brandModel, розбиваємо його на brand і model
      if (brandModel && !brand && !model) {
        const brandModels = brandModel.split('; ').map((bm: string) => bm.trim()).filter(Boolean);
        if (brandModels.length > 0) {
          // Беремо перший brandModel для визначення brand
          const firstBM = brandModels[0].split(' ');
          if (firstBM.length > 0) {
            brand = firstBM[0];
          }
        }
      }
      
      const siteSectionData = {
        brand,
        model,
        year: part.year || ''
      };
      
      for (const mapping of config.columnMappings) {
        let value = '';
        
        // Перевіряємо, чи обрано статичне значення
        const hasStaticOption = mapping.sourceColumns.includes('_static');
        const otherColumns = hasStaticOption ? mapping.sourceColumns.filter((col: string) => col !== '_static') : mapping.sourceColumns;
        
        // Якщо вказано статичне значення і обрано опцію _static
        if (hasStaticOption && mapping.staticValue && mapping.staticValue.trim() !== '') {
          if (otherColumns.length > 0) {
            // Є інші стовпці - об'єднуємо з ними
            const otherValues = otherColumns
              .map((col: string) => {
                const colValue = getValue(col, part, oePart, translationData, siteSectionData, carsMap);
                if (Array.isArray(colValue)) {
                  return colValue.join('; ');
                }
                if (colValue !== undefined && colValue !== null && colValue !== '') {
                  return String(colValue);
                }
                return '';
              })
              .filter((v: string) => v && v.trim() !== '');
            
            const allValues = [mapping.staticValue, ...otherValues];
            
            switch (mapping.mergeStrategy) {
              case 'concat':
                value = allValues.join('');
                break;
              case 'concat-space':
                value = allValues.join(' ');
                break;
              case 'concat-comma':
                value = allValues.join(', ');
                break;
              case 'first':
                value = allValues[0] || '';
                break;
              case 'last':
                value = allValues[allValues.length - 1] || '';
                break;
              case 'or':
                value = processOrStrategy(otherColumns, allValues.slice(1), mapping.orPriority);
                break;
              case 'custom':
                value = allValues.join(mapping.customSeparator || ' ');
                break;
              default:
                value = allValues.join(' ');
            }
          } else {
            // Тільки статичне значення
            value = mapping.staticValue;
          }
        } else if (hasStaticOption && !mapping.staticValue) {
          // Обрано _static, але не введено значення - використовуємо інші колонки
          if (otherColumns.length === 0) {
            value = '';
          } else if (otherColumns.length === 1) {
            const colValue = getValue(otherColumns[0], part, oePart, translationData, siteSectionData, carsMap);
            if (Array.isArray(colValue)) {
              value = colValue.join('; ');
            } else if (colValue !== undefined && colValue !== null && colValue !== '') {
              value = String(colValue);
            } else {
              value = '';
            }
          } else {
            const values = otherColumns
              .map((col: string) => {
                const colValue = getValue(col, part, oePart, translationData, siteSectionData, carsMap);
                if (Array.isArray(colValue)) {
                  return colValue.join('; ');
                }
                if (colValue !== undefined && colValue !== null && colValue !== '') {
                  return String(colValue);
                }
                return '';
              })
              .filter((v: string) => v && v.trim() !== '');
            
            switch (mapping.mergeStrategy) {
              case 'concat':
                value = values.join('');
                break;
              case 'concat-space':
                value = values.join(' ');
                break;
              case 'concat-comma':
                value = values.join(', ');
                break;
              case 'first':
                value = values[0] || '';
                break;
              case 'last':
                value = values[values.length - 1] || '';
                break;
              case 'or':
                value = processOrStrategy(mapping.sourceColumns, values, mapping.orPriority);
                break;
              case 'custom':
                value = values.join(mapping.customSeparator || ' ');
                break;
              default:
                value = values.join(' ');
            }
          }
        } else if (mapping.sourceColumns.length === 0) {
          value = '';
        } else if (mapping.sourceColumns.length === 1) {
          const colValue = getValue(mapping.sourceColumns[0], part, oePart, translationData, siteSectionData, carsMap);
          
          // Обробляємо стратегію "or" навіть для одного стовпця
          if (mapping.mergeStrategy === 'or') {
            // Спочатку перевіряємо основне джерело
            if (colValue && colValue.trim() !== '') {
              value = String(colValue);
            } else {
              // Якщо основне джерело порожнє, перевіряємо пріоритети
              if (mapping.orPriority) {
                const priorityFields = mapping.orPriority.split(',').map((f: string) => f.trim()).filter((f: string) => f);
                
                // Збираємо всі непорожні значення згідно з пріоритетами
                const fallbackValues: string[] = [];
                for (const field of priorityFields) {
                  if (field === mapping.sourceColumns[0]) {
                    continue;
                  } else {
                    const fieldValue = getValue(field, part, oePart, translationData, siteSectionData, carsMap);
                    if (fieldValue && fieldValue.trim() !== '') {
                      fallbackValues.push(String(fieldValue));
                    }
                  }
                }
                
                // Об'єднуємо всі знайдені значення пробілами
                if (fallbackValues.length > 0) {
                  value = fallbackValues.join(' ');
                } else {
                  value = '';
                }
              } else {
                value = '';
              }
            }
          } else {
            // Обробляємо масив для crossNumbers
            if (Array.isArray(colValue)) {
              value = colValue.join('; ');
            } else if (colValue !== undefined && colValue !== null && colValue !== '') {
              // Зберігаємо 0 та інші "falsy" значення
              value = String(colValue);
            } else {
              value = '';
            }
          }
        } else {
          // Об'єднуємо кілька колонок
          const values = mapping.sourceColumns
            .map((col: string) => {
              const colValue = getValue(col, part, oePart, translationData, siteSectionData, carsMap);
              if (Array.isArray(colValue)) {
                return colValue.join('; ');
              }
              // Зберігаємо 0 та інші значення
              if (colValue !== undefined && colValue !== null && colValue !== '') {
                return String(colValue);
              }
              return '';
            })
            .filter((v: string) => v && v.trim() !== '');
          
          switch (mapping.mergeStrategy) {
            case 'concat':
              value = values.join('');
              break;
            case 'concat-space':
              value = values.join(' ');
              break;
            case 'concat-comma':
              value = values.join(', ');
              break;
            case 'first':
              value = values[0] || '';
              break;
            case 'last':
              value = values[values.length - 1] || '';
              break;
            case 'or':
              value = processOrStrategy(mapping.sourceColumns, values, mapping.orPriority);
              break;
            case 'custom':
              value = values.join(mapping.customSeparator || ' ');
              break;
            default:
              value = values.join(' ');
          }
        }
        
        // Застосовуємо заміни значень, якщо вони вказані
        if (mapping.valueReplacements && Object.keys(mapping.valueReplacements).length > 0) {
          const originalValue = String(value);
          
          // Спочатку перевіряємо, чи значення порожнє або дорівнює "—"
          if (!originalValue || originalValue.trim() === '' || originalValue === '—') {
            const emptyReplacement = mapping.valueReplacements[''];
            if (emptyReplacement !== undefined) {
              value = emptyReplacement;
            }
          } else {
            // Перевіряємо точний збіг
            const replacedValue = mapping.valueReplacements[originalValue];
            if (replacedValue !== undefined) {
              value = replacedValue;
            }
          }
        }
        
        row.push(value);
      }

      // Перевіряємо, чи потрібно виключити рядок на основі значення в маппінгу
      let shouldExcludeRow = false;
      for (let i = 0; i < config.columnMappings.length; i++) {
        const mapping = config.columnMappings[i];
        if (mapping.excludeRowIfValue && mapping.excludeRowValue !== undefined) {
          // Отримуємо значення цього маппінгу (воно вже є в змінній row[i])
          const mappingValue = row[i];
          const excludeValue = mapping.excludeRowValue;

          // Перевіряємо, чи значення дорівнює excludeRowValue (як рядок або як число)
          const stringMatch = String(mappingValue) === String(excludeValue);
          const numericMatch = !isNaN(Number(mappingValue)) && !isNaN(Number(excludeValue)) && Number(mappingValue) === Number(excludeValue);

          if (stringMatch || numericMatch) {
            shouldExcludeRow = true;
            break;
          }
        }
      }

      // Додаємо рядок тільки якщо він не виключений
      if (!shouldExcludeRow) {
        csvRows.push(row);
      }
    }

    // Конвертуємо в CSV - всі комірки обгортаємо в лапки для коректного відображення в Excel
    const csvContent = csvRows
      .map(row => row.map((cell: any) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const BOM = '\uFEFF';
    const finalContent = BOM + csvContent;
    const contentLength = Buffer.byteLength(finalContent, 'utf8');
    
    return new NextResponse(finalContent, {
      headers: {
        'Content-Type': 'text/csv;charset=utf-8;',
        'Content-Disposition': `attachment; filename="export_${new Date().toISOString().split('T')[0]}.csv"`,
        'Content-Length': contentLength.toString()
      }
    });

  } catch (error) {
    console.error('Error exporting data:', error);
    return NextResponse.json({ error: 'Error exporting data' }, { status: 500 });
  }
}

