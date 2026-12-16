import { MongoClient, ObjectId, Filter, AnyBulkWriteOperation } from 'mongodb';
import axios from 'axios';
import { parse } from 'csv-parse/sync';
import { createLogger, format, transports } from 'winston';
import {
  ensureConditionAssessmentDictionary,
  translateConditionAssessment,
} from '../app/api/lib/condition-assessments';

const logger = createLogger({
  format: format.combine(format.timestamp(), format.json()),
  transports: [
    new transports.Console({
      format: format.combine(format.colorize(), format.simple()),
    }),
  ],
});

const { MONGODB_URI, SHEETS_URL_PARTS, SHEETS_URL_CARS, SHEETS_URL_UARU } = process.env;
const SCHEDULED_SYNC = process.env.SCHEDULED_SYNC === 'true';

if (!MONGODB_URI || !SHEETS_URL_PARTS || !SHEETS_URL_CARS) {
  logger.error('Missing environment variables: MONGODB_URI, SHEETS_URL_PARTS, SHEETS_URL_CARS are required.');
  process.exit(1);
}

// Визначає слот планової синхронізації за київським часом.
// Ранковий слот: 09:00-12:59, вечірній: 21:00-01:59 (00:00-01:59 відносяться до вчорашнього дня).
function getKyivSlot(now: Date): { key: string; slot: 'morning' | 'evening' } | null {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kiev',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).reduce<Record<string, string>>((acc, p) => {
    acc[p.type] = p.value;
    return acc;
  }, {});

  const hour = parseInt(parts.hour, 10);
  let slot: 'morning' | 'evening' | null = null;
  let dayShift = 0;
  if (hour >= 9 && hour <= 12) {
    slot = 'morning';
  } else if (hour >= 21 || hour <= 1) {
    slot = 'evening';
    if (hour <= 1) dayShift = -1;
  }
  if (!slot) return null;

  const day = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day) + dayShift * 86400000);
  return { key: `${day.toISOString().slice(0, 10)}:${slot}`, slot };
}

// --- Універсальні функції ---

function parseMileage(value: string): number | undefined {
  // Витягуємо всі цифри з початку рядка, включаючи коми
  if (!value) return undefined;
  
  // Видаляємо всі символи крім цифр і ком
  const cleanValue = value.replace(/[^\d,]/g, '');
  
  // Замінюємо коми на порожній рядок і парсимо число
  const numericValue = cleanValue.replace(/,/g, '');
  
  if (numericValue) {
    const result = parseInt(numericValue, 10);
    return isNaN(result) ? undefined : result;
  }
  
  return undefined;
}

// Функція для перекладу conditionAssessment з RU на UA при імпорті.
// Використовує довідник conditionAssessments (завантажується в main() через ensureConditionAssessmentDictionary).
function translateConditionAssessmentFromCSV(value: string): string {
  if (!value) return '';
  return translateConditionAssessment(value, true);
}

// Функція для парсингу дати з формату DD.MM.YYYY або YYYY-MM-DD HH:MM:SS
// Час у Google Sheets записано за московським часом (UTC+3, фіксований)
// JavaScript автоматично конвертує в локальний час з урахуванням DST
function parseDateFromDDMMYYYY(value: string): Date | null {
  if (!value) return null;
  const trimmed = value.trim();

  // Спробуємо формат ISO (YYYY-MM-DD HH:MM:SS або YYYY-MM-DD)
  if (trimmed.includes('-')) {
    // Додаємо +03:00 (московський час) до рядка дати
    // JavaScript автоматично конвертує в локальний час користувача з урахуванням DST
    const dateStr = trimmed.replace(' ', 'T') + '+03:00';
    const date = new Date(dateStr);

    if (!isNaN(date.getTime())) {
      return date;
    }
  }

  // Спробуємо формат DD.MM.YYYY
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    const [day, month, year] = parts.map(Number);
    if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
      return new Date(year, month - 1, day);
    }
  }

  return null;
}

