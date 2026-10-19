import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';

export async function POST() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    const now = new Date();
    const avtoproTemplate = {
      id: 'avtopro',
      name: 'Avtopro.ua',
      description: 'Шаблон для маркетплейсу Avtopro.ua. Опис пріоритетно береться з part-references (OE база) при збігу manufacturerNumber',
      rootElement: 'products',
      itemElement: 'product',
      fieldMappings: [
        {
          targetField: 'brand',
          targetLabel: 'Виробник',
          targetDescription: 'Назва бренду або виробника запчастини',
          sourceFields: ['manufacturer'],
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'text' as const,
          allowedSources: ['manufacturer']
        },
        {
          targetField: 'article',
          targetLabel: 'Код запчастини',
          targetDescription: 'Унікальний номер запчастини',
          sourceFields: ['manufacturerNumber'],
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'text' as const,
          allowedSources: ['manufacturerNumber']
        },
        {
          targetField: 'price',
          targetLabel: 'Ціна',
          targetDescription: 'Ціна запчастини',
          sourceFields: ['price'],
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'number' as const,
          allowedSources: ['price']
        },
        {
          targetField: 'quantity',
          targetLabel: 'Кількість',
          targetDescription: 'Кількість товару в наявності',
          sourceFields: ['availability.free'],
          mergeStrategy: 'first' as const,
          required: true,
          dataType: 'number' as const,
          allowedSources: ['availability.free']
        },
        {
          targetField: 'description',
          targetLabel: 'Опис товару',
          targetDescription: 'Опис товару. Пріоритет: OE база (oe_nameUA) → назва з каталогу. Тег всередині <details>, окремо від зображення.',
          sourceFields: ['oe_nameUA', 'nameUA', 'name'],
          mergeStrategy: 'first' as const,
          required: false,
          optional: false,
          dataType: 'text' as const,
          allowedSources: ['oe_nameUA', 'oe_name', 'name', 'nameUA', 'nameRU', 'donorNumber', 'make', 'model'],
          parentField: 'details'
        },
        {
          targetField: 'image',
          targetLabel: 'Зображення',
          targetDescription: 'URL зображення товару. Не впливає на поле description.',
          sourceFields: ['images'],
          mergeStrategy: 'first' as const,
          required: false,
          optional: true,
          dataType: 'image' as const,
          allowedSources: ['images'],
          parentField: 'details'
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
          targetDescription: 'Опис товару',
          required: false,
          dataType: 'text'
        },
        {
          targetField: 'image',
          targetLabel: 'Зображення',
          targetDescription: 'URL зображення товару',
          required: false,
          dataType: 'image'
        }
      ],
      createdAt: now,
      updatedAt: now
    };

    const result = await db.collection('marketplaceTemplates').findOneAndUpdate(
      { id: 'avtopro' },
      {
        $set: {
          name: avtoproTemplate.name,
          description: avtoproTemplate.description,
          rootElement: avtoproTemplate.rootElement,
          itemElement: avtoproTemplate.itemElement,
          fieldMappings: avtoproTemplate.fieldMappings,
          xmlFields: avtoproTemplate.xmlFields,
          updatedAt: now
        },
        $setOnInsert: {
          id: 'avtopro',
          createdAt: now
        }
      },
      { upsert: true, returnDocument: 'after' }
    );

    const saved = result;
    console.log('Avtopro.ua template upserted successfully:', saved?._id);

    const serializedTemplate = saved
      ? { ...saved, _id: saved._id.toString() }
      : null;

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
