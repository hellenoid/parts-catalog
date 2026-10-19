import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import { ObjectId } from 'mongodb';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const action = searchParams.get('action');

    if (!id) {
      return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(id) });

    if (!config) {
      return NextResponse.json({ error: 'Config not found' }, { status: 404 });
    }

    if (action === 'remove-nameua-fallback') {
      // Видаляємо nameUa з конфігурації, оскільки oe_nameUA має fallback
      const updatedMappings = config.fieldMappings.map((mapping: any) => {
        if (mapping.targetField === 'description' && mapping.sourceFields) {
          return {
            ...mapping,
            sourceFields: mapping.sourceFields.filter((field: string) => field !== 'nameUa')
          };
        }
        return mapping;
      });

      await db.collection('xmlExportConfigs').updateOne(
        { _id: new ObjectId(id) },
        { $set: { fieldMappings: updatedMappings, updatedAt: new Date() } }
      );

      return NextResponse.json({
        success: true,
        message: 'Removed nameUa fallback (oe_nameUA has built-in fallback)',
        updatedMappings
      });
    }

    return NextResponse.json({ error: 'Missing action parameter' }, { status: 400 });
  } catch (error) {
    console.error('Error fixing config:', error);
    return NextResponse.json({ error: 'Error fixing config' }, { status: 500 });
  }
}
