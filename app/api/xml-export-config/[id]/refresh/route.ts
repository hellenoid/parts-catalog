import { NextResponse } from 'next/server';
import { after } from 'next/server';
import { connectToDatabase } from '../../../../lib/mongodb';
import type { Db } from 'mongodb';
import { ObjectId } from 'mongodb';
import {
  generateXmlExport,
  type XmlExportFilters,
  XmlExportAbortedError,
  abortXmlGenerationsForConfig,
  normalizeXmlFilters,
} from '../../../lib/xml-export-generator';

/** Великі каталоги можуть генеруватися довго — дозволяємо фоновій задачі жити довше. */
export const maxDuration = 300; // 5 хвилин (максимум для hobby плану Vercel)
export const runtime = 'nodejs';

type JobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

const STALE_JOB_MS = 45 * 60 * 1000;
const HEARTBEAT_MS = 10_000;

type AbortMaps = {
  byJobId: Map<string, AbortController>;
  byConfigId: Map<string, AbortController>;
};

declare global {
  // eslint-disable-next-line no-var
  var __xmlRefreshAborts: AbortMaps | undefined;
}

/** Зберігаємо на globalThis — інакше Turbopack HMR губить Map і скасування «не бачить» джоб. */
function getAbortMaps(): AbortMaps {
  if (!globalThis.__xmlRefreshAborts) {
    globalThis.__xmlRefreshAborts = {
      byJobId: new Map(),
      byConfigId: new Map(),
    };
  }
  return globalThis.__xmlRefreshAborts;
}

class JobCancelledError extends Error {
  constructor() {
    super('Job cancelled');
    this.name = 'JobCancelledError';
  }
}

async function markStaleJobs(db: Db, configId?: string) {
  const cutoff = new Date(Date.now() - STALE_JOB_MS);
  const filter: Record<string, unknown> = {
    status: { $in: ['queued', 'running'] },
    updatedAt: { $lt: cutoff },
  };
  if (configId) filter.configId = configId;

  await db.collection('xmlExportJobs').updateMany(filter, {
    $set: {
      status: 'error' as JobStatus,
      finishedAt: new Date(),
      updatedAt: new Date(),
      error: 'Час очікування вичерпано (процес перервано на сервері)',
    },
  });
}

async function assertJobActive(db: Db, jobId: ObjectId, signal: AbortSignal) {
  if (signal.aborted) throw new JobCancelledError();

  const job = await db.collection('xmlExportJobs').findOne(
    { _id: jobId },
    { projection: { status: 1 } }
  );
  if (!job || job.status === 'cancelled') throw new JobCancelledError();
  if (job.status !== 'queued' && job.status !== 'running') {
    throw new JobCancelledError();
  }
}

function registerAbort(jobId: ObjectId, configId: string): AbortController {
  const maps = getAbortMaps();
  const jobKey = jobId.toString();

  const prev = maps.byConfigId.get(configId);
  if (prev && !prev.signal.aborted) {
    prev.abort();
  }

  const controller = new AbortController();
  maps.byJobId.set(jobKey, controller);
  maps.byConfigId.set(configId, controller);
  return controller;
}

function clearAbortRegistration(jobId: ObjectId, configId: string, controller: AbortController) {
  const maps = getAbortMaps();
  maps.byJobId.delete(jobId.toString());
  if (maps.byConfigId.get(configId) === controller) {
    maps.byConfigId.delete(configId);
  }
}

function abortConfigJobs(configId: string) {
  const maps = getAbortMaps();
  const controller = maps.byConfigId.get(configId);
  if (controller && !controller.signal.aborted) {
    controller.abort();
  }
  maps.byConfigId.delete(configId);
  if (controller) {
    for (const [jobKey, ctrl] of [...maps.byJobId.entries()]) {
      if (ctrl === controller) maps.byJobId.delete(jobKey);
    }
  }
}

