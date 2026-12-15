import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { invalidateConfigCache } from '../../lib/xml-export-generator';
import { deleteAllXmlFilesForConfig } from '../../lib/blob-storage';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const { id } = params;
  
  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(id) });

    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    // Серіалізуємо ObjectId
    const serializedConfig = {
      ...config,
      _id: config._id.toString()
    };

    return NextResponse.json({ config: serializedConfig });
  } catch (error) {
    console.error('Error fetching XML export config:', error);
    return NextResponse.json({ error: 'Error fetching config' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const { id } = params;
  
  try {
    const config = await req.json();
    console.log('Updating XML export config:', id, config);
    
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
    
    const dataToUpdate = {
      ...config,
      updatedAt: new Date()
    };
    
    // Видаляємо _id з даних для оновлення
    const { _id, ...updateData } = dataToUpdate;
    
    const result = await db.collection('xmlExportConfigs').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    if (result.matchedCount === 0) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    // Інвалідуємо кеш при оновленні конфігурації
    await invalidateConfigCache(id);

    console.log('XML export configuration updated successfully');
    
    // Отримуємо оновлений документ
    const updatedConfig = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(id) });
    
    // Серіалізуємо ObjectId
    const serializedConfig = updatedConfig ? {
      ...updatedConfig,
      _id: updatedConfig._id.toString()
    } : updatedConfig;
    
    return NextResponse.json({ 
      success: true, 
      config: serializedConfig,
      message: 'Configuration updated'
    });
  } catch (error) {
    console.error('Error updating XML export config:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ 
      error: 'Error updating config',
      details: errorMessage 
    }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const { id } = params;

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    // Отримуємо конфігурацію перед видаленням для отримання назви
    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(id) });
    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    const configName = config.name || 'unnamed';

    // Видаляємо всі пов'язані посилання
    const linksResult = await db.collection('xmlExportLinks').deleteMany({ configId: id });
    console.log(`[xml-export-config] Deleted ${linksResult.deletedCount} links for config ${id}`);

    // Видаляємо всі jobs для цієї конфігурації
    const jobsResult = await db.collection('xmlExportJobs').deleteMany({ configId: id });
    console.log(`[xml-export-config] Deleted ${jobsResult.deletedCount} jobs for config ${id}`);

    // Інвалідуємо кеш (memory + MongoDB/disk cache + blob за поточною назвою)
    // Поки конфігурація ще існує в БД — invalidateConfigCache шукає її за id
    try {
      await invalidateConfigCache(id);
      console.log(`[xml-export-config] Cache invalidated for config ${id}`);
    } catch (error) {
      console.warn(`[xml-export-config] Failed to invalidate cache for config ${id}:`, error);
    }

    // Видаляємо кеш для цієї конфігурації
    try {
      await db.collection('xmlExportCache').deleteMany({ configId: id });
      console.log(`[xml-export-config] Deleted cache for config ${id}`);
    } catch (error) {
      console.warn(`[xml-export-config] Failed to delete cache for config ${id}:`, error);
    }

    // Видаляємо всі файли з Blob Storage (включно зі старими назвами конфіга)
    try {
      const deletedFiles = await deleteAllXmlFilesForConfig(id);
      console.log(`[xml-export-config] Deleted ${deletedFiles} Blob Storage files for config ${id}`);
    } catch (error) {
      console.warn(`[xml-export-config] Failed to delete Blob Storage files for config ${id}:`, error);
    }

    // Видаляємо саму конфігурацію
    const result = await db.collection('xmlExportConfigs').deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    console.log(`[xml-export-config] Configuration ${id} (${configName}) deleted successfully with all related data`);

    return NextResponse.json({
      success: true,
      message: 'Configuration deleted with all related data',
      deletedLinks: linksResult.deletedCount,
      deletedJobs: jobsResult.deletedCount,
    });
  } catch (error) {
    console.error('Error deleting XML export config:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({
      error: 'Error deleting config',
      details: errorMessage
    }, { status: 500 });
  }
}
