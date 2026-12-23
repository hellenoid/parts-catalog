import type { Db } from 'mongodb';

/**
 * Довідник оцінок стану запчастин (колекція conditionAssessments).
 * Використовується XML-генераторами для перекладу RU <-> UA.
 * Кешується в пам'яті на короткий TTL, щоб не читати БД на кожен товар.
 */

const DICTIONARY_TTL_MS = 10 * 60 * 1000; // 10 хвилин

interface AssessmentEntry {
  nameUA: string;
  nameRU: string;
  isAuto?: boolean; // true — запис автоімпортований з каталогу, ручні записи мають пріоритет
}

interface Dictionary {
  byUA: Map<string, AssessmentEntry>; // key: lowercase nameUA
  byRU: Map<string, AssessmentEntry>; // key: lowercase nameRU
  loadedAt: number;
}

let dictionaryCache: Dictionary | null = null;
let dictionaryPromise: Promise<void> | null = null;

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function capitalizeFirst(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Завантажує довідник оцінок стану з БД (активні записи).
 * Безпечний для паралельних викликів — дедуплікує запити.
 */
export async function ensureConditionAssessmentDictionary(db: Db): Promise<void> {
  const now = Date.now();
  if (dictionaryCache && now - dictionaryCache.loadedAt < DICTIONARY_TTL_MS) {
    return;
  }
  if (dictionaryPromise) {
    await dictionaryPromise;
    return;
  }

  dictionaryPromise = (async () => {
    try {
      const assessmentsCol = db.collection('conditionAssessments');

      // Міграція: позначаємо записи без createdBy як автоімпортовані,
      // щоб admin-сторінка показувала лише створені користувачем значення.
      await assessmentsCol.updateMany(
        { isAutoImported: { $exists: false }, createdBy: { $in: [null, ''] } },
        { $set: { isAutoImported: true } }
      );
      await assessmentsCol.updateMany(
        { isAutoImported: { $exists: false } },
        { $set: { isAutoImported: false } }
      );

      let docs = await assessmentsCol
        .find({ isActive: { $ne: false } })
        .project({ nameUA: 1, nameRU: 1, isAutoImported: 1 })
        .toArray();

      // Первинне наповнення довідника відомими варіантами
      if (docs.length === 0) {
        const seed = [
          { nameUA: 'Має дефекти', nameRU: 'С дефектами', isActive: true, sequenceNumber: 1, isAutoImported: true },
          { nameUA: 'Потребує ремонту', nameRU: 'Требует ремонта', isActive: true, sequenceNumber: 2, isAutoImported: true },
        ];
        await db.collection('conditionAssessments').insertMany(seed);
        docs = await db
          .collection('conditionAssessments')
          .find({ isActive: { $ne: false } })
          .project({ nameUA: 1, nameRU: 1, isAutoImported: 1 })
          .toArray();
      }

      // Автоімпортовані записи йдуть першими, щоб ручні перекривали їх у мапах
      docs.sort((a, b) => Number(Boolean(a.isAutoImported)) - Number(Boolean(b.isAutoImported)));

      const byUA = new Map<string, AssessmentEntry>();
      const byRU = new Map<string, AssessmentEntry>();

      for (const doc of docs) {
        const nameUA = String(doc.nameUA ?? '').trim();
        if (!nameUA) continue;
        const entry: AssessmentEntry = {
          nameUA,
          nameRU: String(doc.nameRU ?? '').trim() || nameUA,
          isAuto: Boolean(doc.isAutoImported),
        };
        byUA.set(normalizeKey(nameUA), entry);
        if (entry.nameRU && entry.nameRU !== nameUA) {
          byRU.set(normalizeKey(entry.nameRU), entry);
        }
      }

      // Автоімпорт усіх значень, що вже є в каталозі (напр., з Google Sheets),
      // щоб довідник покривав реальні дані, а не лише вручну створені записи.
      try {
        const existingValues = await db
          .collection('parts')
          .distinct('conditionAssessment');

        let nextSequence = docs.reduce(
          (max, d) => Math.max(max, Number((d as { sequenceNumber?: number }).sequenceNumber) || 0),
          0
        );

        for (const raw of existingValues) {
          let value = String(raw ?? '').trim();
          if (!value) continue;
          // Нормалізуємо першу літеру, щоб «має дефекти» → «Має дефекти» і матчилось з довідником
          value = capitalizeFirst(value);

          const key = normalizeKey(value);
          if (byUA.has(key) || byRU.has(key)) continue;

          const ua = fallbackTranslate(value, true);
          const ru = fallbackTranslate(value, false);
          const entry: AssessmentEntry = {
            nameUA: ua,
            nameRU: ru !== ua ? ru : ua,
            isAuto: true,
          };

          try {
            await db.collection('conditionAssessments').updateOne(
              { nameUA: entry.nameUA },
              {
                $setOnInsert: {
                  nameUA: entry.nameUA,
                  nameRU: entry.nameRU === entry.nameUA ? undefined : entry.nameRU,
                  isActive: true,
                  sequenceNumber: ++nextSequence,
                  isAutoImported: true,
                },
              },
              { upsert: true }
            );
          } catch {
            // Унікальний індекс або гонка — значення вже існує, ігноруємо
          }

          byUA.set(normalizeKey(entry.nameUA), entry);
          if (entry.nameRU !== entry.nameUA) {
            byRU.set(normalizeKey(entry.nameRU), entry);
          }
          byUA.set(key, entry);
          byRU.set(key, entry);
        }
      } catch (error) {
        console.error('[condition-assessments] Failed to import values from parts:', error);
      }

      dictionaryCache = { byUA, byRU, loadedAt: Date.now() };
    } catch (error) {
      console.error('[condition-assessments] Failed to load dictionary:', error);
      // Залишаємо старий кеш, якщо був; інакше працюємо на хардкод-fallback
      if (!dictionaryCache) {
        dictionaryCache = { byUA: new Map(), byRU: new Map(), loadedAt: Date.now() };
      }
    } finally {
      dictionaryPromise = null;
    }
  })();

  await dictionaryPromise;
}

/** Скидає кеш довідника (для тестів / примусового оновлення). */
export function resetConditionAssessmentDictionary(): void {
  dictionaryCache = null;
  dictionaryPromise = null;
}

// Хардкоджений fallback, якщо довідник недоступний або значення відсутнє в ньому
function fallbackTranslate(value: string, toUA: boolean): string {
  const lower = value.toLowerCase();
  if (toUA) {
    if (lower === 'с дефектами') return 'Має дефекти';
    if (lower === 'без дефектов' || lower === 'без дефектів') return 'Без дефектів';
    if (lower === 'требует ремонта' || lower === 'требует ремонту' || lower === 'требует ремонт') return 'Потребує ремонту';
    return value;
  }
  if (lower === 'має дефекти' || lower === 'мае дефекты') return 'С дефектами';
  if (lower === 'без дефектів' || lower === 'без дефектов') return 'Без дефектов';
  if (lower === 'потребує ремонту' || lower === 'потребует ремонта' || lower === 'потребует ремонт') return 'Требует ремонт';
  return value;
}

function lookupEntry(value: string): AssessmentEntry | undefined {
  if (!dictionaryCache) return undefined;
  const key = normalizeKey(value);
  const candidates = [
    dictionaryCache.byUA.get(key),
    dictionaryCache.byRU.get(key),
  ].filter((e): e is AssessmentEntry => Boolean(e));
  if (candidates.length === 0) return undefined;
  // Ручні записи (створені користувачем) мають пріоритет над автоімпортованими
  return candidates.find((e) => !e.isAuto) ?? candidates[0];
}

/**
 * Перекладає оцінку стану між UA та RU.
 * Пріоритет: довідник conditionAssessments → хардкоджений fallback → значення як є.
 */
export function translateConditionAssessment(value: unknown, toUA: boolean): string {
  if (value == null) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';

  const entry = lookupEntry(trimmed);
  if (entry) {
    return toUA ? entry.nameUA : entry.nameRU;
  }
  return fallbackTranslate(trimmed, toUA);
}

/**
 * Повертає всі відомі варіанти написання оцінки для пошуку:
 * канонічні nameUA/nameRU з довідника + переклади fallback + саме значення.
 */
export async function getConditionAssessmentSearchVariants(
  db: Db,
  searchValue: string
): Promise<string[]> {
  const trimmed = searchValue.trim();
  if (!trimmed) return [];

  const variants = new Set<string>([trimmed]);

  try {
    await ensureConditionAssessmentDictionary(db);
    const entry = lookupEntry(trimmed);
    if (entry) {
      variants.add(entry.nameUA);
      variants.add(entry.nameRU);
    }
  } catch {
    // ігноруємо — працюємо на fallback
  }

  variants.add(fallbackTranslate(trimmed, true));
  variants.add(fallbackTranslate(trimmed, false));

  return [...variants].filter(Boolean);
}

/** Додає оцінку стану до назви у форматі "Назва (має дефекти)". */
export function appendConditionAssessment(name: unknown, partData: any, toUA: boolean): string {
  const base = name == null ? '' : String(name);
  const assessment = translateConditionAssessment(partData?.conditionAssessment, toUA);
  if (!assessment) return base;
  const suffix = `(${assessment.charAt(0).toLowerCase()}${assessment.slice(1)})`;
  return base ? `${base} ${suffix}` : '';
}
