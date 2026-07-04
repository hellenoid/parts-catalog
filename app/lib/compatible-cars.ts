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
    entries: [...group.entries].sort(
      (a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0)
    ),
  }));
}
