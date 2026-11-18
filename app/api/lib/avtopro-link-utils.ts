import { findPartReferenceByNumber, normalizePartNumber } from './part-reference-enrichment';

export { normalizePartNumber };

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const AVTOPRO_FETCH_TIMEOUT_MS = 8000;
const AVTOPRO_FETCH_RETRY_DELAY_MS = 1500;
const AVTOPRO_FETCH_MAX_ATTEMPTS = 2;
const AVTOPRO_FETCH_HEADERS: Record<string, string> = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'uk-UA,uk;q=0.9,en-US;q=0.8,en;q=0.7',
  'Referer': 'https://avtopro.ua/'
};

interface AvtoproCategory {
  Name?: string;
}

interface AvtoproCrossgroup {
  Category?: AvtoproCategory | null;
}

interface AvtoproPartContext {
  FullNr?: string;
  ShortNr?: string;
  Brand?: { Name?: string } | null;
  Crossgroup?: AvtoproCrossgroup | null;
}

interface AvtoproSearchContext {
  Part?: AvtoproPartContext | null;
}

export function normalizeAvtoproUrl(value: string): string | null {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmedValue)
    ? trimmedValue
    : `https://${trimmedValue}`;

  try {
    const url = new URL(candidate);

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }

    const hostname = url.hostname.toLowerCase();
    if (hostname !== 'avtopro.ua' && !hostname.endsWith('.avtopro.ua')) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (match: string, code: string) => {
      const codePoint = Number(code);
      return codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    })
    .replace(/&#x([0-9a-f]+);/gi, (match: string, code: string) => {
      const codePoint = parseInt(code, 16);
      return codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    })
    .replace(/&amp;/gi, '&');
}

function cleanText(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return decodeHtmlEntities(value).replace(/\s+/g, ' ').trim();
}

function stripHtml(value: string): string {
  return cleanText(value.replace(/<[^>]*>/g, ' '));
}

function parseAvtoproSearchContext(html: string): AvtoproSearchContext | null {
  const match = html.match(/<script[^>]*id="js-search-context"[^>]*>([\s\S]*?)<\/script>/i);
  if (!match?.[1]) {
    return null;
  }

  try {
    return JSON.parse(match[1]) as AvtoproSearchContext;
  } catch {
    return null;
  }
}

function extractH1Text(html: string): string {
  const match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  return match?.[1] ? stripHtml(match[1]) : '';
}

function buildFlexiblePartNumberRegex(partNumber: string): RegExp | null {
  const normalizedPartNumber = normalizePartNumber(partNumber);
  if (!normalizedPartNumber) {
    return null;
  }

  const pattern = normalizedPartNumber.split('').join('[-\\s.]*');
  return new RegExp(`^${pattern}(?=[^A-Za-z0-9]|$)`, 'i');
}

function stripLeadingPartNumber(text: string, candidates: Array<string | null | undefined>): string {
  let result = text;
  const seen = new Set<string>();

  for (const candidate of candidates) {
    const cleanedCandidate = cleanText(candidate);
    if (!cleanedCandidate) {
      continue;
    }

    const keys = [cleanedCandidate, normalizePartNumber(cleanedCandidate)].filter(Boolean);
    for (const key of keys) {
      const seenKey = key.toUpperCase();
      if (seen.has(seenKey)) {
        continue;
      }
      seen.add(seenKey);

      result = result
        .replace(new RegExp(`^${escapeRegExp(key)}(?=[^A-Za-z0-9]|$)`, 'i'), '')
        .trim();

      const flexibleRegex = buildFlexiblePartNumberRegex(key);
      if (flexibleRegex) {
        result = result.replace(flexibleRegex, '').trim();
      }
    }
  }

  return result.replace(/^[\s\-–—:;,.]+/, '').trim();
}

function stripLeadingBrand(text: string, brandName: string | null | undefined): string {
  const cleanedBrand = cleanText(brandName);
  if (!cleanedBrand) {
    return text;
  }

  return text
    .replace(new RegExp(`^${escapeRegExp(cleanedBrand)}(?=[^A-Za-z0-9]|$)`, 'i'), '')
    .replace(/^[\s\-–—:;,.]+/, '')
    .trim();
}

function isGenericAvtoproName(name: string): boolean {
  const normalizedName = name.toLowerCase();
  return [
    'запчастина',
    'запчастина для авто',
    'запчастина для автомобіля',
    'деталь',
    'деталь для авто',
    'деталь для автомобіля',
    'part',
    'part for car',
    'auto part'
  ].includes(normalizedName);
}

