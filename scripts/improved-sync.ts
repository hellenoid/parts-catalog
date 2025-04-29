import { google } from 'googleapis';
import { MongoClient } from 'mongodb';
import fs from 'fs';
import path from 'path';
import { getServiceAccountCredentials, SPREADSHEET_ID } from '../app/api/lib/config';

// Конфігурація
const MONGODB_URI = process.env.MONGODB_URI || '';
const RANGE = 'Catalog!A2:AE';
const BACKUP_DIR = path.join(process.cwd(), 'backups');

console.log('Starting sync script...');
console.log('Current working directory:', process.cwd());
console.log('SPREADSHEET_ID:', SPREADSHEET_ID);
console.log('MONGODB_URI:', MONGODB_URI ? 'Set' : 'Not set');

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
  async function getSheetData() {
    console.log('Getting sheet data...');
    const sheets = google.sheets({ version: 'v4', auth });
    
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
      'номер товара': 'partNumber',
      'превью': 'images',
      'запчасть': 'name',
      'марка': 'brand',
      'модель': 'model',
      'кузов': 'body',
      'комплектация': 'equipment',
      'двигатель': 'engine',
      'год выпуска': 'year',
      'передний / задний': 'frontRear',
      'левый / правый': 'leftRight',
      'номер донора': 'donorNumber',
      'цена': 'price',
      'поставка': 'delivery',
      'цвет': 'color',
      'производитель': 'manufacturer',
      'номер производителя': 'manufacturerNumber',
      'кросс-номера': 'crossNumbers',
      'комментарий': 'comment',
      'заметка': 'note',
      'состояние': 'condition',
      'маркировка': 'marking',
      'украина (свободно)': 'free',
      'украина (резерв)': 'reserved',
      'украина (ожидается)': 'expected',
      'создан': 'createdAt',
    };

    // Додаємо логування першого рядка даних
    if (rows.length > 1) {
      console.log('First row data:', rows[1]);
    }

    return rows.slice(1).map(row => {
      const part: any = {
        availability: {
          free: 0,
          reserved: 0,
          expected: 0
        },
        position: {}
      };

      headers.forEach((header: string, index: number) => {
        const value = row[index] || '';
        const mappedField = fieldMapping[header.toLowerCase()];
        
        // Додаємо логування для відлагодження
        if (!mappedField) {
          console.log(`No mapping found for header: "${header}"`);
        }

        if (mappedField) {
          // Спеціальна обробка для різних типів полів
          switch (mappedField) {
            case 'images':
              part[mappedField] = value ? value.split(',').map((url: string) => url.trim()) : [];
              break;
            case 'price':
              part[mappedField] = value ? Number(value) : 0;
              break;
            case 'crossNumbers':
              part[mappedField] = value ? value.split(',').map((num: string) => num.trim()) : [];
              break;
            case 'frontRear':
            case 'leftRight':
              part.position[mappedField] = value;
              break;
            case 'free':
            case 'reserved':
            case 'expected':
              part.availability[mappedField] = value ? Number(value) : 0;
              break;
            case 'createdAt':
              part[mappedField] = value ? new Date(value) : new Date();
              break;
            default:
              part[mappedField] = value;
          }
        }
      });

      // Додаємо логування обробленого об'єкта
      console.log('Processed part:', part);

      return part;
    });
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
      await client.connect();
      console.log('Підключено до MongoDB');

      // Створюємо резервну копію
      await createBackup(client);

      // Отримуємо поточні дані з MongoDB
      const db = client.db('parts-catalog');
      const currentParts = await db.collection('parts').find({}).toArray();
      const currentBrands = await db.collection('brands').find({}).toArray();

      // Отримуємо нові дані з Google Таблиць
      const newParts = await getSheetData();

      // Порівнюємо дані
      const { added, removed, modified } = compareData(currentParts, newParts);

      // Логуємо зміни
      log.push(`Синхронізація від ${timestamp}`);
      log.push(`Додано записів: ${added.length}`);
      log.push(`Видалено записів: ${removed.length}`);
      log.push(`Змінено записів: ${modified.length}`);

      // Оновлюємо дані в MongoDB
      if (added.length > 0 || removed.length > 0 || modified.length > 0) {
        // Видаляємо старі дані
        await db.collection('parts').deleteMany({});
        
        // Вставляємо нові дані
        await db.collection('parts').insertMany(newParts);

        // Оновлюємо бренди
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
      }

      // Зберігаємо лог
      const logPath = path.join(BACKUP_DIR, `sync-log-${timestamp}.txt`);
      fs.writeFileSync(logPath, log.join('\n'));
      console.log('Синхронізація успішно завершена');

      return {
        success: true,
        added: added.length,
        removed: removed.length,
        modified: modified.length,
        logPath
      };

    } catch (error: any) {
      console.error('Помилка під час синхронізації:', error);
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