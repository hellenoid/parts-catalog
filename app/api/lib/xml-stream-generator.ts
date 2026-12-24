import type { Db, Document, FindCursor } from 'mongodb';
import { ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { connectToDatabase } from './mongodb';
import {
  getPricedOeKeys,
  isUnpricedOeDuplicate,
  type FieldMapping,
  type XmlExportConfigLike,
} from './xml-export-generator';
import {
  appendConditionAssessment,
  ensureConditionAssessmentDictionary,
  translateConditionAssessment,
} from './condition-assessments';
import { getCatalogDataVersion } from './catalog-data-version';

/**
 * Streaming XML Generator
 * Генерує XML поштучно без завантаження всіх даних в пам'ять
 * Призначений для використання з Vercel Blob Storage або прямого streaming
 */

const BATCH_SIZE = 1000; // Кількість товарів за один цикл
const OE_BATCH_SIZE = 5000; // Кількість OE записів для завантаження
const OE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 години для кешу OE даних

interface StreamGeneratorOptions {
  config: XmlExportConfigLike;
  chunkSize?: number; // Розмір чанку для stream (в байтах)
  signal?: AbortSignal;
  onProgress?: (processed: number, total: number) => void;
  // Готова версія даних (напр., обчислена один раз для кількох конфігів).
  // Якщо не передана — обчислюється через getCatalogDataVersion.
  dataVersion?: string;
}

interface XmlStreamGenerator {
  stream: Readable;
  metadata: {
    totalItems: number;
    generatedAt: number;
    dataVersion: string;
  };
}

/**
 * Генерує XML stream з використанням курсора MongoDB
 * Не завантажує всі дані в пам'ять одночасно
 */
export async function generateXmlStream(
  db: Db,
  options: StreamGeneratorOptions
): Promise<XmlStreamGenerator> {
  const { config, signal, onProgress } = options;
  const configId = String(config._id || 'unknown');
  const chunkSize = options.chunkSize || 64 * 1024; // 64KB за раз

  throwIfAborted(signal);

  const fieldMappings = config.fieldMappings || [];
  await ensureConditionAssessmentDictionary(db);
  throwIfAborted(signal);
  const sourceFields = collectSourceFields(fieldMappings);
  const projection = buildPartsProjection(sourceFields);
  const rootElement = config.rootElement || 'catalog';
  const itemElement = config.itemElement || 'item';

  projection.itemNumber = 1;
  projection.catalogNumber = 1;

  // Визначаємо колекцію
  const sample = await db.collection('parts').findOne({}, { projection: { _id: 1 } });
  throwIfAborted(signal);
  const partsCollection = sample ? 'parts' : 'partreferences';

  // Множина OE-номерів, для яких є товар з ціною — для пропуску безціночних дублікатів
  const skipUnpricedOe = Boolean(config.skipUnpricedOeDuplicates);
  const pricedOeKeys = skipUnpricedOe
    ? await getPricedOeKeys(db, partsCollection, Boolean(config.onlyInStock))
    : null;
  throwIfAborted(signal);

  // Будуємо query фільтри
  const filter: Document = {};
  if (config.onlyInStock) {
    filter['availability.free'] = { $gt: 0 };
  }
  if (config.skipZeroPrice) {
    filter.price = { $gt: 0 };
  }

  console.log(`[xml-stream] Filter: onlyInStock=${config.onlyInStock}, skipZeroPrice=${config.skipZeroPrice}`);

  // Отримуємо загальну кількість для прогресу
  const totalItems = await db.collection(partsCollection).countDocuments(filter);
  throwIfAborted(signal);

  console.log(`[xml-stream] Total items in DB matching filter: ${totalItems}`);

  // Створюємо Readable stream
  const stream = new Readable({
    read() {
      // Stream буде заповнюватися автоматично
    },
  });

  // Async wrapper для заповнення stream
  (async () => {
    try {
      // Записуємо XML header
      stream.push('<?xml version="1.0" encoding="UTF-8"?>\n');
      stream.push(`<${rootElement}>\n`);

      // Завантажуємо OE дані батчами
      const oePartsMap = await loadOePartsMapStreaming(db, sourceFields, signal);
      throwIfAborted(signal);

      console.log(`[xml-stream] Starting generation for ${totalItems} items, OE map size: ${oePartsMap.size}`);

      // Сортування за createdAt (новіші першими) — той самий порядок, що в /catalog.
      // Використовує індекс createdAt_-1, тому не потребує сортування в пам'яті.
      const cursor = db.collection(partsCollection)
        .find(filter, {
          projection,
          batchSize: BATCH_SIZE,
          maxTimeMS: 600000, // 10 хвилин максимальний час виконання курсора
        })
        .sort({ createdAt: -1 });

      let processed = 0;
      let buffer = '';
      let lastLogTime = Date.now();

      for await (const part of cursor) {
        throwIfAborted(signal);

        if (pricedOeKeys && isUnpricedOeDuplicate(part, pricedOeKeys)) {
          continue;
        }

        // Генеруємо XML для одного товара
        const xmlChunk = renderPartXml(part, oePartsMap, fieldMappings, itemElement);
        buffer += xmlChunk;

        // Якщо buffer перевищує chunkSize, відправляємо в stream
        if (buffer.length >= chunkSize) {
          stream.push(buffer);
          buffer = '';
        }

        processed++;
        if (onProgress && processed % 100 === 0) {
          onProgress(processed, totalItems);
        }

        // Логуємо кожні 5000 товарів для діагностики
        if (processed % 5000 === 0) {
          const now = Date.now();
          const elapsed = now - lastLogTime;
          console.log(`[xml-stream] Processed ${processed}/${totalItems} items, last 5000 took ${elapsed}ms`);
          lastLogTime = now;
        }
      }

      // Закриваємо курсор aggregation pipeline
      if (cursor) {
        await cursor.close();
      }

      // Відправляємо залишок
      if (buffer) {
        stream.push(buffer);
      }

      // Записуємо closing tag
      stream.push(`</${rootElement}>\n`);
      stream.push(null); // Signal end of stream

      console.log(`[xml-stream] Completed generation for ${processed} items`);
    } catch (error) {
      if (signal?.aborted) {
        console.log('[xml-stream] Generation aborted');
      } else {
        console.error('[xml-stream] Generation error:', error);
      }
      stream.destroy(error as Error);
    }
  })();

  const dataVersion = options.dataVersion ?? (await getCatalogDataVersion(db));

  return {
    stream,
    metadata: {
      totalItems,
      generatedAt: Date.now(),
      dataVersion,
    },
  };
}

/**
 * Отримує dataVersion для OE даних (залежить від останнього оновлення partreferences)
 */
export async function getOeDataVersion(db: Db): Promise<string> {
  try {
    const col = db.collection('partreferences');
    // count + max(updatedAt): будь-яка правка будь-якого запису (timestamps: true)
    // змінює версію. Раніший варіант (newest by _id) ловив лише вставки
    // та правки останнього документа — старіші правки давали stale OE.
    const [count, newestUpd] = await Promise.all([
      col.countDocuments(),
      col
        .find({ updatedAt: { $exists: true, $ne: null } })
        .project({ updatedAt: 1 })
        .sort({ updatedAt: -1 })
        .limit(1)
        .toArray(),
    ]);
    if (count === 0) return 'empty';
    const updatedAt = newestUpd[0]?.updatedAt;
    return `${count}|${updatedAt ? new Date(updatedAt).toISOString() : 'no-updated'}`;
  } catch (error) {
    console.error('[oe-stream] Error getting OE data version:', error);
    return 'error';
  }
}

/**
 * Завантажує OE дані з кешу MongoDB (який заповнюється lookup-cache endpoint)
 */
async function loadOePartsFromCache(db: Db, dataVersion: string): Promise<Map<string, any> | null> {
  try {
    const cached = await db.collection('oePartsCache').findOne({ dataVersion });
    if (!cached) {
      console.log('[oe-cache] Cache miss for data version');
      return null;
    }

    const age = Date.now() - cached.cachedAt;
    if (age > OE_CACHE_TTL_MS) {
      console.log(`[oe-cache] Cache expired (age: ${Math.floor(age / 1000)}s)`);
      return null;
    }

    // Відновлюємо Map з кешованих даних
    const oePartsMap = new Map<string, any>();
    if (cached.data && Array.isArray(cached.data)) {
      for (const entry of cached.data) {
        if (entry.key && entry.value) {
          oePartsMap.set(entry.key, entry.value);
        }
      }
    }

    console.log(`[oe-cache] Cache hit: ${oePartsMap.size} entries, age: ${Math.floor(age / 1000)}s`);
    return oePartsMap;
  } catch (error) {
    console.error('[oe-cache] Error loading from cache:', error);
    return null;
  }
}

/**
 * Завантажує OE дані з streaming підтримкою та кешуванням
 * Батчами по 5000 записів для зменшення споживання пам'яті
 * Спочатку перевіряє кеш (який заповнюється lookup-cache endpoint), якщо немає - завантажує з БД
 */
export async function loadOePartsMapStreaming(
  db: Db,
  sourceFields: string[],
  signal?: AbortSignal
): Promise<Map<string, any>> {
  const oePartsMap = new Map<string, any>();

  if (!needsOeData(sourceFields)) {
    return oePartsMap;
  }

  throwIfAborted(signal);

  // Спробуємо завантажити з кешу (який заповнюється lookup-cache endpoint)
  const dataVersion = await getOeDataVersion(db);
  console.log(`[oe-stream] OE data version: ${dataVersion.slice(0, 30)}...`);

  const cached = await loadOePartsFromCache(db, dataVersion);
  if (cached && cached.size > 0) {
    console.log(`[oe-stream] Using cached OE data: ${cached.size} entries`);
    return cached;
  }

  // Якщо кеш не знайдено або застарів, завантажуємо з БД
  console.log('[oe-stream] Cache miss, loading OE parts from database...');

  const projection = buildOeProjection(sourceFields);
  const cursor = db.collection('partreferences').find({}, {
    projection,
    batchSize: OE_BATCH_SIZE,
  });

  try {
    let loaded = 0;
    for await (const part of cursor) {
      throwIfAborted(signal);

      if (!part.partNumber) continue;

      const normalized = normalizeNumber(part.partNumber);

      // Зберігаємо за нормалізованим номером
      if (normalized && !oePartsMap.has(normalized)) {
        oePartsMap.set(normalized, part);
      }

      // Зберігаємо за оригінальним номером
      if (part.partNumber && !oePartsMap.has(part.partNumber)) {
        oePartsMap.set(part.partNumber, part);
      }

      // Зберігаємо за нижнім регістром
      if (part.partNumber && !oePartsMap.has(part.partNumber.toLowerCase())) {
        oePartsMap.set(part.partNumber.toLowerCase(), part);
      }

      loaded++;
      if (loaded % 10000 === 0) {
        console.log(`[oe-stream] Loaded ${loaded} OE parts, map size: ${oePartsMap.size}`);
      }
    }

    console.log(`[oe-stream] Completed loading ${loaded} OE parts, map size: ${oePartsMap.size}`);
  } finally {
    await cursor.close();
  }

  return oePartsMap;
}

/**
 * Helper functions (скопійовані з xml-export-generator.ts для незалежності)
 */

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new Error('XML generation aborted');
  }
}

