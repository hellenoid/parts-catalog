import { NextResponse } from 'next/server';
import { invalidateXmlExportCache } from '../../lib/xml-export-generator';

export async function POST() {
  try {
    await invalidateXmlExportCache();

    return NextResponse.json({
      success: true,
      message: 'Весь кеш XML експорту очищено',
    });
  } catch (error) {
    console.error('Error invalidating global cache:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error invalidating cache', details }, { status: 500 });
  }
}
