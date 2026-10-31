/**
 * Migration script to populate itemNumberNumeric field for existing parts
 * Run with: npx ts-node scripts/migrate-item-number-numeric.ts
 */

import dotenv from 'dotenv';
import { connectToDatabase } from '../app/api/lib/mongodb';

// Load environment variables from .env file
dotenv.config();

async function migrateItemNumberNumeric() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      throw new Error('Database connection failed');
    }

    console.log('[migration] Starting itemNumberNumeric migration...');

    const partsCollection = db.collection('parts');

    // Отримуємо загальну кількість документів без itemNumberNumeric
    const totalToMigrate = await partsCollection.countDocuments({
      itemNumberNumeric: { $exists: false }
    });

    console.log(`[migration] Found ${totalToMigrate} documents to migrate`);

    if (totalToMigrate === 0) {
      console.log('[migration] No documents to migrate. Migration complete.');
      return;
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
  } catch (error) {
    console.error('[migration] Migration failed:', error);
    process.exit(1);
  }
}

migrateItemNumberNumeric();