export function collectSourceFields(fieldMappings: FieldMapping[]): string[] {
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

export function needsOeData(sourceFields: string[]): boolean {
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
    ...(hasAvailabilityFree ? {} : { availability: 1 }),
  };

  for (const field of sourceFields) {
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
      projection.nameUA = 1;
      projection.nameUa = 1;
      continue;
    } else if (field === 'oe_nameRU') {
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
    } else if (field === 'brand') {
      projection.brand = 1;
      projection.make = 1; // fallback: make може бути в brand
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

function normalizeNumber(num: string): string {
  if (!num) return '';
  return num.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

const XML_SPECIAL = /[&<>"']/;

export function escapeXml(unsafe: unknown): string {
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

export function xmlElement(tag: string, content: unknown): string {
  return `<${tag}>${escapeXml(content)}</${tag}>`;
}

function getValue(col: string, partData: any, oeData?: any): unknown {
  switch (col) {
    case 'availability.free':
      return partData.availability?.free ?? 0;
    case 'manufacturerNumber': {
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
      return appendConditionAssessment(partData.name || '', partData, true);
    case 'nameUa':
      return appendConditionAssessment(partData.nameUa || '', partData, true);
    case 'conditionAssessment':
      return translateConditionAssessment(partData.conditionAssessment, true);
    case 'oe_nameUA':
      if (oeData) {
        if (oeData.nameUA) return appendConditionAssessment(oeData.nameUA, partData, true);
        if (oeData.name) return appendConditionAssessment(oeData.name, partData, true);
      }
      return appendConditionAssessment(partData.nameUa || partData.nameUA || '', partData, true);
    case 'oe_nameRU':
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

function isEmptyValue(v: unknown): boolean {
  if (v == null) return true;
  if (typeof v === 'string') return v.trim() === '';
  return false;
}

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
      if (seenFields.has(sourceField)) continue;
      seenFields.add(sourceField);

      const v = getValue(sourceField, part, oePart);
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

/** Кандидатні ключі, за якими товар може матчити OE-запис (як у findOePart). */
export function oeLookupCandidates(part: any): string[] {
  const manufacturerNumber = part.manufacturerNumber || '';
  const partNumber = part.partNumber || '';
  const catalogNumber = part.catalogNumber || '';

  return [
    ...new Set(
      [
        manufacturerNumber,
        partNumber,
        catalogNumber,
        normalizeNumber(manufacturerNumber),
        normalizeNumber(partNumber),
        normalizeNumber(catalogNumber),
      ].filter(Boolean)
    ),
  ];
}

/** Знаходить OE-запис і ключ, за яким відбувся матч. */
export function findOePartEntry(
  part: any,
  oePartsMap: Map<string, any> | null
): { oePart: any; key: string } | null {
  if (!oePartsMap || oePartsMap.size === 0) return null;
  for (const num of oeLookupCandidates(part)) {
    const oePart = oePartsMap.get(num);
    if (oePart) return { oePart, key: num };
  }
  return null;
}

/** Знаходить OE-запис для товару за manufacturerNumber/partNumber/catalogNumber. */
export function findOePart(part: any, oePartsMap: Map<string, any> | null): any {
  return findOePartEntry(part, oePartsMap)?.oePart ?? null;
}

/**
 * Резолвить значення для списку sourceFields одного товару.
 * Використовується shared-values шаром: обчислюється один раз на товар,
 * а конфіги лише компонують ці значення у свої XML-теги.
 */
export function resolveSourceFieldValues(
  part: any,
  oePart: any,
  sourceFields: string[]
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of sourceFields) {
    values[field] = getValue(field, part, oePart);
  }
  return values;
}

export function renderPartXml(
  part: any,
  oePartsMap: Map<string, any> | null,
  fieldMappings: FieldMapping[],
  itemElement: string
): string {
  const oePart = findOePart(part, oePartsMap);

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

