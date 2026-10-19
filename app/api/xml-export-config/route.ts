import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { invalidateConfigCache } from '../lib/xml-export-generator';

export async function GET() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      console.error('Database connection failed');
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    // Перевіряємо, чи існує колекція
    const collections = await db.listCollections().toArray();
    const collectionExists = collections.some(c => c.name === 'xmlExportConfigs');

    if (!collectionExists) {
      console.log('Collection xmlExportConfigs does not exist, returning empty array');
      return NextResponse.json({ configs: [] });
    }

    const configs = await db.collection('xmlExportConfigs').find({}).sort({ updatedAt: -1 }).toArray();

    console.log('Fetched XML export configs:', configs.length);

    // Конвертуємо ObjectId в строку для серіалізації
    const serializedConfigs = configs.map(config => ({
      ...config,
      _id: config._id.toString()
    }));

    return NextResponse.json({ configs: serializedConfigs });
  } catch (error) {
    console.error('Error fetching XML export configs:', error);
    return NextResponse.json({ error: 'Error fetching configs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const config = await req.json();
    console.log('Creating XML export config:', config);
    
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
    
    // Видаляємо _id якщо є, оскільки він буде створений автоматично
    const { _id, ...configData } = config;
    
    const now = new Date();
    const dataToInsert = {
      ...configData,
      createdAt: now,
      updatedAt: now
    };
    
    const result = await db.collection('xmlExportConfigs').insertOne(dataToInsert);

    // Інвалідуємо кеш при створенні конфігурації (на випадок якщо був старий кеш з тим же ID)
    await invalidateConfigCache(result.insertedId.toString());

    console.log('XML export configuration created successfully:', result.insertedId);
    
    // Отримуємо створений документ
    const createdConfig = await db.collection('xmlExportConfigs').findOne({ _id: result.insertedId });
    
    // Серіалізуємо ObjectId
    const serializedConfig = createdConfig ? {
      ...createdConfig,
      _id: createdConfig._id.toString()
    } : createdConfig;
    
    return NextResponse.json({ 
      success: true, 
      config: serializedConfig,
      _id: result.insertedId.toString(),
      message: 'Configuration created'
    });
  } catch (error) {
    console.error('Error creating XML export config:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ 
      error: 'Error creating config',
      details: errorMessage 
    }, { status: 500 });
  }
}
