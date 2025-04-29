import { NextResponse } from 'next/server';
import { fetchDataFromSheets } from '@/sync-from-sheets';
import { MongoClient } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || '';

export async function GET() {
  try {
    // Отримуємо дані з Google Sheets
    const parts = await fetchDataFromSheets();
    
    // Підключаємось до MongoDB
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    
    const db = client.db('parts-catalog');
    const collection = db.collection('parts');

    // Очищуємо колекцію
    await collection.deleteMany({});
    
    // Додаємо нові дані
    const result = await collection.insertMany(parts);
    
    await client.close();

    return NextResponse.json({ 
      message: 'Синхронізація успішно завершена',
      insertedCount: result.insertedCount
    });
  } catch (error: any) {
    console.error('Помилка під час виконання синхронізації:', error);
    return NextResponse.json({ 
      error: 'Помилка під час виконання синхронізації',
      details: error.message
    }, { status: 500 });
  }
} 