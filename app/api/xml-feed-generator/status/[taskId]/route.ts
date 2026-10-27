import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';

export const maxDuration = 10;
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Endpoint для перевірки статусу асинхронного завдання
 * Використовується GitHub Actions для чекання завершення
 *
 * Usage:
 * GET /api/xml-feed-generator/status/[taskId]
 *
 * Cron Job авторизація: Bearer {CRON_SECRET}
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  // Перевірка авторизації
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'CRON_SECRET not configured' },
      { status: 500 }
    );
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const { taskId } = await params;

  try {
    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json(
        { error: 'Database connection failed' },
        { status: 500 }
      );
    }

    const task = await db.collection('xmlExportTasks').findOne({
      _id: new ObjectId(taskId),
    });

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      taskId: task._id,
      status: task.status,
      progress: task.progress,
      createdAt: task.createdAt,
      startedAt: task.startedAt,
      finishedAt: task.finishedAt,
      configsToProcess: task.configsToProcess,
      results: task.results || [],
      error: task.error,
      totalDuration: task.totalDuration,
    });
  } catch (error) {
    console.error('[xml-feed-gen-status] Error:', error);
    return NextResponse.json(
      {
        error: 'Failed to get task status',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
