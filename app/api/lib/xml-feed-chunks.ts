/**
 * Incremental chunked XML feed generation.
 *
 * Кожен фід зберігається як набір чанків `chunk-XX.xml` + `manifest.json`
 * у Blob Storage, а монолітний `.xml` перезбирається конкатенацією чанків.
 * При невеликих змінах каталогу перерендерюються лише чанки, що містять
 * змінені товари — замість повної регенерації ~70k позицій.
 *
 * Принципи:
 * - Приналежність товару до чанку: chunkId = hash(itemNumber) % CHUNK_COUNT — стабільна.
 * - Маніфест зберігає watermark (остання перевірка), версію конфіга,
 *   версію OE-даних, підпис pricedOeKeys і список відрендерених itemNumber
 *   по кожному чанку — для точного diff без повторного скану.
 * - Зміна конфіга / OE-даних / pricedOeKeys => повна регенерація чанків.
 * - Моноліт оновлюється лише коли змінились чанки; serving-шар не змінюється.
 */

import { createHash } from 'crypto';
import { Readable } from 'stream';
import { head, put, del } from '@vercel/blob';
import { ObjectId } from 'mongodb';
import type { Db, Document } from 'mongodb';
import {
  buildPartsProjection,
  collectSourceFields,
  getOeDataVersion,
  loadOePartsMapStreaming,
  needsOeData,
  renderPartXml,
} from './xml-stream-generator';
import {
  getPricedOeKeys,
  isUnpricedOeDuplicate,
} from './xml-export-generator';
import type { FieldMapping, XmlExportConfigLike } from './xml-export-generator';
import { getFeedBasePath, getXmlFileUrl, storeXmlFile } from './blob-storage';
import { recordFeedState } from './xml-feed-state';

export const CHUNK_COUNT = 40;
const CHUNK_FETCH_BATCH = 2000;
const MANIFEST_VERSION = 1;

export interface FeedChunkEntry {
  bytes: number;
  count: number;
  itemNumbers: string[];
}

export interface FeedManifest {
  version: number;
  configHash: string;
  oeVersion: string;
  pricedOeSignature: string;
  watermark: string;
  revision: number;
  compiledRevision: number;
  totalItems: number;
  chunks: Record<string, FeedChunkEntry>;
  // Усі itemNumber, що проходять mongo-фільтри конфіга (до skipUnpricedOeDuplicates).
  // Використовується для diff — інакше відфільтровані дублікати виглядають
  // як "added" на кожному run і чанки перерендерюються без потреби.
  includedKeys?: string[];
}

interface PartsIndexEntry {
  key: string;
  chunkId: string;
  price: number;
  availFree: number;
}

/** Кидається, коли run скасовано (ctx.isCancelled повернув true). */
export class FeedCancelledError extends Error {
  constructor() {
    super('Generation cancelled');
    this.name = 'FeedCancelledError';
  }
}

export interface ChunkedFeedContext {
  /** Час початку run — новий watermark для маніфестів. */
  scanStartedAt: Date;
  /** Об'єднані sourceFields усіх конфігів — для спільної OE-мапи. */
  sourceFieldsUnion: string[];
  partsIndexPromise?: Promise<{
    entries: PartsIndexEntry[];
    byChunk: Map<string, string[]>;
  } | null>;
  oePartsMap?: Map<string, any> | null;
  oeLoadPromise?: Promise<Map<string, any>>;
  pricedOeKeys?: Set<string> | null;
  pricedLoadPromises?: Map<string, Promise<Set<string>>>;
  /** Heartbeat для довгих run — поновлює розподілений lock після кожного чанку. */
  heartbeat?: () => void | Promise<void>;
  /**
   * Перевірка скасування — викликається перед рендером кожного чанку.
   * Повертає true → кидається FeedCancelledError.
   */
  isCancelled?: () => Promise<boolean>;
}

export interface ChunkedGenerateOptions {
  forceRefresh: boolean;
  dataVersion: string;
  ctx: ChunkedFeedContext;
  onChunkProgress?: (done: number, total: number, label: string) => void;
}

export interface ChunkedGenerateResult {
  status: 'success' | 'skipped' | 'fallback';
  totalItems?: number;
  size?: number;
  url?: string;
  staleChunks?: number;
  reason?: string;
}

function sha1(input: string): string {
  return createHash('sha1').update(input).digest('hex');
}

export function chunkIdFor(key: string): string {
  const hash = createHash('sha1').update(key).digest();
  const n = hash.readUInt32BE(0) % CHUNK_COUNT;
  return String(n).padStart(2, '0');
}

