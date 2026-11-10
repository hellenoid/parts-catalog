export interface CompatibleCarRow {
  year: string;
  make: string;
  model: string;
  trim: string;
  engine: string;
}

export interface CompatibleCarGroup {
  make: string;
  model: string;
  entries: CompatibleCarRow[];
}

export function parseCompatibleCarsFromHTML(html: string): CompatibleCarRow[] {
  if (!html || typeof window === 'undefined') return [];

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const rows = doc.querySelectorAll('table tbody tr');
  const cars: CompatibleCarRow[] = [];

  rows.forEach((row) => {
    const cells = row.querySelectorAll('td');
    if (cells.length < 4) return;

    const hasTrim = cells.length > 4;
    const car: CompatibleCarRow = {
      year: cells[0]?.textContent?.trim() || '',
      make: cells[1]?.textContent?.trim() || '',
      model: cells[2]?.textContent?.trim() || '',
      trim: hasTrim ? cells[3]?.textContent?.trim() || '' : '',
      engine: hasTrim
        ? cells[4]?.textContent?.trim() || ''
        : cells[3]?.textContent?.trim() || '',
    };

    if (car.year && car.make && car.model) {
      cars.push(car);
    }
  });

  return cars;
}

export function extractNonTableHtml(html: string): string {
  if (!html || typeof window === 'undefined') return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  doc.querySelectorAll('table').forEach((table) => table.remove());

  const content = doc.body.innerHTML.trim();
  return content.replace(/^(<br\s*\/?>|\s|&nbsp;)+/gi, '').replace(/(<br\s*\/?>|\s|&nbsp;)+$/gi, '');
}

export function splitEngineVariants(engine: string): string[] {
  if (!engine) return [];
  return engine.split(/,\s*/).map((value) => value.trim()).filter(Boolean);
}

function normalizeContentValue(value: string): string {
  return value
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\s*,\s*/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseYearNumbers(year: string): number[] {
  if (!year) return [];

  const years = new Set<number>();
  const rangeRegex = /(\d{4})\s*[-–—/]\s*(\d{4})/g;
  const consumedRanges: Array<[number, number]> = [];
  let match: RegExpExecArray | null;

  while ((match = rangeRegex.exec(year)) !== null) {
    const first = parseInt(match[1], 10);
    const second = parseInt(match[2], 10);
    const start = Math.min(first, second);
    const end = Math.max(first, second);

    for (let value = start; value <= end; value += 1) {
      years.add(value);
    }
    consumedRanges.push([match.index, match.index + match[0].length]);
  }

  const singleYearRegex = /\b\d{4}\b/g;
  while ((match = singleYearRegex.exec(year)) !== null) {
    const isInsideRange = consumedRanges.some(
      ([rangeStart, rangeEnd]) => match!.index >= rangeStart && match!.index < rangeEnd
    );
    if (!isInsideRange) {
      years.add(parseInt(match[0], 10));
    }
  }

  return Array.from(years).sort((a, b) => a - b);
}

function formatYearNumbers(years: number[]): string {
  return [...years].sort((a, b) => a - b).join(', ');
}

function getLatestYear(entry: CompatibleCarRow): number {
  const years = parseYearNumbers(entry.year);
  return years.length > 0 ? years[years.length - 1] : 0;
}

function mergeCompatibleCarEntries(entries: CompatibleCarRow[]): CompatibleCarRow[] {
  const contentGroups = new Map<string, CompatibleCarRow[]>();
  const unmergedEntries: CompatibleCarRow[] = [];

  for (const entry of entries) {
    if (parseYearNumbers(entry.year).length === 0) {
      unmergedEntries.push(entry);
      continue;
    }

    const contentKey = `${normalizeContentValue(entry.trim)}|${normalizeContentValue(entry.engine)}`;
    const group = contentGroups.get(contentKey) || [];
    group.push(entry);
    contentGroups.set(contentKey, group);
  }

  const mergedEntries = [...unmergedEntries];

  for (const group of contentGroups.values()) {
    const years = new Set<number>();
    for (const entry of group) {
      parseYearNumbers(entry.year).forEach((year) => years.add(year));
    }

    const [template] = group;
    mergedEntries.push({
      ...template,
      year: formatYearNumbers(Array.from(years))
    });
  }

  return mergedEntries.sort((a, b) => getLatestYear(b) - getLatestYear(a));
}

export function groupCompatibleCars(cars: CompatibleCarRow[]): CompatibleCarGroup[] {
  const groups = new Map<string, CompatibleCarGroup>();

  cars.forEach((car) => {
    const key = `${car.make}|${car.model}`;
    if (!groups.has(key)) {
      groups.set(key, { make: car.make, model: car.model, entries: [] });
    }
    groups.get(key)!.entries.push(car);
  });

  return Array.from(groups.values()).map((group) => ({
    ...group,
    entries: mergeCompatibleCarEntries(group.entries),
  }));
}
