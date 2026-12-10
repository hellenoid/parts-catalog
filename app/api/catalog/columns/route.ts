import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';

export async function GET() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ columns: [], error: 'Database connection failed' }, { status: 500 });
    }
    
    // Отримуємо одну запчастину для визначення доступних колонок
    // Спробуємо спочатку колекцію parts (основна колекція з itemNumber)
    let samplePart = await db.collection('parts').findOne({});
    
    // Якщо не знайшли в parts, спробуємо partreferences
    if (!samplePart) {
      samplePart = await db.collection('partreferences').findOne({});
    }
    
    if (!samplePart) {
      return NextResponse.json({ columns: [] });
    }

    // Отримуємо приклад з translations для перекладу
    const sampleTranslation = await db.collection('translations').findOne({});
    
    // Отримуємо приклад з OE бази запчастин (partreferences)
    let sampleOEPart = null;
    try {
      sampleOEPart = await db.collection('partreferences').findOne({});
    } catch (error) {
      console.log('OE database not available');
    }

    // Видаляємо _id та інші системні поля, але залишаємо createdAt
    const columns = Object.keys(samplePart).filter(key => 
      !key.startsWith('_') && 
      key !== 'updatedAt' // Залишаємо createdAt для експорту
    );

    // Додаємо поля з PartNameDirectory до списку
    let allColumns = [...columns];
    if (sampleTranslation) {
      const translationKeys = Object.keys(sampleTranslation).filter(key => 
        !key.startsWith('_') && key !== 'createdAt' && key !== 'updatedAt'
      );
      translationKeys.forEach(key => {
        if (!allColumns.includes(key)) {
          allColumns.push(`translated_${key}` as string);
        }
      });
    }
    
    // Додаємо спеціальні віртуальні поля
    if (!allColumns.includes('manufacturerNumberClean')) {
      allColumns.push('manufacturerNumberClean');
    }
    if (!allColumns.includes('crossNumbersClean')) {
      allColumns.push('crossNumbersClean');
    }
    
    // Додаємо поля наявності якщо availability є об'єктом
    if (samplePart.availability && typeof samplePart.availability === 'object') {
      allColumns.push('availability.free');
    }
    
    // Додаємо віртуальні поля Наявність і Кількість
    allColumns.push('availability_status');
    allColumns.push('availability_quantity');
    
    // Гарантовано додаємо класифікаційні поля з partreferences,
    // навіть якщо тестовий документ їх не містить
    if (!allColumns.includes('component')) {
      allColumns.push('component');
    }
    if (!allColumns.includes('oe_component')) {
      allColumns.push('oe_component');
    }
    
    // Додаємо віртуальні поля для стану
    allColumns.push('condition_icon');
    allColumns.push('condition_2');
    allColumns.push('donorPlus');
    
    // Додаємо clean версії OE полів (без дефісів)
    allColumns.push('oe_partNumberClean');
    allColumns.push('oe_catalogNumberClean');
    allColumns.push('oe_crossNumbersClean');
    
    // Додаємо поля з OE бази запчастин з префіксом "oe_"
    if (sampleOEPart) {
      const oeColumns = Object.keys(sampleOEPart).filter(key =>
        !key.startsWith('_') &&
        key !== 'createdAt' &&
        key !== 'updatedAt'
        // Більше не фільтруємо - додаємо всі поля з префіксом oe_
      );
      // Видаляємо дублікати з oeColumns перед додаванням
      const uniqueOEColumns = [...new Set(oeColumns)];
      uniqueOEColumns.forEach(key => {
        const oeColumnName = `oe_${key}`;
        if (!allColumns.includes(oeColumnName)) {
          allColumns.push(oeColumnName);
        }
      });
    }

    // Видаляємо дублікати з allColumns перед створенням описів
    const uniqueColumns = [...new Set(allColumns)];

    // Створюємо масив об'єктів з назвою та описом
    const columnsWithDescriptions = uniqueColumns.map(column => {
      const isTranslated = column.startsWith('translated_');
      const actualColumn = isTranslated ? column.replace('translated_', '') : column;
      
      const descriptions: Record<string, string> = {
        itemNumber: 'Номер товару (Артикул)',
        partNumber: 'Номер на запчастині (Part Number)',
        catalogNumber: 'Каталожний номер',
        name: 'Назва (оригінальна з каталогу)',
        nameUA: 'Назва українською (з OE бази або каталогу)',
        nameUa: 'Назва українською (з OE бази або каталогу)',
        ua: 'Назва українською (з перекладу translations)',
        translated_ua: 'Назва українською (з перекладу',
        ru: 'Назва російською (з перекладу translations)',
        translated_ru: 'Назва російською (з перекладу)',
        alternativeNameUA: 'Альтернативна назва українською',
        nameRU: 'Назва російською',
        alternativeNameRU: 'Альтернативна назва російською',
        crossNumbers: 'Крос-номери',
        crossNumbersClean: 'Крос-номери без дефісів',
        brand: 'Марка',
        model: 'Модель',
        carModel: 'Моделі',
        body: 'Кузов',
        equipment: 'Комплектація',
        engine: 'Двигун',
        year: 'Рік',
        position: 'Сторона монтажу',
        side: 'Лівий / Правий',
        donorNumber: 'Номер донора',
        price: 'Ціна',
        supply: 'Поставка',
        color: 'Колір',
        manufacturer: 'Виробник',
        manufacturerNumber: 'Номер виробника',
        manufacturerNumberClean: 'Номер виробника (без роздільників)',
        condition: 'Стан',
        condition_icon: 'Іконка стану (БУ → Вживана, Новая → Нова)',
        condition_2: 'Стан v2 (БУ → б/в, Новая → Новий)',
        conditionAssessment: 'Оцінка стану',
        donorPlus: 'Донор плюс ([донор] марка модель двигун рік тип приводу)',
        marking: 'Маркування',
        section: 'Секція',
        textBlock: 'Текстовий блок',
        comment: 'Коментар',
        note: 'Примітка',
        images: 'Зображення',
        createdAt: 'Дата створення товару',
        priceChangedAt: 'Дата зміни ціни',
        category: 'Підгрупа (старе поле)',
        subgroup: 'Підгрупа',
        group: 'Група',
        component: 'Запчастина',
        descriptionHTMLUA: 'Опис HTML українською',
        descriptionHTMLRU: 'Опис HTML російською',
        brandModel: 'Марка та модель (об\'єднане поле)',
        engineCode: 'Код двигуна',
        transmissionCode: 'Код КП',
        mountingSide: 'Сторона монтажу',
        siteSection: 'Розділи сайту',
        additionalInfoUA: 'Додаткова інформація українською',
        additionalInfoRU: 'Додаткова інформація російською',
        brandSection: 'Бренд/Розділ',
        'availability.free': 'Кількість в наявності',
        availability_status: 'Наявність (В наявності / Немає в наявності)',
        availability_quantity: 'Кількість в наявності',
        // OE база запчастин
        oe_partNumber: 'Номер на запчастині (OE)',
        oe_partNumberClean: 'Номер на запчастині без дефісів (OE)',
        oe_crossNumbers: 'Крос-номери (OE)',
        oe_crossNumbersClean: 'Крос-номери без дефісів (OE)',
        oe_catalogNumber: 'Каталожний номер (OE)',
        oe_catalogNumberClean: 'Каталожний номер без дефісів (OE)',
        oe_nameUA: 'Назва українською (OE)',
        oe_alternativeNameUA: 'Альтернативна назва українською (OE)',
        oe_nameRU: 'Назва російською (OE)',
        oe_alternativeNameRU: 'Альтернативна назва російською (OE)',
        oe_subgroup: 'Підгрупа (OE)',
        oe_group: 'Група (OE)',
        oe_component: 'Запчастина (OE)',
        oe_descriptionHTMLUA: 'Опис HTML українською (OE)',
        oe_descriptionHTMLRU: 'Опис HTML російською (OE)',
        oe_brand: 'Марка (OE)',
        oe_carModel: 'Модель (OE)',
        oe_year: 'Рік (OE)',
        oe_brandModel: 'Марка та модель (OE)',
        oe_siteSection: 'Розділи сайту (OE)',
        oe_brandSection: 'Бренд/Розділ (OE)',
        oe_mountingSide: 'Сторона монтажу (OE)',
        oe_engineCode: 'Код двигуна (OE)',
        oe_transmissionCode: 'Код КП (OE)',
        oe_additionalInfoUA: 'Додаткова інформація українською (OE)',
        oe_additionalInfoRU: 'Додаткова інформація російською (OE)'
      };

      return {
        name: column,
        description: descriptions[column] || column
      };
    });

    // Видаляємо дублікати з columnsWithDescriptions на основі name
    const uniqueColumnsWithDescriptions = columnsWithDescriptions.filter((value, index, self) =>
      index === self.findIndex((t) => (
        t.name === value.name
      ))
    );

    return NextResponse.json({ columns: uniqueColumns, columnsWithDescriptions: uniqueColumnsWithDescriptions });
  } catch (error) {
    console.error('Error fetching columns:', error);
    return NextResponse.json({ error: 'Error fetching columns' }, { status: 500 });
  }
}