function chunkPath(basePath: string, chunkId: string): string {
  return `${basePath}/chunk-${chunkId}.xml`;
}

function manifestPath(basePath: string): string {
  return `${basePath}/manifest.json`;
}

function configHashFor(config: XmlExportConfigLike): string {
  return sha1(
    JSON.stringify({
      fieldMappings: config.fieldMappings || [],
      onlyInStock: Boolean(config.onlyInStock),
      skipZeroPrice: Boolean(config.skipZeroPrice),
      skipUnpricedOeDuplicates: Boolean(config.skipUnpricedOeDuplicates),
      rootElement: config.rootElement || 'catalog',
      itemElement: config.itemElement || 'item',
    })
  );
}

function pricedOeSignature(keys: Set<string>): string {
  return sha1(Array.from(keys).sort().join(','));
}

function keyOf(doc: any): string {
  return doc.itemNumber != null && doc.itemNumber !== ''
    ? String(doc.itemNumber)
    : `~${doc._id}`;
}

function compareByCreatedAtDesc(a: any, b: any): number {
  const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  if (bTime !== aTime) return bTime - aTime;
  return String(b._id).localeCompare(String(a._id));
}

async function loadManifest(basePath: string): Promise<FeedManifest | null> {
  try {
    const blob = await head(manifestPath(basePath));
    if (!blob) return null;
    const res = await fetch(blob.url);
    if (!res.ok) return null;
    const parsed = (await res.json()) as FeedManifest;
    return parsed?.version === MANIFEST_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

async function saveManifest(basePath: string, manifest: FeedManifest): Promise<void> {
  await put(manifestPath(basePath), JSON.stringify(manifest), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
  });
}

async function deleteBlobQuiet(pathname: string): Promise<void> {
  try {
    await del(pathname);
  } catch {
    // файл може не існувати — ігноруємо
  }
}

async function putBlob(pathname: string, content: string | Readable): Promise<void> {
  await deleteBlobQuiet(pathname);
  await put(pathname, content, {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
  });
}

async function blobExists(pathname: string): Promise<boolean> {
  try {
    return Boolean(await head(pathname));
  } catch {
    return false;
  }
}

/**
 * Одна легка вибірка на весь run: itemNumber + поля фільтрів для всіх parts.
 * Повертає null, якщо колекція parts порожня (каталог = partreferences —
 * для цього legacy-кейсу використовується старий повний генератор).
 */
async function buildPartsIndex(db: Db) {
  const partsCol = db.collection('parts');
  const sample = await partsCol.findOne({}, { projection: { _id: 1 } });
  if (!sample) return null;

  const docs = await partsCol
    .find({}, { projection: { itemNumber: 1, price: 1, 'availability.free': 1 } })
    .toArray();

  const entries: PartsIndexEntry[] = [];
  const byChunk = new Map<string, string[]>();

  for (const doc of docs) {
    const key = keyOf(doc);
    const chunkId = chunkIdFor(key);
    const entry: PartsIndexEntry = {
      key,
      chunkId,
      price: typeof doc.price === 'number' ? doc.price : 0,
      availFree: typeof doc.availability?.free === 'number' ? doc.availability.free : 0,
    };
    entries.push(entry);
    const list = byChunk.get(chunkId);
    if (list) list.push(key);
    else byChunk.set(chunkId, [key]);
  }

  return { entries, byChunk };
}

function getPartsIndex(ctx: ChunkedFeedContext, db: Db) {
  if (!ctx.partsIndexPromise) {
    ctx.partsIndexPromise = buildPartsIndex(db);
  }
  return ctx.partsIndexPromise;
}

function includedKeysFor(
  entries: PartsIndexEntry[],
  config: XmlExportConfigLike
): Set<string> {
  const result = new Set<string>();
  for (const entry of entries) {
    if (config.onlyInStock && entry.availFree <= 0) continue;
    if (config.skipZeroPrice && entry.price <= 0) continue;
    result.add(entry.key);
  }
  return result;
}

async function getUpdatedKeys(
  db: Db,
  watermarkIso: string
): Promise<Set<string>> {
  const docs = await db
    .collection('parts')
    .find(
      { updatedAt: { $gt: new Date(watermarkIso) } },
      { projection: { itemNumber: 1 } }
    )
    .toArray();
  return new Set(docs.map((d) => keyOf(d)));
}

function getOeMap(ctx: ChunkedFeedContext, db: Db): Promise<Map<string, any>> {
  if (!ctx.oeLoadPromise) {
    ctx.oeLoadPromise = loadOePartsMapStreaming(db, ctx.sourceFieldsUnion);
  }
  return ctx.oeLoadPromise;
}

function getPricedKeys(
  ctx: ChunkedFeedContext,
  db: Db,
  onlyInStock: boolean
): Promise<Set<string>> {
  // Ключ кешу — прапорець onlyInStock: priced-множина залежить від фільтрів конфіга
  const cacheKey = onlyInStock ? 'stock' : 'all';
  if (!ctx.pricedLoadPromises) ctx.pricedLoadPromises = new Map();
  let p = ctx.pricedLoadPromises.get(cacheKey);
  if (!p) {
    p = getPricedOeKeys(db, 'parts', onlyInStock);
    ctx.pricedLoadPromises.set(cacheKey, p);
  }
  return p;
}

async function fetchPartsByKeys(
  db: Db,
  keys: string[],
  projection: Document
): Promise<any[]> {
  const docs: any[] = [];

  for (let i = 0; i < keys.length; i += CHUNK_FETCH_BATCH) {
    const batchKeys = keys.slice(i, i + CHUNK_FETCH_BATCH);
    const batchItemKeys = batchKeys.filter((k) => !k.startsWith('~'));
    const batchIdKeys = batchKeys
      .filter((k) => k.startsWith('~'))
      .map((k) => {
        try {
          return new ObjectId(k.slice(1));
        } catch {
          return null;
        }
      })
      .filter(Boolean) as ObjectId[];

    const batchClauses: Document[] = [];
    if (batchItemKeys.length) batchClauses.push({ itemNumber: { $in: batchItemKeys } });
    if (batchIdKeys.length) batchClauses.push({ _id: { $in: batchIdKeys } });
    if (!batchClauses.length) continue;

    const batchDocs = await db
      .collection('parts')
      .find(batchClauses.length === 1 ? batchClauses[0] : { $or: batchClauses }, {
        projection,
      })
      .toArray();
    docs.push(...batchDocs);
  }

  return docs;
}

async function renderChunk(
  db: Db,
  config: XmlExportConfigLike,
  memberKeys: string[],
  included: Set<string>,
  projection: Document,
  fieldMappings: FieldMapping[],
  itemElement: string,
  oePartsMap: Map<string, any> | null,
  pricedOeKeys: Set<string> | null
): Promise<{ xml: string; itemNumbers: string[] }> {
  const keys = memberKeys.filter((k) => included.has(k));
  if (!keys.length) return { xml: '', itemNumbers: [] };

  const docs = await fetchPartsByKeys(db, keys, projection);
  docs.sort(compareByCreatedAtDesc);

  const skipUnpriced = Boolean(config.skipUnpricedOeDuplicates) && pricedOeKeys !== null;
  let xml = '';
  const renderedKeys: string[] = [];

  for (const part of docs) {
    if (skipUnpriced && isUnpricedOeDuplicate(part, pricedOeKeys)) continue;
    xml += renderPartXml(part, oePartsMap, fieldMappings, itemElement);
    renderedKeys.push(keyOf(part));
  }

  return { xml, itemNumbers: renderedKeys };
}

async function* monolithSources(
  basePath: string,
  rootElement: string,
  chunks: Record<string, FeedChunkEntry>
): AsyncGenerator<Buffer> {
  yield Buffer.from('<?xml version="1.0" encoding="UTF-8"?>\n', 'utf-8');
  yield Buffer.from(`<${rootElement}>\n`, 'utf-8');

  for (const chunkId of allChunkIds()) {
    const entry = chunks[chunkId];
    // Порожні/відсутні в маніфесті чанки не мають blob-файлу — пропускаємо
    if (!entry || entry.count === 0) continue;

    const blob = await head(chunkPath(basePath, chunkId));
    if (!blob) {
      throw new Error(`Missing chunk blob: chunk-${chunkId}.xml`);
    }
    const res = await fetch(blob.url);
    if (!res.ok || !res.body) {
      throw new Error(`Failed to fetch chunk ${chunkId}: HTTP ${res.status}`);
    }
    const reader = res.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        yield Buffer.from(value);
      }
    } finally {
      reader.releaseLock();
    }
  }

  yield Buffer.from(`</${rootElement}>\n`, 'utf-8');
}

