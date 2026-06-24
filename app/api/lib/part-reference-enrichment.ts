import PartReference from '../models/PartReference';

export interface OeNameReference {
  nameUA?: string;
  nameRU?: string;
}

export function normalizePartNumber(num: string): string {
  if (!num) return '';
  return num.replace(/[-\s]/g, '').toUpperCase();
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

export function findOeReferenceForPart(
  part: { manufacturerNumber?: string | null; crossNumbers?: string[] },
  oeMap: Map<string, OeNameReference>
): OeNameReference | null {
  if (part.manufacturerNumber) {
    const ref = oeMap.get(normalizePartNumber(part.manufacturerNumber));
    if (ref) return ref;
  }

  if (Array.isArray(part.crossNumbers)) {
    for (const crossNumber of part.crossNumbers) {
      const ref = oeMap.get(normalizePartNumber(crossNumber));
      if (ref) return ref;
    }
  }

  return null;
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

function collectLookupNumbers(parts: Array<{ manufacturerNumber?: string | null; crossNumbers?: string[] }>): string[] {
  const numbers = new Set<string>();

  for (const part of parts) {
    if (part.manufacturerNumber) {
      numbers.add(part.manufacturerNumber);
    }

    if (Array.isArray(part.crossNumbers)) {
      for (const crossNumber of part.crossNumbers) {
        if (crossNumber) numbers.add(crossNumber);
      }
    }
  }

  return [...numbers];
}

export async function enrichPartsWithOeNames<T extends {
  manufacturerNumber?: string | null;
  crossNumbers?: string[];
  nameUa?: string;
  name?: string;
  nameRU?: string;
}>(parts: T[]): Promise<T[]> {
  if (parts.length === 0) return parts;

  const lookupNumbers = collectLookupNumbers(parts);
  if (lookupNumbers.length === 0) return parts;

  try {
    const partReferences = await PartReference.find({
      $or: [
        { partNumber: { $in: lookupNumbers } },
        { crossNumbers: { $in: lookupNumbers } },
      ],
    })
      .select('partNumber crossNumbers nameUA nameRU')
      .lean();

    const oeMap = buildOeReferenceMap(partReferences);

    return parts.map((part) => {
      const oeRef = findOeReferenceForPart(part, oeMap);
      return applyOeNamesToPart({ ...part }, oeRef);
    });
  } catch (error) {
    console.error('Error enriching parts with OE names:', error);
    return parts;
  }
}

export async function enrichPartWithOeNames<T extends {
  manufacturerNumber?: string | null;
  crossNumbers?: string[];
  nameUa?: string;
  name?: string;
  nameRU?: string;
}>(part: T): Promise<T> {
  const [enriched] = await enrichPartsWithOeNames([part]);
  return enriched;
}