async function runRefreshJob(jobId: ObjectId, configId: string, signal: AbortSignal) {
  const jobKey = jobId.toString();
  console.log(`[xml-refresh] start job=${jobKey} config=${configId}`);

  const controller = getAbortMaps().byJobId.get(jobKey);
  const db = await connectToDatabase();
  if (!db) {
    if (controller) clearAbortRegistration(jobId, configId, controller);
    return;
  }

  let heartbeat: ReturnType<typeof setInterval> | null = null;

  try {
    const claimed = await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'queued' },
      {
        $set: {
          status: 'running' as JobStatus,
          startedAt: new Date(),
          updatedAt: new Date(),
          progress: 'Завантаження конфігурації',
        },
      }
    );

    if (claimed.matchedCount === 0) {
      console.log(`[xml-refresh] job=${jobKey} not claimed (already cancelled or taken)`);
      return;
    }

    heartbeat = setInterval(() => {
      if (signal.aborted) return;
      void db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: 'running' },
        { $set: { updatedAt: new Date() } }
      );
    }, HEARTBEAT_MS);

    const jobDoc = await db.collection('xmlExportJobs').findOne({ _id: jobId });

    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(configId) });
    if (!config) {
      throw new Error('Configuration not found');
    }

    await assertJobActive(db, jobId, signal);

    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      {
        $set: {
          progress: 'Читання каталогу',
          updatedAt: new Date(),
        },
      }
    );

    console.log(`[xml-refresh] reading catalog job=${jobKey}`);

    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      {
        $set: {
          progress: 'Генерація XML',
          updatedAt: new Date(),
        },
      }
    );

    const main = await generateXmlExport(db, config, undefined, {
      forceRefresh: true,
      signal,
    });

    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      {
        $set: {
          progress: `XML готово (${(Buffer.byteLength(main.xml) / 1024 / 1024).toFixed(1)} MB)`,
          updatedAt: new Date(),
        },
      }
    );

    console.log(`[xml-refresh] main XML ready job=${jobKey}`);

    // Оновлюємо публічні посилання маркетплейсів
    let linksRefreshed = 0;
    await assertJobActive(db, jobId, signal);

    const links = await db
      .collection('xmlExportLinks')
      .find({ configId, active: true })
      .toArray();

    for (let i = 0; i < links.length; i++) {
      await assertJobActive(db, jobId, signal);

      const link = links[i];
      const filters: XmlExportFilters | undefined = normalizeXmlFilters(link.filters);
      const hasFilters = Boolean(filters);

      if (!hasFilters) {
        console.log(
          `[xml-refresh] skip link ${i + 1}/${links.length} (same as main cache) job=${jobKey}`
        );
        continue;
      }

      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: 'running' },
        {
          $set: {
            progress: `Посилання ${i + 1}/${links.length}`,
            updatedAt: new Date(),
          },
        }
      );

      await generateXmlExport(db, config, filters, { forceRefresh: true, signal });
      linksRefreshed += 1;
    }

    const done = await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      {
        $set: {
          status: 'done' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          progress: null,
          bytes: Buffer.byteLength(main.xml),
          linksRefreshed,
          dataVersion: main.dataVersion,
          error: null,
        },
      }
    );

    if (done.matchedCount > 0) {
      console.log(
        `[xml-refresh] done job=${jobKey} links=${linksRefreshed}`
      );
    } else {
      console.log(`[xml-refresh] finished but status was not running (cancelled?) job=${jobKey}`);
    }
  } catch (error) {
    const isCancelled =
      error instanceof JobCancelledError ||
      error instanceof XmlExportAbortedError ||
      (error instanceof Error && error.name === 'AbortError') ||
      signal.aborted;

    if (isCancelled) {
      console.log(`[xml-refresh] cancelled job=${jobKey}`);
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: { $in: ['queued', 'running', 'cancelled'] } },
        {
          $set: {
            status: 'cancelled' as JobStatus,
            finishedAt: new Date(),
            updatedAt: new Date(),
            progress: null,
            error: null,
          },
        }
      );
      return;
    }

    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`[xml-refresh] failed job=${jobKey}:`, error);
    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: { $in: ['queued', 'running'] } },
      {
        $set: {
          status: 'error' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          progress: null,
          error: message,
        },
      }
    );
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    if (controller) {
      clearAbortRegistration(jobId, configId, controller);
    } else {
      getAbortMaps().byJobId.delete(jobKey);
    }
  }
}

function scheduleRefreshJob(jobId: ObjectId, configId: string, signal: AbortSignal) {
  // Стартуємо одразу (надійно в next dev), after() тримає процес на serverless.
  const promise = runRefreshJob(jobId, configId, signal);
  try {
    after(() => promise);
  } catch {
    // promise вже виконується
  }
}

/** Статус останнього джоба. ?light=1 — лише статус (для полінгу, без важких запитів). */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const light = new URL(req.url).searchParams.get('light') === '1';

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

    if (light) {
      return NextResponse.json({
        job: job ? { ...job, _id: job._id.toString() } : null,
      });
    }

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

/** Запуск фонового оновлення XML на сервері (можна закрити сторінку).
 * Повне оновлення всього каталогу + оновлення посилань маркетплейсів.
 */
export async function POST(
  req: Request,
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

    await markStaleJobs(db, id);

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
      progress: null,
      error: null,
    });

    const jobId = insert.insertedId;
    const controller = registerAbort(jobId, id);
    scheduleRefreshJob(jobId, id, controller.signal);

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

/** Скасування оновлення XML */
export async function DELETE(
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

    // 1) Abort джоба  2) Abort УСІХ generateXmlExport цього config (warm/bg/links)
    abortConfigJobs(id);
    const abortedGens = abortXmlGenerationsForConfig(id);

    const result = await db.collection('xmlExportJobs').updateMany(
      {
        configId: id,
        status: { $in: ['queued', 'running'] },
      },
      {
        $set: {
          status: 'cancelled' as JobStatus,
          finishedAt: new Date(),
          updatedAt: new Date(),
          progress: null,
        },
      }
    );

    console.log(
      `[xml-refresh] cancel requested config=${id} jobsMatched=${result.matchedCount} gensAborted=${abortedGens}`
    );

    const cancelledJob = await db
      .collection('xmlExportJobs')
      .find({ configId: id })
      .sort({ createdAt: -1 })
      .limit(1)
      .next();

    // Якщо джоб уже cancelled (race з catch у runRefreshJob) — все одно success
    if (result.matchedCount === 0) {
      if (cancelledJob?.status === 'cancelled' || abortedGens > 0) {
        return NextResponse.json({
          success: true,
          message: 'Оновлення скасовано',
          job: cancelledJob
            ? { ...cancelledJob, _id: cancelledJob._id.toString() }
            : null,
        });
      }
      return NextResponse.json({ error: 'No active job found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Оновлення скасовано',
      job: cancelledJob
        ? { ...cancelledJob, _id: cancelledJob._id.toString() }
        : null,
    });
  } catch (error) {
    console.error('Error cancelling XML refresh:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error cancelling refresh', details }, { status: 500 });
  }
}
