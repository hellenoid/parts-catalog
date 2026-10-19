import { NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import { ObjectId } from 'mongodb';

export const maxDuration = 300;
export const runtime = 'nodejs';

export async function GET() {
  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    // Отримуємо всі активні конфігурації
    const configs = await db.collection('xmlExportConfigs').find({}).toArray();

    if (configs.length === 0) {
      return NextResponse.json({ message: 'No XML export configs found' });
    }

    // Запускаємо оновлення для кожної конфігурації
    const results = await Promise.allSettled(
      configs.map(async (config: any) => {
        try {
          const response = await fetch(
            `${process.env.VERCEL_URL || 'http://localhost:3000'}/api/xml-export-config/${config._id.toString()}/refresh`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
            }
          );
          if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            return { configId: config._id.toString(), error: error.error || 'Failed' };
          }
          return { configId: config._id.toString(), success: true };
        } catch (error) {
          return { configId: config._id.toString(), error: String(error) };
        }
      })
    );

    return NextResponse.json({
      message: 'XML export refresh triggered for all configs',
      total: configs.length,
      results,
    });
  } catch (error) {
    console.error('Error in XML export cron:', error);
    return NextResponse.json({ error: 'Error triggering refresh' }, { status: 500 });
  }
}
