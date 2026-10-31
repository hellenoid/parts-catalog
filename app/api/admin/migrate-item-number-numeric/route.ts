import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    console.log('[migration] Starting itemNumberNumeric migration...');

    const partsCollection = db.collection('parts');

    // Отримуємо загальну кількість документів без itemNumberNumeric
    const totalToMigrate = await partsCollection.countDocuments({
      itemNumberNumeric: { $exists: false }
    });

    console.log(`[migration] Found ${totalToMigrate} documents to migrate`);

    if (totalToMigrate === 0) {
      return NextResponse.json({
        success: true,
        message: 'No documents to migrate. Migration complete.',
        processed: 0
      });
    }

    let processed = 0;
    const batchSize = 1000;

    // Обробляємо батчами
    const cursor = partsCollection.find({
      itemNumberNumeric: { $exists: false }
    }).batchSize(batchSize);

    for await (const part of cursor) {
      const itemNumber = part.itemNumber || '';
      const numericValue = parseInt(itemNumber.replace(/\D/g, ''), 10);
      const itemNumberNumeric = isNaN(numericValue) ? 0 : numericValue;

      await partsCollection.updateOne(
        { _id: part._id },
        { $set: { itemNumberNumeric } }
      );

      processed++;

      if (processed % 1000 === 0) {
        console.log(`[migration] Processed ${processed}/${totalToMigrate} documents`);
      }
    }

    console.log(`[migration] Migration complete. Processed ${processed} documents.`);

    return NextResponse.json({
      success: true,
      message: `Migration complete. Processed ${processed} documents.`,
      processed
    });
  } catch (error) {
    console.error('[migration] Migration failed:', error);
    return NextResponse.json({
      error: 'Migration failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
