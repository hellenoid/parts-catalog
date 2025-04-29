import { google } from 'googleapis';
import { MongoClient, ObjectId } from 'mongodb';
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';
import { createLogger, format, transports } from 'winston';
import { getServiceAccountCredentials, SPREADSHEET_ID } from '../app/api/lib/config';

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
      'Номер товара': 'partNumber',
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

    const processedParts = [];
    const dataRows = rows.slice(1);
    
    // Обробляємо дані частинами
    for (let i = 0; i < dataRows.length; i += BATCH_SIZE) {
      const batch = dataRows.slice(i, i + BATCH_SIZE);
      console.log(`Processing batch ${i / BATCH_SIZE + 1} of ${Math.ceil(dataRows.length / BATCH_SIZE)}`);
      
      const batchParts = batch.map((row: string[], index: number) => {
        const part: any = {
          availability: {
            free: 0,
            reserved: 0,
            expected: 0
          },
          position: {}
        };

        // Додаємо базові поля
        headers.forEach((header: string, headerIndex: number) => {
          const value = row[headerIndex] || '';
          const mappedField = fieldMapping[header];

          if (!mappedField && !header.startsWith('_') && header !== '') {
            console.log(`Row ${i + index + 1}: No mapping found for header: "${header}" with value: "${value}"`);
          }

          if (mappedField) {
            try {
              switch (mappedField) {
                case 'images':
                  part[mappedField] = value ? value.split(',').map((url: string) => url.trim()).filter(url => url !== '') : [];
                  break;
                case 'price':
                  // Покращена обробка цін
                  const parsedPrice = parseFloat(value.replace(/[^\d.-]/g, ''));
                  part[mappedField] = !isNaN(parsedPrice) ? Math.max(0, parsedPrice) : 0;
                  break;
                case 'crossNumbers':
                  part[mappedField] = value ? value.split(',').map((num: string) => num.trim()).filter(num => num !== '') : [];
                  break;
                case 'frontRear':
                  part.position[mappedField] = ['Передний', 'Задний'].includes(value) ? value : '';
                  break;
                case 'leftRight':
                  part.position[mappedField] = ['Левый', 'Правый'].includes(value) ? value : '';
                  break;
                case 'free':
                case 'reserved':
                case 'expected':
                  // Покращена обробка чисел доступності
                  const parsedValue = parseInt(value.replace(/[^\d-]/g, ''));
                  part.availability[mappedField] = !isNaN(parsedValue) ? Math.max(0, parsedValue) : 0;
                  break;
                case 'createdAt':
                  try {
                    const date = value ? new Date(value) : new Date();
                    part[mappedField] = isNaN(date.getTime()) ? new Date() : date;
                  } catch (e) {
                    part[mappedField] = new Date();
                  }
                  break;
                case 'year':
                  const parsedYear = parseInt(value);
                  part[mappedField] = !isNaN(parsedYear) && parsedYear >= 1900 && parsedYear <= new Date().getFullYear() 
                    ? parsedYear.toString() 
                    : '';
                  break;
                default:
                  // Базова санітизація строкових полів
                  part[mappedField] = value ? value.trim() : '';
              }
            } catch (error: any) {
              console.error(`Error processing field ${mappedField} in row ${i + index + 1}:`, error);
              logger.error(`Error processing field ${mappedField}`, {
                row: i + index + 1,
                value,
                error: error.message
              });
            }
          }
        });

        // Валідація обов'язкових полів та даних
        if (!part.partNumber) {
          console.warn(`Row ${i + index + 1}: Missing part number, skipping...`);
          return null;
        }
        if (!part.name) {
          console.warn(`Row ${i + index + 1}: Missing name for part ${part.partNumber}, using "Unnamed Part"`);
          part.name = "Unnamed Part";
        }
        
        // Перевірка та корекція цін
        if (typeof part.price !== 'number' || isNaN(part.price)) {
          console.warn(`Row ${i + index + 1}: Invalid price for part ${part.partNumber}, setting to 0`);
          part.price = 0;
        }

        // Перевірка та корекція доступності
        Object.keys(part.availability).forEach(key => {
          if (typeof part.availability[key] !== 'number' || isNaN(part.availability[key])) {
            console.warn(`Row ${i + index + 1}: Invalid ${key} value for part ${part.partNumber}, setting to 0`);
            part.availability[key] = 0;
          }
        });

        return part;
      }).filter((part: any) => part !== null); // Фільтруємо null значення

      processedParts.push(...batchParts);
    }

    return processedParts;
  }

  // Функція для порівняння даних
  function compareData(oldData: any[], newData: any[]) {
    const added: any[] = [];
    const removed: any[] = [];
    const modified: any[] = [];

    // Знаходимо додані та змінені записи
    newData.forEach(newPart => {
      const oldPart = oldData.find(p => p.partNumber === newPart.partNumber);
      if (!oldPart) {
        added.push(newPart);
      } else if (JSON.stringify(oldPart) !== JSON.stringify(newPart)) {
        modified.push({
          old: oldPart,
          new: newPart
        });
      }
    });

    // Знаходимо видалені записи
    oldData.forEach(oldPart => {
      if (!newData.find(p => p.partNumber === oldPart.partNumber)) {
        removed.push(oldPart);
      }
    });

    return { added, removed, modified };
  }

  // Основна функція синхронізації
  async function syncData() {
    const client = new MongoClient(MONGODB_URI);
    const log: string[] = [];
    const timestamp = new Date().toISOString();

    try {
      console.log('Connecting to MongoDB...');
      await client.connect();
      console.log('Connected to MongoDB');

      // Створюємо резервну копію
      await createBackup(client);

      const db = client.db('parts-catalog');
      
      // Отримуємо поточні дані з MongoDB
      console.log('Getting current data from MongoDB...');
      const currentParts = await db.collection('parts').find({}).toArray();
      console.log(`Found ${currentParts.length} parts in MongoDB`);

      // Отримуємо нові дані з Google Таблиць
      console.log('Getting new data from Google Sheets...');
      const newParts = await getSheetData(google.sheets({ version: 'v4', auth }));
      console.log(`Processed ${newParts.length} parts from Google Sheets`);

      // Порівнюємо дані
      const { added, removed, modified } = compareData(currentParts, newParts);

      // Логуємо зміни
      log.push(`Синхронізація від ${timestamp}`);
      log.push(`Додано записів: ${added.length}`);
      log.push(`Видалено записів: ${removed.length}`);
      log.push(`Змінено записів: ${modified.length}`);

      console.log('Changes detected:');
      console.log(`- Added: ${added.length}`);
      console.log(`- Removed: ${removed.length}`);
      console.log(`- Modified: ${modified.length}`);

      // Оновлюємо дані в MongoDB
      if (added.length > 0 || removed.length > 0 || modified.length > 0) {
        console.log('Updating MongoDB...');
        
        // Видаляємо старі дані
        await db.collection('parts').deleteMany({});
        console.log('Deleted old data');
        
        // Вставляємо нові дані частинами
        for (let i = 0; i < newParts.length; i += BATCH_SIZE) {
          const batch = newParts.slice(i, i + BATCH_SIZE);
          console.log(`Inserting batch ${i / BATCH_SIZE + 1} of ${Math.ceil(newParts.length / BATCH_SIZE)}`);
          await db.collection('parts').insertMany(batch);
        }
        console.log('Inserted new data');

        // Оновлюємо бренди
        console.log('Updating brands...');
        const brandsMap = new Map();
        newParts.forEach(part => {
          const brand = part.brand;
          const model = part.model;
          if (brand && model) {
            if (!brandsMap.has(brand)) {
              brandsMap.set(brand, new Set());
            }
            brandsMap.get(brand).add(model);
          }
        });

        const brands = Array.from(brandsMap).map(([name, models]) => ({
          name,
          models: Array.from(models).filter(model => model)
        }));

        await db.collection('brands').deleteMany({});
        if (brands.length > 0) {
          await db.collection('brands').insertMany(brands);
        }
        console.log(`Updated ${brands.length} brands`);
      }

      // Зберігаємо лог
      const logPath = path.join(BACKUP_DIR, `sync-log-${timestamp}.txt`);
      fs.writeFileSync(logPath, log.join('\n'));
      console.log('Sync completed successfully');

      return {
        success: true,
        added: added.length,
        removed: removed.length,
        modified: modified.length,
        logPath
      };

    } catch (error: any) {
      console.error('Error during sync:', error);
      return {
        success: false,
        error: error.message
      };
    } finally {
      await client.close();
    }
  }

  // Запуск синхронізації
  syncData().then(result => {
    console.log('Результат синхронізації:', result);
    if (!result.success) {
      process.exit(1);
    }
    process.exit(0);
  }).catch(error => {
    console.error('Критична помилка:', error);
    process.exit(1);
  });

} catch (error) {
  console.error('Помилка при ініціалізації:', error);
  process.exit(1);
} 