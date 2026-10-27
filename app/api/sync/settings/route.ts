import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { verifyToken } from '../../lib/auth';

interface SyncSettings {
  _id?: any;
  autoSyncEnabled: boolean;
  syncInterval: number;
  sheetUrl: string;
  lastSyncAt: Date | null;
  syncInProgress?: boolean;
  syncStartedAt?: Date | null;
  createdAt?: Date;
  updatedAt: Date;
}

// GET - отримати налаштування синхронізації
export async function GET(request: NextRequest) {
  try {
    // Перевірка авторизації через кукі
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Не авторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Не авторизовано' }, { status: 401 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Помилка підключення до бази даних' }, { status: 500 });
    }

    let settings = await db.collection('syncsettings').findOne({}) as SyncSettings | null;

    // Якщо налаштувань немає, створюємо дефолтні
    if (!settings) {
      const defaultSettings: SyncSettings = {
        autoSyncEnabled: false,
        syncInterval: 180, // 3 години (180 хвилин)
        sheetUrl: '',
        lastSyncAt: null,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await db.collection('syncsettings').insertOne(defaultSettings);
      settings = defaultSettings;
    }

    return NextResponse.json({
      id: settings._id,
      autoSyncEnabled: settings.autoSyncEnabled,
      syncInterval: settings.syncInterval,
      sheetUrl: settings.sheetUrl || '',
      lastSyncAt: settings.lastSyncAt,
      syncInProgress: settings.syncInProgress || false,
      syncStartedAt: settings.syncStartedAt || null,
      updatedAt: settings.updatedAt,
    });
  } catch (error: any) {
    console.error('Помилка отримання налаштувань синхронізації:', error);
    return NextResponse.json({
      error: 'Помилка отримання налаштувань',
      details: error.message
    }, { status: 500 });
  }
}

// POST - оновити налаштування синхронізації
export async function POST(request: NextRequest) {
  try {
    // Перевірка авторизації через кукі
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Не авторизовано' }, { status: 401 });
    }

    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Не авторизовано' }, { status: 401 });
    }

    const body = await request.json();
    
    // Валідація вхідних даних
    const { autoSyncEnabled, syncInterval, sheetUrl, syncInProgress, syncStartedAt } = body;
    
    if (typeof autoSyncEnabled !== 'boolean') {
      return NextResponse.json({ error: 'autoSyncEnabled має бути булевим значенням' }, { status: 400 });
    }
    
    if (typeof syncInterval !== 'number' || syncInterval < 1 || syncInterval > 1440) {
      return NextResponse.json({ error: 'syncInterval має бути числом від 1 до 1440' }, { status: 400 });
    }

    if (sheetUrl && typeof sheetUrl === 'string') {
      // Валідація URL Google Sheets CSV
      if (!sheetUrl.includes('docs.google.com') || !sheetUrl.includes('output=csv')) {
        return NextResponse.json({ 
          error: 'URL має бути посиланням на Google Sheets з output=csv',
          details: 'Приклад: https://docs.google.com/spreadsheets/d/.../pub?output=csv'
        }, { status: 400 });
      }
    }

    // Валідація додаткових полів (для скидання прапора)
    if (syncInProgress !== undefined && typeof syncInProgress !== 'boolean') {
      return NextResponse.json({ error: 'syncInProgress має бути булевим значенням' }, { status: 400 });
    }
    if (syncStartedAt !== undefined && syncStartedAt !== null && !(syncStartedAt instanceof Date) && typeof syncStartedAt !== 'string') {
      return NextResponse.json({ error: 'syncStartedAt має бути датою або null' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Помилка підключення до бази даних' }, { status: 500 });
    }

    const existingSettings = await db.collection('syncsettings').findOne({}) as SyncSettings | null;

    let settings: SyncSettings;
    if (existingSettings) {
      // Оновлюємо існуючі налаштування
      const updateData: any = {
        autoSyncEnabled,
        syncInterval,
        sheetUrl: sheetUrl || '',
        updatedAt: new Date()
      };

      // Додаємо прапори якщо явно передані
      if (syncInProgress !== undefined) {
        updateData.syncInProgress = syncInProgress;
      }
      if (syncStartedAt !== undefined) {
        updateData.syncStartedAt = syncStartedAt;
      }

      await db.collection('syncsettings').updateOne(
        { _id: existingSettings._id },
        { $set: updateData }
      );
      settings = { 
        ...existingSettings, 
        autoSyncEnabled, 
        syncInterval, 
        sheetUrl: sheetUrl || '',
        updatedAt: new Date(),
        lastSyncAt: existingSettings.lastSyncAt || null,
        syncInProgress: syncInProgress !== undefined ? syncInProgress : existingSettings.syncInProgress,
        syncStartedAt: syncStartedAt !== undefined ? syncStartedAt : existingSettings.syncStartedAt
      };
    } else {
      // Створюємо нові налаштування
      const newSettings: SyncSettings = {
        autoSyncEnabled,
        syncInterval,
        sheetUrl: sheetUrl || '',
        lastSyncAt: null,
        syncInProgress: syncInProgress !== undefined ? syncInProgress : false,
        syncStartedAt: syncStartedAt !== undefined ? syncStartedAt : null,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      const result = await db.collection('syncsettings').insertOne(newSettings);
      settings = { ...newSettings, _id: result.insertedId };
    }

    return NextResponse.json({
      message: 'Налаштування успішно оновлено',
      id: settings._id,
      autoSyncEnabled: settings.autoSyncEnabled,
      syncInterval: settings.syncInterval,
      sheetUrl: settings.sheetUrl || '',
      lastSyncAt: settings.lastSyncAt,
      updatedAt: settings.updatedAt,
    });
  } catch (error: any) {
    console.error('Помилка оновлення налаштувань синхронізації:', error);
    return NextResponse.json({
      error: 'Помилка оновлення налаштувань',
      details: error.message
    }, { status: 500 });
  }
}
