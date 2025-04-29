import { readCSV } from '@/csv-import';
import type { Part } from '@/csv-import';

type Item = Omit<Part, 'section' | 'textBlock' | 'createdAt' | 'availabilityFree' | 'availabilityReserved' | 'availabilityExpected'>;

export async function checkData(filePath: string): Promise<Item[]> {
  const records = await readCSV(filePath);
  return records.map(record => ({
    itemNumber: record.itemNumber,
    images: record.images,
    name: record.name,
    brand: record.brand,
    model: record.model,
    body: record.body,
    equipment: record.equipment,
    engine: record.engine,
    year: record.year,
    position: record.position,
    side: record.side,
    donorNumber: record.donorNumber,
    price: record.price,
    supply: record.supply,
    color: record.color,
    manufacturer: record.manufacturer,
    manufacturerNumber: record.manufacturerNumber,
    crossNumbers: record.crossNumbers,
    comment: record.comment,
    note: record.note,
    condition: record.condition,
    marking: record.marking
  }));
} 