function resolveAvtoproHeadingName(
  context: AvtoproSearchContext | null,
  heading: string,
  partNumber: string
): string {
  if (!heading) {
    return '';
  }

  let name = stripLeadingPartNumber(heading, [
    context?.Part?.FullNr,
    context?.Part?.ShortNr,
    partNumber
  ]);
  name = stripLeadingBrand(name, context?.Part?.Brand?.Name);
  name = cleanText(name);

  // Check if the cleaned name is valid
  if (name.length < 2 || !/\p{L}/u.test(name)) {
    return '';
  }

  // Only filter out truly generic names if they're exactly matching
  const normalizedName = name.toLowerCase();
  const genericNames = ['запчастина', 'part', 'auto part'];
  if (genericNames.includes(normalizedName)) {
    return '';
  }

  return name;
}

export interface AvtoproPartDetails {
  name: string;
  manufacturer: string;
}

const SLUG_ALL_CAPS_BRANDS = new Set([
  'VAG', 'BMW', 'DS', 'GAZ', 'ZAZ', 'BAZ', 'KRAZ', 'LADA', 'ISUZU'
]);

function formatSlugManufacturer(value: string): string {
  return value
    .split('-')
    .filter(Boolean)
    .map((segment) => {
      const upperSegment = segment.toUpperCase();
      if (SLUG_ALL_CAPS_BRANDS.has(upperSegment)) {
        return upperSegment;
      }
      return segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase();
    })
    .join('-');
}

export function extractManufacturerFromAvtoproUrl(url: string, partNumber?: string): string {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\/(?:zapchastyna|zapchasti)-\d+-(.+?)\/?$/i);
    if (!match?.[1]) {
      return '';
    }

    const segments = match[1].split('-').filter(Boolean);
    if (segments.length === 0) {
      return '';
    }

    const normalizedPartNumber = partNumber ? normalizePartNumber(partNumber) : '';
    const lastSegment = segments[segments.length - 1];
    const hasPartNumberSuffix = normalizedPartNumber
      && normalizePartNumber(lastSegment) === normalizedPartNumber;

    const brandSegments = hasPartNumberSuffix ? segments.slice(0, -1) : segments;
    return formatSlugManufacturer(brandSegments.join('-'));
  } catch {
    return '';
  }
}

export function extractNameFromAvtoproUrl(url: string, partNumber?: string): string {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\/(?:zapchastyna|zapchasti)-\d+-(.+?)\/?$/i);
    if (!match?.[1]) {
      return '';
    }

    const segments = match[1].split('-').filter(Boolean);
    if (segments.length === 0) {
      return '';
    }

    const normalizedPartNumber = partNumber ? normalizePartNumber(partNumber) : '';
    const lastSegment = segments[segments.length - 1];
    const hasPartNumberSuffix = normalizedPartNumber
      && normalizePartNumber(lastSegment) === normalizedPartNumber;

    // The name is typically the segment before the part number
    // If there's no part number suffix, we can't reliably extract the name
    if (!hasPartNumberSuffix) {
      return '';
    }

    const nameSegment = segments.length > 1 ? segments[segments.length - 2] : '';
    if (!nameSegment) {
      return '';
    }

    // Format the name segment to be more readable
    return nameSegment
      .split('-')
      .filter(Boolean)
      .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase())
      .join(' ');
  } catch {
    return '';
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function resolveAvtoproPartDetails(partNumber: string, url: string): Promise<AvtoproPartDetails> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AVTOPRO_FETCH_TIMEOUT_MS);

  try {
    for (let attempt = 0; attempt < AVTOPRO_FETCH_MAX_ATTEMPTS; attempt++) {
      if (attempt > 0) {
        await delay(AVTOPRO_FETCH_RETRY_DELAY_MS);
      }

      try {
        const response = await fetch(url, {
          headers: AVTOPRO_FETCH_HEADERS,
          redirect: 'follow',
          cache: 'no-store',
          signal: controller.signal
        });

        if (!response.ok) {
          continue;
        }

        const html = await response.text();
        const isWafChallenge = html.includes('Azure WAF');
        const context = isWafChallenge ? null : parseAvtoproSearchContext(html);

        if (isWafChallenge || (!context && !extractH1Text(html))) {
          continue;
        }

        const categoryName = cleanText(context?.Part?.Crossgroup?.Category?.Name);
        const manufacturer = cleanText(context?.Part?.Brand?.Name);

        const headingName = resolveAvtoproHeadingName(context, extractH1Text(html), partNumber);
        const name = categoryName || headingName || extractNameFromAvtoproUrl(url, partNumber);

        return {
          name,
          manufacturer
        };
      } catch {
        // Retry on network/timeout errors
      }
    }

    // If all attempts fail, try to extract name from URL as a fallback
    return {
      name: extractNameFromAvtoproUrl(url, partNumber),
      manufacturer: ''
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function resolveAvtoproPartName(partNumber: string, url: string): Promise<string> {
  return (await resolveAvtoproPartDetails(partNumber, url)).name;
}

export async function resolveOePartName(partNumber: string): Promise<string> {
  try {
    const reference = await findPartReferenceByNumber(partNumber);
    return reference?.nameUA || reference?.nameRU || '';
  } catch (error) {
    console.error('Error resolving OE part name:', error);
    return '';
  }
}