async function fetchCsvFromUrl<T>(url: string, mapping: Record<string, keyof T>, numericFields: (keyof T)[] = [], arrayFields: (keyof T)[] = []): Promise<T[]> {
  logger.info(`Fetching data from ${url.substring(0, 80)}...`);
  const response = await axios.get(url);
  const records = parse(response.data, { columns: true, skip_empty_lines: true, trim: true });
  logger.info(`Found ${records.length} records in CSV.`);
  return records.map((record: any) => {
    const obj: any = {};
    for (const [csvKey, objKey] of Object.entries(mapping)) {
      let value = record[csvKey];
      if (arrayFields.includes(objKey as keyof T)) {
        obj[objKey] = value ? value.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
      } else if (objKey === 'mileage') {
        const mileage = parseMileage(value || '');
        if (mileage !== undefined) obj[objKey] = mileage;
      } else if (objKey === 'conditionAssessment') {
        obj[objKey] = translateConditionAssessmentFromCSV(value || '');
      } else if (objKey === 'priceChangedAt' || objKey === 'createdAt') {
        obj[objKey] = parseDateFromDDMMYYYY(value || '');
      } else if (numericFields.includes(objKey as keyof T)) {
        obj[objKey] = parseFloat(value) || 0;
      } else {
        obj[objKey] = value ? value.trim() : '';
      }
    }
    return obj;
  });
}

async function syncCollection<T extends { [key: string]: any }>(
  client: MongoClient,
  collectionName: string,
  newData: T[],
  identifierKey: keyof T,
  preserveQuery?: Filter<T>
) {
  logger.info(`--- Starting sync for collection: ${collectionName} ---`);
  const collection = client.db('parts-catalog').collection<T>(collectionName);
  const currentData = await collection.find({}).toArray();
  logger.info(`Found ${currentData.length} items in DB collection.`);

  let preservedIds = new Set<string>();
  if (preserveQuery) {
    const preserved = await collection.find(preserveQuery).project({ _id: 1 }).toArray();
    preservedIds = new Set(preserved.map(d => String(d._id)));
  }

  const currentMap = new Map(currentData.map(item => [item[identifierKey as string], item]));
  const newMap = new Map(newData.map(item => [item[identifierKey as string], item]));

  const toInsert: T[] = [];
  const toUpdate: { _id: ObjectId; data: T }[] = [];
  const toDelete: ObjectId[] = [];

  for (const [id, newItem] of newMap.entries()) {
    if (!currentMap.has(id)) {
      toInsert.push(newItem);
    } else {
      const currentItem = currentMap.get(id)!;
      const { _id, ...currentDataWithoutId } = currentItem;
      if (JSON.stringify(currentDataWithoutId) !== JSON.stringify(newItem)) {
        toUpdate.push({ _id: currentItem._id as ObjectId, data: newItem });
      }
    }
  }

  for (const [id, currentItem] of currentMap.entries()) {
    if (!newMap.has(id) && !preservedIds.has(String(currentItem._id))) {
      toDelete.push(currentItem._id as ObjectId);
    }
  }

  if (toInsert.length > 0) {
    await collection.insertMany(toInsert as any[]);
    logger.info(`Inserted ${toInsert.length} new items.`);
  }
  if (toUpdate.length > 0) {
    const bulkOps: AnyBulkWriteOperation<T>[] = toUpdate.map(item => ({
      updateOne: {
        filter: { _id: item._id } as Filter<T>,
        update: { $set: item.data },
      },
    }));
    await collection.bulkWrite(bulkOps);
    logger.info(`Updated ${toUpdate.length} items.`);
  }
  if (toDelete.length > 0) {
    await collection.deleteMany({ _id: { $in: toDelete } } as Filter<T>);
    logger.info(`Deleted ${toDelete.length} items.`);
  }

  // Після вставки/оновлення видаляємо всі зайві записи
  const newIds = newData.map(item => item[identifierKey]);
  const deleteFilter: Filter<T> = { [identifierKey]: { $nin: newIds } } as Filter<T>;
  if (preserveQuery) {
    (deleteFilter as any).$nor = [preserveQuery];
  }
  await collection.deleteMany(deleteFilter);
  logger.info(`Видалено всі зайві записи з ${collectionName}.`);

  logger.info(`--- Sync finished for collection: ${collectionName}. ---`);
}