function allChunkIds(): string[] {
  return Array.from({ length: CHUNK_COUNT }, (_, i) =>
    String(i).padStart(2, '0')
  );
}

/**
 * Генерує/оновлює фід у chunked-режимі.
 * Повертає { status: 'fallback' }, якщо каталог не використовує колекцію parts.
 */
export async function generateFeedChunked(
  db: Db,
  config: XmlExportConfigLike & { _id: any; name?: string },
  options: ChunkedGenerateOptions
): Promise<ChunkedGenerateResult> {
  const { forceRefresh, dataVersion, ctx, onChunkProgress } = options;
  const configId = String(config._id);
  const configName = config.name || 'unnamed';
  const basePath = getFeedBasePath(configId, configName);
  const monolithPath = `${basePath}.xml`;

  const partsIndex = await getPartsIndex(ctx, db);
  if (!partsIndex) {
    return { status: 'fallback', reason: 'parts collection is empty' };
  }

  const fieldMappings = (config.fieldMappings || []) as FieldMapping[];
  const sourceFields = collectSourceFields(fieldMappings);
  const configHash = configHashFor(config);
  const rootElement = config.rootElement || 'catalog';
  const itemElement = config.itemElement || 'item';

  const manifest = await loadManifest(basePath);
  const usesOe = needsOeData(sourceFields);
  const usesPricedOe = Boolean(config.skipUnpricedOeDuplicates);

  let fullRegen =
    forceRefresh ||
    !manifest ||
    manifest.configHash !== configHash;

  if (manifest && !fullRegen && usesOe) {
    const oeVersion = await getOeDataVersion(db);
    if (manifest.oeVersion !== oeVersion) {
      console.log(`[chunks] OE data changed for ${configName}, full regen`);
      fullRegen = true;
    }
  }

  if (manifest && !fullRegen && usesPricedOe) {
    const keys = await getPricedKeys(ctx, db, Boolean(config.onlyInStock));
    const signature = pricedOeSignature(keys);
    if (manifest.pricedOeSignature !== signature) {
      console.log(`[chunks] pricedOeKeys changed for ${configName}, full regen`);
      fullRegen = true;
    }
  }

  const includedNow = includedKeysFor(partsIndex.entries, config);
  // Базис для diff — includedKeys з маніфесту (до skipUnpricedOe),
  // а для старих маніфестів без нього — об'єднання відрендерених ключів.
  const prevIncluded = new Set<string>(
    manifest?.includedKeys ??
      Object.values(manifest?.chunks ?? {}).flatMap((entry) => entry.itemNumbers)
  );

  let staleChunkIds: string[];
  let chunksChanged = fullRegen;

  if (fullRegen) {
    staleChunkIds = allChunkIds();
  } else {
    const added = new Set<string>();
    const removed = new Set<string>();
    for (const key of includedNow) {
      if (!prevIncluded.has(key)) added.add(key);
    }
    for (const key of prevIncluded) {
      if (!includedNow.has(key)) removed.add(key);
    }

    const updatedKeys = await getUpdatedKeys(db, manifest!.watermark);
    const affected = new Set<string>([...added, ...removed]);
    let updatedHits = 0;
    for (const key of updatedKeys) {
      if (includedNow.has(key) || prevIncluded.has(key)) {
        affected.add(key);
        updatedHits++;
      }
    }

    staleChunkIds = Array.from(
      new Set(Array.from(affected).map((key) => chunkIdFor(key)))
    ).sort();
    chunksChanged = staleChunkIds.length > 0;
    console.log(
      `[chunks] ${configName} diff: +${added.size} added, -${removed.size} removed, ~${updatedHits} updated (of ${updatedKeys.size} since watermark) -> ${staleChunkIds.length} stale chunks`
    );
  }

  const monolithExists = await blobExists(monolithPath);

  if (
    !chunksChanged &&
    monolithExists &&
    manifest &&
    manifest.compiledRevision === manifest.revision
  ) {
    // Оновлюємо watermark, щоб наступний diff не сканував старе вікно
    manifest.watermark = ctx.scanStartedAt.toISOString();
    await saveManifest(basePath, manifest).catch((e) =>
      console.warn(`[chunks] Failed to update manifest watermark for ${configName}:`, e)
    );
    console.log(`[chunks] ${configName}: no stale chunks, skipping (items: ${manifest.totalItems})`);
    return { status: 'skipped', totalItems: manifest.totalItems };
  }

  // Підготовка спільних даних
  const projection = buildPartsProjection(sourceFields);
  projection.createdAt = 1;

  // pricedOeKeys — один distinct-запит на run (кешується в ctx);
  // OE-мапу вантажимо лише коли реально треба рендерити чанки.
  const pricedOeKeys = usesPricedOe ? await getPricedKeys(ctx, db, Boolean(config.onlyInStock)) : null;
  const oePartsMap =
    staleChunkIds.length > 0 && usesOe ? await getOeMap(ctx, db) : null;

  const newManifest: FeedManifest = manifest
    ? { ...manifest, chunks: { ...manifest.chunks } }
    : {
        version: MANIFEST_VERSION,
        configHash,
        oeVersion: '',
        pricedOeSignature: '',
        watermark: ctx.scanStartedAt.toISOString(),
        revision: 0,
        compiledRevision: -1,
        totalItems: 0,
        chunks: {},
      };

  newManifest.configHash = configHash;
  if (usesOe) newManifest.oeVersion = await getOeDataVersion(db);
  if (usesPricedOe) newManifest.pricedOeSignature = pricedOeSignature(pricedOeKeys!);
  newManifest.watermark = ctx.scanStartedAt.toISOString();
  newManifest.includedKeys = Array.from(includedNow);

  // Рендеримо stale-чанки
  let renderedChunks = 0;
  const totalToRender = staleChunkIds.length;

  for (const chunkId of staleChunkIds) {
    if (await ctx?.isCancelled?.()) throw new FeedCancelledError();
    const memberKeys = partsIndex.byChunk.get(chunkId) || [];
    const { xml, itemNumbers } = await renderChunk(
      db,
      config,
      memberKeys,
      includedNow,
      projection,
      fieldMappings,
      itemElement,
      oePartsMap,
      pricedOeKeys
    );

    if (xml.length > 0) {
      await putBlob(chunkPath(basePath, chunkId), xml);
    } else {
      await deleteBlobQuiet(chunkPath(basePath, chunkId));
    }

    newManifest.chunks[chunkId] = {
      bytes: Buffer.byteLength(xml),
      count: itemNumbers.length,
      itemNumbers,
    };

    renderedChunks++;
    onChunkProgress?.(renderedChunks, totalToRender, `chunk-${chunkId}`);
    await ctx?.heartbeat?.();
    console.log(
      `[chunks] ${configName} chunk-${chunkId}: ${itemNumbers.length} items, ${Buffer.byteLength(xml)} bytes`
    );
  }

  // Чанки без запису в маніфесті — видаляємо можливі осиротілі blob-файли
  for (const chunkId of allChunkIds()) {
    if (!newManifest.chunks[chunkId]) {
      await deleteBlobQuiet(chunkPath(basePath, chunkId));
    }
  }

  newManifest.totalItems = allChunkIds().reduce(
    (sum, id) => sum + (newManifest.chunks[id]?.count || 0),
    0
  );

  if (chunksChanged) {
    newManifest.revision = (manifest?.revision || 0) + 1;
  } else {
    newManifest.revision = manifest?.revision || 0;
  }

  // Перезбираємо моноліт, якщо чанки змінились або файл відсутній/протух
  const needCompile = chunksChanged || !monolithExists || newManifest.compiledRevision !== newManifest.revision;

  let storedSize = 0;
  let storedUrl: string | undefined;

  if (needCompile) {
    const source = Readable.from(monolithSources(basePath, rootElement, newManifest.chunks));
    const stored = await storeXmlFile(configId, configName, source, {
      dataVersion,
      totalItems: newManifest.totalItems,
      onlyInStock: Boolean(config.onlyInStock),
      skipZeroPrice: Boolean(config.skipZeroPrice),
      skipUnpricedOeDuplicates: Boolean(config.skipUnpricedOeDuplicates),
    });
    storedSize = stored.size || 0;
    storedUrl = stored.url;
    newManifest.compiledRevision = newManifest.revision;
    await recordFeedState(db, configId, {
      onlyInStock: Boolean(config.onlyInStock),
      skipZeroPrice: Boolean(config.skipZeroPrice),
      skipUnpricedOeDuplicates: Boolean(config.skipUnpricedOeDuplicates),
      dataVersion,
      totalItems: newManifest.totalItems,
    });
    console.log(`[chunks] ${configName}: monolith recompiled, ${storedSize} bytes, ${newManifest.totalItems} items`);
  } else {
    console.log(`[chunks] ${configName}: chunks unchanged, monolith kept`);
    const existing = await getXmlFileUrl(configId, configName).catch(() => null);
    storedUrl = existing?.url;
    storedSize = existing?.metadata?.size || 0;
  }

  await saveManifest(basePath, newManifest);

  return {
    status: 'success',
    totalItems: newManifest.totalItems,
    size: storedSize || undefined,
    url: storedUrl,
    staleChunks: staleChunkIds.length,
  };
}
