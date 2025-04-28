import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import { MongoClient } from 'mongodb';
import path from 'path';
import fs from 'fs';

const MONGODB_URI = process.env.MONGODB_URI || '';
const SPREADSHEET_ID = process.env.GOOGLE_SHEET_ID;
const RANGE = 'Catalog!A2:AE';
let lastSyncTime = 0;
const SYNC_INTERVAL = 30000; // 30 секунд
const SERVICE_ACCOUNT_PATH = path.resolve('./config/service-account.json');

console.log('Service account path:', SERVICE_ACCOUNT_PATH);
console.log('File exists:', fs.existsSync(SERVICE_ACCOUNT_PATH));
console.log('SPREADSHEET_ID:', SPREADSHEET_ID);

// Ініціалізація Google Sheets API
const auth = new google.auth.GoogleAuth({
  keyFile: SERVICE_ACCOUNT_PATH,
  scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
});

// Функція для отримання даних з Google Таблиць
async function getSheetData() {
  const sheets = google.sheets({ version: 'v4', auth });
  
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
    const parts = await getSheetData();
    
    // Оновлюємо базу даних
    const result = await updateDatabase(parts);

    return NextResponse.json({
      message: 'Синхронізацію успішно завершено',
      timestamp: new Date().toISOString(),
      nextSync: new Date(currentTime + SYNC_INTERVAL).toISOString(),
      ...result
    });
  } catch (error: any) {
    console.error('Помилка під час синхронізації:', error);
    return NextResponse.json({
      error: 'Помилка під час синхронізації',
      details: error.message
    }, { status: 500 });
  }
} 