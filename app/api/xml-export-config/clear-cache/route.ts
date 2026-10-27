import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { cleanupOldFiles, clearConfigFiles } from '../../../lib/blob-storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Очищає кеш XML фідів
 * GET /api/xml-export-config/clear-cache - очищає всі застарілі файли (старіші за 1 годину)
 * DELETE /api/xml-export-config/clear-cache?configId=xxx - очищає конкретну конфігурацію
 */
export async function GET(req: Request) {
  try {
    const deleted = await cleanupOldFiles();
    return NextResponse.json({
      success: true,
      message: `Очищено ${deleted} застарілих файлів`,
      deleted,
    });
  } catch (error) {
    console.error('Error clearing cache:', error);
    return NextResponse.json(
      {
        error: 'Failed to clear cache',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const configId = url.searchParams.get('configId');

  if (!configId) {
    return NextResponse.json(
      { error: 'configId is required' },
      { status: 400 }
    );
  }

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    const config = await db.collection('xmlExportConfigs').findOne({
      _id: new ObjectId(configId),
    });

    if (!config) {
      return NextResponse.json(
        { error: 'Configuration not found' },
        { status: 404 }
      );
    }

    const configIdStr = String(config._id);
    const configName = config.name || 'unnamed';

    // Очищаємо файл в Blob Storage
    const deleted = await clearConfigFiles(configIdStr, configName);

    // Очищаємо джоби в MongoDB
    const jobDeleteResult = await db.collection('xmlExportJobs').deleteMany({
      configId: configIdStr,
    });

    return NextResponse.json({
      success: true,
      message: `Очищено конфігурацію ${configName}`,
      filesDeleted: deleted,
      jobsDeleted: jobDeleteResult.deletedCount,
    });
  } catch (error) {
    console.error('Error clearing config cache:', error);
    return NextResponse.json(
      {
        error: 'Failed to clear config cache',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
