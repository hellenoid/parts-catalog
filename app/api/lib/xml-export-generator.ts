import type { Db, Document, FindCursor } from 'mongodb';
import { ObjectId } from 'mongodb';
import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import { connectToDatabase } from './mongodb';
import { deleteXmlFile } from './blob-storage';

export interface FieldMapping {
  targetField: string;
  sourceFields?: string[];
  sourceField?: string;
  mergeStrategy?: 'first' | 'concat' | 'concat-space' | 'priority';
  required?: boolean;
  dataType?: 'text' | 'number' | 'url' | 'image';
  parentField?: string; // Батьківський тег для вкладених структур
  skipField?: boolean; // Залишити порожнім у конфігурації
}



export class XmlExportColdCacheError extends Error {
  constructor(message = 'XML cache is cold; rebuild scheduled') {
    super(message);
    this.name = 'XmlExportColdCacheError';
  }
}

export interface XmlExportConfigLike {
  _id?: string | ObjectId;
  name?: string;
  rootElement?: string;
  itemElement?: string;
  fieldMappings?: FieldMapping[];
  onlyInStock?: boolean;
  skipZeroPrice?: boolean;
  /** Пропускати товари з ціною 0, якщо за тим самим manufacturerNumber є товар з ціною */
  skipUnpricedOeDuplicates?: boolean;
  updatedAt?: Date | string;
}

