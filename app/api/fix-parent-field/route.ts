import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';

/**
 * Скрипт для видалення parentField з існуючих конфігурацій
 * POST /api/fix-parent-field
 */
export async function POST() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    console.log('[fix-parent-field] Starting cleanup...');

    // Отримуємо всі конфігурації
    const configs = await db.collection('xmlExportConfigs').find({}).toArray();

    let updatedCount = 0;

    for (const config of configs) {
      if (!config.fieldMappings) continue;

      const hasParentField = config.fieldMappings.some((m: any) => m.parentField);

      if (hasParentField) {
        const updatedMappings = config.fieldMappings.map((m: any) => {
          const { parentField, ...rest } = m;
          return rest;
        });

        await db.collection('xmlExportConfigs').updateOne(
          { _id: config._id },
          {
            $set: {
              fieldMappings: updatedMappings,
              updatedAt: new Date()
            }
          }
        );

        updatedCount++;
        console.log(`[fix-parent-field] Updated config: ${config.name || config._id}`);
      }
    }

    console.log(`[fix-parent-field] Completed: ${updatedCount} configs updated`);

    return NextResponse.json({
      success: true,
      message: `Оновлено ${updatedCount} конфігурацій`,
      updatedCount
    });
  } catch (error) {
    console.error('[fix-parent-field] Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({
      error: 'Error fixing parent field',
      details: errorMessage
    }, { status: 500 });
  }
}
