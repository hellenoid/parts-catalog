/**
 * Shared-values XML feed pipeline (v2).
 *
 * Архітектура "одна таблиця — багато вигодів":
 *  - ЕТАП 1 (спільний, 1 раз на run): для КОЖНОГО товару один раз обчислюються
 *    значення всіх sourceFields усіх конфігів (з урахуванням OE-мапи) і
 *    зберігаються у спільні values-чанки `xml-values/chunk-XX.json`.
 *    Інкрементальність — diff по `updatedAt` + склад ключів, як у chunked v1.
 *  - ЕТАП 2 (per config): конфіг лише фільтрує рядки (onlyInStock/skipZeroPrice/
 *    skipUnpricedOeDuplicates) і компонує значення у свої XML-теги —
 *    без повторного читання parts і без OE-lookup. Результат — той самий
 *    моноліт `xml-feeds/{configId}-{name}.xml`, URL незмінний.
 *
 * Переваги vs per-config chunks: O(1) спільних чанків на весь каталог
 * (менше диска), diff рахується один раз, CPU на конфіг — лише templating.
 */

import { createHash } from 'crypto';
import { Readable } from 'stream';
import { del, head, put } from '@vercel/blob';
import { ObjectId } from 'mongodb';
import type { Db, Document } from 'mongodb';
import {
  buildPartsProjection,
  collectSourceFields,
  escapeXml,
  findOePartEntry,
  getOeDataVersion,
  loadOePartsMapStreaming,
  needsOeData,
  oeLookupCandidates,
  resolveSourceFieldValues,
  xmlElement,
} from './xml-stream-generator';
import {
  getPricedOeKeys,
  isUnpricedOeDuplicate,
  normalizeOeNumber,
  type FieldMapping,
  type XmlExportConfigLike,
} from './xml-export-generator';
import { chunkIdFor, FeedCancelledError, type ChunkedGenerateResult } from './xml-feed-chunks';
import { getFeedBasePath, getXmlFileUrl, storeXmlFile } from './blob-storage';
import { recordFeedState } from './xml-feed-state';

const VALUES_VERSION = 1;
const VALUES_CHUNK_COUNT = 40;
const VALUES_DIR = 'xml-values';
const CHUNK_FETCH_BATCH = 2000;
const MONOLITH_CHUNK_BYTES = 64 * 1024;

// ---------- shared types ----------

interface PartsIndexEntry {
  key: string;
  price: number;
  availFree: number;
  /** updatedAt у ms (0 якщо поля немає — як у getUpdatedKeys, такі документи не детектуються). */
  updatedAtMs: number;
}

interface ValuesChunkEntry {
  bytes: number;
  count: number;
  /** Інкрементується при кожному перерендері чанку — конфіги порівнюють ревізії. */
  rev: number;
  /** Усі ключі каталогу в чанку (до фільтрів конфігів). */
  keys: string[];
  /** Час сканування run, що відрендерив чанк (ISO). Перша версія без поля — stale. */
  coveredAt?: string;
}

interface ValuesManifest {
  version: number;
  fieldsHash: string;
  oeVersion: string;
  /** Час останнього OE-aware покриття (для інкрементального OE-diff). */
  oeCoveredAt?: string;
  watermark: string;
  revision: number;
  fields: string[];
  chunks: Record<string, ValuesChunkEntry>;
}

/** Залежність товару від OE-мапи: matched key (або null) + усі кандидати. */
interface OeDep {
  m: string | null;
  c: string[];
}

/** Snapshot OE-залежностей для інкрементального diff при зміні references. */
interface OeDepsBlob {
  coveredAt: string;
  refCount: number;
  /** Усі ключі oePartsMap на момент coveredAt — для детекції видалених ключів. */
  mapKeys: string[];
  deps: Record<string, OeDep>;
}

/** Запис товару в values-чанку: [key, createdAtMs, price, availFree, mfrNumber, values[]] */
type ValuesItemTuple = [string, number, number, number, string, unknown[]];

interface ValuesChunkDoc {
  items: ValuesItemTuple[];
}

interface ConfigValuesManifest {
  version: number;
  configHash: string;
  pricedOeSignature: string;
  includedKeys: string[];
  totalItems: number;
  /** Ревізії values-чанків, з яких зібрано поточний моноліт. */
  chunkRevs: Record<string, number>;
  revision: number;
}

export interface ValuesRunContext {
  /** Час початку run — новий watermark. */
  scanStartedAt: Date;
  /** Union sourceFields УСІХ конфігів у колекції (не лише поточної вибірки). */
  unionSourceFields: string[];
  partsIndexPromise?: Promise<{ entries: PartsIndexEntry[] } | null>;
  oeLoadPromise?: Promise<Map<string, any>>;
  valuesCache?: Map<string, ValuesChunkDoc | null>;
  catalogManifest?: ValuesManifest | null;
  pricedKeysPromises?: Map<string, Promise<Set<string>>>;
  /**
   * Опційний heartbeat для довгих run — викликається після кожного
   * відрендереного values-чанку, щоб розподілений lock не протух
   * під час ensureValuesChunks (40 чанків ≈ 5-10 хв).
   */
  heartbeat?: () => void | Promise<void>;
  /**
   * Перевірка скасування — викликається перед рендером кожного чанку.
   * Повертає true → кидається FeedCancelledError.
   */
  isCancelled?: () => Promise<boolean>;
  /** Per-key зміни поточного diff — для patch-рендеру stale-чанків. */
  chunkChanges?: Map<string, ChunkKeyChanges>;
  /** Чанки без baseline (немає coveredAt) — тільки повний рендер. */
  fullChunks?: Set<string>;
  /** Залежності OE, що збираються під час рендеру чанків цього run. */
  oeDeps?: Map<string, OeDep>;
}