const XML_SPECIAL = /[&<>"']/;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 хв (або раніше, якщо змінилися товари)
const PARALLEL_WORKERS = 8;
// На Vercel локальна файлова система ефемерна - використовуємо MongoDB для кешу
const USE_DISK_CACHE = process.env.NODE_ENV === 'development';
const CACHE_DIR = path.join(process.cwd(), 'data', 'xml-exports');

// Кеш для OE даних в MongoDB
const OE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 години (синхронізовано з lookup-cache)
const OE_CACHE_COLLECTION = 'oePartsCache';

// Флаг для перевірки ініціалізації індексів
let indexesInitialized = false;

/** Ініціалізація індексів для пришвидшення запитів з фільтрами */
async function ensurePartsIndexes(db: Db): Promise<void> {
  if (indexesInitialized) return;

  try {
    const partsCollection = db.collection('parts');

    // Індекс для availability.free
    await partsCollection.createIndex(
      { 'availability.free': 1 },
      { name: 'availability.free_1' }
    ).catch(() => {}); // Ігноруємо помилку, якщо індекс вже існує

    // Індекс для price
    await partsCollection.createIndex(
      { price: 1 },
      { name: 'price_1' }
    ).catch(() => {});

    // Комбінований індекс для both filters
    await partsCollection.createIndex(
      { 'availability.free': 1, price: 1 },
      { name: 'availability.free_price_1' }
    ).catch(() => {});

    indexesInitialized = true;
    console.log('[indexes] Parts indexes ensured');
  } catch (error) {
    console.error('[indexes] Error ensuring parts indexes:', error);
  }
}

type MemoryCacheEntry = {
  xml: string;
  generatedAt: number;
  key: string;
  dataVersion: string;
};

const memoryCache = new Map<string, MemoryCacheEntry>();
const rebuildInFlight = new Set<string>();

type GenerationRegistry = Map<string, Set<AbortController>>;

declare global {
  // eslint-disable-next-line no-var
  var __xmlGenerationAbortByConfig: GenerationRegistry | undefined;
}

function getGenerationRegistry(): GenerationRegistry {
  if (!globalThis.__xmlGenerationAbortByConfig) {
    globalThis.__xmlGenerationAbortByConfig = new Map();
  }
  return globalThis.__xmlGenerationAbortByConfig;
}

/**
 * Зупиняє ВСІ активні generateXmlExport для конфіга (refresh, warm, background, links).
 * Саме тому після «Скасувати» у терміналі більше не має з’являтись XML export built.
 */
export function abortXmlGenerationsForConfig(configId: string) {
  const registry = getGenerationRegistry();
  const set = registry.get(configId);
  if (!set) return 0;
  let n = 0;
  for (const controller of set) {
    if (!controller.signal.aborted) {
      controller.abort();
      n += 1;
    }
  }
  registry.delete(configId);
  console.log(`[xml-gen] aborted ${n} in-flight generation(s) for config=${configId}`);
  return n;
}

function registerGeneration(configId: string, external?: AbortSignal): AbortController {
  const registry = getGenerationRegistry();
  const controller = new AbortController();
  let set = registry.get(configId);
  if (!set) {
    set = new Set();
    registry.set(configId, set);
  }
  set.add(controller);

  if (external) {
    if (external.aborted) {
      controller.abort();
    } else {
      external.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  return controller;
}

function unregisterGeneration(configId: string, controller: AbortController) {
  const registry = getGenerationRegistry();
  const set = registry.get(configId);
  if (!set) return;
  set.delete(controller);
  if (set.size === 0) registry.delete(configId);
}

export type GenerateXmlOptions = {
  forceRefresh?: boolean;
  /** Для публічних фідів маркетплейсів: віддати останній файл одразу, оновити у фоні */
  staleWhileRevalidate?: boolean;
  /** Дозволяє перервати довгу генерацію (скасування оновлення XML) */
  signal?: AbortSignal;
  /**
   * Лише читати кеш — без генерації.
   * Для warm=1 на сторінці адмінки: не запускати 70k-товарний rebuild у фоні.
   */
  cacheOnly?: boolean;
  /**
   * Якщо кешу немає — не блокувати запит на 5–10 хв, а запланувати rebuild у фоні
   * і кинути XmlExportColdCacheError (для публічного URL у браузері).
   */
  backgroundIfCold?: boolean;
};

export class XmlExportAbortedError extends Error {
  constructor(message = 'XML export aborted') {
    super(message);
    this.name = 'XmlExportAbortedError';
  }
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new XmlExportAbortedError();
  }
}

/** toArray з миттєвим скасуванням через cursor.close() при abort. */
async function cursorToArrayWithAbort<T extends Document>(
  cursor: FindCursor<T>,
  signal?: AbortSignal
): Promise<T[]> {
  throwIfAborted(signal);
  if (!signal) {
    return cursor.toArray();
  }

  return new Promise<T[]>((resolve, reject) => {
    const onAbort = () => {
      void cursor.close().catch(() => undefined);
      reject(new XmlExportAbortedError());
    };

    signal.addEventListener('abort', onAbort, { once: true });

    cursor
      .toArray()
      .then((docs) => {
        signal.removeEventListener('abort', onAbort);
        if (signal.aborted) {
          reject(new XmlExportAbortedError());
          return;
        }
        resolve(docs);
      })
      .catch((err) => {
        signal.removeEventListener('abort', onAbort);
        if (signal.aborted || (err instanceof Error && /cursor|closed|killed/i.test(err.message))) {
          reject(new XmlExportAbortedError());
          return;
        }
        reject(err);
      });
  });
}

function escapeXml(unsafe: unknown): string {
  if (unsafe === null || unsafe === undefined) return '';
  const str = typeof unsafe === 'string' ? unsafe : String(unsafe);
  if (!XML_SPECIAL.test(str)) return str;
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Завжди парні теги: <tag></tag>, ніколи <tag/> */
function xmlElement(tag: string, content: unknown): string {
  return `<${tag}>${escapeXml(content)}</${tag}>`;
}

function normalizeNumber(num: string): string {
  if (!num) return '';
  // Видаляємо всі не-алфавітно-цифрові символи, залишаємо тільки букви та цифри
  return num.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function collectSourceFields(fieldMappings: FieldMapping[]): string[] {
  const fields = new Set<string>();
  for (const mapping of fieldMappings) {
    if (mapping.sourceFields?.length) {
      mapping.sourceFields.forEach((f) => fields.add(f));
    } else if (mapping.sourceField) {
      fields.add(mapping.sourceField);
    }
  }
  return Array.from(fields);
}

function needsOeData(sourceFields: string[]): boolean {
  return sourceFields.some((field) => field.startsWith('oe_'));
}

export function buildPartsProjection(sourceFields: string[]): Document {
  const hasAvailabilityFree = sourceFields.includes('availability.free');

  const projection: Document = {
    manufacturerNumber: 1,
    partNumber: 1,
    itemNumber: 1,
    catalogNumber: 1,
    price: 1,
    conditionAssessment: 1,
    // Якщо потрібен availability.free, не проєктуємо весь availability об'єкт
    ...(hasAvailabilityFree ? {} : { availability: 1 }),
  };

  for (const field of sourceFields) {
    // Пропускаємо oe_ поля, крім oe_nameUA та oe_nameRU (для них потрібен fallback)
    if (field.startsWith('oe_') && field !== 'oe_nameUA' && field !== 'oe_nameRU') continue;

    if (field === 'availability.free') {
      projection['availability.free'] = 1;
    } else if (field === 'name') {
      projection.name = 1;
    } else if (field === 'nameUa') {
      projection.nameUA = 1;
      projection.nameUa = 1;
      projection.name = 1;
    } else if (field === 'oe_nameUA') {
      // oe_nameUA береться з OE каталогу, але потрібен fallback з основного каталогу
      projection.nameUA = 1;
      projection.nameUa = 1;
      continue;
    } else if (field === 'oe_nameRU') {
      // oe_nameRU береться з OE каталогу, але потрібен fallback з основного каталогу
      projection.name = 1;
      projection.nameRU = 1;
      continue;
    } else if (field === 'manufacturerNumberClean') {
      projection.manufacturerNumber = 1;
    } else if (field === 'crossNumbersClean') {
      projection.crossNumbers = 1;
    } else if (field === 'condition_icon' || field === 'condition_2') {
      projection.condition = 1;
    } else if (field === 'donorPlus') {
      projection.make = 1;
      projection.model = 1;
      projection.year = 1;
      projection.engine = 1;
      projection.donorNumber = 1;
      projection.brand = 1;
    } else if (field === 'make') {
      projection.make = 1;
      projection.brand = 1; // fallback: make зазвичай не заповнений, дані в brand
    } else if (field === 'donorNumber') {
      projection.donorNumber = 1;
    } else if (field.includes('.')) {
      projection[field] = 1;
    } else {
      projection[field] = 1;
    }
  }

  return projection;
}

function buildOeProjection(sourceFields: string[]): Document {
  const projection: Document = {
    partNumber: 1,
    name: 1,
    nameUA: 1,
    nameRU: 1,
  };
  for (const field of sourceFields) {
    if (field.startsWith('oe_')) {
      const fieldName = field.replace(/^oe_/, '').replace(/Clean$/, '');
      projection[fieldName] = 1;
    }
  }
  return projection;
}

// Переклад оцінки стану (RU <-> UA), синхронізовано з catalog/page-client.tsx
function translateConditionAssessment(value: unknown, toUA: boolean): string {
  if (value == null) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (toUA) {
    if (lower === 'с дефектами') return 'Має дефекти';
    if (lower === 'требует ремонта' || lower === 'требует ремонту') return 'Потребує ремонту';
    return trimmed;
  }
  if (lower === 'має дефекти' || lower === 'мае дефекты') return 'С дефектами';
  if (lower === 'потребує ремонту' || lower === 'потребует ремонта') return 'Требует ремонта';
  return trimmed;
}

// Додає оцінку стану до назви у форматі "Назва (має дефекти)"
function appendConditionAssessment(name: unknown, partData: any, toUA: boolean): string {
  const base = name == null ? '' : String(name);
  const assessment = translateConditionAssessment(partData?.conditionAssessment, toUA);
  if (!assessment) return base;
  const suffix = `(${assessment.charAt(0).toLowerCase()}${assessment.slice(1)})`;
  return base ? `${base} ${suffix}` : '';
}

function getValue(col: string, partData: any, oeData?: any): unknown {
  switch (col) {
    case 'availability.free':
      return partData.availability?.free ?? 0;
    case 'manufacturerNumber':
      // Тільки manufacturerNumber — без fallback на itemNumber/catalogNumber/partNumber
      {
        const mfr = String(partData.manufacturerNumber ?? '').trim();
        return mfr;
      }
    case 'condition': {
      const condition = partData.condition || '';
      const lower = condition.toLowerCase();
      if (lower.includes('бу') || lower.includes('б/у')) return 'БУ';
      if (lower.includes('нова') || lower.includes('new')) return 'Нова';
      return condition;
    }
    case 'condition_2':
      return getValue('condition', partData, oeData) || '';
    case 'condition_icon': {
      const condition = String(getValue('condition', partData, oeData) || '').toLowerCase();
      if (condition.includes('бу') || condition.includes('б/у')) return '♻️';
      if (condition.includes('нова') || condition.includes('new')) return '🆕';
      return '';
    }
    case 'manufacturerNumberClean':
      return normalizeNumber(partData.manufacturerNumber || partData.partNumber || '');
    case 'crossNumbersClean': {
      const crossNumbers = partData.crossNumbers || [];
      if (!Array.isArray(crossNumbers)) return '';
      return crossNumbers.map((cn: string) => normalizeNumber(cn)).filter(Boolean).join(', ');
    }
    case 'oe_partNumberClean':
      return normalizeNumber(oeData?.partNumber || '');
    case 'oe_crossNumbersClean': {
      const crossNumbers = oeData?.crossNumbers || [];
      if (!Array.isArray(crossNumbers)) return '';
      return crossNumbers.map((cn: string) => normalizeNumber(cn)).filter(Boolean).join(', ');
    }
    case 'donorPlus':
      return [partData.make, partData.model, partData.year, partData.engine, partData.donorNumber]
        .filter(Boolean)
        .join(' ');
    case 'donorNumber':
      return partData.donorNumber || '';
    case 'brand':
      return partData.brand || oeData?.brand || '';
    case 'name':
      // Тільки з основного каталогу (parts)
      return appendConditionAssessment(partData.name || '', partData, true);
    case 'nameUa':
      // Тільки з основного каталогу (parts)
      return appendConditionAssessment(partData.nameUa || '', partData, true);
    case 'conditionAssessment':
      return translateConditionAssessment(partData.conditionAssessment, true);
    case 'oe_nameUA':
      // Пріоритетно з OE каталогу (part-references) при збігу partNumber
      // Якщо oeData знайдено і має nameUA → повертаємо тільки OE назву
      // Якщо oeData не знайдено або немає nameUA → fallback на основний каталог (тільки українські варіанти)
      if (oeData) {
        if (oeData.nameUA) return appendConditionAssessment(oeData.nameUA, partData, true);
        if (oeData.name) return appendConditionAssessment(oeData.name, partData, true);
      }
      return appendConditionAssessment(partData.nameUa || partData.nameUA || '', partData, true);
    case 'oe_nameRU':
      // Пріоритетно з OE каталогу (part-references) при збігу partNumber
      // Якщо oeData знайдено і має nameRU → повертаємо тільки OE назву
      // Якщо oeData не знайдено або немає nameRU → fallback на основний каталог (тільки російські варіанти)
      if (oeData) {
        if (oeData.nameRU) return appendConditionAssessment(oeData.nameRU, partData, false);
        if (oeData.name) return appendConditionAssessment(oeData.name, partData, false);
      }
      return appendConditionAssessment(partData.name || '', partData, false);
    case 'make':
      // FIXED: fallback to brand if make is empty (v2.15.101)
      return partData.make || partData.brand || oeData?.make || '';
    case 'images': {
      const images = partData.images;
      return Array.isArray(images) && images.length > 0 ? images.join('; ') : '';
    }
    default: {
      if (col.startsWith('oe_')) {
        const oeValue = oeData?.[col.slice(3)];
        if (oeValue == null) return '';
        return Array.isArray(oeValue) ? oeValue.join(', ') : oeValue;
      }
      const value = partData[col];
      return Array.isArray(value) ? value.join(', ') : value;
    }
  }
}

/** Порожній / лише пробіли — вважаємо відсутнім (для mergeStrategy first). */
function isEmptyValue(v: unknown): boolean {
  if (v == null) return true;
  if (typeof v === 'string') return v.trim() === '';
  return false;
}

/** Значення одного маппінгу; skipField сюди не входить — обробляється окремо. */
function resolveMappingValue(
  mapping: FieldMapping,
  part: any,
  oePart: any
): unknown {
  let value: unknown = '';

  if (mapping.sourceFields?.length) {
    const values: unknown[] = [];
    const seenFields = new Set<string>();

    for (const sourceField of mapping.sourceFields) {
      // Пропускаємо дублікати джерел
      if (seenFields.has(sourceField)) continue;
      seenFields.add(sourceField);

      const v = getValue(sourceField, part, oePart);
      // Додаємо непорожні значення
      if (!isEmptyValue(v)) values.push(v);
    }
    if (values.length > 0) {
      value =
        mapping.mergeStrategy === 'concat'
          ? values.join('')
          : mapping.mergeStrategy === 'concat-space'
            ? values.join(' ')
            : values[0];
    }
  } else if (mapping.sourceField) {
    value = getValue(mapping.sourceField, part, oePart);
  }

  if (mapping.dataType === 'number' && !isEmptyValue(value)) {
    const numValue = parseFloat(String(value));
    if (!isNaN(numValue)) value = String(numValue);
  }

  return value == null ? '' : value;
}

function renderPartXml(
  part: any,
  oePartsMap: Map<string, any> | null,
  fieldMappings: FieldMapping[],
  itemElement: string
): string {
  const manufacturerNumber = part.manufacturerNumber || '';
  const partNumber = part.partNumber || '';
  const catalogNumber = part.catalogNumber || '';

  // Спробуємо знайти OE дані за кількома варіантами номерів
  let oePart: any = null;
  if (oePartsMap && oePartsMap.size > 0) {
    // Пробуємо всі варіанти номерів
    const numbersToTry = [
      manufacturerNumber,
      partNumber,
      catalogNumber,
      normalizeNumber(manufacturerNumber),
      normalizeNumber(partNumber),
      normalizeNumber(catalogNumber),
    ].filter(Boolean);

    for (const num of numbersToTry) {
      oePart = oePartsMap.get(num);
      if (oePart) break;
    }
  }

  let xml = `  <${itemElement}>\n`;

  // Рендеримо всі поля в порядку маппінгу без групування в <details>
  for (const mapping of fieldMappings) {
    if (mapping.skipField) {
      continue;
    }

    const value = resolveMappingValue(mapping, part, oePart);

    if (mapping.targetField === 'condition' && value) {
      const lower = String(value).toLowerCase();
      if (lower.includes('нова') || lower.includes('new')) continue;
    }

    xml += `    ${xmlElement(mapping.targetField, value)}\n`;
  }

  xml += `  </${itemElement}>\n`;
  return xml;
}

async function loadOePartsMap(
  db: Db,
  sourceFields: string[],
  signal?: AbortSignal
): Promise<Map<string, any>> {
  const oePartsMap = new Map<string, any>();
  if (!needsOeData(sourceFields)) return oePartsMap;

  throwIfAborted(signal);

  // Батчами — щоб abort не чекав повного toArray() на всій колекції
  const cursor = db
    .collection('partreferences')
    .find({}, { projection: buildOeProjection(sourceFields), batchSize: 1500 });

  const onAbort = () => {
    void cursor.close().catch(() => undefined);
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    let n = 0;
    for await (const part of cursor) {
      if (n % 300 === 0) throwIfAborted(signal);
      n += 1;
      if (!part.partNumber) continue;

      const normalized = normalizeNumber(part.partNumber);
      // Зберігаємо за нормалізованим номером
      if (normalized && !oePartsMap.has(normalized)) oePartsMap.set(normalized, part);
      // Зберігаємо за оригінальним номером
      if (part.partNumber && !oePartsMap.has(part.partNumber)) {
        oePartsMap.set(part.partNumber, part);
      }
      // Зберігаємо за оригінальним номером в нижньому регістрі
      if (part.partNumber && !oePartsMap.has(part.partNumber.toLowerCase())) {
        oePartsMap.set(part.partNumber.toLowerCase(), part);
      }
    }
  } catch (error) {
    throwIfAborted(signal);
    throw error;
  } finally {
    signal?.removeEventListener('abort', onAbort);
    await cursor.close().catch(() => undefined);
  }

  throwIfAborted(signal);
  console.log(`[oe-data] Loaded ${oePartsMap.size} OE parts into map (full scan)`);
  return oePartsMap;
}

/** OE лише для номерів з обмеженої вибірки (прев'ю) — без скану всієї колекції. */
async function loadOePartsMapForParts(
  db: Db,
  sourceFields: string[],
  parts: any[],
  signal?: AbortSignal
): Promise<Map<string, any>> {
  const oePartsMap = new Map<string, any>();
  if (!needsOeData(sourceFields) || parts.length === 0) return oePartsMap;

  throwIfAborted(signal);

  const rawNumbers = new Set<string>();
  for (const part of parts) {
    if (part.manufacturerNumber) rawNumbers.add(String(part.manufacturerNumber));
    if (part.partNumber) rawNumbers.add(String(part.partNumber));
    if (part.catalogNumber) rawNumbers.add(String(part.catalogNumber));
  }
  if (rawNumbers.size === 0) return oePartsMap;

  const list = Array.from(rawNumbers);
  const oeParts = await cursorToArrayWithAbort(
    db
      .collection('partreferences')
      .find(
        { partNumber: { $in: list } },
        { projection: buildOeProjection(sourceFields), batchSize: 500 }
      ),
    signal
  );

  for (const part of oeParts) {
    if (!part.partNumber) continue;
    const normalized = normalizeNumber(part.partNumber);
    // Зберігаємо за нормалізованим номером
    if (normalized && !oePartsMap.has(normalized)) oePartsMap.set(normalized, part);
    // Зберігаємо за оригінальним номером
    if (part.partNumber && !oePartsMap.has(part.partNumber)) {
      oePartsMap.set(part.partNumber, part);
    }
    // Зберігаємо за оригінальним номером в нижньому регістрі
    if (part.partNumber && !oePartsMap.has(part.partNumber.toLowerCase())) {
      oePartsMap.set(part.partNumber.toLowerCase(), part);
    }
  }

  throwIfAborted(signal);
  console.log(`[oe-data] Loaded ${oePartsMap.size} OE parts for ${parts.length} parts (preview), searched ${list.length} unique numbers`);
  return oePartsMap;
}

/** Кешований варіант завантаження OE даних з MongoDB */
async function loadOePartsMapCached(
  db: Db,
  sourceFields: string[],
  signal?: AbortSignal
): Promise<Map<string, any>> {
  if (!needsOeData(sourceFields)) return new Map();

  throwIfAborted(signal);

  const now = Date.now();

  // Отримуємо dataVersion для partreferences
  const newest = await db.collection('partreferences')
    .find({}, { projection: { _id: 1, updatedAt: 1 } })
    .sort({ _id: -1 })
    .limit(1)
    .toArray();

  let dataVersion = 'empty';
  if (newest.length > 0) {
    const doc = newest[0];
    dataVersion = `${doc._id}|${doc.updatedAt || 'no-updated'}`;
  }

  console.log(`[oe-data] OE data version: ${dataVersion.slice(0, 30)}...`);

  // Спробуємо знайти кеш в новому форматі (з dataVersion)
  const cached = await db.collection(OE_CACHE_COLLECTION).findOne({ dataVersion });
  if (cached && cached.data && now - cached.cachedAt < OE_CACHE_TTL_MS) {
    console.log(`[oe-data] Using cached OE data (new format, ${cached.data.length} entries, ${(now - cached.cachedAt) / 1000}s old)`);
    const oePartsMap = new Map<string, any>();
    if (Array.isArray(cached.data)) {
      for (const entry of cached.data) {
        if (entry.key && entry.value) {
          oePartsMap.set(entry.key, entry.value);
        }
      }
    }
    return oePartsMap;
  }

  // Fallback: спробуємо старий формат (з key)
  const oldCached = await db.collection(OE_CACHE_COLLECTION).findOne({ key: 'oe-parts-full' });
  if (oldCached && oldCached.data && now - oldCached.generatedAt < OE_CACHE_TTL_MS) {
    console.log(`[oe-data] Using cached OE data (old format, ${oldCached.data.length} entries, ${(now - oldCached.generatedAt) / 1000}s old)`);
    return new Map(oldCached.data);
  }

  // Кеш застарів або не існує - завантажуємо заново
  console.log(`[oe-data] Loading fresh OE data (cache ${cached || oldCached ? 'stale' : 'empty'})`);
  const freshMap = await loadOePartsMap(db, sourceFields, signal);
  const dataArray = Array.from(freshMap.entries()).map(([key, value]) => ({ key, value }));

  // Зберігаємо в новому форматі (з dataVersion)
  await db.collection(OE_CACHE_COLLECTION).updateOne(
    { dataVersion },
    {
      $set: {
        data: dataArray,
        dataVersion,
        cachedAt: now,
        size: dataArray.length,
      },
    },
    { upsert: true }
  );

  // Видаляємо старий формат кешу
  await db.collection(OE_CACHE_COLLECTION).deleteOne({ key: 'oe-parts-full' });

  console.log(`[oe-data] Cached ${dataArray.length} OE entries in MongoDB (new format)`);
  return freshMap;
}



/** Нормалізація OE-номера для порівняння (тільки літери/цифри, uppercase). */
export function normalizeOeNumber(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';
}

/**
 * Множина нормалізованих manufacturerNumber, для яких існує хоч один товар з ціною > 0.
 * Використовується для пропуску безціночних дублікатів за OE.
 */
export async function getPricedOeKeys(db: Db, collectionName: string): Promise<Set<string>> {
  const values = await db.collection(collectionName).distinct('manufacturerNumber', {
    price: { $gt: 0 },
    manufacturerNumber: { $exists: true, $nin: [null, ''] },
  });
  const keys = new Set<string>();
  for (const value of values) {
    const key = normalizeOeNumber(value);
    if (key) keys.add(key);
  }
  return keys;
}

/** true, якщо товар без ціни і його OE вже представлений товаром з ціною. */
export function isUnpricedOeDuplicate(part: any, pricedOeKeys: Set<string>): boolean {
  if (!pricedOeKeys.size) return false;
  if ((part?.price ?? 0) > 0) return false;
  const key = normalizeOeNumber(part?.manufacturerNumber ?? part?.normalizedManufacturerNumber);
  return !!key && pricedOeKeys.has(key);
}

/** Порядок як у /catalog: новіші товари першими (createdAt desc), при рівності — за _id. */
function comparePartsByCreatedAtDesc(a: any, b: any): number {
  const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  if (bTime !== aTime) return bTime - aTime;
  return String(b._id).localeCompare(String(a._id));
}

/** Швидка вибірка для прев'ю: останні N документів, потім той самий sort що в повному експорті. */
async function fetchPartsLimited(
  db: Db,
  collectionName: string,
  projection: Document,
  limit: number,
  config: XmlExportConfigLike,
  signal?: AbortSignal
): Promise<any[]> {
  throwIfAborted(signal);
  const col = db.collection(collectionName);
  // Беремо з запасом (новіші за _id), далі сортуємо як у повному експорті
  const fetchLimit = Math.min(Math.max(limit * 3, limit), 5000);
  const docs = await cursorToArrayWithAbort(
    col.find({}, { projection, batchSize: 500 }).sort({ _id: -1 }).limit(fetchLimit),
    signal
  );
  throwIfAborted(signal);

  docs.sort(comparePartsByCreatedAtDesc);

  let result = docs.slice(0, limit);
  if (config.onlyInStock) {
    result = result.filter((part) => part.availability?.free > 0);
  }
  if (config.skipZeroPrice) {
    result = result.filter((part) => part.price > 0);
  }
  if (config.skipUnpricedOeDuplicates) {
    const pricedOeKeys = await getPricedOeKeys(db, collectionName);
    result = result.filter((part) => !isUnpricedOeDuplicate(part, pricedOeKeys));
  }
  return result;
}

function splitObjectIdRange(firstId: ObjectId, lastId: ObjectId, parts: number) {
  const startN = BigInt('0x' + firstId.toString());
  const endN = BigInt('0x' + lastId.toString());
  const step = (endN - startN) / BigInt(parts);
  const bounds: { from: ObjectId; to: ObjectId }[] = [];

  for (let i = 0; i < parts; i++) {
    const from = startN + step * BigInt(i);
    const to = i === parts - 1 ? endN + BigInt(1) : startN + step * BigInt(i + 1);
    bounds.push({
      from: ObjectId.createFromHexString(from.toString(16).padStart(24, '0')),
      to: ObjectId.createFromHexString(to.toString(16).padStart(24, '0')),
    });
  }
  return bounds;
}

async function fetchPartsParallel(
  db: Db,
  collectionName: string,
  projection: Document,
  onlyInStock: boolean = false,
  skipZeroPrice: boolean = false,
  skipUnpricedOeDuplicates: boolean = false,
  signal?: AbortSignal
): Promise<any[]> {
  throwIfAborted(signal);

  // Ініціалізуємо індекси для пришвидшення
  await ensurePartsIndexes(db);

  const col = db.collection(collectionName);

  // Будуємо MongoDB query filter
  const filter: Document = {};
  if (onlyInStock) {
    filter['availability.free'] = { $gt: 0 };
  }
  if (skipZeroPrice) {
    filter.price = { $gt: 0 };
  }

  const [first] = await col.find(filter, { projection: { _id: 1 } }).sort({ _id: 1 }).limit(1).toArray();
  const [last] = await col.find(filter, { projection: { _id: 1 } }).sort({ _id: -1 }).limit(1).toArray();

  if (!first || !last) return [];

  const bounds = splitObjectIdRange(first._id as ObjectId, last._id as ObjectId, PARALLEL_WORKERS);

  const fetchBound = (from: ObjectId, to: ObjectId, i: number) => {
    const query: Document = i === PARALLEL_WORKERS - 1
      ? { _id: { $gte: from, $lte: last._id }, ...filter }
      : { _id: { $gte: from, $lt: to }, ...filter };

    const cursor = col.find(query, { projection, batchSize: 1500 });
    return cursorToArrayWithAbort(cursor, signal);
  };

  let batches: any[][];
  if (signal) {
    // Послідовно — скасування між батчами + cursor.close при abort
    batches = [];
    for (let i = 0; i < bounds.length; i++) {
      throwIfAborted(signal);
      const { from, to } = bounds[i];
      batches.push(await fetchBound(from, to, i));
    }
  } else {
    batches = await Promise.all(bounds.map(({ from, to }, i) => fetchBound(from, to, i)));
  }

  throwIfAborted(signal);
  let parts = batches.flat();
  if (skipUnpricedOeDuplicates) {
    const pricedOeKeys = await getPricedOeKeys(db, collectionName);
    parts = parts.filter((part) => !isUnpricedOeDuplicate(part, pricedOeKeys));
  }
  // Нові товари зверху — той самий порядок, що в /catalog (createdAt desc)
  parts.sort(comparePartsByCreatedAtDesc);
  return parts;
}

/** Дешевий відбиток стану каталогу — щоб не віддавати застарілий кеш. */
export async function getPartsDataVersion(db: Db): Promise<string> {
  const partsCol = db.collection('parts');
  const sample = await partsCol.findOne({}, { projection: { _id: 1 } });
  const target = sample ? partsCol : db.collection('partreferences');

  const [count, newestInserted, newestUpdated] = await Promise.all([
    target.estimatedDocumentCount(),
    target
      .find({}, { projection: { _id: 1, itemNumber: 1, createdAt: 1 } })
      .sort({ _id: -1 })
      .limit(1)
      .toArray(),
    target
      .find(
        { updatedAt: { $exists: true, $ne: null } },
        { projection: { updatedAt: 1, itemNumber: 1 } }
      )
      .sort({ updatedAt: -1 })
      .limit(1)
      .toArray(),
  ]);

  const inserted = newestInserted[0];
  const updated = newestUpdated[0];
  const version = [
    count,
    String(inserted?._id || ''),
    inserted?.itemNumber || '',
    inserted?.createdAt || '',
    updated?.updatedAt || '',
    updated?.itemNumber || '',
  ].join('|');
  console.log(`[data-version] count=${count} version=${version.slice(0, 50)}…`);
  return version;
}

export function buildCacheKey(config: XmlExportConfigLike): string {
  const configId = String(config._id || 'unknown');
  const updated = config.updatedAt ? new Date(config.updatedAt).getTime() : 0;
  const payload = JSON.stringify({
    configId,
    updated,
    rootElement: config.rootElement,
    itemElement: config.itemElement,
    fieldMappings: config.fieldMappings,
    onlyInStock: config.onlyInStock || false,
    skipZeroPrice: config.skipZeroPrice || false,
    skipUnpricedOeDuplicates: config.skipUnpricedOeDuplicates || false,
  });
  const key = createHash('sha1').update(payload).digest('hex');
  console.log(`[cache-key] config=${configId} updatedAt=${updated} key=${key.slice(0, 8)}...`);
  return key;
}

async function ensureCacheDir() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

async function readDiskCache(
  key: string,
  dataVersion: string
): Promise<{ xml: string; generatedAt: number; dataVersion: string } | null> {
  // На production використовуємо MongoDB для кешу
  if (!USE_DISK_CACHE) {
    try {
      const db = await connectToDatabase();
      if (!db) return null;

      // Створюємо індекси при першому зверненні
      try {
        await db.collection('xmlExportCache').createIndex({ key: 1 }, { name: 'xmlExportCache_key_idx', unique: true });
        await db.collection('xmlExportCache').createIndex({ generatedAt: 1 }, { name: 'xmlExportCache_generatedAt_idx' });
      } catch {
        // Індекси вже існують
      }

      const cached = await db.collection('xmlExportCache').findOne({ key });
      if (!cached) {
        console.log(`[cache-read-mongo] key=${key.slice(0, 8)}... MISS`);
        return null;
      }

      const age = Date.now() - cached.generatedAt;
      console.log(`[cache-read-mongo] key=${key.slice(0, 8)}... age=${Math.floor(age / 1000)}s`);

      if (Date.now() - cached.generatedAt > CACHE_TTL_MS) {
        console.log(`[cache-read-mongo] key=${key.slice(0, 8)}... TTL expired`);
        return null;
      }
      if (!cached.dataVersion || cached.dataVersion !== dataVersion) {
        console.log(`[cache-read-mongo] key=${key.slice(0, 8)}... dataVersion mismatch`);
        return null;
      }

      console.log(`[cache-read-mongo] key=${key.slice(0, 8)}... HIT`);
      return { xml: cached.xml, generatedAt: cached.generatedAt, dataVersion: cached.dataVersion };
    } catch (error) {
      console.log(`[cache-read-mongo] key=${key.slice(0, 8)}... ERROR`);
      return null;
    }
  }

  // Локальна файлова система (тільки для development)
  try {
    const filePath = path.join(CACHE_DIR, `${key}.xml`);
    const metaPath = path.join(CACHE_DIR, `${key}.json`);
    const metaRaw = await fs.readFile(metaPath, 'utf8');
    const meta = JSON.parse(metaRaw) as { generatedAt: number; dataVersion?: string };
    const age = Date.now() - meta.generatedAt;
    console.log(`[cache-read-disk] key=${key.slice(0, 8)}... age=${Math.floor(age / 1000)}s`);
    if (Date.now() - meta.generatedAt > CACHE_TTL_MS) {
      console.log(`[cache-read-disk] key=${key.slice(0, 8)}... TTL expired`);
      return null;
    }
    if (!meta.dataVersion || meta.dataVersion !== dataVersion) {
      console.log(`[cache-read-disk] key=${key.slice(0, 8)}... dataVersion mismatch`);
      return null;
    }
    const xml = await fs.readFile(filePath, 'utf8');
    console.log(`[cache-read-disk] key=${key.slice(0, 8)}... HIT`);
    return { xml, generatedAt: meta.generatedAt, dataVersion: meta.dataVersion };
  } catch (error) {
    console.log(`[cache-read-disk] key=${key.slice(0, 8)}... MISS`);
    return null;
  }
}

/** Будь-який останній кеш (навіть застарілий) — для stale-while-revalidate. */
async function readStaleDiskCache(
  key: string
): Promise<{ xml: string; generatedAt: number; dataVersion: string } | null> {
  if (!USE_DISK_CACHE) {
    try {
      const db = await connectToDatabase();
      if (!db) return null;

      const cached = await db.collection('xmlExportCache').findOne({ key });
      if (!cached) {
        console.log(`[cache-stale-mongo] key=${key.slice(0, 8)}... not found`);
        return null;
      }

      console.log(`[cache-stale-mongo] key=${key.slice(0, 8)}... found (${Buffer.byteLength(cached.xml)} bytes)`);
      return {
        xml: cached.xml,
        generatedAt: cached.generatedAt || Date.now(),
        dataVersion: cached.dataVersion || '',
      };
    } catch (error) {
      console.log(`[cache-stale-mongo] key=${key.slice(0, 8)}... ERROR: ${error instanceof Error ? error.message : 'unknown'}`);
      return null;
    }
  }

  try {
    const filePath = path.join(CACHE_DIR, `${key}.xml`);
    const metaPath = path.join(CACHE_DIR, `${key}.json`);
    const metaRaw = await fs.readFile(metaPath, 'utf8');
    const meta = JSON.parse(metaRaw) as { generatedAt: number; dataVersion?: string };
    const xml = await fs.readFile(filePath, 'utf8');
    console.log(`[cache-stale-disk] key=${key.slice(0, 8)}... found (${Buffer.byteLength(xml)} bytes)`);
    return {
      xml,
      generatedAt: meta.generatedAt || Date.now(),
      dataVersion: meta.dataVersion || '',
    };
  } catch {
    console.log(`[cache-stale-disk] key=${key.slice(0, 8)}... not found`);
    return null;
  }
}

async function writeDiskCache(key: string, xml: string, dataVersion: string) {
  // На production використовуємо MongoDB для кешу
  if (!USE_DISK_CACHE) {
    try {
      const db = await connectToDatabase();
      if (!db) {
        console.error('[cache-write-mongo] Failed to connect to database');
        return;
      }

      await db.collection('xmlExportCache').updateOne(
        { key },
        {
          $set: {
            xml,
            generatedAt: Date.now(),
            bytes: Buffer.byteLength(xml),
            dataVersion,
          },
        },
        { upsert: true }
      );
      console.log(`[cache-write-mongo] key=${key.slice(0, 8)}... saved`);
    } catch (error) {
      console.error('[cache-write-mongo] Failed to write XML export cache:', error);
    }
    return;
  }

  // Локальна файлова система (тільки для development)
  try {
    await ensureCacheDir();
    await Promise.all([
      fs.writeFile(path.join(CACHE_DIR, `${key}.xml`), xml, 'utf8'),
      fs.writeFile(
        path.join(CACHE_DIR, `${key}.json`),
        JSON.stringify({
          generatedAt: Date.now(),
          bytes: Buffer.byteLength(xml),
          dataVersion,
        }),
        'utf8'
      ),
    ]);
    console.log(`[cache-write-disk] key=${key.slice(0, 8)}... saved`);
  } catch (error) {
    console.error('[cache-write-disk] Failed to write XML export cache:', error);
  }
}

/** Скидає весь кеш XML-експортів (після синхронізації товарів). */
export async function invalidateXmlExportCache() {
  memoryCache.clear();

  if (!USE_DISK_CACHE) {
    try {
      const db = await connectToDatabase();
      if (db) {
        await db.collection('xmlExportCache').deleteMany({});
        console.log('[cache-invalidate-mongo] All XML cache entries cleared');
      }
    } catch (error) {
      console.error('[cache-invalidate-mongo] Failed to clear XML cache:', error);
    }
    return;
  }

  try {
    await ensureCacheDir();
    const files = await fs.readdir(CACHE_DIR);
    await Promise.all(files.map((file) => fs.unlink(path.join(CACHE_DIR, file)).catch(() => undefined)));
    console.log('[cache-invalidate-disk] All XML cache files cleared');
  } catch {
    // ignore
  }
}

export async function invalidateConfigCache(configId: string) {
  const db = await connectToDatabase();
  if (!db) return;

  try {
    const config = await db.collection('xmlExportConfigs').findOne({ _id: new ObjectId(configId) });
    if (!config) return;

    const cacheKey = buildCacheKey(config);
    memoryCache.delete(cacheKey);

    if (!USE_DISK_CACHE) {
      await db.collection('xmlExportCache').deleteOne({ key: cacheKey });
      console.log(`[cache-invalidate-mongo] Cache invalidated for config ${configId} key=${cacheKey.slice(0, 8)}...`);
    } else {
      try {
        await ensureCacheDir();
        await Promise.all([
          fs.unlink(path.join(CACHE_DIR, `${cacheKey}.xml`)).catch(() => undefined),
          fs.unlink(path.join(CACHE_DIR, `${cacheKey}.json`)).catch(() => undefined),
        ]);
        console.log(`[cache-invalidate-disk] Cache invalidated for config ${configId} key=${cacheKey.slice(0, 8)}...`);
      } catch {
        // ignore
      }
    }

    // Видаляємо файл з Blob Storage
    try {
      await deleteXmlFile(configId, config.name || 'unnamed');
      console.log(`[cache-invalidate-blob] Blob file deleted for config ${configId}`);
    } catch (error) {
      // Ігноруємо помилку якщо Blob Storage не налаштований
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (!errorMessage.includes('not configured')) {
        console.error('[cache-invalidate-blob] Error deleting blob file:', error);
      }
    }
  } catch (error) {
    console.error('Error invalidating config cache:', error);
  }
}

/**
 * Чищення невикористовуваних XML-даних:
 * - xmlExportCache: записи старші 1 год (TTL читання 15 хв) + записи видалених конфігурацій
 * - oePartsCache: застарілі версії OE даних
 * - xmlExportJobs: завершені джоби старші 7 днів + завислі queued/running джоби
 * - disk-кеш (development): файли старші 1 год
 */
export async function cleanupUnusedXmlData(db: Db): Promise<{
  xmlExportCache: number;
  xmlExportJobs: number;
  oePartsCache: number;
}> {
  const now = Date.now();
  const result = { xmlExportCache: 0, xmlExportJobs: 0, oePartsCache: 0 };

  // 1. xmlExportCache: TTL читання 15 хв, все старше 1 год — мертві дані
  const cacheCutoff = now - 60 * 60 * 1000;
  const expiredCache = await db
    .collection('xmlExportCache')
    .deleteMany({ generatedAt: { $lt: cacheCutoff } });
  result.xmlExportCache += expiredCache.deletedCount || 0;

  // Записи з configId видалених конфігурацій (документи без configId не чіпаємо —
  // вони ще можуть бути свіжим кешем від generateXmlExport)
  const existingConfigIds = (
    await db
      .collection('xmlExportConfigs')
      .find({}, { projection: { _id: 1 } })
      .toArray()
  ).map((c) => String(c._id));

  const orphanCache = await db.collection('xmlExportCache').deleteMany({
    configId: { $exists: true, $nin: existingConfigIds },
  });
  result.xmlExportCache += orphanCache.deletedCount || 0;

  // 2. oePartsCache: старі версії OE даних (TTL 24 год)
  const oeCutoff = now - OE_CACHE_TTL_MS;
  const oldOe = await db
    .collection('oePartsCache')
    .deleteMany({ cachedAt: { $lt: oeCutoff } });
  result.oePartsCache = oldOe.deletedCount || 0;

  // 3. xmlExportJobs: завершені джоби старші 7 днів
  const jobsCutoff = new Date(now - 7 * 24 * 60 * 60 * 1000);
  const oldJobs = await db.collection('xmlExportJobs').deleteMany({
    status: { $in: ['done', 'error', 'cancelled'] },
    finishedAt: { $lt: jobsCutoff },
  });
  result.xmlExportJobs += oldJobs.deletedCount || 0;

  // Завислі queued/running джоби (старші 3 год без оновлень) — бллокують нові генерації
  const staleCutoff = new Date(now - 3 * 60 * 60 * 1000);
  const staleJobs = await db.collection('xmlExportJobs').updateMany(
    {
      status: { $in: ['queued', 'running'] },
      updatedAt: { $lt: staleCutoff },
    },
    {
      $set: {
        status: 'error',
        error: 'Job auto-cleaned: stale (no updates for 3+ hours)',
        finishedAt: new Date(),
        updatedAt: new Date(),
      },
    }
  );
  result.xmlExportJobs += staleJobs.modifiedCount || 0;

  // 4. Disk-кеш (тільки development): TTL читання 15 хв
  if (USE_DISK_CACHE) {
    try {
      await ensureCacheDir();
      const files = await fs.readdir(CACHE_DIR);
      let diskDeleted = 0;
      for (const file of files) {
        const filePath = path.join(CACHE_DIR, file);
        const stat = await fs.stat(filePath).catch(() => null);
        if (stat && now - stat.mtimeMs > cacheCutoff) {
          await fs.unlink(filePath).catch(() => undefined);
          diskDeleted++;
        }
      }
      if (diskDeleted > 0) {
        console.log(`[cleanup] Disk cache: deleted ${diskDeleted} old files`);
      }
    } catch {
      // ігноруємо — development-only шлях
    }
  }

  console.log(
    `[cleanup] xmlExportCache: -${result.xmlExportCache}, xmlExportJobs: -${result.xmlExportJobs}, oePartsCache: -${result.oePartsCache}`
  );
  return result;
}

function buildXmlFromParts(
  parts: any[],
  fieldMappings: FieldMapping[],
  rootElement: string,
  itemElement: string,
  oePartsMap: Map<string, any> | null,
  signal?: AbortSignal
): string {
  const chunks = new Array<string>(parts.length + 3);
  chunks[0] = '<?xml version="1.0" encoding="UTF-8"?>\n';
  chunks[1] = `<${rootElement}>\n`;
  for (let i = 0; i < parts.length; i++) {
    if (i % 500 === 0) throwIfAborted(signal);
    chunks[i + 2] = renderPartXml(parts[i], oePartsMap, fieldMappings, itemElement);
  }
  throwIfAborted(signal);
  chunks[parts.length + 2] = `</${rootElement}>\n`;
  return chunks.join('');
}

/**
 * Генерує XML з паралельною вибіркою + кешем (пам'ять/диск).
 * Кеш інвалідується, якщо змінилися товари (dataVersion) або минув TTL.
 * staleWhileRevalidate — миттєва відповідь старим файлом + оновлення у фоні (для маркетплейсів).
 */
export async function generateXmlExport(
  db: Db,
  config: XmlExportConfigLike,
  limit?: number,
  options?: GenerateXmlOptions
): Promise<{
  xml: string;
  fromCache: boolean;
  stale?: boolean;
  skipped?: boolean;
  generatedAt: number;
  dataVersion: string;
}> {
  const configId = String(config._id || 'unknown');
  const genController = registerGeneration(configId, options?.signal);
  const signal = genController.signal;

  try {
    throwIfAborted(signal);

    const cacheKey = buildCacheKey(config);
    const now = Date.now();
    const dataVersion = await getPartsDataVersion(db);
    throwIfAborted(signal);

    if (!options?.forceRefresh) {
      const mem = memoryCache.get(cacheKey);
      if (
        mem &&
        now - mem.generatedAt < CACHE_TTL_MS &&
        mem.dataVersion === dataVersion
      ) {
        return {
          xml: mem.xml,
          fromCache: true,
          generatedAt: mem.generatedAt,
          dataVersion: mem.dataVersion,
        };
      }

      const disk = await readDiskCache(cacheKey, dataVersion);
      if (disk) {
        memoryCache.set(cacheKey, {
          xml: disk.xml,
          generatedAt: disk.generatedAt,
          key: cacheKey,
          dataVersion,
        });
        return {
          xml: disk.xml,
          fromCache: true,
          generatedAt: disk.generatedAt,
          dataVersion,
        };
      }

      if (options?.cacheOnly) {
        return {
          xml: '',
          fromCache: false,
          skipped: true,
          generatedAt: now,
          dataVersion,
        };
      }

      if (options?.staleWhileRevalidate) {
        const staleMem = mem && mem.xml ? mem : null;
        const staleDisk = staleMem ? null : await readStaleDiskCache(cacheKey);
        const stale = staleMem
          ? {
              xml: staleMem.xml,
              generatedAt: staleMem.generatedAt,
              dataVersion: staleMem.dataVersion,
            }
          : staleDisk;

        if (stale?.xml) {
          scheduleBackgroundRebuild(db, config, cacheKey);
          return {
            xml: stale.xml,
            fromCache: true,
            stale: true,
            generatedAt: stale.generatedAt,
            dataVersion: stale.dataVersion || dataVersion,
          };
        }
      }

      // Немає жодного кешу — не тримаємо браузер 5–10 хв (timeout)
      if (options?.backgroundIfCold) {
        console.log(`[cache] Cold cache detected for config=${configId}, scheduling background rebuild`);
        scheduleBackgroundRebuild(db, config, cacheKey);
        throw new XmlExportColdCacheError();
      }
    } else if (options?.cacheOnly) {
      // forceRefresh + cacheOnly не має сенсу — нічого не будуємо
      return {
        xml: '',
        fromCache: false,
        skipped: true,
        generatedAt: now,
        dataVersion,
      };
    }

    const started = Date.now();
    const fieldMappings = config.fieldMappings || [];
    const sourceFields = collectSourceFields(fieldMappings);
    const projection = buildPartsProjection(sourceFields);
    const rootElement = config.rootElement || 'catalog';
    const itemElement = config.itemElement || 'item';

    projection.itemNumber = 1;
    projection.catalogNumber = 1;
    projection.createdAt = 1;

    const previewLimit = limit && limit > 0 && limit <= 2000 ? limit : null;

    console.log(
      `[xml-gen] building config=${configId} cacheKey=${cacheKey.slice(0, 8)}… force=${Boolean(options?.forceRefresh)} previewLimit=${previewLimit ?? 'full'}`
    );

    const sample = await db.collection('parts').findOne({}, { projection: { _id: 1 } });
    throwIfAborted(signal);
    const partsCollection = sample ? 'parts' : 'partreferences';

    let parts: any[];
    let oePartsMap: Map<string, any>;

    if (previewLimit) {
      // Прев'ю: не скануємо всі 70k — лише обмежену вибірку
      parts = await fetchPartsLimited(db, partsCollection, projection, previewLimit, config, signal);
      throwIfAborted(signal);
      oePartsMap = await loadOePartsMapForParts(db, sourceFields, parts, signal);
    } else {
      // Повний експорт: використовуємо кешований OE map
      oePartsMap = await loadOePartsMapCached(db, sourceFields, signal);
      throwIfAborted(signal);
      // Використовуємо MongoDB query filters для оптимізації
      parts = await fetchPartsParallel(
        db,
        partsCollection,
        projection,
        config.onlyInStock || false,
        config.skipZeroPrice || false,
        config.skipUnpricedOeDuplicates || false,
        signal
      );
      throwIfAborted(signal);
    }

    const oeMapOrNull = oePartsMap.size > 0 ? oePartsMap : null;
    console.log(`[xml-gen] Building XML for ${parts.length} parts with ${oePartsMap.size} OE entries`);

    const xml = buildXmlFromParts(
      parts,
      fieldMappings,
      rootElement,
      itemElement,
      oeMapOrNull,
      signal
    );
    throwIfAborted(signal);
    const generatedAt = Date.now();
    const freshVersion = await getPartsDataVersion(db);

    memoryCache.set(cacheKey, {
      xml,
      generatedAt,
      key: cacheKey,
      dataVersion: freshVersion,
    });
    await writeDiskCache(cacheKey, xml, freshVersion);

    console.log(
      `[xml-gen-done] config=${configId} cacheKey=${cacheKey.slice(0, 8)}... parts=${parts.length} bytes=${Buffer.byteLength(xml)} duration=${generatedAt - started}ms version=${freshVersion.slice(0, 20)}...`
    );

    return { xml, fromCache: false, generatedAt, dataVersion: freshVersion };
  } finally {
    unregisterGeneration(configId, genController);
  }
}

function scheduleBackgroundRebuild(
  db: Db,
  config: XmlExportConfigLike,

  cacheKey: string
) {
  if (rebuildInFlight.has(cacheKey)) return;
  rebuildInFlight.add(cacheKey);

  // setTimeout(0) від’єднує від HTTP-запиту — інакше вкладка «вічно вантажить»,
  // поки в тому ж тіку крутиться повна генерація 70k товарів.
  setTimeout(() => {
    void generateXmlExport(db, config, undefined, { forceRefresh: true })
      .then(() => console.log(`XML feed background refresh done: ${cacheKey}`))
      .catch((error) => {
        if (
          error instanceof XmlExportAbortedError ||
          (error as Error)?.name === 'XmlExportAbortedError'
        ) {
          console.log(`XML feed background refresh aborted: ${cacheKey}`);
          return;
        }
        console.error(`XML feed background refresh failed: ${cacheKey}`, error);
      })
      .finally(() => rebuildInFlight.delete(cacheKey));
  }, 0);
}

/** Після синхронізації каталогу — оновити всі активні публічні фіди у фоні. */
export async function refreshPublicXmlFeedsInBackground(db: Db) {
  try {
    const links = await db
      .collection('xmlExportLinks')
      .find({ active: true })
      .toArray();

    // Отримуємо унікальні конфігурації
    const uniqueConfigIds = new Set(links.map(link => link.configId));

    for (const configId of uniqueConfigIds) {
      const config = await db.collection('xmlExportConfigs').findOne({
        _id: new ObjectId(configId),
      });
      if (!config) continue;

      const cacheKey = buildCacheKey(config);
      scheduleBackgroundRebuild(db, config, cacheKey);
    }

    console.log(`Scheduled background refresh for ${uniqueConfigIds.size} XML configurations`);
  } catch (error) {
    console.error('Failed to schedule public XML feed refresh:', error);
  }
}

export function getPublicExportBaseUrl(req?: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_BASE_URL || process.env.VERCEL_URL || '';
  if (envUrl) {
    const normalized = envUrl.replace(/\/$/, '');
    return normalized.startsWith('http') ? normalized : `https://${normalized}`;
  }

  if (req) {
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || 'localhost:3000';
    const proto =
      req.headers.get('x-forwarded-proto') ||
      (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https');
    return `${proto}://${host}`;
  }

  return 'http://localhost:3000';
}

export function buildPublicExportUrl(token: string, req?: Request): string {
  return `${getPublicExportBaseUrl(req)}/api/xml-export-public/${token}`;
}

export function createXmlExportStream(
  db: Db,
  config: XmlExportConfigLike
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const { xml } = await generateXmlExport(db, config);
        controller.enqueue(encoder.encode(xml));
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}
