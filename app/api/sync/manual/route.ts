import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { verifyToken } from '../../lib/auth';
import {
  ensureConditionAssessmentDictionary,
  translateConditionAssessment,
} from '../../lib/condition-assessments';
import axios from 'axios';
import { parse } from 'csv-parse/sync';

// Функція для перекладу conditionAssessment з RU на UA при імпорті.
// Використовує довідник conditionAssessments (завантажується через ensureConditionAssessmentDictionary).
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

// Функція для отримання даних з CSV URL (покращена з sync-from-sheets.ts)
async function fetchCsvFromUrl(url: string, mapping: Record<string, string>, numericFields: string[] = [], arrayFields: string[] = []) {
  console.log('[SYNC] Завантаження даних з:', url.substring(0, 80) + '...');
  const fetchStart = Date.now();
  const response = await axios.get(url, { timeout: 60000 }); // Збільшено до 60 секунд
  console.log('[SYNC] CSV завантажено за', (Date.now() - fetchStart) / 1000, 'сек');

  const parseStart = Date.now();
  const records = parse(response.data, { columns: true, skip_empty_lines: true, trim: true }) as Record<string, any>[];
  console.log('[SYNC] CSV розпарсено за', (Date.now() - parseStart) / 1000, 'сек, записів:', records.length);

  // Автоматичне визначення мапінгу (російський або англійський)
  let usedMapping = mapping;
  if (records.length > 0) {
    const firstRecord = records[0] as Record<string, any>;
    const columns = Object.keys(firstRecord);

    // Перевіряємо, чи є колонка "Номер товара" (російський формат)
    if (columns.includes('Номер товара')) {
      console.log('[SYNC] Виявлено російський формат колонок');
      usedMapping = partsMappingRU;
    } else if (columns.includes('itemNumber')) {
      console.log('[SYNC] Виявлено англійський формат колонок');
      usedMapping = partsMappingEN;
    } else {
      console.log('[SYNC] Не вдалося визначити формат колонок, використовуємо переданий мапінг');
    }
  }

  const mapStart = Date.now();
  const mappedRecords = records.map((record) => {
    const obj: Record<string, any> = {};
    for (const [csvKey, objKey] of Object.entries(usedMapping)) {
      let value = record[csvKey];
      if (arrayFields.includes(objKey)) {
        obj[objKey] = value ? value.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
      } else if (objKey === 'conditionAssessment') {
        obj[objKey] = translateConditionAssessmentFromCSV(value || '');
      } else if (objKey === 'priceChangedAt' || objKey === 'createdAt') {
        obj[objKey] = parseDateFromDDMMYYYY(value || '');
      } else if (numericFields.includes(objKey)) {
        obj[objKey] = parseFloat(value) || 0;
      } else {
        obj[objKey] = value ? value.trim() : '';
      }
    }
    return obj;
  });
  console.log('[SYNC] Мапінг завершено за', (Date.now() - mapStart) / 1000, 'сек');

  return mappedRecords;
}

// Мапінг для запчастин (російські назви колонок)
const partsMappingRU: Record<string, string> = {
  'Номер товара': 'itemNumber', 'Превью': 'images', 'Запчасть': 'name',
  'Марка': 'brand', 'Модель': 'model', 'Кузов': 'body', 'Комплектация': 'equipment',
  'Двигатель': 'engine', 'Год выпуска': 'year', 'Передний / Задний': 'position',
  'Левый / Правый': 'side', 'Номер донора': 'donorNumber', 'Цена': 'price',
  'Поставка': 'supply', 'Цвет': 'color', 'Производитель': 'manufacturer',
  'Номер производителя': 'manufacturerNumber', 'Кросс-номера': 'crossNumbers',
  'Комментарий': 'comment', 'Заметка': 'note', 'Состояние': 'condition', 'Оценка состояния': 'conditionAssessment', 'Маркировка': 'marking',
  'Создан': 'createdAt', 'Цена изменена в': 'priceChangedAt', 'Украина (свободно)': 'availabilityFree',
};

