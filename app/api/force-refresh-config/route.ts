import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { invalidateConfigCache } from '../lib/xml-export-generator';

/**
 * Примусове оновлення конфігурації та очищення всіх кешів
 * POST /api/force-refresh-config?configId=xxx
 */
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const configId = url.searchParams.get('configId');

    if (!configId) {
      return NextResponse.json({ error: 'configId is required' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    console.log(`[force-refresh] Processing config: ${configId}`);

    // Отримуємо конфігурацію
    const config = await db.collection('xmlExportConfigs').findOne({
      _id: new ObjectId(configId)
    });

    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    // Примусово оновлюємо updatedAt
    await db.collection('xmlExportConfigs').updateOne(
      { _id: new ObjectId(configId) },
      { $set: { updatedAt: new Date() } }
    );

    // Інвалідуємо кеш
    await invalidateConfigCache(configId);

    console.log(`[force-refresh] Config ${config.name || configId} refreshed`);

    return NextResponse.json({
      success: true,
      message: 'Конфігурація оновлена, кеш очищено',
      configName: config.name
    });
  } catch (error) {
    console.error('[force-refresh] Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({
      error: 'Error refreshing config',
      details: errorMessage
    }, { status: 500 });
  }
}
