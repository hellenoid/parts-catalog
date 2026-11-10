import AvtoproLink from '../models/AvtoproLink';
import { normalizePartNumber } from './part-reference-enrichment';

export interface AvtoproLinkInfo {
  partNumber: string;
  name?: string;
  url: string;
}

interface PartWithManufacturerNumber {
  manufacturerNumber?: string | null;
  normalizedManufacturerNumber?: string | null;
}

function collectPartNumberCandidates(part: PartWithManufacturerNumber): string[] {
  const candidates = new Set<string>();

  for (const value of [part.manufacturerNumber, part.normalizedManufacturerNumber]) {
    if (!value) continue;

    for (const token of value.split(/[,;]/)) {
      const normalized = normalizePartNumber(token);
      if (normalized) {
        candidates.add(normalized);
      }
    }
  }

  return Array.from(candidates);
}

export async function enrichPartsWithAvtoproLinks<T extends PartWithManufacturerNumber>(
  parts: T[]
): Promise<Array<T & { avtoproLink: AvtoproLinkInfo | null }>> {
  if (parts.length === 0) {
    return parts as Array<T & { avtoproLink: AvtoproLinkInfo | null }>;
  }

  const normalizedNumbers = Array.from(
    new Set(parts.flatMap((part) => collectPartNumberCandidates(part)))
  );

  if (normalizedNumbers.length === 0) {
    return parts.map((part) => ({ ...part, avtoproLink: null }));
  }

  try {
    const links = await AvtoproLink.find({
      normalizedPartNumber: { $in: normalizedNumbers }
    })
      .select('partNumber normalizedPartNumber name url')
      .lean();

    const linksByNormalizedNumber = new Map<string, AvtoproLinkInfo>();
    for (const link of links) {
      if (link.normalizedPartNumber && !linksByNormalizedNumber.has(link.normalizedPartNumber)) {
        linksByNormalizedNumber.set(link.normalizedPartNumber, {
          partNumber: link.partNumber,
          name: link.name,
          url: link.url
        });
      }
    }

    return parts.map((part) => {
      const avtoproLink = collectPartNumberCandidates(part)
        .map((candidate) => linksByNormalizedNumber.get(candidate))
        .find((link): link is AvtoproLinkInfo => Boolean(link)) || null;

      return { ...part, avtoproLink };
    });
  } catch (error) {
    console.error('Error enriching parts with avtopro links:', error);
    return parts.map((part) => ({ ...part, avtoproLink: null }));
  }
}
