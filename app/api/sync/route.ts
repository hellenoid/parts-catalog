import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import { db } from '@/lib/db';

const SPREADSHEET_ID = process.env.GOOGLE_SHEET_ID;
const RANGE = 'Catalog!A2:AE'; // Діапазон колонок для читання

export async function GET() {
  try {
    // Ініціалізація Google Sheets API
    const auth = new google.auth.GoogleAuth({
      credentials: {
        client_email: process.env.GOOGLE_CLIENT_EMAIL,
        private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      },
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });

    const sheets = google.sheets({ version: 'v4', auth });
    
    // Отримання даних з таблиці
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: RANGE,
    });

    const rows = response.data.values;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: 'No data found' }, { status: 404 });
    }

    // Отримання заголовків
    const headers = rows[0];
    
    // Конвертація даних в об'єкти
    const parts = rows.slice(1).map(row => {
      const part: any = {};
      headers.forEach((header: string, index: number) => {
        part[header.toLowerCase()] = row[index] || '';
      });
      return part;
    });

    // Оновлення бази даних
    await db.part.deleteMany({}); // Видалення старих даних
    await db.part.createMany({
      data: parts.map(part => ({
        ...part,
        price: parseFloat(part.price) || 0,
        availability: {
          free: parseInt(part.free) || 0,
          reserved: parseInt(part.reserved) || 0,
          expected: parseInt(part.expected) || 0,
        },
        position: {
          frontRear: part.frontRear || '',
          leftRight: part.leftRight || '',
        },
      })),
    });

    return NextResponse.json({ 
      message: 'Database updated successfully',
      updatedParts: parts.length 
    });
  } catch (error) {
    console.error('Error syncing with Google Sheet:', error);
    return NextResponse.json({ 
      error: 'Failed to sync with Google Sheet' 
    }, { status: 500 });
  }
} 