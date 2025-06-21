import { google } from 'googleapis';
import { MongoClient, ObjectId } from 'mongodb';
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';
import { createLogger, format, transports } from 'winston';
import { getServiceAccountCredentials } from '../app/api/lib/config';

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
const SPREADSHEET_ID = process.env.GOOGLE_SHEET_ID || '';
const RANGE = 'Catalog!A2:AE';
const BACKUP_DIR = path.join(process.cwd(), 'backups');
const BATCH_SIZE = 100; // Обробляємо по 100 записів за раз

console.log('Starting sync script...');
console.log('Current working directory:', process.cwd());
console.log('SPREADSHEET_ID:', SPREADSHEET_ID);
console.log('MONGODB_URI:', MONGODB_URI ? 'Set' : 'Not set');
console.log('Service account path:', process.env.GOOGLE_APPLICATION_CREDENTIALS || 'Not set');

try {
  // Ініціалізація Google Sheets API
  const credentials = getServiceAccountCredentials();
  const auth = new google.auth.GoogleAuth({
    credentials,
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

  // ЗАГАЛЬНА ФУНКЦІЯ для отримання даних з Google Таблиць
  async function getSheetData(sheets: any, range: string, fieldMapping: { [key: string]: string }, processRow: (row: string[], headers: string[]) => any) {
    logger.info(`Getting sheet data from range: ${range}`);
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: range,
    });

    const rows = response.data.values;
    if (!rows || rows.length < 2) { // Потрібні заголовки і хоча б один рядок даних
      throw new Error(`Не знайдено даних або заголовків у діапазоні ${range}`);
    }
    logger.info(`Found ${rows.length - 1} data rows in range ${range}`);

    const headers = rows[0].map((h: string) => h.trim());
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

    logger.info(`Sample of processed data from ${range} (first item):`, { sample: processedData.length > 0 ? processedData[0] : 'No data processed' });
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
  async function syncCollection(client: MongoClient, collectionName: string, sheets: any, range: string, fieldMapping: { [key: string]: string }, processRow: (row: string[], headers: string[]) => any, identifier: string) {
      const db = client.db('parts-catalog');
      const collection = db.collection(collectionName);
      logger.info(`--- Starting sync for collection: ${collectionName} ---`);

      // 1. Отримуємо дані з таблиці
      const newData = await getSheetData(sheets, range, fieldMapping, processRow);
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

      if (toDelete.length > 0) {
        const idsToDelete = toDelete.map(item => item[identifier]);
        logger.info(`Deleting ${toDelete.length} items from ${collectionName}:`, { ids: idsToDelete });
        await collection.deleteMany({ [identifier]: { $in: idsToDelete } });
      }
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
    return item;
  }

  // --- СПЕЦИФІЧНА ЛОГІКА ДЛЯ АВТОМОБІЛІВ ---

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
                  case 'price':
                  case 'mileage':
                      item[key] = parseFloat(value.replace(/[^\d.-]/g, '')) || 0;
                      break;
                  default:
                      item[key] = value.trim();
              }
          }
      });
      // Валідація
      if (!item.donorNumber && !item.vin) return null;
      if (!item.vin) {
          logger.warn('Row skipped because VIN is missing.', { rowData: row, processedItem: item });
          return null;
      }
      return item;
  }

  // Основна функція синхронізації
  async function main() {
    const client = new MongoClient(MONGODB_URI);
    try {
      await client.connect();
      logger.info('Connected to MongoDB');
      const sheets = google.sheets({ version: 'v4', auth });

      await createBackup(client);

      // Синхронізуємо запчастини
      await syncCollection(
          client,
          'parts',
          sheets,
          'Catalog!A1:Z', // Припускаємо, що дані на листі "Catalog"
          partsFieldMapping,
          processPartRow,
          'itemNumber' // Ідентифікатор для запчастин
      );

      // Синхронізуємо автомобілі
      await syncCollection(
          client,
          'cars',
          sheets,
          'Cars!A1:S', 
          carsFieldMapping,
          processCarRow,
          'vin' // ВИПРАВЛЕНО: Використовуємо VIN як унікальний ідентифікатор
      );

    } catch (error: any) {
      logger.error('An error occurred during the main sync process:', {
        message: error.message,
        stack: error.stack,
      });
      process.exit(1);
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
