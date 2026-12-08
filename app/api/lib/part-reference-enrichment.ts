import PartReference from '../models/PartReference';

export interface OeNameReference {
  nameUA?: string;
  nameRU?: string;
}

export interface PartNumberLookupSource {
  manufacturerNumber?: string | null;
  normalizedManufacturerNumber?: string | null;
  crossNumbers?: string[];
  normalizedCrossNumbers?: string[];
}

export function normalizePartNumber(num: string): string {
  if (!num) return '';
  return num.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function buildFlexibleNumberRegex(normalized: string): RegExp {
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped.split('').join('[-\\s]*'), 'i');
}

export function buildOeReferenceMap(
  references: Array<{ partNumber?: string; crossNumbers?: string[]; nameUA?: string; nameRU?: string }>
): Map<string, OeNameReference> {
  const map = new Map<string, OeNameReference>();

  for (const ref of references) {
    const oeData: OeNameReference = {
      nameUA: ref.nameUA,
      nameRU: ref.nameRU,
    };

    if (ref.partNumber) {
      const normalized = normalizePartNumber(ref.partNumber);
      if (normalized && !map.has(normalized)) {
        map.set(normalized, oeData);
      }
    }

    if (Array.isArray(ref.crossNumbers)) {
      for (const crossNumber of ref.crossNumbers) {
        const normalized = normalizePartNumber(crossNumber);
        if (normalized && !map.has(normalized)) {
          map.set(normalized, oeData);
        }
      }
    }
  }

  return map;
}

function collectNormalizedLookupNumbers(parts: PartNumberLookupSource[]): string[] {
  const numbers = new Set<string>();

  for (const part of parts) {
    if (part.normalizedManufacturerNumber) {
      numbers.add(part.normalizedManufacturerNumber);
    } else if (part.manufacturerNumber) {
      numbers.add(normalizePartNumber(part.manufacturerNumber));
    }

    if (Array.isArray(part.normalizedCrossNumbers)) {
      for (const crossNumber of part.normalizedCrossNumbers) {
        if (crossNumber) numbers.add(crossNumber);
      }
    }

    if (Array.isArray(part.crossNumbers)) {
      for (const crossNumber of part.crossNumbers) {
        const normalized = normalizePartNumber(crossNumber);
        if (normalized) numbers.add(normalized);
      }
    }
  }

  return Array.from(numbers);
}

async function fetchPartReferencesByNormalizedNumbers(normalizedNumbers: string[]) {
  if (normalizedNumbers.length === 0) return [];

  const conditions = normalizedNumbers.flatMap((normalized) => {
    const regex = buildFlexibleNumberRegex(normalized);
    return [
      { partNumber: regex },
      { crossNumbers: regex },
    ];
  });

  return PartReference.find().or(conditions)
    .select('partNumber crossNumbers nameUA nameRU')
    .lean();
}

export function findOeReferenceForPart(
  part: PartNumberLookupSource,
  oeMap: Map<string, OeNameReference>
): OeNameReference | null {
  const manufacturerKeys = [
    part.normalizedManufacturerNumber || '',
    part.manufacturerNumber ? normalizePartNumber(part.manufacturerNumber) : '',
  ].filter(Boolean);

  for (const key of manufacturerKeys) {
    const ref = oeMap.get(key);
    if (ref) return ref;
  }

  const crossKeys = new Set<string>();
  if (Array.isArray(part.normalizedCrossNumbers)) {
    part.normalizedCrossNumbers.forEach((crossNumber) => {
      if (crossNumber) crossKeys.add(crossNumber);
    });
  }
  if (Array.isArray(part.crossNumbers)) {
    part.crossNumbers.forEach((crossNumber) => {
      const normalized = normalizePartNumber(crossNumber);
      if (normalized) crossKeys.add(normalized);
    });
  }

  for (const key of Array.from(crossKeys)) {
    const ref = oeMap.get(key);
    if (ref) return ref;
  }

  return null;
}

function hasManufacturerOeMatch(
  part: PartNumberLookupSource,
  oeMap: Map<string, OeNameReference>
): boolean {
  const manufacturerKeys = [
    part.normalizedManufacturerNumber,
    part.manufacturerNumber,
  ]
    .map((value) => (value ? normalizePartNumber(value) : ''))
    .filter(Boolean);

  return manufacturerKeys.some((key) => oeMap.has(key));
}

export function applyOeNamesToPart<T extends { nameUa?: string; name?: string; nameRU?: string; oeNameApplied?: boolean }>(
  part: T,
  oeRef: OeNameReference | null
): T {
  if (!oeRef?.nameUA) return part;

  part.nameUa = oeRef.nameUA;
  part.name = oeRef.nameUA;
  part.oeNameApplied = true;

  if (oeRef.nameRU) {
    part.nameRU = oeRef.nameRU;
  }

  return part;
}

export async function enrichPartsWithOeNames<T extends PartNumberLookupSource & {
  nameUa?: string;
  name?: string;
  nameRU?: string;
  oeNameApplied?: boolean;
}>(parts: T[]): Promise<T[]> {
  if (parts.length === 0) return parts;

  const lookupNumbers = collectNormalizedLookupNumbers(parts);
  if (lookupNumbers.length === 0) return parts;

  try {
    const partReferences = await fetchPartReferencesByNormalizedNumbers(lookupNumbers);
    const oeMap = buildOeReferenceMap(partReferences);

    return parts.map((part) => {
      const oeRef = findOeReferenceForPart(part, oeMap);
      const enrichedPart = applyOeNamesToPart({ ...part }, oeRef) as T & { hasOeCompatibility?: boolean };
      enrichedPart.hasOeCompatibility = hasManufacturerOeMatch(part, oeMap);
      return enrichedPart;
    });
  } catch (error) {
    console.error('Error enriching parts with OE names:', error);
    return parts;
  }
}

