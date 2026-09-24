import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import { MongoClient } from 'mongodb';
import { getServiceAccountCredentials, SPREADSHEET_ID } from '../lib/config';

const MONGODB_URI = process.env.MONGODB_URI || '';
const RANGE = 'Catalog!A2:AE';
let lastSyncTime = 0;
const SYNC_INTERVAL = 30000; // 30 секунд


// Лінива ініціалізація Google Sheets API (уникаємо падіння збірки через відсутні креденшіали)
function createSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    credentials: getServiceAccountCredentials(),
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  return google.sheets({ version: 'v4', auth });
}

// Функція для отримання даних з Google Таблиць
async function getSheetData(sheets: ReturnType<typeof google.sheets>) {
  
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: RANGE,
  });

  const rows = response.data.values;
  if (!rows || rows.length === 0) {
    throw new Error('Не знайдено даних у таблиці');
  }

  const headers = rows[0];
  return rows.slice(1).map(row => {
    const part: any = {};
    headers.forEach((header: string, index: number) => {
      part[header.toLowerCase()] = row[index] || '';
    });
    return part;
  });
}

// Функція для оновлення бази даних
async function updateDatabase(parts: any[]) {
  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    const db = client.db('parts-catalog');

    // Оновлюємо запчастини
    await db.collection('parts').deleteMany({});
    if (parts.length > 0) {
      await db.collection('parts').insertMany(parts);
    }

    // Оновлюємо бренди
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

    await db.collection('brands').deleteMany({});
    if (brands.length > 0) {
      await db.collection('brands').insertMany(brands);
    }

    return {
      success: true,
      updatedParts: parts.length,
      updatedBrands: brands.length
    };
  } finally {
    await client.close();
  }
}

export async function GET() {
  const currentTime = Date.now();
  
  // Перевіряємо чи минуло достатньо часу з останньої синхронізації
  if (currentTime - lastSyncTime < SYNC_INTERVAL) {
    return NextResponse.json({
      message: 'Занадто рано для нової синхронізації',
      nextSync: new Date(lastSyncTime + SYNC_INTERVAL).toISOString()
    });
  }

  try {
    // Оновлюємо час останньої синхронізації
    lastSyncTime = currentTime;

    // Отримуємо дані з Google Таблиць
    // Ініціалізуємо клієнт лише під час запиту
    let sheets;
    try {
      sheets = createSheetsClient();
    } catch (e: any) {
      return NextResponse.json({
        error: 'Відсутні або некоректні креденшіали сервісного акаунта',
        hint: 'Налаштуйте GCP_SA_CLIENT_EMAIL та GCP_SA_PRIVATE_KEY або GOOGLE_SERVICE_ACCOUNT. У продакшні файл ./config/service-account.json недоступний за замовчуванням.',
      }, { status: 500 });
    }

    const parts = await getSheetData(sheets);
    
    // Оновлюємо базу даних
    const result = await updateDatabase(parts);

    try {
      const { refreshPublicXmlFeedsInBackground } = await import('../lib/xml-export-generator');
      const { connectToDatabase } = await import('../../lib/mongodb');
      const db = await connectToDatabase();
      if (db) {
        // @ts-expect-error - Mongoose's Db type is compatible but has duplicate mongodb types
        void refreshPublicXmlFeedsInBackground(db);
      }
    } catch {
      // кеш XML не критичний для sync
    }

    return NextResponse.json({
      message: 'Синхронізацію успішно завершено',
      timestamp: new Date().toISOString(),
      nextSync: new Date(currentTime + SYNC_INTERVAL).toISOString(),
      ...result
    });
  } catch (error: any) {
    return NextResponse.json({
      error: 'Помилка під час синхронізації',
      details: error.message
    }, { status: 500 });
  }
} 