// Додаю функцію для підвантаження словника перекладів з бази
async function fetchTranslationsFromDb(client: MongoClient): Promise<Record<string, string>> {
  const translations = await client.db('parts-catalog').collection('translations').find({}).toArray();
  const dict: Record<string, string> = {};
  for (const t of translations) {
    if (t.ru && t.ua) dict[t.ru.trim().toLowerCase()] = t.ua.trim();
  }
  return dict;
}

async function updateTranslationsFromSheet(client: MongoClient, url: string) {
  if (!url) {
    logger.warn('SHEETS_URL_UARU не вказано, пропускаю оновлення перекладів.');
    return;
  }
  logger.info('Оновлення колекції translations з Google Sheets...');
  try {
    const response = await axios.get(url);
    const records: string[][] = parse(response.data, { columns: false, skip_empty_lines: true, trim: true });
    const translations = records
      .filter(row => row[0] && row[1])
      .map(row => ({ ru: row[0].trim(), ua: row[1].trim() }));
    logger.info(`Завантажено ${translations.length} перекладів з Google Sheets.`);
    const translationsCollection = client.db('parts-catalog').collection('translations');
    await translationsCollection.deleteMany({});
    if (translations.length > 0) {
      await translationsCollection.insertMany(translations);
      logger.info('Колекцію translations оновлено.');
    } else {
      logger.warn('Немає перекладів для збереження.');
    }
  } catch (error) {
    logger.error('Помилка під час оновлення перекладів:', error);
    throw error;
  }
}


// --- Конфігурація для ЗАПЧАСТИН ---

interface Part {
    itemNumber: string;
    images: string[];
    name: string;
    brand: string;
    model: string;
    body: string;
    equipment: string;
    engine: string;
    year: string;
    position: string;
    side: string;
    donorNumber: string;
    price: number;
    supply: string;
    color: string;
    manufacturer: string;
    manufacturerNumber: string;
    crossNumbers: string[];
    comment: string;
    note: string;
    condition: string;
    conditionAssessment: string;
    marking: string;
    section: string;
    textBlock: string;
    createdAt: string;
    priceChangedAt: Date | null;
    availabilityFree: number;
    availabilityReserved: number;
    availabilityExpected: number;
}

const partsMapping: Record<string, keyof Part> = {
  'Номер товара': 'itemNumber', 'Превью': 'images', 'Запчасть': 'name',
  'Марка': 'brand', 'Модель': 'model', 'Кузов': 'body', 'Комплектация': 'equipment',
  'Двигатель': 'engine', 'Год выпуска': 'year', 'Передний / Задний': 'position',
  'Левый / Правый': 'side', 'Номер донора': 'donorNumber', 'Цена': 'price',
  'Поставка': 'supply', 'Цвет': 'color', 'Производитель': 'manufacturer',
  'Номер производителя': 'manufacturerNumber', 'Кросс-номера': 'crossNumbers',
  'Комментарий': 'comment', 'Заметка': 'note', 'Состояние': 'condition', 'Оценка состояния': 'conditionAssessment', 'Маркировка': 'marking',
  'Создан': 'createdAt', 'Цена изменена в': 'priceChangedAt', 'Украина (свободно)': 'availabilityFree',
  'Украина (резерв)': 'availabilityReserved', 'Украина (ожидается)': 'availabilityExpected',
};
const partsNumericFields: (keyof Part)[] = ['price', 'availabilityFree', 'availabilityReserved', 'availabilityExpected'];
const partsArrayFields: (keyof Part)[] = ['images', 'crossNumbers'];

// --- Конфігурація для АВТОМОБІЛІВ ---

interface Car {
  donorNumber: string;
  images: string[];
  supply: string;
  brand: string;
  modelName: string;
  body: string;
  equipment: string;
  engine: string;
  year: string;
  color: string;
  status: string;
  description: string;
  steeringWheel: string;
  driveTrain: string;
  transmissionType: string;
  transmissionModel: string;
  vin: string | null;
  mileage: number;
  note: string;
  price?: number;
  createdAt?: string;
}

