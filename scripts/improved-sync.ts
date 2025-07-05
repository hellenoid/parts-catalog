import { google } from 'googleapis';
import { MongoClient, ObjectId } from 'mongodb';
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';
import { createLogger, format, transports } from 'winston';

dotenv.config();

// Налаштування логера
const logger = createLogger({
  format: format.combine(
    format.timestamp(),
    format.json()
  ),
  transports: [
    new transports.File({ filename: 'sync-error.log', level: 'error' }),
    new transports.File({ filename: 'sync.log' }),
    new transports.Console({
      format: format.combine(
        format.colorize(),
        format.simple()
      )
    })
  ]
});

// Конфігурація
const MONGODB_URI = process.env.MONGODB_URI || '';
const BACKUP_DIR = path.join(process.cwd(), 'backups');
const BATCH_SIZE = 100; // Обробляємо по 100 записів за раз

console.log('Starting sync script...');
console.log('Current working directory:', process.cwd());
console.log('MONGODB_URI:', MONGODB_URI ? 'Set' : 'Not set');

try {
  // Ініціалізація Google Sheets API
  const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT;
  if (!serviceAccountJson) {
    throw new Error('The GOOGLE_SERVICE_ACCOUNT environment variable is not set.');
  }
  const credentials = JSON.parse(serviceAccountJson);

  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  console.log('Google Auth initialized successfully');

  // Функція для створення резервної копії
  async function createBackup(client: MongoClient) {
    const db = client.db('parts-catalog');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(BACKUP_DIR, `backup-${timestamp}.json`);

    // Створюємо директорію для резервних копій, якщо вона не існує
    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }

    const parts = await db.collection('parts').find({}).toArray();
    const brands = await db.collection('brands').find({}).toArray();

    const backupData = {
      timestamp: new Date().toISOString(),
      parts,
      brands
    };

    fs.writeFileSync(backupPath, JSON.stringify(backupData, null, 2));
    console.log(`Створено резервну копію: ${backupPath}`);
  }

  // Функція для вилучення ID таблиці з URL
  function getSpreadsheetIdFromUrl(url: string): string {
    if (!url) return '';
    const match = url.match(/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) {
      return match[1];
    }
    logger.warn(`Could not parse Spreadsheet ID from URL: ${url}`);
    return '';
  }

  // ЗАГАЛЬНА ФУНКЦІЯ для отримання даних з Google Таблиць
  async function getSheetData(sheets: any, spreadsheetId: string, range: string, fieldMapping: { [key: string]: string }, processRow: (row: string[], headers: string[]) => any) {
    logger.info(`Getting sheet data from spreadsheet ${spreadsheetId} range: ${range}`);
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: spreadsheetId,
      range: range,
    });

    const rows = response.data.values;
    if (!rows || rows.length < 2) { // Потрібні заголовки і хоча б один рядок даних
      throw new Error(`Не знайдено даних або заголовків у діапазоні ${range}`);
    }
    logger.info(`Found ${rows.length - 1} data rows in range ${range}`);

    const headers = rows[0];
    logger.info(`Headers from ${range}:`, { headers });

    // Перевіряємо відповідність заголовків мапінгу
    const mappedHeaders = Object.keys(fieldMapping);
    const missingHeaders = headers.filter((h: string) => !mappedHeaders.includes(h));
    if (missingHeaders.length > 0) {
      logger.warn(`Warning: Found headers in ${range} without mapping:`, { missingHeaders });
    }

    const processedData = rows.slice(1)
        .map((row: string[]) => processRow(row, headers))
        .filter((item: any) => item !== null);

    logger.info(`Sample of processed data from ${range} (first item):`, { sample: processedData[0] });
    return processedData;
  }

  // Функція для порівняння даних
  function compareData(oldData: any[], newData: any[], identifier: string): { toInsert: any[], toUpdate: any[], toDelete: any[] } {
    logger.info(`Comparing data using identifier: ${identifier}`);

    const toInsert: any[] = [];
    const toUpdate: any[] = [];
    const toDelete: any[] = [];

    // Створюємо мапи для швидкого пошуку
    const oldMap = new Map(oldData.map(item => [item[identifier], item]));
    const newMap = new Map(newData.map(item => [item[identifier], item]));

    // Знаходимо нові записи
    for (const [id, newItem] of newMap) {
      if (!oldMap.has(id)) {
        logger.info(`New item found:`, { id });
        toInsert.push(newItem);
      }
    }

    // Знаходимо оновлені записи та ті, що на видалення
    for (const [id, oldItem] of oldMap) {
      const newItem = newMap.get(id);
      if (newItem) {
        // Порівнюємо всі поля
        const isDifferent = Object.keys(newItem).some(key => {
          // Пропускаємо порівняння _id, якщо воно є
          if (key === '_id') return false;
          const oldValue = JSON.stringify(oldItem[key]);
          const newValue = JSON.stringify(newItem[key]);
          if (oldValue !== newValue) {
             logger.debug(`Difference found for item ${id} in field ${key}`, { oldValue, newValue });
          }
          return oldValue !== newValue;
        });

        if (isDifferent) {
          logger.info(`Item has changed:`, { id });
          // Зберігаємо існуючий _id, щоб оновити, а не створити новий документ
          toUpdate.push({ ...newItem, _id: oldItem._id });
        }
      } else {
        logger.info(`Item to be deleted:`, { id });
        toDelete.push(oldItem);
      }
    }

    logger.info('Comparison results:', {
      toInsert: toInsert.length,
      toUpdate: toUpdate.length,
      toDelete: toDelete.length
    });

    return { toInsert, toUpdate, toDelete };
  }

  // ЗАГАЛЬНА ФУНКЦІЯ для синхронізації
  async function syncCollection(client: MongoClient, collectionName: string, sheets: any, spreadsheetId: string, range: string, fieldMapping: { [key: string]: string }, processRow: (row: string[], headers: string[]) => any, identifier: string) {
      const db = client.db('parts-catalog');
      const collection = db.collection(collectionName);
      logger.info(`--- Starting sync for collection: ${collectionName} ---`);

      // 1. Отримуємо дані з таблиці
      const newData = await getSheetData(sheets, spreadsheetId, range, fieldMapping, processRow);
      logger.info(`Retrieved ${newData.length} items from Google Sheets for ${collectionName}.`);

      // 2. Отримуємо поточні дані з бази
      const currentData = await collection.find({}).toArray();
      logger.info(`Found ${currentData.length} items in DB collection ${collectionName}.`);

      // 3. Порівнюємо дані
      const { toInsert, toUpdate, toDelete } = compareData(currentData, newData, identifier);

      // 4. Виконуємо зміни
      if (toInsert.length > 0) {
        logger.info(`Inserting ${toInsert.length} new items into ${collectionName}.`);
        await collection.insertMany(toInsert);
      }

      if (toUpdate.length > 0) {
        logger.info(`Updating ${toUpdate.length} items in ${collectionName}.`);
        for (const item of toUpdate) {
          const { _id, ...updateData } = item;
          await collection.updateOne(
            { _id: new ObjectId(_id) },
            { $set: updateData }
          );
        }
      }

      // Видаляємо всі записи, яких немає у новому наборі
      const newIds = newData.map((item: any) => item[identifier]);
      await collection.deleteMany({ [identifier]: { $nin: newIds } });
      logger.info(`Видалено всі зайві записи з ${collectionName}.`);

      logger.info(`--- Sync finished for collection: ${collectionName} ---`);
  }

  // --- СПЕЦИФІЧНА ЛОГІКА ДЛЯ ЗАПЧАСТИН ---

  const partsFieldMapping: { [key: string]: string } = {
      'Номер товара': 'itemNumber', 'Превью': 'images', 'Запчасть': 'name',
      'Марка': 'brand', 'Модель': 'model', 'Кузов': 'body', 'Комплектация': 'equipment',
      'Двигатель': 'engine', 'Год выпуска': 'year', 'Передний / Задний': 'positionFrontRear',
      'Левый / Правый': 'positionLeftRight', 'Номер донора': 'donorNumber', 'Цена': 'price',
      'Поставка': 'supply', 'Цвет': 'color', 'Производитель': 'manufacturer',
      'Номер производителя': 'oem', 'Кросс-номера': 'crossNumbers',
      'Комментарий': 'comment', 'Заметка': 'note', 'Состояние': 'condition',
      'Маркировка': 'marking', 'Украина (свободно)': 'availabilityFree',
      'Украина (резерв)': 'availabilityReserved', 'Украина (ожидается)': 'availabilityExpected',
      'Создан': 'createdAt',
  };

  function processPartRow(row: string[], headers: string[]): any {
    const item: any = {};
    headers.forEach((header: string, i: number) => {
        const key = partsFieldMapping[header];
        if (key) {
            const value = row[i] || '';
            switch (key) {
                case 'images':
                case 'crossNumbers':
                    item[key] = value ? value.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
                    break;
                case 'price':
                case 'availabilityFree':
                case 'availabilityReserved':
                case 'availabilityExpected':
                    item[key] = parseFloat(value.replace(/[^\d.-]/g, '')) || 0;
                    break;
                default:
                    item[key] = value.trim();
            }
        }
    });
    // Валідація
    if (!item.itemNumber) return null;
    // Формуємо об'єкт availability
    item.availability = {
      free: item.availabilityFree || 0,
      reserved: item.availabilityReserved || 0,
      expected: item.availabilityExpected || 0
    };
    delete item.availabilityFree;
    delete item.availabilityReserved;
    delete item.availabilityExpected;
    return item;
      }

  // --- СПЕЦИФІЧНА ЛОГІКА ДЛЯ АВТОМОБІЛІВ ---

  function parseMileage(value: string, donorNumber?: string): number | undefined {
    console.log(`[parseMileage] donorNumber: ${donorNumber}, value: '${value}'`);
    if (!value || value.includes('Not Actual')) {
      console.log(`[parseMileage] -> undefined (empty or Not Actual)`);
      return undefined;
    }
    const match = value.match(/(\d+)/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      console.log(`[parseMileage] -> ${parsed}`);
      return parsed;
    }
    console.log(`[parseMileage] -> undefined (no match)`);
    return undefined;
  }

  const carsFieldMapping: { [key: string]: string } = {
      'Номер донора': 'donorNumber', 'Превью': 'images', 'Марка': 'brand', 'Модель': 'modelName',
      'Кузов': 'body', 'Комплектация': 'equipment', 'Двигатель': 'engine',
      'Год выпуска': 'year', 'Цвет': 'color', 'Статус': 'status', 'Описание': 'description',
      'Руль': 'steeringWheel', 'Привод': 'driveTrain', 'Тип КПП': 'transmissionType',
      'Модель КПП': 'transmissionModel', 'VIN': 'vin', 'Пробег': 'mileage', 'Заметка': 'note',
      'Поставка': 'storage'
  };

  function processCarRow(row: string[], headers: string[]): any {
      const item: any = {};
      headers.forEach((header: string, i: number) => {
          const key = carsFieldMapping[header];
          if (key) {
              const value = row[i] || '';
              switch (key) {
                  case 'images':
                      item[key] = value ? value.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
                      break;
                  case 'mileage': {
                      const mileage = parseMileage(value, item.donorNumber);
                      if (mileage !== undefined) {
                          item[key] = mileage;
                      }
                      break;
                  }
                  case 'price':
                      item[key] = parseFloat(value.replace(/[^\d.-]/g, '')) || 0;
                      break;
                  default:
                      item[key] = value.trim();
              }
          }
      });
      // Валідація
      if (!item.donorNumber && !item.vin) return null;
      if (item.vin === '' || item.vin === null) {
        delete item.vin;
      }
      return item;
  }

  // Основна функція
  async function main() {
    const client = new MongoClient(MONGODB_URI);
    try {
      await client.connect();
      logger.info('Connected to MongoDB');

      const sheets = google.sheets({ version: 'v4', auth });

      // Створення резервної копії перед синхронізацією
      await createBackup(client);

      const SHEETS_URL_PARTS = process.env.SHEETS_URL_PARTS;
      if (!SHEETS_URL_PARTS) {
        throw new Error('SHEETS_URL_PARTS environment variable is not set.');
      }
      const spreadsheetIdParts = getSpreadsheetIdFromUrl(SHEETS_URL_PARTS);
      if (!spreadsheetIdParts) {
        throw new Error(`Could not parse spreadsheet ID from SHEETS_URL_PARTS: ${SHEETS_URL_PARTS}`);
      }
      await syncCollection(client, 'parts', sheets, spreadsheetIdParts, 'Catalog!A2:Z', partsFieldMapping, processPartRow, 'itemNumber');

      const SHEETS_URL_CARS = process.env.SHEETS_URL_CARS;
      if (!SHEETS_URL_CARS) {
        throw new Error('SHEETS_URL_CARS environment variable is not set.');
      }
      const spreadsheetIdCars = getSpreadsheetIdFromUrl(SHEETS_URL_CARS);
      if (!spreadsheetIdCars) {
        throw new Error(`Could not parse spreadsheet ID from SHEETS_URL_CARS: ${SHEETS_URL_CARS}`);
      }
      await syncCollection(client, 'cars', sheets, spreadsheetIdCars, 'Cars!A2:Z', carsFieldMapping, processCarRow, 'donorNumber');

    } catch (error) {
      logger.error('An error occurred during the main sync process:', error);
      process.exit(1); // Вихід з помилкою
    } finally {
      await client.close();
      logger.info('Disconnected from MongoDB');
    }
  }

  main();

} catch (error: any) {
  logger.error('A critical error occurred during initialization:', {
    message: error.message,
    stack: error.stack,
  });
  process.exit(1);
} 
