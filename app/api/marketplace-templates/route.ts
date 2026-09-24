import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';

export async function GET() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      console.error('Database connection failed');
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    // Перевіряємо, чи існує колекція
    const collections = await db.listCollections().toArray();
    const collectionExists = collections.some(c => c.name === 'marketplaceTemplates');

    if (!collectionExists) {
      console.log('Collection marketplaceTemplates does not exist, returning empty array');
      return NextResponse.json({ templates: [] });
    }

    const templates = await db.collection('marketplaceTemplates').find({}).sort({ name: 1 }).toArray();

    console.log('Fetched marketplace templates:', templates.length);

    // Конвертуємо ObjectId в строку для серіалізації
    const serializedTemplates = templates.map(template => ({
      ...template,
      _id: template._id.toString()
    }));

    return NextResponse.json({ templates: serializedTemplates });
  } catch (error) {
    console.error('Error fetching marketplace templates:', error);
    return NextResponse.json({ error: 'Error fetching templates' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const template = await req.json();
    console.log('Creating marketplace template:', template);
    
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
    
    // Видаляємо _id якщо є, оскільки він буде створений автоматично
    const { _id, ...templateData } = template;
    
    const now = new Date();
    const dataToInsert = {
      ...templateData,
      createdAt: now,
      updatedAt: now
    };
    
    const result = await db.collection('marketplaceTemplates').insertOne(dataToInsert);
    
    console.log('Marketplace template created successfully:', result.insertedId);
    
    // Отримуємо створений документ
    const createdTemplate = await db.collection('marketplaceTemplates').findOne({ _id: result.insertedId });
    
    // Серіалізуємо ObjectId
    const serializedTemplate = createdTemplate ? {
      ...createdTemplate,
      _id: createdTemplate._id.toString()
    } : createdTemplate;
    
    return NextResponse.json({ 
      success: true, 
      template: serializedTemplate,
      _id: result.insertedId.toString(),
      message: 'Template created'
    });
  } catch (error) {
    console.error('Error creating marketplace template:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ 
      error: 'Error creating template',
      details: errorMessage 
    }, { status: 500 });
  }
}
