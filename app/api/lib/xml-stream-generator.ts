import type { Db, Document, FindCursor } from 'mongodb';
import { ObjectId } from 'mongodb';
import { Readable } from 'stream';
import { connectToDatabase } from './mongodb';
import type { FieldMapping, XmlExportConfigLike } from './xml-export-generator';

/**
 * Streaming XML Generator
 * Генерує XML поштучно без завантаження всіх даних в пам'ять
 * Призначений для використання з Vercel Blob Storage або прямого streaming
 */

const BATCH_SIZE = 1000; // Кількість товарів за один цикл
const OE_BATCH_SIZE = 5000; // Кількість OE записів для завантаження

interface StreamGeneratorOptions {
  config: XmlExportConfigLike;
  chunkSize?: number; // Розмір чанку для stream (в байтах)
  signal?: AbortSignal;
  onProgress?: (processed: number, total: number) => void;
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

  // Будуємо query фільтри
  const filter: Document = {};
  if (config.onlyInStock) {
    filter['availability.free'] = { $gt: 0 };
  }
  if (config.skipZeroPrice) {
    filter.price = { $gt: 0 };
  }

  // Отримуємо загальну кількість для прогресу
  const totalItems = await db.collection(partsCollection).countDocuments(filter);
  throwIfAborted(signal);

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

      // Створюємо курсор для streaming
      // Сортування по itemNumber/catalogNumber викликає помилку "Sort exceeded memory limit"
      // Використовуємо тільки сортування по _id (яке має індекс)
      const cursor = db.collection(partsCollection).find(filter, {
        projection,
        batchSize: BATCH_SIZE,
        sort: { _id: -1 },
      });

      let processed = 0;
      let buffer = '';

      for await (const part of cursor) {
        throwIfAborted(signal);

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
      }

      await cursor.close();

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

  const dataVersion = await getDataVersion(db);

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
 * Завантажує OE дані з streaming підтримкою
 * Батчами по 5000 записів для зменшення споживання пам'яті
 */
async function loadOePartsMapStreaming(
  db: Db,
  sourceFields: string[],
  signal?: AbortSignal
): Promise<Map<string, any>> {
  const oePartsMap = new Map<string, any>();

  if (!needsOeData(sourceFields)) {
    return oePartsMap;
  }

  throwIfAborted(signal);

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
  const hasAvailabilityFree = sourceFields.includes('availability.free');

  const projection: Document = {
    manufacturerNumber: 1,
    partNumber: 1,
    itemNumber: 1,
    catalogNumber: 1,
    price: 1,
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

function xmlElement(tag: string, content: unknown): string {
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
    case 'brand':
      return partData.brand || oeData?.brand || '';
    case 'name':
      return partData.name || '';
    case 'nameUa':
      return partData.nameUa || '';
    case 'oe_nameUA':
      if (oeData) {
        if (oeData.nameUA) return oeData.nameUA;
        if (oeData.name) return oeData.name;
      }
      return partData.nameUa || partData.nameUA || '';
    case 'oe_nameRU':
      if (oeData) {
        if (oeData.nameRU) return oeData.nameRU;
        if (oeData.name) return oeData.name;
      }
      return partData.name || '';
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

function renderPartXml(
  part: any,
  oePartsMap: Map<string, any> | null,
  fieldMappings: FieldMapping[],
  itemElement: string
): string {
  const manufacturerNumber = part.manufacturerNumber || '';
  const partNumber = part.partNumber || '';
  const catalogNumber = part.catalogNumber || '';

  let oePart: any = null;
  if (oePartsMap && oePartsMap.size > 0) {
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

  const topLevelFields: FieldMapping[] = [];
  const nestedFieldsMap = new Map<string, FieldMapping[]>();

  for (const mapping of fieldMappings) {
    if (mapping.parentField) {
      if (!nestedFieldsMap.has(mapping.parentField)) {
        nestedFieldsMap.set(mapping.parentField, []);
      }
      nestedFieldsMap.get(mapping.parentField)!.push(mapping);
    } else {
      topLevelFields.push(mapping);
    }
  }

  for (const mapping of topLevelFields) {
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

  for (const [parentTag, fields] of nestedFieldsMap) {
    xml += `    <${parentTag}>\n`;
    for (const mapping of fields) {
      if (mapping.skipField) {
        continue;
      }
      xml += `      ${xmlElement(mapping.targetField, resolveMappingValue(mapping, part, oePart))}\n`;
    }
    xml += `    </${parentTag}>\n`;
  }

  xml += `  </${itemElement}>\n`;
  return xml;
}

async function getDataVersion(db: Db): Promise<string> {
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
      .sort({ _id: -1 })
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
  return version;
}
