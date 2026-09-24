import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';

export async function POST() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    // Перевіряємо, чи існує шаблон Avtopro.ua
    const existingTemplate = await db.collection('marketplaceTemplates').findOne({ id: 'avtopro' });
    
    if (existingTemplate) {
      return NextResponse.json({ 
        success: true, 
        message: 'Template already exists',
        template: { ...existingTemplate, _id: existingTemplate._id.toString() }
      });
    }

    // Створюємо шаблон Avtopro.ua
    const now = new Date();
    const avtoproTemplate = {
      id: 'avtopro',
      name: 'Avtopro.ua',
      description: 'Шаблон для маркетплейсу Avtopro.ua',
      rootElement: 'products',
      itemElement: 'product',
      fieldMappings: [
        { 
          targetField: 'brand',
          targetLabel: 'Виробник',
          targetDescription: 'Назва бренду або виробника запчастини',
          sourceFields: ['brand'], // Логіка fallback вшита в API
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'text' as const
        },
        { 
          targetField: 'article',
          targetLabel: 'Код запчастини',
          targetDescription: 'Унікальний номер запчастини',
          sourceFields: ['manufacturerNumber'],
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'text' as const
        },
        { 
          targetField: 'price',
          targetLabel: 'Ціна',
          targetDescription: 'Ціна запчастини',
          sourceFields: ['price'],
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'number' as const
        },
        { 
          targetField: 'quantity',
          targetLabel: 'Кількість',
          targetDescription: 'Кількість товару в наявності',
          sourceFields: ['availability.free'],
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'number' as const
        },
        { 
          targetField: 'description',
          targetLabel: 'Опис товару',
          targetDescription: 'Детальний опис товару для покупця',
          sourceFields: ['nameUA'],
          mergeStrategy: 'first' as const,
          required: false,
          dataType: 'text' as const
        },
        { 
          targetField: 'image',
          targetLabel: 'Зображення',
          targetDescription: 'URL зображення товару',
          sourceFields: ['images'],
          mergeStrategy: 'first' as const,
          required: false,
          dataType: 'image' as const
        },
        { 
          targetField: 'condition',
          targetLabel: 'Стан',
          targetDescription: 'Стан запчастини: Нова чи БУ (якщо нова, то поле порожнє)',
          sourceFields: ['condition'],
          mergeStrategy: 'first' as const,
          required: false,
          dataType: 'text' as const
        }
      ],
      xmlFields: [
        {
          targetField: 'brand',
          targetLabel: 'Виробник',
          targetDescription: 'Назва бренду або виробника запчастини',
          required: true,
          dataType: 'text'
        },
        {
          targetField: 'article',
          targetLabel: 'Код запчастини',
          targetDescription: 'Унікальний номер запчастини',
          required: true,
          dataType: 'text'
        },
        {
          targetField: 'price',
          targetLabel: 'Ціна',
          targetDescription: 'Ціна запчастини',
          required: true,
          dataType: 'number'
        },
        {
          targetField: 'quantity',
          targetLabel: 'Кількість',
          targetDescription: 'Кількість товару в наявності',
          required: true,
          dataType: 'number'
        },
        {
          targetField: 'description',
          targetLabel: 'Опис товару',
          targetDescription: 'Детальний опис товару для покупця (можна комбінувати назву, марку, модель)',
          required: false,
          dataType: 'text'
        },
        {
          targetField: 'image',
          targetLabel: 'Зображення',
          targetDescription: 'URL зображення товару',
          required: false,
          dataType: 'image'
        },
        {
          targetField: 'condition',
          targetLabel: 'Стан',
          targetDescription: 'Стан запчастини: Нова чи БУ (якщо нова, то поле порожнє)',
          required: false,
          dataType: 'text'
        }
      ],
      createdAt: now,
      updatedAt: now
    };

    const result = await db.collection('marketplaceTemplates').insertOne(avtoproTemplate);
    
    console.log('Avtopro.ua template initialized successfully:', result.insertedId);
    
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
      message: 'Template initialized'
    });
  } catch (error) {
    console.error('Error initializing marketplace template:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ 
      error: 'Error initializing template',
      details: errorMessage 
    }, { status: 500 });
  }
}
