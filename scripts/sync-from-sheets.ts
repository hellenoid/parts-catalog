import { MongoClient } from 'mongodb';
import axios from 'axios';
import { createHash } from 'crypto';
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

// Парсинг дати з Google Sheets (DD.MM.YYYY або YYYY-MM-DD[ HH:MM:SS]).
// Час у таблиці — московський (UTC+3, фіксований). Результат завжди в UTC,
// щоб один і той самий рядок з CSV давав однаковий Date на Vercel і локально
// (раніше `new Date(y, m, d)` залежав від TZ хоста → різний hash/ISO).
function parseDateFromDDMMYYYY(value: string): Date | null {
  if (!value) return null;
  const trimmed = value.trim();

  // ISO / Sheets datetime: YYYY-MM-DD або YYYY-MM-DD HH:MM:SS
  if (trimmed.includes('-')) {
    const dateStr = trimmed.replace(' ', 'T') + '+03:00';
    const date = new Date(dateStr);

    if (!isNaN(date.getTime())) {
      return date;
    }
  }

  // DD.MM.YYYY — лише календарна дата, без часу → UTC midnight
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    const [day, month, year] = parts.map(Number);
    if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
      return new Date(Date.UTC(year, month - 1, day));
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

const SYNC_BULK_CHUNK_SIZE = 5000;
const SYNC_INSERT_CHUNK_SIZE = 2000;

// Хеш вмісту запису для визначення змін без читання документів з БД.
// excludeFields — поля, що не впливають на хеш (напр. conditionAssessment).
function hashSyncItem(item: Record<string, any>, excludeFields?: string[]): string {
  let target = item;
  if (excludeFields?.length) {
    target = { ...item };
    for (const field of excludeFields) delete target[field];
  }
  return createHash('sha1').update(JSON.stringify(target)).digest('hex').slice(0, 16);
}

interface SyncOptions {
  hashExcludeFields?: string[];
  // Викликається для кожного чанку перед update — post-write логіка
  // (напр. захист conditionAssessment), що потребує читання БД.
  prepareUpdateChunk?: (items: { key: string; data: any; hash: string }[]) => Promise<void>;
  // Одноразовий режим: записати hashes для всіх нових даних, не чіпаючи parts.
  // Використовується для ініціалізації hashes-колекції (HASH_BACKFILL=1).
  backfillHashes?: boolean;
}

// Синхронізація без читання поточних документів: distinct по індексу для ключів
// + колекція hashes ({identifierKey, hash} з покритим індексом). Оновлюються
// лише записи зі зміненим hash — якщо дані не змінились, синхронізація швидка.
// Hashes оновлюються по чанках разом із записами — прогрес зберігається при обриві.
async function syncCollection<T extends { [key: string]: any }>(
  client: MongoClient,
  collectionName: string,
  newData: T[],
  identifierKey: keyof T,
  preservedKeys?: Set<string>,
  options: SyncOptions = {}
) {
  logger.info(`--- Starting sync for collection: ${collectionName} ---`);
  const db = client.db('parts-catalog');
  const collection = db.collection<T>(collectionName);
  const hashCollection = db.collection(`${collectionName}SyncHashes`);

  // Для parts проставляємо updatedAt вручну — native bulkWrite/insertMany
  // обходять Mongoose timestamps, а XML-версія даних залежить від цього поля.
  const stampUpdatedAt = collectionName === 'parts';

  await hashCollection.createIndex({ [identifierKey as string]: 1 }, { unique: true }).catch(() => {});
  await hashCollection.createIndex({ [identifierKey as string]: 1, hash: 1 }).catch(() => {});

  const existingKeys = new Set<string>(
    (await collection.distinct(identifierKey as string)).map((value: any) => String(value))
  );
  logger.info(`Found ${existingKeys.size} existing keys in DB collection.`);

  const hashDocs = await hashCollection
    .find({})
    .project({ [identifierKey as string]: 1, hash: 1, _id: 0 })
    .toArray();
  const hashMap = new Map<string, string>(
    hashDocs.map((d: any) => [String(d[identifierKey]), d.hash])
  );
  logger.info(`Hashes loaded: ${hashMap.size}`);

  const newMap = new Map<string, T>(
    newData.map(item => [String(item[identifierKey]), item])
  );

  const upsertHashes = async (items: { key: string; hash: string }[]) => {
    if (items.length === 0) return;
    await hashCollection.bulkWrite(items.map(item => ({
      updateOne: {
        filter: { [identifierKey]: item.key } as any,
        update: { $set: { hash: item.hash } },
        upsert: true,
      },
    })) as any[]);
  };

  // Backfill: записуємо hashes для нових даних без запису в parts.
  // Перед цим перевіряємо зразок реальних документів — якщо дані в БД
  // розійшлися з CSV, відповідні ключі виключаються з backfill і підуть
  // звичайним шляхом оновлення.
  if (options.backfillHashes) {
    const excludeFields = new Set(options.hashExcludeFields ?? []);
    const sampleKeys = [...newMap.keys()].filter(key => existingKeys.has(key)).slice(0, 500);
    const mismatched = new Set<string>();

    if (sampleKeys.length > 0) {
      const sampleDocs = await collection
        .find({ [identifierKey]: { $in: sampleKeys } } as any)
        .toArray();
      const docMap = new Map<string, any>(
        sampleDocs.map(doc => [String((doc as any)[identifierKey]), doc])
      );
      for (const key of sampleKeys) {
        const doc = docMap.get(key);
        const item = newMap.get(key);
        if (!doc || !item) {
          mismatched.add(key);
          continue;
        }
        for (const [field, value] of Object.entries(item)) {
          if (excludeFields.has(field)) continue;
          if (JSON.stringify((doc as any)[field]) !== JSON.stringify(value)) {
            mismatched.add(key);
            break;
          }
        }
      }
      logger.info(`Backfill: перевірено ${sampleKeys.length} зразків, розбіжностей: ${mismatched.size}`);
    }

    const allItems = [...newMap.entries()]
      .filter(([key]) => !mismatched.has(key))
      .map(([key, item]) => ({
        key,
        hash: hashSyncItem(item, options.hashExcludeFields),
      }));
    for (let i = 0; i < allItems.length; i += SYNC_BULK_CHUNK_SIZE) {
      const chunk = allItems.slice(i, i + SYNC_BULK_CHUNK_SIZE);
      await upsertHashes(chunk);
      logger.info(`Backfilled hashes: ${Math.min(i + SYNC_BULK_CHUNK_SIZE, allItems.length)}/${allItems.length}`);
    }
    for (const item of allItems) hashMap.set(item.key, item.hash);
    logger.info(`Backfill завершено: ${allItems.length} hashes записано, ${mismatched.size} ключів піде на звичайне оновлення.`);
  }

  const toInsert: { key: string; data: T; hash: string }[] = [];
  const toUpdate: { key: string; data: T; hash: string }[] = [];
  let unchangedCount = 0;
  for (const [key, item] of newMap.entries()) {
    const hash = hashSyncItem(item, options.hashExcludeFields);
    if (!existingKeys.has(key)) {
      toInsert.push({ key, data: item, hash });
    } else if (hashMap.get(key) !== hash) {
      toUpdate.push({ key, data: item, hash });
    } else {
      unchangedCount++;
    }
  }

  // Видаляємо лише ключі, якими sync керує (є hash-запис). Товари, створені
  // через сайт/адмінку, у Sheets відсутні й hash не мають — їх не чіпаємо.
  const staleKeys = [...existingKeys].filter(
    key => !newMap.has(key) && !preservedKeys?.has(key) && hashMap.has(key)
  );

  logger.info(`Unchanged: ${unchangedCount}, plan: insert ${toInsert.length}, update ${toUpdate.length}, delete ${staleKeys.length}.`);

  // Діагностика масового update: якщо оновлюється підозріло багато записів,
  // показуємо які поля реально різняться між CSV і БД — це виявляє
  // "нестабільні" поля, що ламають hash-детекцію змін.
  if (toUpdate.length > 1000) {
    try {
      const excludeSet = new Set(options.hashExcludeFields ?? []);
      const sample = toUpdate.slice(0, 30);
      const sampleKeys = sample.map(i => i.key);
      const docs = await collection
        .find({ [identifierKey]: { $in: sampleKeys } } as any)
        .toArray();
      const docMap = new Map<string, any>(
        docs.map(doc => [String((doc as any)[identifierKey]), doc])
      );
      const fieldHits = new Map<string, number>();
      const examples: string[] = [];
      for (const item of sample) {
        const doc = docMap.get(item.key);
        if (!doc) continue;
        const diffs: string[] = [];
        for (const [field, value] of Object.entries(item.data as any)) {
          if (excludeSet.has(field)) continue;
          const docValue = (doc as any)[field];
          if (JSON.stringify(docValue) !== JSON.stringify(value)) {
            diffs.push(field);
            fieldHits.set(field, (fieldHits.get(field) || 0) + 1);
          }
        }
        if (diffs.length && examples.length < 5) {
          examples.push(`${item.key}: ${diffs.join(', ')}`);
        }
      }
      const top = [...fieldHits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
      logger.warn(`[sync-diff] Update count підозріло великий (${toUpdate.length}). Поля, що різняться (з 30 зразків): ${top.map(([f, n]) => `${f}:${n}`).join(', ')}`);
      for (const ex of examples) logger.warn(`[sync-diff]   ${ex}`);
    } catch (diagError) {
      logger.warn('[sync-diff] Diagnostics failed:', diagError);
    }
  }

  const runInChunks = async <X>(items: X[], chunkSize: number, op: (chunk: X[]) => Promise<unknown>, label: string, hashItems?: (chunk: X[]) => { key: string; hash: string }[]) => {
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      await op(chunk);
      if (hashItems) await upsertHashes(hashItems(chunk));
      logger.info(`${label}: ${Math.min(i + chunkSize, items.length)}/${items.length}`);
    }
  };

  if (toInsert.length > 0) {
    await runInChunks(
      toInsert,
      SYNC_INSERT_CHUNK_SIZE,
      chunk => collection.insertMany(
        chunk.map(item => {
          if (!stampUpdatedAt) return item.data;
          // createdAt з Sheets — для сортування у фіді; updatedAt — лише наш stamp.
          const createdAt =
            item.data.createdAt instanceof Date && !isNaN(item.data.createdAt.getTime())
              ? item.data.createdAt
              : new Date();
          return { ...item.data, createdAt, updatedAt: new Date() } as any;
        })
      ),
      'Inserted',
      chunk => chunk.map(item => ({ key: item.key, hash: item.hash }))
    );
    logger.info(`Inserted ${toInsert.length} new items.`);
  }
  if (toUpdate.length > 0) {
    await runInChunks(
      toUpdate,
      SYNC_BULK_CHUNK_SIZE,
      async chunk => {
        await options.prepareUpdateChunk?.(chunk);
        await collection.bulkWrite(
          chunk.map(item => {
            if (!stampUpdatedAt) {
              return {
                updateOne: {
                  filter: { [identifierKey]: item.key } as any,
                  update: { $set: item.data } as any,
                },
              };
            }
            // Не перезаписуємо createdAt з Sheets при update: дата з таблиці
            // може «стрибати» через формат/TZ і інакше виглядала б як зміна
            // каталогу. Нові товари отримують createdAt лише на insert.
            const { createdAt: _sheetCreatedAt, ...dataWithoutCreatedAt } = item.data;
            return {
              updateOne: {
                filter: { [identifierKey]: item.key } as any,
                update: {
                  $set: { ...dataWithoutCreatedAt, updatedAt: new Date() } as any,
                },
              },
            };
          }) as any[]
        );
      },
      'Updated',
      chunk => chunk.map(item => ({ key: item.key, hash: item.hash }))
    );
    logger.info(`Updated ${toUpdate.length} items.`);
  }
  if (staleKeys.length > 0) {
    await runInChunks(
      staleKeys,
      SYNC_BULK_CHUNK_SIZE,
      async chunk => {
        await collection.deleteMany({ [identifierKey]: { $in: chunk } } as any);
        await hashCollection.deleteMany({ [identifierKey]: { $in: chunk } } as any);
      },
      'Deleted'
    );
    logger.info(`Deleted ${staleKeys.length} items.`);
  }

  logger.info(`--- Sync finished for collection: ${collectionName}. ---`);
}

// Повертає itemNumber документів, які не можна видаляти при синхронізації
// (товари надходжень: префікси IN-/PRT- або наявний incomingId).
// Тільки індексні запити — без повного скану колекції.
async function getPreservedPartKeys(client: MongoClient): Promise<Set<string>> {
  const parts = client.db('parts-catalog').collection('parts');
  const keys = new Set<string>();

  const allItemNumbers = await parts.distinct('itemNumber');
  for (const value of allItemNumbers) {
    if (/^(IN-|PRT-)/.test(String(value))) keys.add(String(value));
  }

  const incomingDocs = await parts
    .find({ incomingId: { $exists: true, $nin: [null, ''] } })
    .project({ itemNumber: 1 })
    .toArray();
  for (const doc of incomingDocs) {
    if (doc.itemNumber != null) keys.add(String(doc.itemNumber));
  }

  return keys;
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

    const preservedKeys = await getPreservedPartKeys(client);
    logger.info(`Preserved keys: ${preservedKeys.size}`);
    await syncCollection(client, 'parts', partsDataWithAvailability, 'itemNumber', preservedKeys, {
      // Не входять у хеш:
      // - conditionAssessment — захист від перезапису (prepareUpdateChunk)
      // - createdAt / priceChangedAt з Sheets — дати таблиці нестабільні
      //   (формат/TZ) і інакше давали б «зміну» → stamp updatedAt →
      //   повний/зайвий перерахунок XML на кожній синхронізації
      hashExcludeFields: ['conditionAssessment', 'createdAt', 'priceChangedAt'],
      prepareUpdateChunk: async (chunk) => {
        const keys = chunk.map(item => item.key);
        const docs = await client.db('parts-catalog').collection('parts')
          .find({ itemNumber: { $in: keys } })
          .project({ itemNumber: 1, conditionAssessment: 1 })
          .toArray();
        const map = new Map<string, string>(
          docs.map((doc: any) => [doc.itemNumber, doc.conditionAssessment || ''])
        );
        for (const item of chunk) {
          const current = map.get(item.key) || '';
          const csvValue = item.data.conditionAssessment || '';
          if (current && current !== csvValue) {
            item.data.conditionAssessment = current;
          }
        }
      },
      backfillHashes: process.env.HASH_BACKFILL === '1' || process.env.HASH_BACKFILL === 'true',
    });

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