export interface ValuesGenerateResult extends ChunkedGenerateResult {
  compiledChunks?: number;
}

// ---------- blob helpers ----------

function sha1(input: string): string {
  return createHash('sha1').update(input).digest('hex');
}

function valuesChunkPath(chunkId: string): string {
  return `${VALUES_DIR}/chunk-${chunkId}.json`;
}

function valuesManifestPath(): string {
  return `${VALUES_DIR}/manifest.json`;
}

function configManifestPath(basePath: string): string {
  return `${basePath}/values-manifest.json`;
}

function oeDepsPath(): string {
  return `${VALUES_DIR}/oe-deps.json`;
}

/** Ключі, які ref запис додає в oePartsMap (дзеркалить loadOePartsMapStreaming). */
function oeMapKeysForRef(ref: any): string[] {
  const partNumber = ref?.partNumber;
  if (!partNumber) return [];
  const normalized = partNumber.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return [...new Set([normalized, partNumber, partNumber.toLowerCase()].filter(Boolean))];
}

function allChunkIds(): string[] {
  return Array.from({ length: VALUES_CHUNK_COUNT }, (_, i) =>
    String(i).padStart(2, '0')
  );
}

async function loadJsonBlob<T>(pathname: string): Promise<T | null> {
  try {
    const blob = await head(pathname);
    if (!blob) return null;
    const res = await fetch(blob.url);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function saveJsonBlob(pathname: string, value: unknown): Promise<void> {
  await put(pathname, JSON.stringify(value), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
  });
}

async function putBlob(pathname: string, content: string | Readable): Promise<void> {
  try {
    await del(pathname);
  } catch {
    // файл може не існувати
  }
  await put(pathname, content, {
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
    // ігноруємо
  }
}

// ---------- shared stage helpers ----------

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

/** Один легкий прохід по parts: ключ + поля фільтрів для дифу та includedKeys. */
async function buildPartsIndex(db: Db) {
  const partsCol = db.collection('parts');
  const sample = await partsCol.findOne({}, { projection: { _id: 1 } });
  if (!sample) return null;

  const docs = await partsCol
    .find({}, { projection: { itemNumber: 1, price: 1, 'availability.free': 1, updatedAt: 1 } })
    .toArray();

  const entries: PartsIndexEntry[] = [];
  for (const doc of docs) {
    entries.push({
      key: keyOf(doc),
      price: typeof doc.price === 'number' ? doc.price : 0,
      availFree: typeof doc.availability?.free === 'number' ? doc.availability.free : 0,
      updatedAtMs: doc.updatedAt ? new Date(doc.updatedAt).getTime() : 0,
    });
  }
  return { entries };
}

function getPartsIndex(ctx: ValuesRunContext, db: Db) {
  if (!ctx.partsIndexPromise) {
    ctx.partsIndexPromise = buildPartsIndex(db);
  }
  return ctx.partsIndexPromise;
}

function getOeMap(ctx: ValuesRunContext, db: Db): Promise<Map<string, any>> {
  if (!ctx.oeLoadPromise) {
    ctx.oeLoadPromise = loadOePartsMapStreaming(db, ctx.unionSourceFields);
  }
  return ctx.oeLoadPromise;
}

function getPricedKeys(
  ctx: ValuesRunContext,
  db: Db,
  onlyInStock: boolean
): Promise<Set<string>> {
  // Ключ кешу — прапорець onlyInStock: priced-множина залежить від фільтрів конфіга
  const cacheKey = onlyInStock ? 'stock' : 'all';
  if (!ctx.pricedKeysPromises) ctx.pricedKeysPromises = new Map();
  let p = ctx.pricedKeysPromises.get(cacheKey);
  if (!p) {
    p = getPricedOeKeys(db, 'parts', onlyInStock);
    ctx.pricedKeysPromises.set(cacheKey, p);
  }
  return p;
}

function fieldsHashFor(fields: string[]): string {
  return sha1([...fields].sort().join('|'));
}

// ---------- ЕТАП 1: shared values chunks ----------

async function fetchPartsDocs(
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
      .filter((v): v is ObjectId => v !== null);

    const clauses: Document[] = [];
    if (batchItemKeys.length) clauses.push({ itemNumber: { $in: batchItemKeys } });
    if (batchIdKeys.length) clauses.push({ _id: { $in: batchIdKeys } });
    if (!clauses.length) continue;

    const batchDocs = await db
      .collection('parts')
      .find(clauses.length === 1 ? clauses[0] : { $or: clauses }, { projection })
      .toArray();
    docs.push(...batchDocs);
  }
  return docs;
}

function oeDepForPart(part: any, oePartsMap: Map<string, any> | null): OeDep {
  const entry = findOePartEntry(part, oePartsMap);
  return { m: entry?.key ?? null, c: oeLookupCandidates(part) };
}

function tupleForPart(
  part: any,
  fields: string[],
  oePartsMap: Map<string, any> | null
): ValuesItemTuple {
  const oePart = findOePartEntry(part, oePartsMap)?.oePart ?? null;
  const values = resolveSourceFieldValues(part, oePart, fields);
  const valueArray = fields.map((f) => values[f]);
  const createdMs = part.createdAt ? new Date(part.createdAt).getTime() : 0;
  return [
    keyOf(part),
    createdMs,
    typeof part.price === 'number' ? part.price : 0,
    typeof part.availability?.free === 'number' ? part.availability.free : 0,
    part.manufacturerNumber != null ? String(part.manufacturerNumber) : '',
    valueArray,
  ];
}

async function renderValuesChunk(
  db: Db,
  memberKeys: string[],
  projection: Document,
  fields: string[],
  oePartsMap: Map<string, any> | null
): Promise<{ doc: ValuesChunkDoc; keys: string[]; deps: Record<string, OeDep> }> {
  const docs = await fetchPartsDocs(db, memberKeys, projection);
  docs.sort(compareByCreatedAtDesc);

  const items: ValuesItemTuple[] = [];
  const keys: string[] = [];
  const deps: Record<string, OeDep> = {};

  for (const part of docs) {
    const key = keyOf(part);
    items.push(tupleForPart(part, fields, oePartsMap));
    keys.push(key);
    if (oePartsMap) deps[key] = oeDepForPart(part, oePartsMap);
  }

  return { doc: { items }, keys, deps };
}

interface ChunkKeyChanges {
  added: string[];
  updated: string[];
  removed: string[];
}

/**
 * Патчить існуючий values-чанк замість повного рендеру: видаляє tuple'и
 * змінених/видалених ключів і додає нові, фетчачи з Mongo лише змінені
 * документи. Повертає null, якщо baseline blob недоступний — тоді
 * викликач робить повний рендер чанка.
 */
async function patchValuesChunk(
  db: Db,
  chunkId: string,
  changes: ChunkKeyChanges,
  projection: Document,
  fields: string[],
  oePartsMap: Map<string, any> | null
): Promise<{ doc: ValuesChunkDoc; keys: string[]; deps: Record<string, OeDep> } | null> {
  const prevDoc = await loadJsonBlob<ValuesChunkDoc>(valuesChunkPath(chunkId));
  if (!prevDoc || !Array.isArray(prevDoc.items)) return null;

  const changed = new Set([...changes.added, ...changes.updated, ...changes.removed]);
  const kept = prevDoc.items.filter((tuple) => !changed.has(tuple[0]));

  const fetchKeys = [...new Set([...changes.added, ...changes.updated])];
  const docs = fetchKeys.length
    ? await fetchPartsDocs(db, fetchKeys, projection)
    : [];
  docs.sort(compareByCreatedAtDesc);

  const items = [
    ...kept,
    ...docs.map((part) => tupleForPart(part, fields, oePartsMap)),
  ];
  const deps: Record<string, OeDep> = {};
  if (oePartsMap) {
    for (const part of docs) deps[keyOf(part)] = oeDepForPart(part, oePartsMap);
  }
  return { doc: { items }, keys: items.map((tuple) => tuple[0]), deps };
}

/**
 * Визначає partKeys, чиї OE-значення можуть зміститись після оновлення
 * partreferences: матчений ref змінив дані, ключ зник з мапи, або з'явився
 * новий кандидат-ключ. Повертає null, якщо oe-deps індекс відсутній —
 * тоді потрібен повний реген для його побудови.
 */
async function computeOeAffectedKeys(
  db: Db,
  oePartsMap: Map<string, any>
): Promise<Set<string> | null> {
  const depsBlob = await loadJsonBlob<OeDepsBlob>(oeDepsPath());
  if (!depsBlob || !depsBlob.deps || !depsBlob.coveredAt) return null;

  const coveredMs = Date.parse(depsBlob.coveredAt) || 0;
  const changedRefs = await db
    .collection('partreferences')
    .find({ updatedAt: { $gt: new Date(coveredMs) } })
    .project({ partNumber: 1 })
    .toArray();

  const changedKeys = new Set<string>();
  for (const ref of changedRefs) {
    for (const key of oeMapKeysForRef(ref)) changedKeys.add(key);
  }

  // Ключі, що зникли з мапи: ref видалено або partNumber змінився —
  // частина товарів втратить або змінить свій oePart.
  const currentKeys = new Set(oePartsMap.keys());
  const vanishedKeys = depsBlob.mapKeys.filter((k) => !currentKeys.has(k));
  const suspectKeys = new Set([...changedKeys, ...vanishedKeys]);

  const affected = new Set<string>();
  for (const [partKey, dep] of Object.entries(depsBlob.deps)) {
    if (!dep) continue;
    // Матчений ref змінив дані або зник
    if (dep.m && suspectKeys.has(dep.m)) {
      affected.add(partKey);
      continue;
    }
    // Можливий новий/пріоритетніший матч: кандидат збігається з ключем
    // зміненого ref (номери в refs майже не змінюються, але страховка).
    if (dep.c?.some((k) => changedKeys.has(k))) {
      affected.add(partKey);
    }
  }

  console.log(
    `[values] OE deps: ${changedRefs.length} refs changed, ${changedKeys.size} keys, ${vanishedKeys.length} vanished → ${affected.size} parts`
  );
  return affected;
}

/**
 * Гарантує, що shared values-чанки актуальні.
 * Повертає маніфест або { ready:false }, якщо каталог не з колекції parts.
 */
export async function ensureValuesChunks(
  db: Db,
  ctx: ValuesRunContext,
  options: { forceRefresh?: boolean } = {}
): Promise<{ ready: boolean; manifest?: ValuesManifest; reason?: string }> {
  const { forceRefresh = false } = options;
  const fieldsHash = fieldsHashFor(ctx.unionSourceFields);
  const usesOe = needsOeData(ctx.unionSourceFields);

  const manifest = ctx.catalogManifest !== undefined
    ? ctx.catalogManifest
    : await loadJsonBlob<ValuesManifest>(valuesManifestPath());
  ctx.catalogManifest = manifest && manifest.version === VALUES_VERSION ? manifest : null;

  let fullRegen =
    forceRefresh ||
    !ctx.catalogManifest ||
    ctx.catalogManifest.fieldsHash !== fieldsHash;

  // OE-зміна більше не означає повний реген: за наявності oe-deps індексу
  // патчимо лише чанки товарів, чиї OE-залежності реально зачеплені.
  let oeChanged = false;
  if (ctx.catalogManifest && !fullRegen && usesOe) {
    const oeVersion = await getOeDataVersion(db);
    if (ctx.catalogManifest.oeVersion !== oeVersion) {
      console.log('[values] OE data changed — incremental diff');
      oeChanged = true;
    }
  }

  const index = await getPartsIndex(ctx, db);
  if (!index) {
    return { ready: false, reason: 'parts collection is empty' };
  }

  const allKeys = new Set(index.entries.map((e) => e.key));

  let staleChunkIds: string[];
  if (fullRegen) {
    staleChunkIds = allChunkIds();
  } else {
    // Per-chunk freshness: чанк stale, якщо
    //  - відсутній у маніфесті або без coveredAt (міграція);
    //  - містить ключ, якого немає серед його keys (новий товар);
    //  - має ключ, видалений з каталогу;
    //  - має товар з updatedAt пізніше за coveredAt (оновлений товар).
    // Точність на рівні чанку — на відміну від watermark-вікна, яка
    // вимагала окремого запиту updatedAt>watermark по всіх документах.
    const prevChunks = ctx.catalogManifest!.chunks;
    const prevKeySets = new Map<string, Set<string>>();
    const coveredAtMs = new Map<string, number>();
    const keySetFor = (chunkId: string): Set<string> => {
      let set = prevKeySets.get(chunkId);
      if (!set) {
        set = new Set(prevChunks[chunkId]?.keys || []);
        prevKeySets.set(chunkId, set);
      }
      return set;
    };
    const coveredMsFor = (chunkId: string): number => {
      let ms = coveredAtMs.get(chunkId);
      if (ms === undefined) {
        ms = Date.parse(prevChunks[chunkId]?.coveredAt || '') || 0;
        coveredAtMs.set(chunkId, ms);
      }
      return ms;
    };

    const stale = new Set<string>();
    // Per-key зміни по чанках — для patch-рендеру (фетчимо лише змінені
    // документи замість усіх ~1800 у чанку).
    const chunkChanges = new Map<string, ChunkKeyChanges>();
    const fullChunks = new Set<string>();
    const changesFor = (chunkId: string): ChunkKeyChanges => {
      let c = chunkChanges.get(chunkId);
      if (!c) {
        c = { added: [], updated: [], removed: [] };
        chunkChanges.set(chunkId, c);
      }
      return c;
    };
    let updatedHits = 0;
    for (const entry of index.entries) {
      const chunkId = chunkIdFor(entry.key);
      const prev = prevChunks[chunkId];
      if (!prev || !prev.coveredAt) {
        // Немає baseline — лише повний рендер, per-key diff неможливий
        fullChunks.add(chunkId);
        stale.add(chunkId);
        continue;
      }
      if (!keySetFor(chunkId).has(entry.key)) {
        changesFor(chunkId).added.push(entry.key);
        stale.add(chunkId);
        continue;
      }
      if (entry.updatedAtMs > coveredMsFor(chunkId)) {
        changesFor(chunkId).updated.push(entry.key);
        stale.add(chunkId);
        updatedHits++;
      }
    }
    // Видалені ключі: були в маніфесті, але відсутні в поточному індексі
    let deletedHits = 0;
    for (const [chunkId, prev] of Object.entries(prevChunks)) {
      const set = keySetFor(chunkId);
      for (const key of set) {
        if (!allKeys.has(key)) {
          changesFor(chunkId).removed.push(key);
          stale.add(chunkId);
          deletedHits++;
        }
      }
    }

    // Інкрементальний OE-diff: references змінились — знаходимо товари,
    // чиї OE-залежності зачеплені, і інжектуємо їх у per-key зміни.
    if (oeChanged) {
      const oePartsMapForDiff = await getOeMap(ctx, db);
      const affected = await computeOeAffectedKeys(db, oePartsMapForDiff);
      if (affected === null) {
        // oe-deps індекс відсутній — одноразовий повний реген для його побудови.
        // fullChunks по всіх id → canPatch=false → повний рендер кожного чанка.
        console.log('[values] OE deps index missing, full values regen');
        for (const id of allChunkIds()) {
          fullChunks.add(id);
          stale.add(id);
        }
      } else {
        let oeChunkHits = 0;
        for (const key of affected) {
          const id = chunkIdFor(key);
          if (fullChunks.has(id)) continue; // чанк і так рендериться повністю
          changesFor(id).updated.push(key);
          if (!stale.has(id)) {
            stale.add(id);
            oeChunkHits++;
          }
        }
        console.log(`[values] OE diff: ${affected.size} affected parts → ${oeChunkHits} extra chunks`);
      }
    }

    staleChunkIds = Array.from(stale).sort();
    const patchable = staleChunkIds.filter((id) => !fullChunks.has(id)).length;
    console.log(
      `[values] catalog diff: ${staleChunkIds.length} stale chunks (${updatedHits} updated parts, ${deletedHits} removed parts, ${patchable} patchable)`
    );
    // Доступно для render-циклу нижче
    ctx.chunkChanges = chunkChanges;
    ctx.fullChunks = fullChunks;
  }

  // Групуємо ключі по чанках для рендеру
  const keysByChunk = new Map<string, string[]>();
  for (const key of allKeys) {
    const id = chunkIdFor(key);
    const list = keysByChunk.get(id);
    if (list) list.push(key);
    else keysByChunk.set(id, [key]);
  }

  const newManifest: ValuesManifest = ctx.catalogManifest
    ? { ...ctx.catalogManifest, chunks: { ...ctx.catalogManifest.chunks } }
    : {
        version: VALUES_VERSION,
        fieldsHash,
        oeVersion: '',
        watermark: ctx.scanStartedAt.toISOString(),
        revision: 0,
        fields: ctx.unionSourceFields,
        chunks: {},
      };

  newManifest.fieldsHash = fieldsHash;
  newManifest.fields = ctx.unionSourceFields;
  newManifest.watermark = ctx.scanStartedAt.toISOString();
  if (usesOe) {
    newManifest.oeVersion = await getOeDataVersion(db);
    newManifest.oeCoveredAt = ctx.scanStartedAt.toISOString();
  }

  if (staleChunkIds.length === 0 && ctx.catalogManifest) {
    // Зберігаємо оновлений watermark, щоб наступний diff не сканував старе вікно
    await saveJsonBlob(valuesManifestPath(), newManifest).catch((e) =>
      console.warn('[values] Failed to persist manifest watermark:', e)
    );
    ctx.catalogManifest = newManifest;
    return { ready: true, manifest: newManifest };
  }

  const projection = buildPartsProjection(ctx.unionSourceFields);
  projection.createdAt = 1;
  projection.itemNumber = 1;
  projection.catalogNumber = 1;

  // oePartsMap потрібна і для deps-блоба (навіть коли staleChunkIds=0
  // після OE-diff без зачеплених товарів) — кешується в ctx.oeLoadPromise.
  const oePartsMap = usesOe ? await getOeMap(ctx, db) : null;

  // Ініціалізуємо робочу мапу OE-залежностей: при повному регені — з нуля,
  // інакше — з попереднього снапшота (kept tuple'и зберігають свої deps).
  if (usesOe) {
    const prevDepsBlob = fullRegen ? null : await loadJsonBlob<OeDepsBlob>(oeDepsPath());
    ctx.oeDeps = new Map(Object.entries(prevDepsBlob?.deps ?? {}));
  }

  const coveredAt = ctx.scanStartedAt.toISOString();
  let patchedCount = 0;
  for (const chunkId of staleChunkIds) {
    if (await ctx.isCancelled?.()) throw new FeedCancelledError();

    // Patch-режим: якщо відомо per-key зміни і є baseline — фетчимо лише
    // змінені документи замість усіх memberKeys чанка.
    const changes = ctx.chunkChanges?.get(chunkId);
    const canPatch =
      !fullRegen &&
      Boolean(changes) &&
      !ctx.fullChunks?.has(chunkId) &&
      Boolean(ctx.catalogManifest?.chunks[chunkId]?.coveredAt);

    let result: { doc: ValuesChunkDoc; keys: string[]; deps: Record<string, OeDep> } | null = null;
    if (canPatch && changes) {
      result = await patchValuesChunk(
        db, chunkId, changes, projection, ctx.unionSourceFields, oePartsMap
      );
      if (result) patchedCount++;
    }
    if (!result) {
      const memberKeys = keysByChunk.get(chunkId) || [];
      result = await renderValuesChunk(
        db, memberKeys, projection, ctx.unionSourceFields, oePartsMap
      );
    }
    const { doc, keys } = result;
    const prev = ctx.catalogManifest?.chunks[chunkId];

    // Мерджимо OE-залежності: видаляємо deps зниклих ключів, додаємо нові.
    // У patched-чанках result.deps покриває лише фетчнуті доки — deps kept
    // tuple'ів уже є в ctx.oeDeps зі снапшота.
    if (usesOe && ctx.oeDeps) {
      const newKeySet = new Set(keys);
      for (const oldKey of prev?.keys ?? []) {
        if (!newKeySet.has(oldKey)) ctx.oeDeps.delete(oldKey);
      }
      for (const [depKey, dep] of Object.entries(result.deps)) {
        ctx.oeDeps.set(depKey, dep);
      }
    }

    await putBlob(valuesChunkPath(chunkId), JSON.stringify(doc));
    const chunkJson = JSON.stringify(doc);
    newManifest.chunks[chunkId] = {
      bytes: Buffer.byteLength(chunkJson),
      count: keys.length,
      rev: (prev?.rev ?? 0) + 1,
      keys,
      coveredAt,
    };
    // Progressive save: якщо процес вмре (Vercel 300s), наступний run
    // побачить вже відрендерені чанки як свіжі і добудує лише решту.
    await saveJsonBlob(valuesManifestPath(), newManifest).catch((e) =>
      console.warn(`[values] Failed to persist manifest after chunk-${chunkId}:`, e)
    );
    ctx.catalogManifest = newManifest;
    await ctx.heartbeat?.();
    console.log(`[values] chunk-${chunkId}: ${keys.length} items`);
  }

  // Видаляємо осиротілі чанки поза маніфестом
  for (const chunkId of allChunkIds()) {
    if (!newManifest.chunks[chunkId]) {
      await deleteBlobQuiet(valuesChunkPath(chunkId));
    }
  }

  // Зберігаємо OE-deps індекс для наступного інкрементального diff.
  // Пишеться лише коли values-дані реально рендерились (staleChunkIds>0).
  if (usesOe && oePartsMap && ctx.oeDeps && staleChunkIds.length > 0) {
    const depsBlob: OeDepsBlob = {
      coveredAt,
      refCount: await db.collection('partreferences').countDocuments().catch(() => 0),
      mapKeys: [...oePartsMap.keys()],
      deps: Object.fromEntries(ctx.oeDeps),
    };
    await saveJsonBlob(oeDepsPath(), depsBlob).catch((e) =>
      console.warn('[values] Failed to persist oe-deps:', e)
    );
  }

  newManifest.revision = (ctx.catalogManifest?.revision ?? 0) + 1;
  await saveJsonBlob(valuesManifestPath(), newManifest);
  ctx.catalogManifest = newManifest;

  console.log(`[values] catalog ready: revision ${newManifest.revision}, ${staleChunkIds.length} chunks rendered (${patchedCount} patched)`);
  return { ready: true, manifest: newManifest };
}

// ---------- per-config compile ----------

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

function isEmptyValue(v: unknown): boolean {
  if (v == null) return true;
  if (typeof v === 'string') return v.trim() === '';
  return false;
}

/** Той самий resolveMappingValue, але читає готові значення замість getValue. */
function resolveMappingFromValues(
  mapping: FieldMapping,
  fieldIndex: Map<string, number>,
  valueArray: unknown[]
): unknown {
  let value: unknown = '';

  const readField = (sourceField: string): unknown => {
    const idx = fieldIndex.get(sourceField);
    return idx === undefined ? undefined : valueArray[idx];
  };

  if (mapping.sourceFields?.length) {
    const values: unknown[] = [];
    const seenFields = new Set<string>();

    for (const sourceField of mapping.sourceFields) {
      if (seenFields.has(sourceField)) continue;
      seenFields.add(sourceField);

      const v = readField(sourceField);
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
    value = readField(mapping.sourceField);
  }

  if (mapping.dataType === 'number' && !isEmptyValue(value)) {
    const numValue = parseFloat(String(value));
    if (!isNaN(numValue)) value = String(numValue);
  }

  return value == null ? '' : value;
}

async function loadValuesChunk(ctx: ValuesRunContext, chunkId: string): Promise<ValuesChunkDoc | null> {
  if (!ctx.valuesCache) ctx.valuesCache = new Map();
  if (ctx.valuesCache.has(chunkId)) return ctx.valuesCache.get(chunkId) ?? null;
  const doc = await loadJsonBlob<ValuesChunkDoc>(valuesChunkPath(chunkId));
  ctx.valuesCache.set(chunkId, doc);
  return doc;
}

function renderItemXml(
  tuple: ValuesItemTuple,
  fieldIndex: Map<string, number>,
  fieldMappings: FieldMapping[],
  itemElement: string
): string {
  const valueArray = tuple[5];
  let xml = `  <${itemElement}>\n`;

  for (const mapping of fieldMappings) {
    if (mapping.skipField) continue;

    const value = resolveMappingFromValues(mapping, fieldIndex, valueArray);

    if (mapping.targetField === 'condition' && value) {
      const lower = String(value).toLowerCase();
      if (lower.includes('нова') || lower.includes('new')) continue;
    }

    xml += `    ${xmlElement(mapping.targetField, value)}\n`;
  }

  xml += `  </${itemElement}>\n`;
  return xml;
}

/**
 * Компілює моноліт конфігу зі shared values-чанків.
 * Конфіг читає лише свої рядки — без повторного доступу до parts/OE.
 */
export async function generateConfigFeedValues(
  db: Db,
  config: XmlExportConfigLike & { _id: any; name?: string },
  ctx: ValuesRunContext,
  options: {
    forceRefresh?: boolean;
    dataVersion?: string;
    onProgress?: (done: number, total: number, label: string) => void;
  } = {}
): Promise<ValuesGenerateResult> {
  const { forceRefresh = false, dataVersion = '', onProgress } = options;
  const manifest = ctx.catalogManifest;
  if (!manifest) {
    return { status: 'fallback', reason: 'values manifest missing' };
  }

  const index = await getPartsIndex(ctx, db);
  if (!index) {
    return { status: 'fallback', reason: 'parts collection is empty' };
  }

  const configId = String(config._id);
  const configName = config.name || 'unnamed';
  const basePath = getFeedBasePath(configId, configName);
  const monolithPath = `${basePath}.xml`;
  const manifestPath = configManifestPath(basePath);

  const fieldMappings = (config.fieldMappings || []) as FieldMapping[];
  const configHash = configHashFor(config);
  const rootElement = config.rootElement || 'catalog';
  const itemElement = config.itemElement || 'item';
  const usesPricedOe = Boolean(config.skipUnpricedOeDuplicates);

  const includedNow = includedKeysFor(index.entries, config);
  const includedList = Array.from(includedNow);

  let pricedSignature = '';
  let pricedOeKeys: Set<string> | null = null;
  if (usesPricedOe) {
    pricedOeKeys = await getPricedKeys(ctx, db, Boolean(config.onlyInStock));
    pricedSignature = pricedOeSignature(pricedOeKeys);
  }

  const prevManifest = await loadJsonBlob<ConfigValuesManifest>(manifestPath);
  const validPrev =
    prevManifest &&
    prevManifest.version === VALUES_VERSION &&
    !forceRefresh;

  if (validPrev) {
    const sameConfig = prevManifest.configHash === configHash;
    const samePriced = prevManifest.pricedOeSignature === pricedSignature;
    const prevIncluded = new Set(prevManifest.includedKeys);
    const sameIncluded =
      prevIncluded.size === includedNow.size &&
      includedList.every((k) => prevIncluded.has(k));
    const sameChunks = allChunkIds().every(
      (id) => (manifest.chunks[id]?.rev ?? -1) === (prevManifest!.chunkRevs[id] ?? -2)
    );

    if (sameConfig && samePriced && sameIncluded && sameChunks) {
      const existing = await getXmlFileUrl(configId, configName).catch(() => null);
      if (existing?.url) {
        console.log(`[values] ${configName}: no changes, skipping (items: ${prevManifest.totalItems})`);
        return { status: 'skipped', totalItems: prevManifest.totalItems, url: existing.url };
      }
    }
  }

  // Компіляція моноліту зі shared чанків
  const fieldIndex = new Map<string, number>();
  manifest.fields.forEach((f, i) => fieldIndex.set(f, i));

  const skipUnpriced = usesPricedOe ? pricedOeKeys : null;

  // Pre-count потрібен лише для skipUnpricedOeDuplicates — там частина
  // included-товарів відсіюється і totalItems відомий лише після проходу.
  // Без нього expectedTotal = includedNow.size (pre-count пропускаємо —
  // це половина ітерацій compile).
  let expectedTotal = includedNow.size;
  if (skipUnpriced) {
    expectedTotal = 0;
    for (const chunkId of allChunkIds()) {
      const chunkDoc = await loadValuesChunk(ctx, chunkId);
      if (!chunkDoc) continue;
      for (const tuple of chunkDoc.items) {
        if (!includedNow.has(tuple[0])) continue;
        if (isUnpricedOeDuplicate(
          { price: tuple[2], manufacturerNumber: tuple[4] },
          skipUnpriced
        )) continue;
        expectedTotal++;
      }
    }
  }

  const stream = new Readable({
    read() {
      // заповнюється генератором нижче
    },
  });

  let rendered = 0;
  let totalRendered = 0;

  (async () => {
    try {
      stream.push('<?xml version="1.0" encoding="UTF-8"?>\n');
      stream.push(`<${rootElement}>\n`);

      let buffer = '';
      const flush = () => {
        if (buffer.length >= MONOLITH_CHUNK_BYTES) {
          stream.push(buffer);
          buffer = '';
        }
      };

      // Збираємо всі tuple'и та сортуємо ГЛОБАЛЬНО за createdAt desc —
      // як у legacy generateXmlStream (нові товари зверху). Інакше порядок
      // був би chunk-order (00→39), а не часовий.
      const allTuples: ValuesItemTuple[] = [];
      for (const chunkId of allChunkIds()) {
        const chunkDoc = await loadValuesChunk(ctx, chunkId);
        if (!chunkDoc) {
          throw new Error(`Missing values chunk: chunk-${chunkId}.json`);
        }
        for (const tuple of chunkDoc.items) {
          if (!includedNow.has(tuple[0])) continue;

          // skipUnpricedOeDuplicates: товар без ціни, чий OE вже є з ціною
          if (skipUnpriced) {
            const pseudoPart = { price: tuple[2], manufacturerNumber: tuple[4] };
            if (isUnpricedOeDuplicate(pseudoPart, skipUnpriced)) continue;
          }

          allTuples.push(tuple);
        }
      }
      allTuples.sort((a, b) => b[1] - a[1] || String(b[0]).localeCompare(String(a[0])));

      for (const tuple of allTuples) {
        buffer += renderItemXml(tuple, fieldIndex, fieldMappings, itemElement);
        totalRendered++;
        rendered++;
        flush();

        if (rendered % 5000 === 0) {
          onProgress?.(rendered, expectedTotal, 'compile');
        }
      }

      if (buffer) stream.push(buffer);
      stream.push(`</${rootElement}>\n`);
      stream.push(null);
      console.log(`[values] ${configName}: compiled ${totalRendered} items`);
    } catch (error) {
      stream.destroy(error as Error);
    }
  })();

  let stored;
  try {
    stored = await storeXmlFile(configId, configName, stream, {
      dataVersion,
      totalItems: expectedTotal,
      onlyInStock: config.onlyInStock || false,
      skipZeroPrice: config.skipZeroPrice || false,
      skipUnpricedOeDuplicates: config.skipUnpricedOeDuplicates || false,
    });
  } catch (error) {
    console.error(`[values] Failed to store monolith for ${configName}:`, error);
    return { status: 'fallback', reason: `blob store failed: ${error instanceof Error ? error.message : 'unknown'}` };
  }

  await recordFeedState(db, configId, {
    onlyInStock: Boolean(config.onlyInStock),
    skipZeroPrice: Boolean(config.skipZeroPrice),
    skipUnpricedOeDuplicates: Boolean(config.skipUnpricedOeDuplicates),
    dataVersion,
    totalItems: totalRendered,
  });

  // Одноразова чисткаlegacy per-config чанків v1 — values-архітектура
  // їх більше не використовує, а вони займають ~16МБ на конфіг.
  try {
    const legacyManifest = `${basePath}/manifest.json`;
    if (await head(legacyManifest)) {
      for (const id of allChunkIds()) {
        await deleteBlobQuiet(`${basePath}/chunk-${id}.xml`);
      }
      await deleteBlobQuiet(legacyManifest);
      console.log(`[values] Cleaned up legacy chunks for ${configName}`);
    }
  } catch {
    // чистка не критична — ігноруємо
  }

  const chunkRevs: Record<string, number> = {};
  for (const id of allChunkIds()) {
    chunkRevs[id] = manifest.chunks[id]?.rev ?? 0;
  }

  const newConfigManifest: ConfigValuesManifest = {
    version: VALUES_VERSION,
    configHash,
    pricedOeSignature: pricedSignature,
    includedKeys: includedList,
    totalItems: totalRendered,
    chunkRevs,
    revision: (prevManifest?.revision ?? 0) + 1,
  };
  await saveJsonBlob(manifestPath, newConfigManifest).catch((e) =>
    console.warn(`[values] Failed to save config manifest for ${configName}:`, e)
  );

  return {
    status: 'success',
    totalItems: totalRendered,
    size: stored.size,
    url: stored.url,
    compiledChunks: allChunkIds().filter((id) => (manifest.chunks[id]?.rev ?? 0) > 0).length,
  };
}

// ---------- orchestrator helpers ----------

/**
 * Union sourceFields по ВСІХ конфігах колекції — потрібно, бо values-чанки
 * спільні, а fieldsHash маніфесту має покривати потенційні конфіги.
 */
export async function computeUnionSourceFields(db: Db): Promise<string[]> {
  const configs = await db
    .collection('xmlExportConfigs')
    .find({}, { projection: { fieldMappings: 1 } })
    .toArray();
  return Array.from(
    new Set(
      configs.flatMap((c: any) => collectSourceFields(c.fieldMappings || []))
    )
  );
}

export function createValuesContext(unionSourceFields: string[]): ValuesRunContext {
  return {
    scanStartedAt: new Date(),
    // Канонічний порядок полів — tuples у чанках індексуються позиційно,
    // тому порядок має бути детермінованим між запусками.
    unionSourceFields: [...unionSourceFields].sort(),
    valuesCache: new Map(),
  };
}