// Назва виду "Запчастина <номер>", яку автогенерує POST /api/part-references
// коли nameUA порожнє — такі значення не вважаються реальними назвами.
export function isAutoGeneratedPartName(name: string, partNumber: string): boolean {
  const normalizedName = name.replace(/[^a-zа-яіїєґ0-9]/giu, '').toLowerCase();
  const normalizedNumber = partNumber.replace(/[^a-z0-9]/giu, '').toLowerCase();
  return normalizedNumber.length > 0 && normalizedName === `запчастина${normalizedNumber}`;
}

export interface OeNameLookupResult {
  name: string;
  referencePartNumber: string;
}

// Batch-lookup назв з PartReference за нормалізованими номерами
// (partNumber або crossNumbers). Повертає Map<normalizedNumber, result>.
export async function findOeNamesByNormalizedNumbers(
  normalizedNumbers: string[]
): Promise<Map<string, OeNameLookupResult>> {
  const uniqueNumbers = Array.from(new Set(normalizedNumbers.filter(Boolean)));
  const result = new Map<string, OeNameLookupResult>();
  if (uniqueNumbers.length === 0) return result;

  const references = await fetchPartReferencesByNormalizedNumbers(uniqueNumbers);

  for (const reference of references) {
    const ref = reference as {
      partNumber?: string;
      crossNumbers?: string[];
      nameUA?: string;
      nameRU?: string;
    };
    const name = ref.nameUA || ref.nameRU || '';
    if (!name) continue;

    const numbers = [ref.partNumber, ...(Array.isArray(ref.crossNumbers) ? ref.crossNumbers : [])];
    for (const number of numbers) {
      const normalized = normalizePartNumber(number || '');
      if (normalized && !result.has(normalized)) {
        result.set(normalized, {
          name,
          referencePartNumber: ref.partNumber || ''
        });
      }
    }
  }

  return result;
}

export async function findPartReferenceByNumber(partNumber: string) {
  const normalized = normalizePartNumber(partNumber);
  if (!normalized) return null;

  const regex = buildFlexibleNumberRegex(normalized);
  const candidates = await PartReference.find()
    .or([
      { partNumber: regex },
      { crossNumbers: regex },
    ])
    .limit(20)
    .lean();

  const exactPartNumberMatch = candidates.find(
    (reference) => normalizePartNumber(reference.partNumber || '') === normalized
  );
  if (exactPartNumberMatch) return exactPartNumberMatch;

  const crossNumberMatch = candidates.find((reference) =>
    Array.isArray(reference.crossNumbers) &&
    reference.crossNumbers.some((crossNumber: string) => normalizePartNumber(crossNumber) === normalized)
  );

  return crossNumberMatch || null;
}

export interface PartNumberConflict {
  part: {
    _id: unknown;
    partNumber?: string;
    crossNumbers?: unknown;
  };
  location: 'partNumber' | 'crossNumbers';
}

// Шукає існуючу запчастину, у якої partNumber збігається з переданим номером
// (з урахуванням дефісів/пробілів та регістру). Опційно перевіряє також crossNumbers.
export async function findPartNumberConflict(
  partNumber: string,
  options: { excludeIds?: string[]; includeCrossNumbers?: boolean } = {}
): Promise<PartNumberConflict | null> {
  const normalized = normalizePartNumber(partNumber);
  if (!normalized) return null;

  const regex = buildFlexibleNumberRegex(normalized);
  const filter: Record<string, unknown> = {};
  if (options.excludeIds && options.excludeIds.length > 0) {
    filter._id = { $nin: options.excludeIds };
  }

  const orConditions: Record<string, unknown>[] = [{ partNumber: regex }];
  if (options.includeCrossNumbers) {
    orConditions.push({ crossNumbers: regex });
  }

  const candidates = await PartReference.find(filter)
    .or(orConditions)
    .limit(50)
    .lean();

  const excludeIdSet = new Set((options.excludeIds ?? []).map(String));

  for (const candidate of candidates) {
    if (excludeIdSet.has(String((candidate as { _id?: unknown })._id))) {
      continue;
    }
    const candidatePartNumber = normalizePartNumber(
      (candidate as { partNumber?: string }).partNumber || ''
    );
    if (candidatePartNumber === normalized) {
      return { part: candidate as PartNumberConflict['part'], location: 'partNumber' };
    }

    if (options.includeCrossNumbers) {
      const crossNumbers = (candidate as { crossNumbers?: unknown }).crossNumbers;
      if (
        Array.isArray(crossNumbers) &&
        crossNumbers.some(
          (crossNumber) =>
            typeof crossNumber === 'string' &&
            normalizePartNumber(crossNumber) === normalized
        )
      ) {
        return { part: candidate as PartNumberConflict['part'], location: 'crossNumbers' };
      }
    }
  }

  return null;
}

export async function enrichPartWithOeNames<T extends PartNumberLookupSource & {
  nameUa?: string;
  name?: string;
  nameRU?: string;
  oeNameApplied?: boolean;
}>(part: T): Promise<T> {
  const [enriched] = await enrichPartsWithOeNames([part]);
  return enriched;
}
