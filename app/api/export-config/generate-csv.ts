import { Db, ObjectId } from 'mongodb';

export interface ExportParams {
  limit?: number | null;
  startFrom?: string | null;
  endTo?: string | null;
  filterBy?: 'partNumber' | 'crossNumber' | null;
  filterValue?: string | string[] | null;
  itemNumbers?: string[] | null;
  includeSamePartNumber?: boolean;
  includeSameCrossNumber?: boolean;
}

export async function generateCSV(
  db: Db,
  configId: string,
  params: ExportParams
): Promise<string> {
  const {
    limit,
    startFrom,
    endTo,
    filterBy,
    filterValue,
    itemNumbers,
    includeSamePartNumber = false,
    includeSameCrossNumber = false
  } = params;

  // Отримуємо конфігурацію
  const config = await db.collection('exportConfigs').findOne({ _id: new ObjectId(configId) as any });

  if (!config) {
    throw new Error('Configuration not found');
  }

  // Логування конфігурації для діагностики

  // Отримуємо всі запчастини з бази запчастин
  let parts = await db.collection('parts').find({}).toArray();
  if (parts.length === 0) {
    parts = await db.collection('partreferences').find({}).toArray();
  }
  
  // Фільтруємо за критеріями, якщо вказано
  if (filterBy && filterValue) {
    const searchValues = Array.isArray(filterValue) ? filterValue.filter(v => v) : [filterValue].filter(v => v);
    
    parts = parts.filter(part => {
      if (filterBy === 'partNumber') {
        const manufacturerNumber = (part.manufacturerNumber || '').toLowerCase();
        const partNumber = (part.partNumber || '').toLowerCase();
        
        return searchValues.some(value => {
          const searchValue = value.toLowerCase();
          return manufacturerNumber.includes(searchValue) || partNumber.includes(searchValue);
        });
      } else if (filterBy === 'crossNumber') {
        const crossNumbers = part.crossNumbers || [];
        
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
    return bNum - aNum;
  });
  
  // Фільтруємо за itemNumbers, якщо вказано
  if (itemNumbers && itemNumbers.length > 0) {
    const searchNums = itemNumbers.map(num => parseInt(num, 10));
    parts = parts.filter(part => {
      const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
      return searchNums.includes(partNum);
    });
  } else if (startFrom) {
    const startNum = parseInt(startFrom, 10);
    const startIndex = parts.findIndex(part => {
      const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
      return partNum <= startNum;
    });
    
    if (startIndex !== -1) {
      if (endTo) {
        const endNum = parseInt(endTo, 10);
        parts = parts.filter(part => {
          const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
          return partNum >= endNum && partNum <= startNum;
        });
      } else {
        parts = parts.filter(part => {
          const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
          return partNum === startNum;
        });
      }
    } else {
      parts = [];
    }
  } else if (limit && limit > 0) {
    const initialParts = parts.slice(0, limit);
    
    if (includeSamePartNumber || includeSameCrossNumber) {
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
      
      const additionalParts = parts.filter(part => {
        if (includeSamePartNumber && part.manufacturerNumber && partNumbers.has(part.manufacturerNumber)) {
          return true;
        }
        if (includeSameCrossNumber && part.crossNumbers && Array.isArray(part.crossNumbers)) {
          return part.crossNumbers.some((cn: string) => crossNumbers.has(cn));
        }
        return false;
      });
      
      parts = [...new Map([...initialParts, ...additionalParts].map(part => [part.itemNumber || part.catalogNumber, part])).values()];
    } else {
      parts = initialParts;
    }
  }

  // Отримуємо всі запчастини з OE бази для матчінгу
  const oeParts = await db.collection('partreferences').find({}).toArray();
  const cars = await db.collection('cars').find({}).toArray();
  const carsMap = new Map();
  cars.forEach(car => {
    if (car.donorNumber) {
      carsMap.set(car.donorNumber, car);
    }
  });
  
  const normalizeNumber = (num: string): string => {
    if (!num) return '';
    return num.replace(/[-\s]/g, '').toUpperCase();
  };
  
  const oePartsMap = new Map();
  oeParts.forEach(part => {
    if (part.partNumber) {
      const normalized = normalizeNumber(part.partNumber);
      if (!oePartsMap.has(normalized)) {
        oePartsMap.set(normalized, part);
      }
    }
  });

  const translations = await db.collection('translations').find({}).toArray();

  // Отримуємо довідники для перевірки груп та підгруп
  // В базі: groups - це Підгрупи, categories - це Групи
  const subgroups = await db.collection('groups').find({}).toArray(); // Підгрупи
  const groups = await db.collection('categories').find({}).toArray(); // Групи
  const groupNames = groups.map((g: any) => g.nameUA);
  const subgroupNames = subgroups.map((g: any) => g.nameUA);
  const translationsMap = new Map();
  translations.forEach(translation => {
    if (translation.ua) {
      translationsMap.set(translation.ua.toLowerCase(), translation);
    }
  });
  
  const siteSections = await db.collection('sitesections').find({}).toArray();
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

  // Функція для отримання значення з правильного джерела (повна версія з export/route.ts)
  const getValue = (col: string, partData: any, oeData?: any, translationData?: any, siteSectionData?: { brand: string, model: string, year: string }, carsMap?: Map<string, any>) => {
    if (col === 'availability_status') {
      const free = partData.availability?.free ?? 0;
      return free > 0 ? 'В наявності' : 'Немає в наявності';
    }
    
    if (col === 'availability_quantity') {
      return partData.availability?.free ?? 0;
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
    
    if (col === 'condition_icon') {
      const condition = partData.condition || '';
      const conditionLower = condition.toLowerCase();
      if (conditionLower.includes('бу') || conditionLower.includes('б/у')) {
        return 'Вживана';
      } else if (conditionLower.includes('нова') || conditionLower.includes('new')) {
        return 'Нова';
      }
      return condition;
    }
    
    if (col === 'condition_2') {
      const condition = partData.condition || '';
      const conditionLower = condition.toLowerCase();
      if (conditionLower.includes('бу') || conditionLower.includes('б/у')) {
        return 'б/в';
      } else if (conditionLower.includes('нова') || conditionLower.includes('new')) {
        return 'Новий';
      }
      return condition;
    }
    
    if (col === 'donorPlus') {
      const donorNumber = partData.donorNumber || '';
      let carData = null;
      if (carsMap && donorNumber) {
        carData = carsMap.get(donorNumber);
      }
      const brand = carData?.brand || partData.brand || '';
      const model = carData?.modelName || partData.model || partData.modelName || '';
      const engine = carData?.engine || partData.engine || '';
      const year = carData?.year || partData.year || '';
      let driveTrain = carData?.driveTrain || partData.driveTrain || partData.drive || '';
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
      const parts = [];
      if (donorNumber) parts.push(`[${donorNumber}]`);
      if (brand) parts.push(brand);
      if (model) parts.push(model);
      if (engine) parts.push(engine);
      if (year) parts.push(year);
      if (driveTrain) parts.push(driveTrain);
      return parts.join(' ');
    }
    
    if (col.startsWith('oe_')) {
      const actualCol = col.replace('oe_', '');
      
      if (col === 'oe_partNumberClean') {
        if (oeData?.partNumber) {
          return oeData.partNumber.replace(/[-\s]/g, '');
        }
        const manufacturerNum = partData.manufacturerNumber || partData.partNumber || '';
        return manufacturerNum.replace(/[-\s]/g, '');
      }
      
      if (col === 'oe_catalogNumberClean') {
        const oeValue = oeData?.catalogNumber || '';
        return oeValue ? oeValue.replace(/[-\s]/g, '') : '';
      }
      
      if (col === 'oe_crossNumbersClean') {
        if (Array.isArray(oeData?.crossNumbers) && oeData.crossNumbers.length > 0) {
          return oeData.crossNumbers.map((num: string) => num.replace(/[-]/g, '')).join(', ');
        }
        const crossNumbers = partData.crossNumbers || [];
        if (Array.isArray(crossNumbers) && crossNumbers.length > 0) {
          return crossNumbers.map((num: string) => num.replace(/[-]/g, '')).join(', ');
        }
        return '';
      }
      
      if (col === 'oe_siteSection') {
        if (oeData) {
          const category = oeData.category || '';
          const siteSection = oeData.siteSection || '';
          let cleanSiteSection = siteSection;
          if (cleanSiteSection.includes('\n') || cleanSiteSection.includes('\r\n')) {
            const lines = cleanSiteSection.split(/[\n\r\n]/).filter((line: string) => line.trim());
            cleanSiteSection = lines.join('; ');
          }
          if (category && cleanSiteSection) {
            return `Всі запчастини/${category}; ${cleanSiteSection}`;
          } else if (cleanSiteSection) {
            return `Всі запчастини; ${cleanSiteSection}`;
          } else if (category) {
            return `Всі запчастини/${category}`;
          }
          return 'Всі запчастини';
        }
        if (siteSectionData) {
          const { brand, model, year } = siteSectionData;
          if (brand && model && year) {
            const years = year.split('; ').map(y => y.trim()).filter(Boolean);
            const matchedSections = new Set<string>();
            for (const singleYear of years) {
              const carKey = `${brand} ${model} ${singleYear}`;
              const matchedSection = siteSectionMap.get(carKey);
              if (matchedSection) {
                matchedSections.add(matchedSection);
              }
            }
            if (matchedSections.size > 0) {
              return `Всі запчастини; ${Array.from(matchedSections).join('; ')}`;
            }
          }
        }
        return 'Всі запчастини';
      }
      
      if (col === 'oe_nameRU' && !oeData?.nameRU) {
        return partData.name || partData.nameRU || '';
      }
      
      if (col === 'oe_nameUA' && !oeData?.nameUA) {
        const nameUAForTranslation = partData.nameUA || partData.nameUa;
        if (nameUAForTranslation && translationData) {
          const translatedValue = translationData.ua || '';
          return translatedValue ? translatedValue.charAt(0).toUpperCase() + translatedValue.slice(1) : '';
        }
        return partData.nameUA || partData.nameUa || '';
      }
      
      if (col === 'oe_crossNumbers') {
        if (oeData?.crossNumbers) {
          if (Array.isArray(oeData.crossNumbers) && oeData.crossNumbers.length > 0) {
            return oeData.crossNumbers.join(', ');
          }
          if (typeof oeData.crossNumbers === 'string' && oeData.crossNumbers.trim() !== '') {
            const parts = oeData.crossNumbers.split(/[,;]\s*/).filter((p: string) => p.trim());
            return parts.length > 0 ? parts.join(', ') : '';
          }
        }
        if (Array.isArray(partData.crossNumbers) && partData.crossNumbers.length > 0) {
          return partData.crossNumbers.join(', ');
        }
        if (typeof partData.crossNumbers === 'string' && partData.crossNumbers.trim() !== '') {
          const parts = partData.crossNumbers.split(/[,;]\s*/).filter((p: string) => p.trim());
          return parts.length > 0 ? parts.join(', ') : '';
        }
        return '';
      }
      
      // Спеціальна обробка для oe_subgroup (раніше oe_category)
      if (col === 'oe_subgroup') {
        // В OE базі поля переплутані: category містить дані групи, group містить дані підгрупи
        // Тому oe_subgroup має брати дані з oeData.group
        const oeSubgroupValue = oeData?.group || '';
        if (oeSubgroupValue) {
          return oeSubgroupValue;
        }
        // Fallback на основну базу даних
        const mainCategoryValue = partData.subgroup || partData.category || '';
        if (mainCategoryValue) {
          return mainCategoryValue;
        }
        // Останній fallback на OE category (хоч це і група)
        const oeCategoryValue = oeData?.category || '';
        return oeCategoryValue;
      }

      // Спеціальна обробка для oe_group
      if (col === 'oe_group') {
        // В OE базі поля переплутані: category містить дані групи, group містить дані підгрупи
        // Тому oe_group має брати дані з oeData.category
        const oeGroupValue = oeData?.category || '';
        if (oeGroupValue) {
          return oeGroupValue;
        }
        // Fallback на основну базу даних
        const mainGroupValue = partData.group || '';
        if (mainGroupValue) {
          return mainGroupValue;
        }
        // Останній fallback на OE group (хоч це і підгрупа)
        const oeSubgroupValue = oeData?.group || '';
        return oeSubgroupValue;
      }
      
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

        if (actualCol === 'crossNumbers') {
          if (Array.isArray(oeValue)) {
            return oeValue.length > 0 ? oeValue.join(', ') : '';
          }
          if (typeof oeValue === 'string') {
            const parts = oeValue.split(/[,;]\s*/).filter((p: string) => p.trim());
            return parts.join(', ');
          }
          return String(oeValue);
        }
        if (Array.isArray(oeValue)) {
          return oeValue.length > 0 ? oeValue.join('; ') : '';
        }
        return oeValue;
      }
      return '';
    }
    
    if (col === 'crossNumbers') {
      if (oeData && oeData.crossNumbers) {
        if (Array.isArray(oeData.crossNumbers) && oeData.crossNumbers.length > 0) {
          return oeData.crossNumbers.join(', ');
        }
        if (typeof oeData.crossNumbers === 'string') {
          const parts = oeData.crossNumbers.split(/[,;]\s*/).filter((p: string) => p.trim());
          return parts.join(', ');
        }
      }
      if (Array.isArray(partData.crossNumbers) && partData.crossNumbers.length > 0) {
        return partData.crossNumbers.join(', ');
      }
      if (typeof partData.crossNumbers === 'string') {
        const parts = partData.crossNumbers.split(/[,;]\s*/).filter((p: string) => p.trim());
        return parts.join(', ');
      }
      return '';
    }
    
    if (oeData && oeData[col]) {
      const value = oeData[col];

      // Спеціальна обробка для subgroup
      if (col === 'subgroup') {
        // subgroup має показувати Підгрупу
        // Спочатку пробуємо oeData.subgroup, потім oeData.category для сумісності
        const oeSubgroupValue = oeData?.subgroup || oeData?.category;
        if (oeSubgroupValue) {
          return oeSubgroupValue;
        }
        return value; // Інакше повертаємо subgroup як є
      }

      if (Array.isArray(value)) {
        return value.join('; ');
      }
      return value;
    }
    
    if (col === 'price') {
      const priceValue = partData[col];
      if (priceValue !== undefined && priceValue !== null) {
        return priceValue;
      }
      return 0;
    }
    
    // Спеціальна обробка для полів category, subgroup та group
    if (col === 'category') {
      // category має показувати Підгрупу (але в базі це поле subgroup)
      // Спочатку пробуємо partData.subgroup, потім partData.category для сумісності
      const catalogValue = partData.subgroup || partData.category || '';
      return catalogValue;
    }

    if (col === 'subgroup') {
      // Повертаємо дані з поля subgroup, якщо є, інакше з category
      const subgroupValue = partData.subgroup || partData.category || '';
      return subgroupValue;
    }

    if (col === 'group') {
      // group має показувати Групу
      const catalogValue = partData.group || '';
      return catalogValue;
    }
    
    return partData[col];
  };

  const csvRows: string[][] = [];
  const headers = config.columnMappings.map((m: any) => m.targetColumn);
  csvRows.push(headers);

  for (const part of parts) {
    const row: string[] = [];
    
    const manufacturerNum = part.manufacturerNumber || part.partNumber;
    const normalizedManufacturerNum = normalizeNumber(manufacturerNum || '');
    const oePart = normalizedManufacturerNum ? oePartsMap.get(normalizedManufacturerNum) : null;
    
    const nameUAForTranslation = oePart?.nameUA || part.nameUA || part.nameUa;
    const translationData = nameUAForTranslation ? translationsMap.get(nameUAForTranslation.toLowerCase()) : null;
    
    const brandModel = part.brandModel || part.brandModelClean || '';
    let brand = part.brand || '';
    let model = part.model || part.carModel || '';
    
    if (brandModel && !brand && !model) {
      const brandModels = brandModel.split('; ').map((bm: string) => bm.trim()).filter(Boolean);
      if (brandModels.length > 0) {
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
        // Обробляємо масив для crossNumbers
        if (Array.isArray(colValue)) {
          value = colValue.join('; ');
        } else if (colValue !== undefined && colValue !== null && colValue !== '') {
          // Зберігаємо 0 та інші "falsy" значення
          value = String(colValue);
        } else {
          value = '';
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

  const csvContent = csvRows
    .map(row => row.map((cell: any) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const BOM = '\uFEFF';
  return BOM + csvContent;
}

