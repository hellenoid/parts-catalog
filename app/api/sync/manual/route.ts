import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { verifyToken } from '../../lib/auth';
import axios from 'axios';
import { parse } from 'csv-parse/sync';

// Функція для перекладу conditionAssessment з RU на UA при імпорті
function translateConditionAssessmentFromCSV(value: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  
  if (trimmed === 'С дефектами' || trimmed === 'с дефектами') {
    return 'Має дефекти';
  }
  if (trimmed === 'Требует ремонта' || trimmed === 'требует ремонта') {
    return 'Потребує ремонту';
  }
  return trimmed;
}

// Функція для отримання даних з CSV URL
async function fetchCsvFromUrl(url: string, mapping: Record<string, string>, numericFields: string[] = [], arrayFields: string[] = []) {
  const response = await axios.get(url);
  const records = parse(response.data, { columns: true, skip_empty_lines: true, trim: true }) as Record<string, any>[];
  
  return records.map((record) => {
    const obj: Record<string, any> = {};
    for (const [csvKey, objKey] of Object.entries(mapping)) {
      let value = record[csvKey];
      if (arrayFields.includes(objKey)) {
        obj[objKey] = value ? value.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
      } else if (objKey === 'conditionAssessment') {
        obj[objKey] = translateConditionAssessmentFromCSV(value || '');
      } else if (numericFields.includes(objKey)) {
        obj[objKey] = parseFloat(value) || 0;
      } else {
        obj[objKey] = value ? value.trim() : '';
      }
    }
    return obj;
  });
}

// Мапінг для запчастин
const partsMapping: Record<string, string> = {
  'Номер товара': 'itemNumber', 'Превью': 'images', 'Запчасть': 'name',
  'Марка': 'brand', 'Модель': 'model', 'Кузов': 'body', 'Комплектация': 'equipment',
  'Двигатель': 'engine', 'Год выпуска': 'year', 'Передний / Задний': 'position',
  'Левый / Правый': 'side', 'Номер донора': 'donorNumber', 'Цена': 'price',
  'Поставка': 'supply', 'Цвет': 'color', 'Производитель': 'manufacturer',
  'Номер производителя': 'manufacturerNumber', 'Кросс-номера': 'crossNumbers',
  'Комментарий': 'comment', 'Заметка': 'note', 'Состояние': 'condition', 'Оценка состояния': 'conditionAssessment', 'Маркировка': 'marking',
  'Создан': 'createdAt', 'Украина (свободно)': 'availabilityFree',
};
const partsNumericFields = ['price', 'availabilityFree'];
const partsArrayFields = ['images', 'crossNumbers'];

// Мапінг для автомобілів
const carsMapping: Record<string, string> = {
  'Номер донора': 'donorNumber',
  'Превью': 'images',
  'Поставка': 'supply',
  'Марка': 'brand',
  'Модель': 'modelName',
  'Кузов': 'body',
  'Комплектация': 'equipment',
  'Двигатель': 'engine',
  'Год выпуска': 'year',
  'Цвет': 'color',
  'Статус': 'status',
  'Описание': 'description',
  'Руль': 'steeringWheel',
  'Привід': 'driveTrain',
  'Тип КПП': 'transmissionType',
  'Модель КПП': 'transmissionModel',
  'VIN': 'vin',
  'Пробіг': 'mileage',
  'Заметка': 'note',
  'Цена': 'price',
  'Создан': 'createdAt'
};
const carsNumericFields = ['mileage', 'price'];
const carsArrayFields = ['images'];

// Функція для оновлення перекладів
async function updateTranslationsFromSheet(db: any, url: string) {
  if (!url) {
    console.warn('SHEETS_URL_UARU не вказано, пропускаю оновлення перекладів.');
    return;
  }
  try {
    const response = await axios.get(url);
    const records: string[][] = parse(response.data, { columns: false, skip_empty_lines: true, trim: true });
    const translations = records
      .filter(row => row[0] && row[1])
      .map(row => ({ ru: row[0].trim(), ua: row[1].trim() }));
    const translationsCollection = db.collection('translations');
    await translationsCollection.deleteMany({});
    if (translations.length > 0) {
      await translationsCollection.insertMany(translations);
    }
  } catch (error) {
    console.error('Помилка під час оновлення перекладів:', error);
    throw error;
  }
}

// Функція для отримання перекладів з бази
async function fetchTranslationsFromDb(db: any): Promise<Record<string, string>> {
  const translations = await db.collection('translations').find({}).toArray();
  const dict: Record<string, string> = {};
  for (const t of translations as Array<{ ru?: string; ua?: string }>) {
    if (t.ru && t.ua) dict[t.ru.trim().toLowerCase()] = t.ua.trim();
  }
  return dict;
}

