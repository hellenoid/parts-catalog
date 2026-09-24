import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';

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

    const template = await db.collection('marketplaceTemplates').findOne({ _id: new ObjectId(id) });

    if (!template) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }

    // Серіалізуємо ObjectId
    const serializedTemplate = {
      ...template,
      _id: template._id.toString()
    };

    return NextResponse.json({ template: serializedTemplate });
  } catch (error) {
    console.error('Error fetching marketplace template:', error);
    return NextResponse.json({ error: 'Error fetching template' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  const { id } = params;
  
  try {
    const template = await req.json();
    console.log('Updating marketplace template:', id, template);
    
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }
    
    const dataToUpdate = {
      ...template,
      updatedAt: new Date()
    };
    
    // Видаляємо _id з даних для оновлення
    const { _id, ...updateData } = dataToUpdate;
    
    const result = await db.collection('marketplaceTemplates').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    if (result.matchedCount === 0) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }
    
    console.log('Marketplace template updated successfully');
    
    // Отримуємо оновлений документ
    const updatedTemplate = await db.collection('marketplaceTemplates').findOne({ _id: new ObjectId(id) });
    
    // Серіалізуємо ObjectId
    const serializedTemplate = updatedTemplate ? {
      ...updatedTemplate,
      _id: updatedTemplate._id.toString()
    } : updatedTemplate;
    
    return NextResponse.json({ 
      success: true, 
      template: serializedTemplate,
      message: 'Template updated'
    });
  } catch (error) {
    console.error('Error updating marketplace template:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ 
      error: 'Error updating template',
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
    
    const result = await db.collection('marketplaceTemplates').deleteOne({ _id: new ObjectId(id) });
    
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }
    
    console.log('Marketplace template deleted successfully');
    
    return NextResponse.json({ 
      success: true, 
      message: 'Template deleted'
    });
  } catch (error) {
    console.error('Error deleting marketplace template:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ 
      error: 'Error deleting template',
      details: errorMessage 
    }, { status: 500 });
  }
}