// Мапінг для запчастин (англійські назви колонок - для експорту з MongoDB)
const partsMappingEN: Record<string, string> = {
  'itemNumber': 'itemNumber',
  'images': 'images',
  'name': 'name',
  'brand': 'brand',
  'model': 'model',
  'body': 'body',
  'equipment': 'equipment',
  'engine': 'engine',
  'year': 'year',
  'position': 'position',
  'side': 'side',
  'donorNumber': 'donorNumber',
  'price': 'price',
  'supply': 'supply',
  'color': 'color',
  'manufacturer': 'manufacturer',
  'manufacturerNumber': 'manufacturerNumber',
  'crossNumbers': 'crossNumbers',
  'comment': 'comment',
  'note': 'note',
  'condition': 'condition',
  'conditionAssessment': 'conditionAssessment',
  'marking': 'marking',
  'createdAt': 'createdAt',
  'priceChangedAt': 'priceChangedAt',
  'availabilityFree': 'availabilityFree',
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

// Прапор реальної синхронізації в цьому процесі. На відміну від syncInProgress
// у БД, він не дозволяє запустити паралельну синхронізацію, поки попередня
// ще виконується (наприклад, довго чекає на MongoDB).
let syncInFlight = false;

interface SyncCallbacks {
  onLoadProgress?: (loaded: number, total: number) => void;
  onCompareProgress?: (processed: number, total: number) => void;
  onWriteProgress?: (phase: 'insert' | 'update' | 'delete' | 'cleanup', done: number, total: number) => void;
  shouldAbort?: () => boolean;
}

const SYNC_WRITE_CHUNK_SIZE = 1000;
const SYNC_LOAD_PROGRESS_STEP = 5000;

// Порівнює тільки поля, які реально записуються через $set.
// Повний JSON.stringify документа завжди давав "різницю" через службові поля
// (updatedAt, __v, normalizedCrossNumbers тощо), через що оновлювались усі записи.
function hasChanges(currentItem: Record<string, any>, newItem: Record<string, any>): boolean {
  for (const key of Object.keys(newItem)) {
    const currentValue = currentItem[key] ?? null;
    const newValue = newItem[key] ?? null;
    if (currentValue === newValue) continue;
    if (JSON.stringify(currentValue) !== JSON.stringify(newValue)) return true;
  }
  return false;
}

// Функція для синхронізації колекції з callback для прогресу (оптимізована як sync-from-sheets.ts)
async function syncCollection(db: any, collectionName: string, newData: any[], identifierKey: string, callbacks: SyncCallbacks = {}, preserveQuery?: any) {
  const { onLoadProgress, onCompareProgress, onWriteProgress, shouldAbort } = callbacks;
  const startTime = Date.now();
  const throwIfAborted = () => {
    if (shouldAbort?.()) throw new Error('Клієнт відключився');
  };
  console.log('[SYNC] syncCollection почалася, колекція:', collectionName, 'записів:', newData.length);

  const collection = db.collection(collectionName);

  // Етап 1: завантаження поточних даних з бази (з прогресом)
  console.log('[SYNC] Завантаження даних з бази...');
  const loadStart = Date.now();
  const approxTotal = await collection.estimatedDocumentCount().catch(() => 0);
  const currentData: any[] = [];
  const cursor = collection.find({});
  let loaded = 0;
  for await (const doc of cursor) {
    throwIfAborted();
    currentData.push(doc);
    loaded++;
    if (loaded % SYNC_LOAD_PROGRESS_STEP === 0) {
      onLoadProgress?.(loaded, approxTotal);
      console.log('[SYNC] Завантажено з бази:', loaded, 'записів');
    }
  }
  onLoadProgress?.(loaded, approxTotal);
  console.log('[SYNC] Завантажено з бази:', currentData.length, 'записів за', (Date.now() - loadStart) / 1000, 'сек');

  // Лікуємо дублікати в newData по identifierKey
  console.log('[SYNC] Лікування дублікатів у нових даних...');
  const uniqueNewData = Array.from(
    new Map(newData.map((item: any) => [item[identifierKey], item])).values()
  );
  console.log('[SYNC] Лікування дублікатів:', newData.length, '->', uniqueNewData.length);

  console.log('[SYNC] Порівняння даних...');
  const compareStart = Date.now();
  const currentMap = new Map<string, any>(
    currentData.map((item: any) => [item[identifierKey], item])
  );
  const newMap = new Map<string, any>(
    uniqueNewData.map((item: any) => [item[identifierKey], item])
  );

  let preservedIds = new Set<string>();
  if (preserveQuery) {
    const preserved = await collection.find(preserveQuery).project({ _id: 1 }).toArray();
    preservedIds = new Set(preserved.map((d: any) => String(d._id)));
  }

  const toInsert: any[] = [];
  const toUpdate: { _id: any; data: any }[] = [];
  const toDelete: any[] = [];

  let processed = 0;
  const total = uniqueNewData.length;

  for (const [id, newItem] of newMap.entries()) {
    throwIfAborted();
    if (!currentMap.has(id)) {
      toInsert.push(newItem);
    } else {
      const currentItem = currentMap.get(id) as any;
      const { _id, ...currentDataWithoutId } = currentItem;
      if (hasChanges(currentDataWithoutId, newItem)) {
        toUpdate.push({ _id: currentItem._id, data: newItem });
      }
    }
    processed++;
    if (processed % 1000 === 0) {
      onCompareProgress?.(processed, total);
      console.log('[SYNC] Порівняно', processed, 'з', total, 'записів');
    }
  }

  for (const [id, currentItem] of currentMap.entries()) {
    throwIfAborted();
    if (!newMap.has(id)) {
      if (!preservedIds.has(String((currentItem as any)._id))) {
        toDelete.push((currentItem as any)._id);
      }
    }
  }

  console.log('[SYNC] Порівняння завершено за', (Date.now() - compareStart) / 1000, 'сек');
  console.log('[SYNC] План: вставити', toInsert.length, 'оновити', toUpdate.length, 'видалити', toDelete.length);

  // Виконуємо операції чанками, щоб прогрес оновлювався і можна було скасувати
  const runInChunks = async <T>(items: T[], op: (chunk: T[]) => Promise<void>, phase: 'insert' | 'update' | 'delete', phaseTotal: number) => {
    for (let i = 0; i < items.length; i += SYNC_WRITE_CHUNK_SIZE) {
      throwIfAborted();
      await op(items.slice(i, i + SYNC_WRITE_CHUNK_SIZE));
      onWriteProgress?.(phase, Math.min(i + SYNC_WRITE_CHUNK_SIZE, items.length), phaseTotal);
    }
  };

  if (toInsert.length > 0) {
    const insertStart = Date.now();
    console.log('[SYNC] Вставка', toInsert.length, 'записів через insertMany');
    await runInChunks(toInsert, (chunk) => collection.insertMany(chunk), 'insert', toInsert.length);
    console.log('[SYNC] Вставка завершена за', (Date.now() - insertStart) / 1000, 'сек');
  }

  if (toUpdate.length > 0) {
    const updateStart = Date.now();
    console.log('[SYNC] Оновлення', toUpdate.length, 'записів через bulkWrite');
    await runInChunks(
      toUpdate,
      async (chunk) => {
        const bulkOps = chunk.map(item => ({
          updateOne: {
            filter: { _id: item._id },
            update: { $set: item.data }
          }
        }));
        await collection.bulkWrite(bulkOps);
      },
      'update',
      toUpdate.length
    );
    console.log('[SYNC] Оновлення завершено за', (Date.now() - updateStart) / 1000, 'сек');
  }

  if (toDelete.length > 0) {
    const deleteStart = Date.now();
    await runInChunks(toDelete, (chunk) => collection.deleteMany({ _id: { $in: chunk } }), 'delete', toDelete.length);
    console.log('[SYNC] Видалено', toDelete.length, 'записів за', (Date.now() - deleteStart) / 1000, 'сек');
  }

  // Видаляємо дублікатів identifierKey, які currentMap затінює (замість важкого
  // deleteMany з $nin на тисячі значень — повний скан колекції).
  // Завдяки унікальному індексу на itemNumber це майже завжди no-op.
  if (currentData.length > currentMap.size) {
    throwIfAborted();
    const cleanupStart = Date.now();
    const duplicateIds = currentData
      .filter((item: any) => String(item._id) !== String(currentMap.get(item[identifierKey])?._id))
      .map((item: any) => item._id)
      .filter((id: any) => !preservedIds.has(String(id)));
    if (duplicateIds.length > 0) {
      await collection.deleteMany({ _id: { $in: duplicateIds } });
      console.log('[SYNC] Видалено', duplicateIds.length, 'дублікатів за', (Date.now() - cleanupStart) / 1000, 'сек');
    }
    onWriteProgress?.('cleanup', duplicateIds.length, duplicateIds.length);
  }

  onCompareProgress?.(total, total);

  console.log('[SYNC] syncCollection завершено за', (Date.now() - startTime) / 1000, 'сек');
}

export async function POST(request: NextRequest) {
  // Реальний lock у процесі: не дозволяємо паралельні синхронізації,
  // навіть якщо попередня "зависла" в очікуванні на MongoDB.
  if (syncInFlight) {
    console.error('[SYNC] Синхронізація вже виконується в цьому процесі');
    return NextResponse.json({
      error: 'Синхронізація вже виконується',
      details: 'На сервері вже виконується синхронізація. Дочекайтеся її завершення або перезапустіть сервер, якщо вона зависла.',
      canForce: false
    }, { status: 409 });
  }
  syncInFlight = true;
  let handoffToStream = false;

  try {
    console.log('[SYNC] Початок синхронізації');
    const token = request.cookies.get('token')?.value;
    if (!token) {
      console.error('[SYNC] Токен відсутній');
      return NextResponse.json({ error: 'Не авторизовано' }, { status: 401 });
    }
    const decoded = await verifyToken(token);
    if (!decoded) {
      console.error('[SYNC] Невалідний токен');
      return NextResponse.json({ error: 'Не авторизовано' }, { status: 401 });
    }
    
    // Перевіряємо параметр force для примусового запуску
    const url = new URL(request.url);
    const force = url.searchParams.get('force') === 'true';
    
    const db = await connectToDatabase();
    if (!db) {
      console.error('[SYNC] Помилка підключення до бази даних');
      return NextResponse.json({ error: 'Помилка підключення до бази даних' }, { status: 500 });
    }
    const settings = await db.collection('syncsettings').findOne({});
    const sheetUrl = settings?.sheetUrl;
    console.log('[SYNC] URL:', sheetUrl ? sheetUrl.substring(0, 50) + '...' : 'відсутній');
    
    if (!sheetUrl) {
      return NextResponse.json({
        error: 'URL для синхронізації не налаштовано',
        details: 'Будь ласка, налаштуйте URL в налаштуваннях синхронізації'
      }, { status: 400 });
    }

    // Атомарний lock на syncsettings: працює і між різними serverless-інстансами.
    // Фільтр пропускає лише якщо синхронізації немає або її старт старіший за таймаут.
    if (!force) {
      const syncTimeout = 10 * 60 * 1000; // 10 хвилин
      const staleBefore = new Date(Date.now() - syncTimeout);

      const lockFilter: any = {
        _id: (settings as any)._id,
        $or: [
          { syncInProgress: { $ne: true } },
          { syncStartedAt: null },
          { syncStartedAt: { $lt: staleBefore } },
        ],
      };

      const locked = await db.collection('syncsettings').findOneAndUpdate(
        lockFilter,
        { $set: { syncInProgress: true, syncStartedAt: new Date() } },
        { returnDocument: 'after' }
      );

      if (!locked) {
        const syncDuration = settings?.syncStartedAt
          ? Math.floor((Date.now() - new Date(settings.syncStartedAt).getTime()) / 1000)
          : 0;
        console.error('[SYNC] Синхронізація вже активна, почата', syncDuration, 'секунд тому');
        return NextResponse.json({
          error: 'Синхронізація вже активна',
          details: `Синхронізація почата ${syncDuration} секунд тому. Використовуйте параметр force=true для примусового запуску.`,
          canForce: true,
          syncDuration
        }, { status: 409 });
      }
      console.log('[SYNC] Lock на синхронізацію отримано');
    } else {
      console.log('[SYNC] Примусовий запуск, ігноруємо перевірку активної синхронізації');
      await db.collection('syncsettings').updateOne(
        { _id: (settings as any)._id },
        { $set: { syncInProgress: true, syncStartedAt: new Date() } }
      );
    }

    // Створюємо стрімінг відповідь
    const encoder = new TextEncoder();
    let aborted = false;
    
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (data: any) => {
          if (!aborted) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
          }
        };

        try {
          sendEvent({ type: 'started', message: 'Початок синхронізації' });

          console.log('[SYNC] Завантаження CSV...');
          sendEvent({ type: 'loading', message: 'Завантаження CSV...' });

          // Завантажуємо довідник оцінок стану для перекладу conditionAssessment
          await ensureConditionAssessmentDictionary(db);

          // Використовуємо покращену функцію fetchCsvFromUrl (автоматично визначить формат колонок)
          const partsData = await fetchCsvFromUrl(sheetUrl, {}, partsNumericFields, partsArrayFields);

          if (aborted) {
            console.log('[SYNC] Клієнт відключився під час завантаження');
            sendEvent({ type: 'cancelled', message: 'Синхронізацію скасовано' });
            controller.close();
            return;
          }

          console.log('[SYNC] Завантажено записів:', partsData.length);
          sendEvent({ type: 'loaded', message: `Завантажено ${partsData.length} записів`, total: partsData.length });

          // Валідація обов'язкових колонок (тільки діагностика, не блокує синхронізацію)
          if (partsData.length > 0) {
            const firstRecord = partsData[0] as Record<string, any>;
            const availableColumns = Object.keys(firstRecord);
            console.log('[SYNC] Доступні колонки в CSV:', availableColumns.join(', '));

            // Перевіряємо наявність ключової колонки (російський або англійський формат)
            const hasItemNumberRU = firstRecord['Номер товара'];
            const hasItemNumberEN = firstRecord['itemNumber'];

            if (!hasItemNumberRU && !hasItemNumberEN) {
              console.error('[SYNC] Критична помилка: відсутня колонка "Номер товара" або "itemNumber"');
              sendEvent({
                type: 'error',
                error: 'Некоректна структура CSV',
                details: `Відсутня обов'язкова колонка "Номер товара" або "itemNumber". Доступні колонки: ${availableColumns.join(', ')}`
              });
              controller.close();
              return;
            }

            // Попередження про відсутні критичних колонок (для обох форматів)
            // Ціна не є критичною - може бути відсутня
            const criticalColumnsRU = ['Запчасть', 'Марка', 'Модель'];
            const criticalColumnsEN = ['name', 'brand', 'model'];

            let missingCritical: string[] = [];
            if (hasItemNumberRU) {
              missingCritical = criticalColumnsRU.filter(col => !firstRecord[col]);
            } else {
              missingCritical = criticalColumnsEN.filter(col => !firstRecord[col]);
            }

            if (missingCritical.length > 0) {
              console.warn('[SYNC] Відсутні критичні колонки:', missingCritical);
              sendEvent({
                type: 'warning',
                message: `Відсутні критичні колонки: ${missingCritical.join(', ')}`,
                details: 'Синхронізація продовжиться, але дані можуть бути неповними та некоректними'
              });
            }
          }

          // Отримуємо переклади з бази
          const translationStart = Date.now();
          const dict = await fetchTranslationsFromDb(db);
          console.log('[SYNC] Перекладів:', Object.keys(dict).length, 'завантажено за', (Date.now() - translationStart) / 1000, 'сек');
          sendEvent({ type: 'processing', message: 'Обробка даних...' });

          // Формуємо структуру availability та додаємо nameUa
          const processingStart = Date.now();
          const partsDataWithAvailability = partsData.filter((p: Record<string, any>) => p.itemNumber).map((p: Record<string, any>) => {
            return {
              ...p,
              nameUa: p.name ? dict[p.name.trim().toLowerCase()] || '' : '',
              availability: {
                free: p.availabilityFree || 0,
                reserved: p.availabilityReserved || 0,
                expected: p.availabilityExpected || 0
              }
            };
          });
          console.log('[SYNC] Обробка даних завершена за', (Date.now() - processingStart) / 1000, 'сек');

          // Видаляємо тимчасові поля
          partsDataWithAvailability.forEach((p: any) => {
            if ('availabilityFree' in p) delete p.availabilityFree;
            if ('availabilityReserved' in p) delete p.availabilityReserved;
            if ('availabilityExpected' in p) delete p.availabilityExpected;
          });

          // Захищаємо вручну встановлені conditionAssessment від перезапису з Google Sheets.
          // Якщо в каталозі вже є непорожнє значення, яке відрізняється від CSV — зберігаємо каталожне.
          const itemNumbers = partsDataWithAvailability.map((p: any) => p.itemNumber);
          const existingAssessments = await db.collection('parts')
            .find({ itemNumber: { $in: itemNumbers } })
            .project({ itemNumber: 1, conditionAssessment: 1 })
            .toArray();
          const assessmentMap = new Map<string, string>(
            existingAssessments.map((doc: any) => [doc.itemNumber, doc.conditionAssessment || ''])
          );

          for (const part of partsDataWithAvailability as any[]) {
            const current = assessmentMap.get(part.itemNumber) || '';
            const csvValue = part.conditionAssessment || '';
            if (current && current !== csvValue) {
              part.conditionAssessment = current;
            }
          }

          console.log('[SYNC] Синхронізація', partsDataWithAvailability.length, 'запчастин...');
          sendEvent({ type: 'syncing', message: 'Синхронізація...', total: partsDataWithAvailability.length, processed: 0 });

          let lastProgressUpdate = 0;
          const writePhaseLabels: Record<string, string> = {
            insert: 'Вставка нових записів',
            update: 'Оновлення записів',
            delete: 'Видалення записів',
            cleanup: 'Очищення записів',
          };
          await syncCollection(db, 'parts', partsDataWithAvailability, 'itemNumber', {
            shouldAbort: () => aborted,
            onLoadProgress: (loaded, loadTotal) => {
              sendEvent({
                type: 'syncing',
                message: `Завантаження даних з бази: ${loaded}${loadTotal > 0 ? ` / ${loadTotal}` : ''}`,
                total: 0,
                processed: 0,
              });
            },
            onCompareProgress: (processed, total) => {
              if (aborted) {
                console.log('[SYNC] Клієнт відключився під час синхронізації');
                throw new Error('Клієнт відключився');
              }
              console.log('[SYNC] Прогрес callback:', processed, '/', total);
              // Відправляємо подію тільки якщо значення змінилося
              if (processed !== lastProgressUpdate) {
                lastProgressUpdate = processed;
                sendEvent({ type: 'syncing', message: 'Порівняння даних...', total: total, processed: processed });
              }
            },
            onWriteProgress: (phase, done, total) => {
              if (aborted) return;
              sendEvent({
                type: 'syncing',
                message: `${writePhaseLabels[phase] ?? phase}: ${done} / ${total}`,
                total: total,
                processed: done,
              });
            },
          }, { $or: [{ incomingId: { $exists: true, $nin: [null, ''] } }, { itemNumber: /^(IN-|PRT-)/ }] });

          if (aborted) {
            console.log('[SYNC] Клієнт відключився');
            sendEvent({ type: 'cancelled', message: 'Синхронізацію скасовано' });
            controller.close();
            return;
          }

          sendEvent({ type: 'syncing', message: 'Синхронізація...', total: partsDataWithAvailability.length, processed: partsDataWithAvailability.length });
          console.log('[SYNC] Синхронізація завершена');

          // Оновлюємо налаштування синхронізації
          const existingSettings = await db.collection('syncsettings').findOne({});
          const now = new Date();
          if (existingSettings) {
            await db.collection('syncsettings').updateOne(
              { _id: (existingSettings as any)._id },
              { $set: { lastSyncAt: now, updatedAt: now, syncInProgress: false, syncStartedAt: null } }
            );
          } else {
            await db.collection('syncsettings').insertOne({
              autoSyncEnabled: false,
              syncInterval: 180,
              lastSyncAt: now,
              createdAt: now,
              updatedAt: now,
              syncInProgress: false,
              syncStartedAt: null
            });
          }

          sendEvent({
            type: 'completed',
            message: 'Синхронізацію успішно завершено',
            timestamp: new Date().toISOString(),
            updatedParts: partsDataWithAvailability.length
          });
          controller.close();
        } catch (error: any) {
          console.error('[SYNC] Помилка:', error.message);

          // Скидаємо прапор синхронізації при помилці
          try {
            await db.collection('syncsettings').updateOne(
              {},
              { $set: { syncInProgress: false, syncStartedAt: null } }
            );
          } catch (e) {
            console.error('[SYNC] Помилка скидання прапора:', e);
          }

          if (!aborted) {
            sendEvent({ type: 'error', error: 'Помилка під час синхронізації', details: error.message });
          }
          controller.close();
        } finally {
          // Звільняємо lock лише коли стрім дійсно завершився.
          // Якщо cancel() спрацював, але Mongo-запит ще висить — lock
          // лишається, бо синхронізація фактично ще виконується.
          syncInFlight = false;
        }
      },
      cancel() {
        aborted = true;
        console.log('[SYNC] Stream cancelled');
        
        // Скидаємо прапор при скасуванні
        db.collection('syncsettings').updateOne(
          {},
          { $set: { syncInProgress: false, syncStartedAt: null } }
        ).catch(e => console.error('[SYNC] Помилка скидання прапора:', e));
      }
    });

    handoffToStream = true;
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error: any) {
    console.error('[SYNC] Критична помилка:', error);
    return NextResponse.json({
      error: 'Помилка під час синхронізації',
      details: error.message
    }, { status: 500 });
  } finally {
    // Якщо до створення стріму сталася помилка/ранній return — знімаємо lock.
    // Після handoffToStream lock керується finalize-логікою стріму.
    if (!handoffToStream) {
      syncInFlight = false;
    }
  }
}