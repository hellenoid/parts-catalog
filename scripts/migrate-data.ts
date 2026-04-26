import { google } from 'googleapis';
import mongoose from 'mongoose';
import * as path from 'path';
import Part from '../app/api/models/Part';
import { MongoClient } from 'mongodb';
import { parse } from 'csv-parse/sync';
import * as fs from 'fs';
import fetch from 'node-fetch';
import { PrismaClient } from '@prisma/client';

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

// Додаю функцію для масового оновлення nameUa у Part
async function updateNameUaFromDictionary(dictionary: Record<string, string>) {
  await mongoose.connect(MONGODB_URI);
  const parts = await Part.find({});
  let updated = 0;
  for (const part of parts) {
    if (!part.nameUa && part.name && dictionary[part.name.trim()]) {
      part.nameUa = dictionary[part.name.trim()];
      await part.save();
      updated++;
    }
  }
  await mongoose.disconnect();
  console.log(`Оновлено nameUa для ${updated} запчастин`);
}

// Додаю функцію для зчитування словника з Google Sheets CSV
async function loadDictionaryFromSheet(): Promise<Record<string, string>> {
  const SHEETS_URL = process.env.SHEETS_URL_UARU;
  if (!SHEETS_URL) throw new Error('SHEETS_URL_UARU не задано');
  const response = await fetch(SHEETS_URL);
  if (!response.ok) throw new Error('Не вдалося завантажити CSV з Google Sheets');
  const csv = await response.text();
  const rows = parse(csv, { delimiter: ',', columns: false, skip_empty_lines: true });
  const dict: Record<string, string> = {};
  for (const row of rows) {
    if (row[0] && row[1]) dict[row[0].trim()] = row[1].trim();
  }
  return dict;
}

const prisma = new PrismaClient();

// --- Головна функція запуску ---
async function migrate() {
  try {
    // --- Імпорт з Google Sheets ---
    const SHEETS_URL = process.env.SHEETS_URL_UARU;
    if (!SHEETS_URL) throw new Error('SHEETS_URL_UARU не задано');
    const response = await fetch(SHEETS_URL);
    if (!response.ok) throw new Error('Не вдалося завантажити CSV з Google Sheets');
    const csv = await response.text();
    const rows = parse(csv, { delimiter: ',', columns: false, skip_empty_lines: true });
    const dict = await loadDictionaryFromSheet();
    let imported = 0, updated = 0;
    for (const row of rows) {
      // row[0] — російською, row[1] — українською, далі інші поля за вашим CSV
      // Потрібно адаптувати під ваш формат CSV!
      const itemNumber = row[2] || '';
      const name = row[0] || '';
      const nameUa = row[1] || dict[name] || '';
      if (!itemNumber) continue;
      const data: any = {
        name,
        nameUa,
        itemNumber,
        // ... додайте інші поля згідно вашого CSV ...
      };
      const existing = await prisma.part.findFirst({ where: { itemNumber } });
      if (existing) {
        await prisma.part.update({ where: { id: existing.id }, data });
        updated++;
      } else {
        await prisma.part.create({ data });
        imported++;
      }
    }
    console.log(`Оновлено ${updated}, додано ${imported} parts з Google Sheets`);
    const itemNumbersFromSheet = rows.map((row: any) => row[2]).filter(Boolean);
    // Видалити всі parts, яких немає у Google Sheets
    await prisma.part.deleteMany({ where: { NOT: { itemNumber: { in: itemNumbersFromSheet } } } });
    console.log('Видалено parts, яких немає у Google Sheets');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Запускаємо міграцію
migrate(); 