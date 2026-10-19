import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { normalizeXmlFilters } from '../../../../lib/xml-export-generator';

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string; linkId: string }> }
) {
  const params = await context.params;
  const { id, linkId } = params;

  try {
    const body = await req.json();
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    if (!ObjectId.isValid(linkId)) {
      return NextResponse.json({ error: 'Invalid link id' }, { status: 400 });
    }

    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {
      name: body.name,
      description: body.description,
      customBaseUrl: body.customBaseUrl,
      filters: normalizeXmlFilters(body.filters), // Нормалізуємо фільтри при оновленні
      updatedAt: new Date()
    };

    const result = await db.collection('xmlExportLinks').updateOne(
      { _id: new ObjectId(linkId), configId: id },
      { $set: updateData }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: 'Link not found' }, { status: 404 });
    }

    console.log('XML export link updated successfully');

    return NextResponse.json({
      success: true,
      message: 'Link updated'
    });
  } catch (error) {
    console.error('Error updating XML export link:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({
      error: 'Error updating link',
      details: errorMessage
    }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; linkId: string }> }
) {
  const params = await context.params;
  const { id, linkId } = params;

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    if (!ObjectId.isValid(linkId)) {
      return NextResponse.json({ error: 'Invalid link id' }, { status: 400 });
    }

    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const result = await db.collection('xmlExportLinks').deleteOne({ _id: new ObjectId(linkId), configId: id });

    if (result.deletedCount === 0) {
      return NextResponse.json({ error: 'Link not found' }, { status: 404 });
    }

    console.log('XML export link deleted successfully');

    return NextResponse.json({
      success: true,
      message: 'Link deleted'
    });
  } catch (error) {
    console.error('Error deleting XML export link:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({
      error: 'Error deleting link',
      details: errorMessage
    }, { status: 500 });
  }
}