const carsMapping: Record<string, keyof Car> = {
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
const carsNumericFields: (keyof Car)[] = ['mileage', 'price'];
const carsArrayFields: (keyof Car)[] = ['images'];

// --- Основна функція ---

async function main() {
  const client = new MongoClient(MONGODB_URI!);
  let slotKey: string | null = null;
  try {
    await client.connect();
    logger.info('Connected to MongoDB.');

    // Завантажуємо довідник оцінок стану для перекладу conditionAssessment
    await ensureConditionAssessmentDictionary(client.db('parts-catalog'));

    if (SCHEDULED_SYNC) {
      const slot = getKyivSlot(new Date());
      if (!slot) {
        logger.info('Поза вікнами планової синхронізації — пропускаю.');
        return;
      }
      const existing = await client.db('parts-catalog').collection('scheduledSyncs').findOne({ key: slot.key });
      if (existing) {
        logger.info(`Слот ${slot.key} вже синхронізовано (${existing.ranAt}). Пропускаю.`);
        return;
      }
      slotKey = slot.key;
      logger.info(`Планова синхронізація для слота ${slot.key}.`);
    }

    // --- Оновлення перекладів з Google Sheets ---
    await updateTranslationsFromSheet(client, SHEETS_URL_UARU!);
    // --- Підвантаження перекладів з бази ---
    const dict = await fetchTranslationsFromDb(client);
    logger.info(`Loaded ${Object.keys(dict).length} translations from DB`);
        
    const partsData = await fetchCsvFromUrl<Part>(SHEETS_URL_PARTS!, partsMapping, partsNumericFields, partsArrayFields);
    // Формуємо сучасну структуру availability + додаємо nameUa
    const partsDataWithAvailability = partsData.filter(p => p.itemNumber).map(p => {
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
    (partsDataWithAvailability as any[]).forEach(p => {
      if ('availabilityFree' in p) delete p.availabilityFree;
      if ('availabilityReserved' in p) delete p.availabilityReserved;
      if ('availabilityExpected' in p) delete p.availabilityExpected;
    });

    // Захищаємо вручну встановлені conditionAssessment від перезапису з Google Sheets.
    // Якщо в каталозі вже є непорожнє значення, яке відрізняється від CSV — зберігаємо каталожне.
    const itemNumbers = partsDataWithAvailability.map(p => p.itemNumber);
    const existingAssessments = await client.db('parts-catalog').collection('parts')
      .find({ itemNumber: { $in: itemNumbers } })
      .project({ itemNumber: 1, conditionAssessment: 1 })
      .toArray();
    const assessmentMap = new Map<string, string>(
      existingAssessments.map((doc: any) => [doc.itemNumber, doc.conditionAssessment || ''])
    );

    for (const part of partsDataWithAvailability) {
      const current = assessmentMap.get(part.itemNumber) || '';
      const csvValue = part.conditionAssessment || '';
      if (current && current !== csvValue) {
        part.conditionAssessment = current;
      }
    }

    await syncCollection(client, 'parts', partsDataWithAvailability, 'itemNumber',
      { $or: [{ incomingId: { $exists: true, $nin: [null, ''] } }, { itemNumber: /^(IN-|PRT-)/ }] } as Filter<Part>);

    const carsData = await fetchCsvFromUrl<Car>(SHEETS_URL_CARS!, carsMapping, carsNumericFields, carsArrayFields);
    const carsDataProcessed = carsData.filter(c => c.donorNumber).map(car => {
        if (car.vin === '' || car.vin === null) {
            delete (car as any).vin;
        }
        return car;
    });
    await syncCollection(client, 'cars', carsDataProcessed, 'donorNumber');

    if (slotKey) {
      await client.db('parts-catalog').collection('scheduledSyncs').updateOne(
        { key: slotKey },
        { $set: { key: slotKey, ranAt: new Date() } },
        { upsert: true }
      );
      logger.info(`Слот ${slotKey} позначено як синхронізований.`);
    }

    logger.info('Sync completed successfully.');
    } catch (error) {
    logger.error('Sync failed:', error);
        process.exit(1);
  } finally {
    await client.close();
    logger.info('Disconnected from MongoDB.');
    }
}

main(); 
