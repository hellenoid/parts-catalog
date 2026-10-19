import { NextResponse } from 'next/server';
import { invalidateConfigCache } from '../../../lib/xml-export-generator';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    await invalidateConfigCache(id);

    return NextResponse.json({
      success: true,
      message: 'Кеш конфігурації очищено',
    });
  } catch (error) {
    console.error('Error clearing config cache:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error clearing cache', details }, { status: 500 });
  }
}
