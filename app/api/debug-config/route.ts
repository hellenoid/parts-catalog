import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { ObjectId } from 'mongodb';

/**
 * Дебаг ендпоінт для перегляду конфігурації
 * GET /api/debug-config?configId=xxx
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const configId = url.searchParams.get('configId');

    if (!configId) {
      // Повертаємо всі конфігурації якщо ID не вказано
      const db = await connectToDatabase();
      if (!db) {
        return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
      }

      const configs = await db.collection('xmlExportConfigs').find({}).toArray();

      return NextResponse.json({
        configs: configs.map(c => ({
          _id: c._id.toString(),
          name: c.name,
          fieldMappingsCount: c.fieldMappings?.length || 0,
          hasParentField: c.fieldMappings?.some((m: any) => m.parentField) || false,
          updatedAt: c.updatedAt
        }))
      });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    const config = await db.collection('xmlExportConfigs').findOne({
      _id: new ObjectId(configId)
    });

    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    // Перевіряємо кожне поле на parentField
    const fieldMappingsWithParent = config.fieldMappings?.map((m: any) => ({
      targetField: m.targetField,
      parentField: m.parentField
    }));

    return NextResponse.json({
      config: {
        _id: config._id.toString(),
        name: config.name,
        updatedAt: config.updatedAt,
        fieldMappings: fieldMappingsWithParent
      }
    });
  } catch (error) {
    console.error('[debug-config] Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({
      error: 'Error fetching config',
      details: errorMessage
    }, { status: 500 });
  }
}
