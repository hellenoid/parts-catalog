import type { Db, Document } from 'mongodb';
import { ObjectId } from 'mongodb';
import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

export interface FieldMapping {
  targetField: string;
  sourceFields?: string[];
  sourceField?: string;
  mergeStrategy?: 'first' | 'concat' | 'concat-space' | 'priority';
  required?: boolean;
  dataType?: 'text' | 'number' | 'url' | 'image';
}

export interface XmlExportFilters {
  limit?: number;
  startFrom?: string;
  endTo?: string;
  filterBy?: string;
  filterValue?: string;
}

export interface XmlExportConfigLike {
  _id?: string | ObjectId;
  name?: string;
  rootElement?: string;
  itemElement?: string;
  fieldMappings?: FieldMapping[];
  updatedAt?: Date | string;
}

const XML_SPECIAL = /[&<>"']/;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 хв (або раніше, якщо змінилися товари)
const PARALLEL_WORKERS = 8;
const CACHE_DIR = path.join(process.cwd(), 'data', 'xml-exports');

type MemoryCacheEntry = {
  xml: string;
  generatedAt: number;
  key: string;
  dataVersion: string;
};

const memoryCache = new Map<string, MemoryCacheEntry>();
const rebuildInFlight = new Set<string>();

export type GenerateXmlOptions = {
  forceRefresh?: boolean;
  /** Для публічних фідів маркетплейсів: віддати останній файл одразу, оновити у фоні */
  staleWhileRevalidate?: boolean;
};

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
  return num.replace(/[-\s]/g, '').toUpperCase();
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

function buildPartsProjection(sourceFields: string[]): Document {
  const projection: Document = {
    manufacturerNumber: 1,
    partNumber: 1,
    itemNumber: 1,
    catalogNumber: 1,
  };

  for (const field of sourceFields) {
    if (field.startsWith('oe_')) continue;

    if (field === 'availability.free') {
      projection['availability.free'] = 1;
    } else if (field === 'nameUA') {
      projection.nameUA = 1;
      projection.nameUa = 1;
      projection.name = 1;
    } else if (field === 'nameRU') {
      projection.nameRU = 1;
      projection.name = 1;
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
    } else if (field.includes('.')) {
      projection[field] = 1;
    } else {
      projection[field] = 1;
    }
  }

  return projection;
}

function buildOeProjection(sourceFields: string[]): Document {
  const projection: Document = { partNumber: 1 };
  for (const field of sourceFields) {
    if (field.startsWith('oe_')) {
      projection[field.replace(/^oe_/, '').replace(/Clean$/, '')] = 1;
    }
  }
  return projection;
}

function getValue(col: string, partData: any, oeData?: any): unknown {
  switch (col) {
    case 'availability.free':
      return partData.availability?.free ?? 0;
    case 'manufacturerNumber':
      // Fallback: щоб <article> не був порожнім, якщо артикул відсутній
      return (
        partData.manufacturerNumber ||
        partData.partNumber ||
        partData.catalogNumber ||
        partData.itemNumber ||
        ''
      );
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
    case 'brand':
      return partData.brand || oeData?.brand || '';
    case 'nameUA':
      return partData.nameUA || partData.nameUa || oeData?.nameUA || partData.name || '';
    case 'nameRU':
      return partData.nameRU || oeData?.nameRU || partData.name || '';
    case 'make':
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

function matchesFilters(part: any, filters?: XmlExportFilters): boolean {
  if (!filters) return true;
  const { startFrom, endTo, filterBy, filterValue } = filters;

  if (filterBy && filterValue) {
    if (filterBy === 'partNumber') {
      const search = filterValue.toLowerCase();
      if (
        !(part.manufacturerNumber || '').toLowerCase().includes(search) &&
        !(part.partNumber || '').toLowerCase().includes(search)
      ) {
        return false;
      }
    } else if (filterBy === 'crossNumber') {
      const search = filterValue.toLowerCase();
      if (!(part.crossNumbers || []).some((cn: string) => cn.toLowerCase().includes(search))) {
        return false;
      }
    }
  }

  if (startFrom && endTo) {
    const partNum = parseInt(part.itemNumber || part.catalogNumber || '0', 10);
    if (!(partNum >= parseInt(endTo, 10) && partNum <= parseInt(startFrom, 10))) {
      return false;
    }
  }

  return true;
}

function renderPartXml(
  part: any,
  oePartsMap: Map<string, any> | null,
  fieldMappings: FieldMapping[],
  itemElement: string
): string {
  const oePart =
    oePartsMap && oePartsMap.size > 0
      ? oePartsMap.get(normalizeNumber(part.manufacturerNumber || part.partNumber || ''))
      : null;

  let xml = `  <${itemElement}>\n`;

  for (const mapping of fieldMappings) {
    let value: unknown = '';

    if (mapping.sourceFields?.length) {
      const values: unknown[] = [];
      for (const sourceField of mapping.sourceFields) {
        const v = getValue(sourceField, part, oePart);
        if (v !== '' && v != null) values.push(v);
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

    if (mapping.dataType === 'number' && value !== '' && value != null) {
      const numValue = parseFloat(String(value));
      if (!isNaN(numValue)) value = String(numValue);
    }

    if (mapping.targetField === 'condition' && value) {
      const lower = String(value).toLowerCase();
      if (lower.includes('нова') || lower.includes('new')) continue;
    }

    if (mapping.targetField === 'quantity' && Number(value) === 0) continue;
    if (!mapping.required && (value === '' || value == null)) continue;

    // Нормалізуємо null/undefined до порожнього рядка — завжди <tag></tag>
    const content = value == null ? '' : value;
    xml += `    ${xmlElement(mapping.targetField, content)}\n`;
  }

  xml += `  </${itemElement}>\n`;
  return xml;
}

async function loadOePartsMap(db: Db, sourceFields: string[]): Promise<Map<string, any>> {
  const oePartsMap = new Map<string, any>();
  if (!needsOeData(sourceFields)) return oePartsMap;

  const oeParts = await db
    .collection('partreferences')
    .find({}, { projection: buildOeProjection(sourceFields) })
    .toArray();

  for (const part of oeParts) {
    if (!part.partNumber) continue;
    const normalized = normalizeNumber(part.partNumber);
    if (normalized && !oePartsMap.has(normalized)) oePartsMap.set(normalized, part);
  }
  return oePartsMap;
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

async function fetchPartsParallel(db: Db, collectionName: string, projection: Document): Promise<any[]> {
  const col = db.collection(collectionName);
  const [first] = await col.find({}, { projection: { _id: 1 } }).sort({ _id: 1 }).limit(1).toArray();
  const [last] = await col.find({}, { projection: { _id: 1 } }).sort({ _id: -1 }).limit(1).toArray();

  if (!first || !last) return [];

  const bounds = splitObjectIdRange(first._id as ObjectId, last._id as ObjectId, PARALLEL_WORKERS);

  const batches = await Promise.all(
    bounds.map(({ from, to }, i) =>
      col
        .find(
          i === PARALLEL_WORKERS - 1
            ? { _id: { $gte: from, $lte: last._id } }
            : { _id: { $gte: from, $lt: to } },
          { projection }
        )
        .toArray()
    )
  );

  const parts = batches.flat();
  // Нові товари зверху (як у старому експорті / зручно перевіряти)
  parts.sort((a, b) => {
    const aNum = parseInt(String(a.itemNumber || a.catalogNumber || '0'), 10) || 0;
    const bNum = parseInt(String(b.itemNumber || b.catalogNumber || '0'), 10) || 0;
    if (bNum !== aNum) return bNum - aNum;
    return String(b._id).localeCompare(String(a._id));
  });
  return parts;
}

/** Дешевий відбиток стану каталогу — щоб не віддавати застарілий кеш. */
async function getPartsDataVersion(db: Db): Promise<string> {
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
  return [
    count,
    String(inserted?._id || ''),
    inserted?.itemNumber || '',
    inserted?.createdAt || '',
    updated?.updatedAt || '',
    updated?.itemNumber || '',
  ].join('|');
}

function buildCacheKey(config: XmlExportConfigLike, filters?: XmlExportFilters): string {
  const configId = String(config._id || 'unknown');
  const updated = config.updatedAt ? new Date(config.updatedAt).getTime() : 0;
  const payload = JSON.stringify({
    configId,
    updated,
    rootElement: config.rootElement,
    itemElement: config.itemElement,
    fieldMappings: config.fieldMappings,
    filters: filters || null,
  });
  return createHash('sha1').update(payload).digest('hex');
}

async function ensureCacheDir() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

async function readDiskCache(
  key: string,
  dataVersion: string
): Promise<{ xml: string; generatedAt: number; dataVersion: string } | null> {
  try {
    const filePath = path.join(CACHE_DIR, `${key}.xml`);
    const metaPath = path.join(CACHE_DIR, `${key}.json`);
    const metaRaw = await fs.readFile(metaPath, 'utf8');
    const meta = JSON.parse(metaRaw) as { generatedAt: number; dataVersion?: string };
    if (Date.now() - meta.generatedAt > CACHE_TTL_MS) return null;
    if (!meta.dataVersion || meta.dataVersion !== dataVersion) return null;
    const xml = await fs.readFile(filePath, 'utf8');
    return { xml, generatedAt: meta.generatedAt, dataVersion: meta.dataVersion };
  } catch {
    return null;
  }
}

/** Будь-який останній кеш (навіть застарілий) — для stale-while-revalidate. */
async function readStaleDiskCache(
  key: string
): Promise<{ xml: string; generatedAt: number; dataVersion: string } | null> {
  try {
    const filePath = path.join(CACHE_DIR, `${key}.xml`);
    const metaPath = path.join(CACHE_DIR, `${key}.json`);
    const metaRaw = await fs.readFile(metaPath, 'utf8');
    const meta = JSON.parse(metaRaw) as { generatedAt: number; dataVersion?: string };
    const xml = await fs.readFile(filePath, 'utf8');
    return {
      xml,
      generatedAt: meta.generatedAt || Date.now(),
      dataVersion: meta.dataVersion || '',
    };
  } catch {
    return null;
  }
}

async function writeDiskCache(key: string, xml: string, dataVersion: string) {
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
  } catch (error) {
    console.error('Failed to write XML export cache:', error);
  }
}

/** Скидає весь кеш XML-експортів (після синхронізації товарів). */
export async function invalidateXmlExportCache() {
  memoryCache.clear();
  try {
    await ensureCacheDir();
    const files = await fs.readdir(CACHE_DIR);
    await Promise.all(files.map((file) => fs.unlink(path.join(CACHE_DIR, file)).catch(() => undefined)));
  } catch {
    // ignore
  }
}

function buildXmlFromParts(
  parts: any[],
  fieldMappings: FieldMapping[],
  rootElement: string,
  itemElement: string,
  oePartsMap: Map<string, any> | null
): string {
  const chunks = new Array<string>(parts.length + 3);
  chunks[0] = '<?xml version="1.0" encoding="UTF-8"?>\n';
  chunks[1] = `<${rootElement}>\n`;
  for (let i = 0; i < parts.length; i++) {
    chunks[i + 2] = renderPartXml(parts[i], oePartsMap, fieldMappings, itemElement);
  }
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
  filters?: XmlExportFilters,
  options?: GenerateXmlOptions
): Promise<{ xml: string; fromCache: boolean; stale?: boolean; generatedAt: number; dataVersion: string }> {
  const cacheKey = buildCacheKey(config, filters);
  const now = Date.now();
  const dataVersion = await getPartsDataVersion(db);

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

    if (options?.staleWhileRevalidate) {
      const staleMem =
        mem && mem.xml
          ? mem
          : null;
      const staleDisk = staleMem ? null : await readStaleDiskCache(cacheKey);
      const stale = staleMem
        ? {
            xml: staleMem.xml,
            generatedAt: staleMem.generatedAt,
            dataVersion: staleMem.dataVersion,
          }
        : staleDisk;

      if (stale?.xml) {
        scheduleBackgroundRebuild(db, config, filters, cacheKey);
        return {
          xml: stale.xml,
          fromCache: true,
          stale: true,
          generatedAt: stale.generatedAt,
          dataVersion: stale.dataVersion || dataVersion,
        };
      }
    }
  }

  const started = Date.now();
  const fieldMappings = config.fieldMappings || [];
  const sourceFields = collectSourceFields(fieldMappings);
  const projection = buildPartsProjection(sourceFields);
  const rootElement = config.rootElement || 'catalog';
  const itemElement = config.itemElement || 'item';
  const limit = filters?.limit && filters.limit > 0 ? filters.limit : undefined;

  if (filters?.filterBy === 'crossNumber') {
    projection.crossNumbers = 1;
  }

  projection.itemNumber = 1;
  projection.catalogNumber = 1;

  const [oePartsMap, sample] = await Promise.all([
    loadOePartsMap(db, sourceFields),
    db.collection('parts').findOne({}, { projection: { _id: 1 } }),
  ]);

  const partsCollection = sample ? 'parts' : 'partreferences';
  let parts = await fetchPartsParallel(db, partsCollection, projection);

  if (filters) {
    parts = parts.filter((part) => matchesFilters(part, filters));
  }
  if (limit) {
    parts = parts.slice(0, limit);
  }

  const oeMapOrNull = oePartsMap.size > 0 ? oePartsMap : null;
  const xml = buildXmlFromParts(parts, fieldMappings, rootElement, itemElement, oeMapOrNull);
  const generatedAt = Date.now();
  const freshVersion = await getPartsDataVersion(db);

  memoryCache.set(cacheKey, {
    xml,
    generatedAt,
    key: cacheKey,
    dataVersion: freshVersion,
  });
  void writeDiskCache(cacheKey, xml, freshVersion);

  console.log(
    `XML export built: ${parts.length} parts, ${Buffer.byteLength(xml)} bytes, ${generatedAt - started}ms, version=${freshVersion}`
  );

  return { xml, fromCache: false, generatedAt, dataVersion: freshVersion };
}

function scheduleBackgroundRebuild(
  db: Db,
  config: XmlExportConfigLike,
  filters: XmlExportFilters | undefined,
  cacheKey: string
) {
  if (rebuildInFlight.has(cacheKey)) return;
  rebuildInFlight.add(cacheKey);
  void generateXmlExport(db, config, filters, { forceRefresh: true })
    .then(() => console.log(`XML feed background refresh done: ${cacheKey}`))
    .catch((error) => console.error(`XML feed background refresh failed: ${cacheKey}`, error))
    .finally(() => rebuildInFlight.delete(cacheKey));
}

/** Після синхронізації каталогу — оновити всі активні публічні фіди у фоні. */
export async function refreshPublicXmlFeedsInBackground(db: Db) {
  try {
    const links = await db
      .collection('xmlExportLinks')
      .find({ active: true })
      .toArray();

    for (const link of links) {
      const config = await db.collection('xmlExportConfigs').findOne({
        _id: new ObjectId(link.configId),
      });
      if (!config) continue;

      const filters: XmlExportFilters | undefined = link.filters
        ? {
            limit: link.filters.limit,
            startFrom: link.filters.startFrom,
            endTo: link.filters.endTo,
            filterBy: link.filters.filterBy,
            filterValue: link.filters.filterValue,
          }
        : undefined;

      const cacheKey = buildCacheKey(config, filters);
      scheduleBackgroundRebuild(db, config, filters, cacheKey);
    }

    console.log(`Scheduled background refresh for ${links.length} public XML feeds`);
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
  config: XmlExportConfigLike,
  filters?: XmlExportFilters
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const { xml } = await generateXmlExport(db, config, filters);
        controller.enqueue(encoder.encode(xml));
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}
