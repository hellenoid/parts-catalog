import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { invalidateConfigCache } from '../../lib/xml-export-generator';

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
    
    const result = await db.collection('xmlExportConfigs').deleteOne({ _id: new ObjectId(id) });
    
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }
    
    console.log('XML export configuration deleted successfully');
    
    return NextResponse.json({ 
      success: true, 
      message: 'Configuration deleted'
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
