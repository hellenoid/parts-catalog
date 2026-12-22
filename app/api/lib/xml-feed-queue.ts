/**
 * Черга запитів на генерацію XML-фідів.
 *
 * Коли Vercel-кнопка "Оновити XML" б'є у вже зайнятий feed lock, замість
 * помилки запит ставиться сюди — наступний GH Actions run (cron або
 * dispatch) обробляє чергу після основних конфігів.
 */

import type { Db, ObjectId } from 'mongodb';

const QUEUE_COLLECTION = 'xmlFeedQueue';

export interface FeedQueueItem {
  _id: ObjectId;
  configId: string;
  createdAt: Date;
}

/** Ставить конфіг у чергу (ідемпотентно за configId). */
export async function enqueueFeedConfig(db: Db, configId: string): Promise<void> {
  await db.collection(QUEUE_COLLECTION).updateOne(
    { configId },
    { $set: { configId, createdAt: new Date() } },
    { upsert: true }
  );
}

export async function listFeedQueue(db: Db): Promise<FeedQueueItem[]> {
  return db
    .collection(QUEUE_COLLECTION)
    .find({}, { projection: { configId: 1, createdAt: 1 } })
    .sort({ createdAt: 1 })
    .toArray() as Promise<FeedQueueItem[]>;
}

export async function dequeueFeedConfig(db: Db, id: ObjectId): Promise<void> {
  await db.collection(QUEUE_COLLECTION).deleteOne({ _id: id });
}

/**
 * Закриває "queued" джоби refresh-роута для конфіга, який щойно згенеровано.
 * Інакше вони висітимуть 'queued' до stale-timeout (45 хв).
 */
export async function completeQueuedJobs(
  db: Db,
  configId: string,
  outcome: 'done' | 'error',
  error?: string
): Promise<void> {
  await db.collection('xmlExportJobs').updateMany(
    { configId, status: 'queued' },
    {
      $set: {
        status: outcome,
        finishedAt: new Date(),
        updatedAt: new Date(),
        progress: null,
        ...(outcome === 'error' ? { error: error || 'Generation failed' } : {}),
      },
    }
  );
}
