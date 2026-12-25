import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import { MongoClient } from 'mongodb';
import { getServiceAccountCredentials, SPREADSHEET_ID } from '../lib/config';

const MONGODB_URI = process.env.MONGODB_URI || '';
const RANGE = 'Catalog!A2:AE';

// Лінива ініціалізація Google Sheets API, щоб не падати під час білду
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

    // Оновлюємо запчастини (товари надходжень і PRT- позиції не чіпаємо)
    await db.collection('parts').deleteMany({ itemNumber: { $not: /^(IN-|PRT-)/ } });
    if (parts.length > 0) {
      // updatedAt потрібен для dataVersion XML-фідів — insertMany йде повз Mongoose timestamps
      const stampedParts = parts.map(part => ({ ...part, updatedAt: new Date() }));
      await db.collection('parts').insertMany(stampedParts);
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

export async function POST(request: Request) {
  try {
    // Ініціалізуємо клієнт лише під час запиту
    let sheets;
    try {
      sheets = createSheetsClient();
    } catch (e: any) {
      return NextResponse.json({
        error: 'Відсутні або некоректні креденшіали сервісного акаунта',
        hint: 'Налаштуйте GCP_SA_CLIENT_EMAIL та GCP_SA_PRIVATE_KEY або GOOGLE_SERVICE_ACCOUNT. У продакшні файл ./config/service-account.json зазвичай недоступний.',
      }, { status: 500 });
    }

    // Отримуємо дані з Google Таблиць
    const parts = await getSheetData(sheets);
    
    // Оновлюємо базу даних
    const result = await updateDatabase(parts);

    try {
      // Делегуємо регенерацію фідів GitHub Actions — локальний
      // generateXmlExport(legacy) на Vercel палив Active CPU ліміт.
      const githubToken = process.env.GITHUB_TOKEN;
      const githubRepo = process.env.GITHUB_REPO || 'hellenoid/parts-catalog';
      if (githubToken) {
        const res = await fetch(
          `https://api.github.com/repos/${githubRepo}/actions/workflows/xml-feeds-sync.yml/dispatches`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${githubToken}`,
              Accept: 'application/vnd.github+json',
              'X-GitHub-Api-Version': '2022-11-28',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              ref: 'main',
              inputs: { force_refresh: 'false', config_id: '' },
            }),
          }
        );
        if (res.status === 204) {
          console.log('[sheets-webhook] Dispatched XML feeds regeneration to GitHub Actions');
        } else {
          console.error(`[sheets-webhook] GitHub dispatch failed: ${res.status} ${await res.text()}`);
        }
      } else {
        console.log('[sheets-webhook] GITHUB_TOKEN not set, skipping feed regeneration');
      }
    } catch (error) {
      console.error('[sheets-webhook] Failed to dispatch feed regeneration:', error);
    }

    return NextResponse.json({
      message: 'Синхронізацію успішно завершено',
      ...result
    });
  } catch (error: any) {
    return NextResponse.json({
      error: 'Помилка під час синхронізації',
      details: error.message
    }, { status: 500 });
  }
} 
