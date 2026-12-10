import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';

// Функція для форматування дати у формат YYYY-MM-DD HH:mm:ss
function formatDateTime(date: any): string {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export async function GET(request: Request) {
  try {
    const db = await connectToDatabase();
    
    // Отримуємо параметр startFrom з URL
    const { searchParams } = new URL(request.url);
    const startFrom = searchParams.get('startFrom');
    
    let sampleParts;
    
    if (startFrom && startFrom.trim() !== '') {
      // Якщо вказано стартовий номер, шукаємо товар з цим номером
      const startItem = await db.collection('parts').findOne({ 
        $or: [
          { itemNumber: startFrom.trim() },
          { catalogNumber: startFrom.trim() }
        ]
      });
      
      if (startItem) {
        // Сортуємо товари за itemNumber (як числові значення, не рядки)
        const allParts = await db.collection('parts')
          .find({})
          .toArray();
        
        // Сортуємо як числа
        const sortedParts = allParts.sort((a, b) => {
          const aNum = parseInt(String(a.itemNumber || '0'), 10);
          const bNum = parseInt(String(b.itemNumber || '0'), 10);
          return bNum - aNum; // Від більшого до меншого
        });
        
        const startIndex = sortedParts.findIndex(p => 
          String(p.itemNumber || '') === String(startFrom.trim())
        );
        
        // Беремо 3 наступні товари, починаючи з знайденого
        if (startIndex !== -1) {
          sampleParts = sortedParts.slice(startIndex, startIndex + 3);
        } else {
          // Якщо не знайдено, беремо останні 3
          sampleParts = await db.collection('parts')
            .find({})
            .sort({ itemNumber: -1 })
            .limit(3)
            .toArray();
        }
      } else {
        // Якщо не знайдено, беремо останні 3
        sampleParts = await db.collection('parts')
          .find({})
          .sort({ createdAt: -1 })
          .limit(3)
          .toArray();
      }
    } else {
      // Отримуємо останні 3 запчастини з бази для прикладу
      // Спочатку пробуємо колекцію parts
      sampleParts = await db.collection('parts')
        .find({})
        .sort({ createdAt: -1 })
        .limit(3)
        .toArray();
    }
    
    // Якщо не знайшли в parts, спробуємо partreferences
    if (sampleParts.length === 0) {
      sampleParts = await db.collection('partreferences')
        .find({})
        .sort({ createdAt: -1 })
        .limit(3)
        .toArray();
    }
    
    if (!sampleParts || sampleParts.length === 0) {
      return NextResponse.json({ sampleData: [] });
    }

    // Отримуємо переклади з translations
    const translations = await db.collection('translations').find({}).toArray();
    const translationsMap = new Map();
    translations.forEach(translation => {
      if (translation.ua) {
        translationsMap.set(translation.ua.toLowerCase(), translation);
      }
    });
    
    // Отримуємо всі машини з бази для доповнення даних донора
    const cars = await db.collection('cars').find({}).toArray();
    
    // Створюємо мапу для швидкого пошуку машин за donorNumber
    const carsMap = new Map();
    cars.forEach(car => {
      if (car.donorNumber) {
        carsMap.set(car.donorNumber, car);
      }
    });
    
    // Отримуємо всі розділи сайту для перевірки збігів
    const siteSections = await db.collection('sitesections').find({}).toArray();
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
    
    // Обробляємо дані для кожного товару
    const processedParts = sampleParts.map((part: any) => {
      const crossNumbers = Array.isArray(part.crossNumbers) 
        ? part.crossNumbers 
        : (part.crossNumbers ? [part.crossNumbers] : []);

      // Знаходимо переклад за nameUA (за нижньою назвою)
      const nameUAForTranslation = part.nameUA || part.nameUa;
      const translation = nameUAForTranslation ? translationsMap.get(nameUAForTranslation.toLowerCase()) : null;
      
      return {
        // Поля з parts
        itemNumber: part.itemNumber || '',
        partNumber: part.partNumber || '',
        catalogNumber: part.catalogNumber || '',
        name: part.name || '',
        nameUA: part.nameUA || part.nameUa || '',
        nameRU: part.nameRU || '',
        brand: part.brand || '',
        model: part.model || part.carModel || '',
        body: part.body || '',
        equipment: part.equipment || '',
        engine: part.engine || '',
        year: part.year || '',
        position: part.position || '',
        side: part.side || '',
        donorNumber: part.donorNumber || '',
        price: part.price !== undefined && part.price !== null ? part.price : 0,
        supply: part.supply || '',
        color: part.color || '',
        manufacturer: part.manufacturer || '',
        manufacturerNumber: part.manufacturerNumber || part.partNumber || '',
        manufacturerNumberClean: (part.manufacturerNumber || part.partNumber || '').replace(/[-\s]/g, ''),
        crossNumbers: crossNumbers,
        crossNumbersClean: crossNumbers.length > 0 ? crossNumbers.map((num: string) => num.replace(/[-\s]/g, '')).join(', ') : '',
        condition: part.condition || '',
        condition_icon: (() => {
          const condition = part.condition || '';
          const conditionLower = condition.toLowerCase();
          if (conditionLower.includes('бу') || conditionLower.includes('б/у')) {
            return 'Вживана';
          } else if (conditionLower.includes('нова') || conditionLower.includes('new')) {
            return 'Нова';
          }
          return condition;
        })(),
        condition_2: (() => {
          const condition = part.condition || '';
          const conditionLower = condition.toLowerCase();
          if (conditionLower.includes('бу') || conditionLower.includes('б/у')) {
            return 'б/в';
          } else if (conditionLower.includes('нова') || conditionLower.includes('new')) {
            return 'Новий';
          }
          return condition;
        })(),
        donorPlus: (() => {
          const donorNumber = part.donorNumber || '';
          
          // Отримуємо дані про машину з колекції cars
          let carData = null;
          if (donorNumber) {
            carData = carsMap.get(donorNumber);
          }
          
          // Спочатку пробуємо дані з cars, потім з part
          const brand = carData?.brand || part.brand || '';
          const model = carData?.modelName || part.model || part.modelName || '';
          const engine = carData?.engine || part.engine || '';
          const year = carData?.year || part.year || '';
          let driveTrain = carData?.driveTrain || part.driveTrain || part.drive || '';
          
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
        })(),
        marking: part.marking || '',
        section: part.section || '',
        textBlock: part.textBlock || '',
        comment: part.comment || '',
        note: part.note || '',
        images: Array.isArray(part.images) ? part.images : (part.images ? [part.images] : []),
        createdAt: part.createdAt ? formatDateTime(part.createdAt) : '',
        // Поля з partreferences
        alternativeNameUA: part.alternativeNameUA || '',
        alternativeNameRU: part.alternativeNameRU || '',
        category: part.subgroup || part.category || '',
        subgroup: part.subgroup || part.category || '',
        group: part.group || '',
        component: part.component || '',
        descriptionHTMLUA: part.descriptionHTMLUA || '',
        descriptionHTMLRU: part.descriptionHTMLRU || '',
        carModel: part.carModel || '',
        brandModel: part.brandModel || '',
        engineCode: part.engineCode || '',
        transmissionCode: part.transmissionCode || '',
        mountingSide: part.mountingSide || '',
        siteSection: part.siteSection || '',
        additionalInfoUA: part.additionalInfoUA || '',
        additionalInfoRU: part.additionalInfoRU || '',
        brandSection: part.brandSection || '',
        // Перекладені поля з translations (з великої літери)
        translated_ua: translation?.ua ? (translation.ua.charAt(0).toUpperCase() + translation.ua.slice(1)) : '',
        translated_ru: translation?.ru ? (translation.ru.charAt(0).toUpperCase() + translation.ru.slice(1)) : '',
        // Поля наявності
        availability: part.availability || { free: 0, reserved: 0, expected: 0 },
        'availability.free': part.availability?.free ?? 0,
        availability_status: (part.availability?.free ?? 0) > 0 ? 'В наявності' : 'Немає в наявності',
        availability_quantity: part.availability?.free ?? 0
      };
    });
    
    // Додаємо OE дані до кожного товару
    // Створюємо мапу для швидкого пошуку: normalized partNumber -> OE частина
    const normalizeNumber = (num: string): string => {
      if (!num) return '';
      return num.replace(/[-\s]/g, '').toUpperCase();
    };
    
    const oePartsMap = new Map();
    const oeParts = await db.collection('partreferences').find({}).toArray();
    oeParts.forEach((oePart: any) => {
      if (oePart.partNumber) {
        const normalized = normalizeNumber(oePart.partNumber);
        if (!oePartsMap.has(normalized)) {
          oePartsMap.set(normalized, oePart);
        }
      }
    });
    
    // Додаємо OE поля до кожного товару
    const finalProcessedParts = processedParts.map((part: any) => {
      // Шукаємо за manufacturerNumber з нормалізацією (як у export API)
      const manufacturerNum = part.manufacturerNumber || part.partNumber;
      const normalizedManufacturerNum = normalizeNumber(manufacturerNum || '');
      const oePart = normalizedManufacturerNum ? oePartsMap.get(normalizedManufacturerNum) : null;
      if (oePart) {
        return {
          ...part,
          // OE поля з префіксом
          oe_partNumber: oePart.partNumber || '',
          oe_partNumberClean: oePart.partNumber 
            ? oePart.partNumber.replace(/[-\s]/g, '') 
            : (part.manufacturerNumber || part.partNumber || '').replace(/[-\s]/g, ''),
          oe_crossNumbers: Array.isArray(oePart.crossNumbers) ? oePart.crossNumbers.join(', ') : (oePart.crossNumbers || ''),
          oe_crossNumbersClean: (() => {
            // Якщо є в OE, використовуємо OE
            if (Array.isArray(oePart.crossNumbers) && oePart.crossNumbers.length > 0) {
              return oePart.crossNumbers.map((num: string) => num.replace(/[-]/g, '')).join(', ');
            }
            // Якщо немає в OE, використовуємо crossNumbers з каталогу
            const crossNumbers = part.crossNumbers || [];
            if (Array.isArray(crossNumbers) && crossNumbers.length > 0) {
              return crossNumbers.map((num: string) => num.replace(/[-]/g, '')).join(', ');
            }
            return '';
          })(),
          oe_catalogNumber: oePart.catalogNumber || '',
          oe_catalogNumberClean: oePart.catalogNumber ? oePart.catalogNumber.replace(/[-\s]/g, '') : '',
          oe_nameUA: oePart.nameUA || part.translated_ua || part.nameUA || part.nameUa || '',
          oe_alternativeNameUA: oePart.alternativeNameUA || '',
          oe_nameRU: oePart.nameRU || part.name || part.nameRU || '',
          oe_alternativeNameRU: oePart.alternativeNameRU || '',
          oe_subgroup: oePart.subgroup || oePart.category || '',
          oe_group: oePart.group || oePart.category || '',
          oe_component: oePart.component || '',
          oe_descriptionHTMLUA: oePart.descriptionHTMLUA || '',
          oe_descriptionHTMLRU: oePart.descriptionHTMLRU || '',
          oe_brand: oePart.brand || '',
          oe_carModel: oePart.carModel || '',
          oe_year: oePart.year || '',
          oe_brandModel: oePart.brandModel || '',
          oe_siteSection: (() => {
            const category = oePart.category || '';
            let siteSection = oePart.siteSection || '';
            // Якщо siteSection містить розриви рядків, об'єднуємо з "; "
            if (siteSection.includes('\n') || siteSection.includes('\r\n')) {
              const lines = siteSection.split(/[\n\r\n]/).filter((line: string) => line.trim());
              siteSection = lines.join('; ');
            }
            
            // Якщо обидва порожні, повертаємо "Всі запчастини"
            if ((!category || category.trim() === '') && (!siteSection || siteSection.trim() === '')) {
              return 'Всі запчастини';
            }
            
            // Якщо є дані, формуємо відповідно
            if (category && siteSection) {
              return `Всі запчастини/${category}; ${siteSection}`;
            } else if (siteSection) {
              return `Всі запчастини; ${siteSection}`;
            } else if (category) {
              return `Всі запчастини/${category}`;
            }
            
            // Fallback
            return 'Всі запчастини';
          })(),
          oe_brandSection: oePart.brandSection || '',
          oe_mountingSide: oePart.mountingSide || '',
          oe_engineCode: oePart.engineCode || '',
          oe_transmissionCode: oePart.transmissionCode || '',
          oe_additionalInfoUA: oePart.additionalInfoUA || '',
          oe_additionalInfoRU: oePart.additionalInfoRU || ''
        };
      }
      // Додаємо oe_siteSection та clean версії навіть якщо немає OE даних
      // Перевіряємо за brand + model + year в siteSectionMap
      const brand = part.brand || '';
      const model = part.model || part.carModel || '';
      const year = part.year || '';
      let oe_siteSectionValue = 'Всі запчастини';
      
      if (brand && model && year) {
        const carKey = `${brand} ${model} ${year}`;
        const matchedSection = siteSectionMap.get(carKey);
        if (matchedSection) {
          oe_siteSectionValue = `Всі запчастини; ${matchedSection}`;
        }
      }
      
      return {
        ...part,
        oe_siteSection: oe_siteSectionValue,
        // Fallback для clean версій з каталогу
        oe_partNumberClean: (part.manufacturerNumber || part.partNumber || '').replace(/[-\s]/g, ''),
        oe_crossNumbersClean: (() => {
          const crossNumbers = part.crossNumbers || [];
          if (Array.isArray(crossNumbers) && crossNumbers.length > 0) {
            return crossNumbers.map((num: string) => num.replace(/[-]/g, '')).join(', ');
          }
          return '';
        })(),
        // Fallback для oe_nameRU і oe_nameUA якщо немає OE даних
        oe_nameUA: part.translated_ua || part.nameUA || part.nameUa || '',
        oe_nameRU: part.name || part.nameRU || '',
        oe_component: part.component || ''
      };
    });
    
    return NextResponse.json({ sampleData: finalProcessedParts });
  } catch (error) {
    console.error('Error fetching sample data:', error);
    return NextResponse.json({ sampleData: [] });
  }
}