// Функція для синхронізації колекції
async function syncCollection(db: any, collectionName: string, newData: any[], identifierKey: string) {
  const collection = db.collection(collectionName);
  const currentData = await collection.find({}).toArray();

  const currentMap = new Map<any, Record<string, any>>(
    currentData.map((item: any) => [item[identifierKey], item])
  );
  const newMap = new Map<any, Record<string, any>>(
    newData.map((item: any) => [item[identifierKey], item])
  );

  const toInsert: any[] = [];
  const toUpdate: { _id: any; data: any }[] = [];
  const toDelete: any[] = [];

  for (const [id, newItem] of newMap.entries()) {
    if (!currentMap.has(id)) {
      toInsert.push(newItem);
    } else {
      const currentItem = currentMap.get(id)!;
      const { _id, ...currentDataWithoutId } = currentItem;
      if (JSON.stringify(currentDataWithoutId) !== JSON.stringify(newItem)) {
        toUpdate.push({ _id: currentItem._id, data: newItem });
      }
    }
  }

  for (const [id, currentItem] of currentMap.entries()) {
    if (!newMap.has(id)) {
      toDelete.push(currentItem._id);
    }
  }

  if (toInsert.length > 0) {
    await collection.insertMany(toInsert);
  }
  if (toUpdate.length > 0) {
    for (const item of toUpdate) {
      await collection.updateOne({ _id: item._id }, { $set: item.data });
    }
  }
  if (toDelete.length > 0) {
    await collection.deleteMany({ _id: { $in: toDelete } });
  }

  // Видаляємо всі зайві записи
  const newIds = newData.map(item => item[identifierKey]);
  await collection.deleteMany({ [identifierKey]: { $nin: newIds } });
}

export async function POST(request: NextRequest) {
  try {
    // Перевірка авторизації через кукі
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Не авторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Не авторизовано' }, { status: 401 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Помилка підключення до бази даних' }, { status: 500 });
    }

    // Отримуємо URL з налаштувань
    const settings = await db.collection('syncsettings').findOne({});
    const sheetUrl = settings?.sheetUrl;

    if (!sheetUrl) {
      return NextResponse.json({
        error: 'URL для синхронізації не налаштовано',
        details: 'Будь ласка, налаштуйте URL в налаштуваннях синхронізації'
      }, { status: 400 });
    }

    try {
      // Валідація та завантаження CSV
      const response = await axios.get(sheetUrl);
      const records = parse(response.data, { columns: true, skip_empty_lines: true, trim: true }) as Record<string, any>[];

      // Перевірка наявності обов'язкових колонок
      const requiredColumns = ['Номер товара', 'Запчасть', 'Марка', 'Модель', 'Цена'];
      const firstRecord = records[0] as Record<string, any>;
      const missingColumns = requiredColumns.filter(col => !firstRecord[col]);
      
      if (missingColumns.length > 0) {
        return NextResponse.json({
          error: 'Некоректна структура CSV',
          details: `Відсутні обов'язкові колонки: ${missingColumns.join(', ')}`
        }, { status: 400 });
      }

      // Отримання перекладів з бази
      const dict = await fetchTranslationsFromDb(db);
      
      // Синхронізація запчастин
      const partsData = records.map((record) => {
        const obj: Record<string, any> = {};
        for (const [csvKey, objKey] of Object.entries(partsMapping)) {
          let value = record[csvKey];
          if (partsArrayFields.includes(objKey)) {
            obj[objKey] = value ? value.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
          } else if (objKey === 'conditionAssessment') {
            obj[objKey] = translateConditionAssessmentFromCSV(value || '');
          } else if (partsNumericFields.includes(objKey)) {
            obj[objKey] = parseFloat(value) || 0;
          } else {
            obj[objKey] = value ? value.trim() : '';
          }
        }
        return obj;
      });

      const partsDataWithAvailability = partsData.filter((p: Record<string, any>) => p.itemNumber).map((p: Record<string, any>) => {
        return {
          ...p,
          nameUa: dict[p.name.trim().toLowerCase()] || '',
          availability: {
            free: p.availabilityFree || 0,
            reserved: p.availabilityReserved || 0,
            expected: p.availabilityExpected || 0
          }
        };
      });
      partsDataWithAvailability.forEach((p: any) => {
        if ('availabilityFree' in p) delete p.availabilityFree;
        if ('availabilityReserved' in p) delete p.availabilityReserved;
        if ('availabilityExpected' in p) delete p.availabilityExpected;
      });
      await syncCollection(db, 'parts', partsDataWithAvailability, 'itemNumber');

      // Оновлюємо час останньої синхронізації
      const existingSettings = await db.collection('syncsettings').findOne({});
      
      if (existingSettings) {
        await db.collection('syncsettings').updateOne(
          { _id: (existingSettings as any)._id },
          { $set: { lastSyncAt: new Date(), updatedAt: new Date() } }
        );
      } else {
        await db.collection('syncsettings').insertOne({
          autoSyncEnabled: false,
          syncInterval: 180,
          lastSyncAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date()
        });
      }

      // Оновлюємо XML фіди в фоні
      try {
        const { refreshPublicXmlFeedsInBackground } = await import('../../lib/xml-export-generator');
        void refreshPublicXmlFeedsInBackground(db);
      } catch {
        // кеш XML не критичний для sync
      }

      return NextResponse.json({
        message: 'Синхронізацію успішно завершено',
        timestamp: new Date().toISOString(),
        updatedParts: partsDataWithAvailability.length
      });
    } catch (error: any) {
      throw error;
    }
  } catch (error: any) {
    return NextResponse.json({
      error: 'Помилка під час синхронізації',
      details: error.message
    }, { status: 500 });
  }
}