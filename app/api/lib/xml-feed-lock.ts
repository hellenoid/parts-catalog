/**
 * Розподілений lock для генерації XML-фідів.
 *
 * Генерація може запускатись з кількох місць: GitHub Actions cron,
 * Vercel (кнопки адмінки), локальний скрипт. Усі вони працюють з одним
 * Blob Storage — паралельні запуски дублюють роботу і перезаписують
 * моноліти один одного. Цей lock (документ у Mongo) гарантує, що
 * повний pipeline виконується лише в одному процесі за раз.
 *
 * Lock автоматично «протухає» за TTL — якщо процес впав, наступний
 * run зможе стартувати без ручного очищення.
 */

import type { Db } from 'mongodb';

const LOCK_COLLECTION = 'xmlFeedLocks';
const LOCK_KEY = 'xml-feeds-generation';
// 10 хв: коротший TTL звільняє lock після падіння процесу (Vercel timeout
// вбиває функцію без finally). Усі довгі run поновлюють lock частіше
// (heartbeat 10-60с + per-chunk у values-рендері), тому живий run не
// втрачає lock. Мертвий — звільняється максимум за 10 хв.
const DEFAULT_TTL_MS = 10 * 60 * 1000;
const RENEW_TTL_MS = 10 * 60 * 1000;

export interface FeedLockOptions {
  /** Ідентифікатор власника (gh-run, manual-job, refresh-job). */
  owner: string;
  /** Скільки чекати звільнення lock перед відмовою (0 = не чекати). */
  waitMs?: number;
  /** TTL lock-а в мс. */
  ttlMs?: number;
  /** Інтервал опитування при очікуванні. */
  pollMs?: number;
}

/**
 * Спроба захопити lock. Повертає true, якщо lock отримано.
 * Атомарно через findOneAndUpdate — два процеси не захоплять одночасно.
 */
export async function acquireFeedLock(
  db: Db,
  options: FeedLockOptions
): Promise<boolean> {
  const { owner, waitMs = 0, ttlMs = DEFAULT_TTL_MS, pollMs = 15_000 } = options;
  const locks = db.collection(LOCK_COLLECTION);
  const deadline = Date.now() + waitMs;

  // Гарантуємо індекс для атомарного upsert по ключу
  await locks
    .createIndex({ key: 1 }, { unique: true, name: 'xmlFeedLocks_key_idx' })
    .catch(() => {});

  for (;;) {
    const now = new Date();
    let result;
    try {
      result = await locks.findOneAndUpdate(
        {
          key: LOCK_KEY,
          $or: [{ expiresAt: { $lt: now } }, { expiresAt: { $exists: false } }, { owner }],
        },
        {
          $set: {
            key: LOCK_KEY,
            owner,
            acquiredAt: now,
            expiresAt: new Date(now.getTime() + ttlMs),
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
    } catch {
      // duplicate key при одночасному upsert двох процесів — пробуємо ще раз
      result = null;
    }

    if (result?.owner === owner) return true;

    if (Date.now() >= deadline) return false;
    await new Promise((r) => setTimeout(r, pollMs));
  }
}

/**
 * Продовжує TTL lock-а — викликати періодично під час довгого run,
 * щоб lock не "протух" поки генерація ще йде.
 */
export async function renewFeedLock(db: Db, owner: string): Promise<void> {
  try {
    await db.collection(LOCK_COLLECTION).updateOne(
      { key: LOCK_KEY, owner },
      { $set: { expiresAt: new Date(Date.now() + RENEW_TTL_MS) } }
    );
  } catch {
    // lock може бути вже звільнений/протух — не критично
  }
}

/** Звільняє lock (якщо він належить цьому власнику). */
export async function releaseFeedLock(db: Db, owner: string): Promise<void> {
  try {
    await db.collection(LOCK_COLLECTION).deleteOne({ key: LOCK_KEY, owner });
  } catch {
    // ігноруємо — TTL все одно звільнить
  }
}
