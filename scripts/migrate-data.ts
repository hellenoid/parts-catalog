import { google } from 'googleapis';
import mongoose from 'mongoose';
import * as path from 'path';
import Part from '../app/api/models/Part';
import { MongoClient } from 'mongodb';
import { parse } from 'csv-parse/sync';
import * as fs from 'fs';

// Налаштування для Google Sheets
const SPREADSHEET_ID = '1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ';
const RANGE = 'Catalog!A2:AE'; // Починаємо з другого рядка, пропускаючи заголовки

// MongoDB Atlas URI
const MONGODB_URI = process.env.MONGODB_URI || '';

if (!MONGODB_URI) {
  console.error('MONGODB_URI не вказано в змінних середовища');
  process.exit(1);
}

// Функція для отримання авторизованого клієнта Google
async function getAuthClient() {
  const auth = new google.auth.GoogleAuth({
    keyFile: path.join(process.cwd(), 'config', 'service-account.json'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  return auth;
}

// Функція для отримання даних з Google Sheets
async function getSheetData() {
  try {
    const auth = await getAuthClient();
    const sheets = google.sheets({ version: 'v4', auth });
    
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: RANGE,
    });

    return response.data.values || [];
  } catch (error) {
    console.error('Error fetching sheet data:', error);
    throw error;
  }
}

// Функція для перетворення рядка таблиці в об'єкт Part
function rowToPart(row: any[]) {
  // Базова перевірка
  if (!row[2] || !row[3] || !row[4]) {
    console.warn('Missing required fields in row:', row[0]);
    return null;
  }

  // Розділяємо URLs через кому
  const previewUrls = row[1] ? row[1].split(',').map((url: string) => url.trim()) : [];

  return {
    'item.number': row[0] || '',     // Номер товара (A)
    preview: previewUrls,            // URLs через кому (B)
    name: row[2] || '',              // Назва запчастини (C)
    'brand.name': row[3] || '',      // Бренд (D)
    model: row[4] || '',             // Модель (E)
    body: row[5] || '',              // Кузов (F)
    kit: row[6] || '',               // Комплект (G)
    engine: row[7] || '',            // Двигатель (H)
    year: row[8] ? parseInt(row[8]) : undefined,  // Рік випуску (I)
    position: row[9] || '',          // Позиція (J)
    side: row[10] || '',             // Сторона (K)
    'donor.number': row[11] || '',    // Номер донора (L)
    price: row[12] ? parseFloat(row[12]) : 0,  // Ціна (M)
    supply: row[13] || '',           // Поставка (N)
    color: row[14] || '',            // Колір (O)
    manufacturer: row[15] || '',      // Виробник (P)
    oenumber: row[16] || '',         // OE номер (Q)
    crossnumber: row[17] || '',      // Крос номер (R)
    comment: row[18] || '',          // Коментар (S)
    note: row[19] || '',             // Примітка (T)
    condition: row[20] || '',        // Стан (U)
    marking: row[21] || '',          // Маркування (V)
    section: row[22] || '',          // Секція (W)
    text: row[23] || '',             // Текст (X)
    'record.date': row[24] ? new Date(row[24]) : undefined,  // Дата запису (Y)
    quantity: row[25] ? parseInt(row[25]) : 1  // Кількість (Z)
  };
}

// Головна функція міграції
async function migrate() {
  try {
    // Підключаємося до MongoDB
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB Atlas');

    // Отримуємо дані з Google Sheets
    const rows = await getSheetData();
    console.log(`Found ${rows.length} rows in sheet`);

    // Очищаємо колекцію перед міграцією
    await Part.deleteMany({});
    console.log('Cleared existing parts');

    // Конвертуємо і зберігаємо дані
    const parts = rows.map(rowToPart).filter(Boolean); // Фільтруємо null значення
    await Part.insertMany(parts);
    
    console.log(`Successfully migrated ${parts.length} parts`);
    
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB Atlas');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

// Запускаємо міграцію
migrate(); 