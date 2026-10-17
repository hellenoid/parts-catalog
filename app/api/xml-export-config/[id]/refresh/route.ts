import { NextResponse } from 'next/server';
import { after } from 'next/server';
import { connectToDatabase } from '../../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import {
  generateXmlExport,
  type XmlExportFilters,
  getPartsDataVersion,
} from '../../../lib/xml-export-generator';

type JobStatus = 'queued' | 'running' | 'done' | 'error';

async function runRefreshJob(jobId: ObjectId, configId: string) {
  const db = await connectToDatabase();
  if (!db) {
    return;
  }

  try {
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      { $set: { status: 'running' as JobStatus, startedAt: new Date(), updatedAt: new Date() } }
    );

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(configId) });
    if (!config) {
      throw new Error('Configuration not found');
    }

    // Повний XML для ручного завантаження
    // @ts-expect-error - Mongoose's Db type is compatible but has duplicate mongodb types
    const main = await generateXmlExport(db, config, undefined, { forceRefresh: true });

    // Усі активні публічні посилання (токени) цієї конфігурації
    const links = await db
      .collection('xmlExportLinks')
      .find({ configId, active: true })
      .toArray();

    for (const link of links) {
      const filters: XmlExportFilters | undefined = link.filters
        ? {
            limit: link.filters.limit,
            startFrom: link.filters.startFrom,
            endTo: link.filters.endTo,
            filterBy: link.filters.filterBy,
            filterValue: link.filters.filterValue,
          }
        : undefined;
      // @ts-expect-error - Mongoose's Db type is compatible but has duplicate mongodb types
      await generateXmlExport(db, config, filters, { forceRefresh: true });
    }

    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      {
        $set: {
          status: 'done' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          bytes: Buffer.byteLength(main.xml),
          linksRefreshed: links.length,
          dataVersion: main.dataVersion,
          error: null,
        },
      }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('XML refresh job failed:', error);
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      {
        $set: {
          status: 'error' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          error: message,
        },
      }
    );
  }
}

/** Статус останнього джоба оновлення + інформація про зміни даних */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    const job = await db
      .collection('xmlExportJobs')
      .find({ configId: id })
      .sort({ createdAt: -1 })
      .limit(1)
      .next();

    // Отримуємо інформацію про останню зміну даних в базі
    const partsCol = db.collection('parts');
    const sample = await partsCol.findOne({}, { projection: { _id: 1 } });
    const target = sample ? partsCol : db.collection('partreferences');

    const [newestUpdated, partsCount] = await Promise.all([
      target
        .find(
          { updatedAt: { $exists: true, $ne: null } },
          { projection: { updatedAt: 1 } }
        )
        .sort({ updatedAt: -1 })
        .limit(1)
        .toArray(),
      target.estimatedDocumentCount(),
    ]);

    const lastDataUpdate = newestUpdated[0]?.updatedAt || null;

    if (!job) {
      return NextResponse.json({
        job: null,
        lastDataUpdate,
        partsCount,
      });
    }

    return NextResponse.json({
      job: {
        ...job,
        _id: job._id.toString(),
      },
      lastDataUpdate,
      partsCount,
    });
  } catch (error) {
    console.error('Error fetching XML refresh job:', error);
    return NextResponse.json({ error: 'Error fetching job status' }, { status: 500 });
  }
}

/** Запуск фонового оновлення XML на сервері (можна закрити сторінку) */
export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid configuration id' }, { status: 400 });
    }

    const db = await connectToDatabase();
    if (!db) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 });
    }

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(id) });
    if (!config) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 });
    }

    const existing = await db.collection('xmlExportJobs').findOne({
      configId: id,
      status: { $in: ['queued', 'running'] },
    });

    if (existing) {
      return NextResponse.json({
        success: true,
        alreadyRunning: true,
        message: 'Оновлення вже виконується на сервері',
        job: { ...existing, _id: existing._id.toString() },
      });
    }

    const now = new Date();
    const insert = await db.collection('xmlExportJobs').insertOne({
      configId: id,
      configName: config.name || '',
      status: 'queued' as JobStatus,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      finishedAt: null,
      error: null,
    });

    const jobId = insert.insertedId;

    // Виконується після відповіді клієнту — можна закривати сторінку / ПК (на хостингу)
    after(async () => {
      await runRefreshJob(jobId, id);
    });

    return NextResponse.json({
      success: true,
      alreadyRunning: false,
      message: 'Оновлення XML запущено на сервері. Можна закрити сторінку.',
      job: {
        _id: jobId.toString(),
        configId: id,
        status: 'queued',
        createdAt: now.toISOString(),
      },
    });
  } catch (error) {
    console.error('Error starting XML refresh job:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error starting refresh', details }, { status: 500 });
  }
}
