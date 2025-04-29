import { google } from 'googleapis';
import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
import { getServiceAccountCredentials, SPREADSHEET_ID } from '../app/api/lib/config';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || '';
const RANGE = 'Catalog!A2:AE';

async function importData() {
  if (!MONGODB_URI) {
    console.error('MONGODB_URI не налаштовано в .env файлі');
    process.exit(1);
  }

  const client = new MongoClient(MONGODB_URI);
  
  try {
    // Підключаємось до MongoDB
    await client.connect();
    console.log('Підключено до MongoDB');
    const db = client.db('parts-catalog');

    // Ініціалізуємо Google Sheets API
    const credentials = getServiceAccountCredentials();
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });

    const sheets = google.sheets({ version: 'v4', auth });
    
    // Отримуємо дані з таблиці
    console.log('Отримуємо дані з Google Sheets...');
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: RANGE,
    });

    const rows = response.data.values;
    if (!rows || rows.length === 0) {
      throw new Error('Не знайдено даних у таблиці');
    }

    const headers = rows[0];
    console.log('Знайдено заголовки:', headers);

    // Мапінг полів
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
      'Создан': 'createdAt'
    };

    // Обробляємо дані
    console.log('Обробка даних...');
    const parts = rows.slice(1).map((row, index) => {
      const part: any = {
        availability: {
          free: 0,
          reserved: 0,
          expected: 0
        },
        position: {}
      };

      headers.forEach((header: string, headerIndex: number) => {
        const value = row[headerIndex];
        const mappedField = fieldMapping[header];

        if (mappedField) {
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
              part.position[mappedField] = value || '';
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
              part[mappedField] = value || '';
          }
        }
      });

      // Базова валідація
      if (!part.itemNumber) {
        console.warn(`Рядок ${index + 2}: Відсутній номер деталі, пропускаємо...`);
        return null;
      }

      return part;
    }).filter(part => part !== null);

    // Очищаємо колекції перед імпортом
    console.log('Очищення колекцій...');
    await db.collection('parts').deleteMany({});
    await db.collection('brands').deleteMany({});

    // Імпортуємо деталі
    console.log('Імпорт деталей...');
    if (parts.length > 0) {
      await db.collection('parts').insertMany(parts);
    }

    // Створюємо бренди
    console.log('Створення брендів...');
    const brandsMap = new Map();
    parts.forEach(part => {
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

    if (brands.length > 0) {
      await db.collection('brands').insertMany(brands);
    }

    console.log(`Імпортовано ${parts.length} деталей та ${brands.length} брендів`);

  } catch (error) {
    console.error('Помилка при імпорті:', error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

// Запускаємо імпорт
importData().catch(console.error); 
