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

  // Функція для отримання даних з Google Таблиць
  async function getSheetData(sheets: any) {
    console.log('Getting sheet data...');
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: RANGE,
    });

    const rows = response.data.values;
    if (!rows || rows.length === 0) {
      throw new Error('Не знайдено даних у таблиці');
    }
    console.log(`Found ${rows.length} rows in sheet`);

    // Додаємо логування заголовків
    const headers = rows[0];
    console.log('Headers from Google Sheets:', headers);

    // Мапінг назв полів з Google Sheets у наш формат
    const fieldMapping: { [key: string]: string } = {
      'Номер товара': 'itemNumber',
      'Превью': 'images',
      'Запчасть': 'name',
      'Марка': 'brand',
      'Модель': 'model',
      'Кузов': 'body',
      'Комплектация': 'equipment',
      'Двигатель': 'engine',
      'Год выпуска': 'year',
      'Передний / Задний': 'frontRear',
      'Левый / Правый': 'leftRight',
      'Номер донора': 'donorNumber',
      'Цена': 'price',
      'Поставка': 'delivery',
      'Цвет': 'color',
      'Производитель': 'manufacturer',
      'Номер производителя': 'manufacturerNumber',
      'Кросс-номера': 'crossNumbers',
      'Комментарий': 'comment',
      'Заметка': 'note',
      'Состояние': 'condition',
      'Маркировка': 'marking',
      'Украина (свободно)': 'free',
      'Украина (резерв)': 'reserved',
      'Украина (ожидается)': 'expected',
      'Создан': 'createdAt',
    };

    console.log('Field mapping:', fieldMapping);

    // Перевіряємо відповідність заголовків мапінгу
    const missingHeaders = headers.filter((h: string) => !fieldMapping[h]);
    if (missingHeaders.length > 0) {
      console.warn('Warning: Found headers without mapping:', missingHeaders);
    }

    // Обробляємо дані
    const processedData = rows.slice(1).map((row: string[], index: number) => {
      const item: any = {
        availability: {
          free: 0,
          reserved: 0,
          expected: 0
        },
        position: {}
      };

      headers.forEach((header: string, i: number) => {
        if (fieldMapping[header]) {
          const value = row[i] || '';
          console.log(`Processing row ${index + 2}, column ${header}:`, value);
          
          try {
            switch (fieldMapping[header]) {
              case 'images':
                item[fieldMapping[header]] = value ? value.split(',').map((url: string) => url.trim()).filter(url => url !== '') : [];
                break;
              case 'price':
                const parsedPrice = parseFloat(value.replace(/[^\d.-]/g, ''));
                item[fieldMapping[header]] = !isNaN(parsedPrice) ? Math.max(0, parsedPrice) : 0;
                break;
              case 'crossNumbers':
                item[fieldMapping[header]] = value ? value.split(',').map((num: string) => num.trim()).filter(num => num !== '') : [];
                break;
              case 'frontRear':
                item.position[fieldMapping[header]] = ['Передний', 'Задний'].includes(value) ? value : '';
                break;
              case 'leftRight':
                item.position[fieldMapping[header]] = ['Левый', 'Правый'].includes(value) ? value : '';
                break;
              case 'free':
              case 'reserved':
              case 'expected':
                const parsedValue = parseInt(value.replace(/[^\d-]/g, ''));
                item.availability[fieldMapping[header]] = !isNaN(parsedValue) ? Math.max(0, parsedValue) : 0;
                break;
              default:
                item[fieldMapping[header]] = value ? value.trim() : '';
            }
          } catch (error: any) {
            console.error(`Error processing field ${fieldMapping[header]} in row ${index + 2}:`, error);
            logger.error(`Error processing field ${fieldMapping[header]}`, {
              row: index + 2,
              value,
              error: error.message
            });
          }
        }
      });

      // Валідація обов'язкових полів
      if (!item.itemNumber) {
        console.warn(`Row ${index + 2}: Missing part number, skipping...`);
        return null;
      }
      if (!item.name) {
        console.warn(`Row ${index + 2}: Missing name for part ${item.itemNumber}, using "Unnamed Part"`);
        item.name = "Unnamed Part";
      }

      return item;
    }).filter((item: any) => item !== null);

    console.log('Sample of processed data (first 2 items):', processedData.slice(0, 2));
    return processedData;
  }

  // Функція для порівняння даних
  function compareData(oldData: any[], newData: any[]): { toInsert: any[], toUpdate: any[], toDelete: any[] } {
    console.log('Comparing data...');
    console.log('Old data sample:', oldData.slice(0, 2));
    console.log('New data sample:', newData.slice(0, 2));

    const toInsert: any[] = [];
    const toUpdate: any[] = [];
    const toDelete: any[] = [];

    // Створюємо мапи для швидкого пошуку
    const oldMap = new Map(oldData.map(item => [item.itemNumber, item]));
    const newMap = new Map(newData.map(item => [item.itemNumber, item]));

    // Знаходимо нові записи
    for (const [itemNumber, newItem] of newMap) {
      if (!oldMap.has(itemNumber)) {
        console.log(`New item found: ${itemNumber}`);
        toInsert.push(newItem);
      }
    }

    // Знаходимо оновлені записи
    for (const [itemNumber, oldItem] of oldMap) {
      const newItem = newMap.get(itemNumber);
      if (newItem) {
        // Порівнюємо всі поля
        const isDifferent = Object.keys(newItem).some(key => {
          const oldValue = JSON.stringify(oldItem[key]);
          const newValue = JSON.stringify(newItem[key]);
          return oldValue !== newValue;
        });

        if (isDifferent) {
          console.log(`Item changed: ${itemNumber}`);
          toUpdate.push(newItem);
        }
      } else {
        console.log(`Item to delete: ${itemNumber}`);
        toDelete.push(oldItem);
      }
    }

    console.log('Comparison results:', {
      toInsert: toInsert.length,
      toUpdate: toUpdate.length,
      toDelete: toDelete.length
    });

    return { toInsert, toUpdate, toDelete };
  }

  // Основна функція синхронізації
  async function syncData() {
    const client = new MongoClient(MONGODB_URI);
    try {
      await client.connect();
      console.log('Connected to MongoDB');

      const db = client.db('parts-catalog');
      const partsCollection = db.collection('parts');
      const brandsCollection = db.collection('brands');

      // Отримуємо дані з таблиці
      const sheets = google.sheets({ version: 'v4', auth });
      const newData = await getSheetData(sheets);
      console.log(`Retrieved ${newData.length} items from Google Sheets`);

      // Створюємо резервну копію
      await createBackup(client);

      // Отримуємо поточні дані з бази
      const currentData = await partsCollection.find({}).toArray();
      console.log(`Found ${currentData.length} items in database`);

      // Порівнюємо дані
      const { toInsert, toUpdate, toDelete } = compareData(currentData, newData);
      console.log('Changes detected:', {
        toInsert: toInsert.length,
        toUpdate: toUpdate.length,
        toDelete: toDelete.length
      });

      // Виконуємо зміни
      if (toInsert.length > 0) {
        console.log('Inserting new items:', toInsert.map(item => item.itemNumber));
        await partsCollection.insertMany(toInsert);
      }

      if (toUpdate.length > 0) {
        console.log('Updating items:', toUpdate.map(item => item.itemNumber));
        for (const item of toUpdate) {
          await partsCollection.updateOne(
            { itemNumber: item.itemNumber },
            { $set: item }
          );
        }
      }

      if (toDelete.length > 0) {
        console.log('Deleting items:', toDelete.map(item => item.itemNumber));
        await partsCollection.deleteMany({
          itemNumber: { $in: toDelete.map(item => item.itemNumber) }
        });
      }

      // Перевіряємо результати
      const finalCount = await partsCollection.countDocuments();
      console.log(`Final count in database: ${finalCount}`);
      
      // Логуємо приклад даних після синхронізації
      const sampleData = await partsCollection.find({}).limit(2).toArray();
      console.log('Sample data after sync:', sampleData);

    } catch (error: any) {
      console.error('Error during sync:', error);
      logger.error('Sync failed', {
        error: error.message,
        stack: error.stack
      });
      throw error;
    } finally {
      await client.close();
    }
  }

  // Запуск синхронізації
  syncData()
    .then(() => {
      console.log('Синхронізація успішно завершена');
      process.exit(0);
    })
    .catch(error => {
      console.error('Помилка під час синхронізації:', error);
      process.exit(1);
    });

} catch (error) {
  console.error('Помилка при ініціалізації:', error);
  process.exit(1);
} 
