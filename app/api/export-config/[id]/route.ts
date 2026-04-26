import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { ObjectId } from 'mongodb';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const db = await connectToDatabase();
    const config = await db.collection('exportConfigs').findOne({ _id: new ObjectId(params.id) as any });
    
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
    console.error('Error fetching export config:', error);
    return NextResponse.json({ error: 'Error fetching config' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const config = await req.json();
    const { _id, id, ...updateData } = config;
    
    const db = await connectToDatabase();
    const result = await db.collection('exportConfigs').updateOne(
      { _id: new ObjectId(params.id) as any },
      { $set: { ...updateData, updatedAt: new Date() } }
    );
    
    if (result.matchedCount === 0) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }
    
    return NextResponse.json({ success: true, message: 'Configuration updated' });
  } catch (error) {
    console.error('Error updating export config:', error);
    return NextResponse.json({ error: 'Error updating config' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params;
  try {
    const db = await connectToDatabase();
    const result = await db.collection('exportConfigs').deleteOne({ _id: new ObjectId(params.id) as any });
    
    if (result.deletedCount === 0) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }
    
    return NextResponse.json({ success: true, message: 'Configuration deleted' });
  } catch (error) {
    console.error('Error deleting export config:', error);
    return NextResponse.json({ error: 'Error deleting config' }, { status: 500 });
  }
}

