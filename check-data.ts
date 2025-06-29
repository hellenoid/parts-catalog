import { readCSV } from '@/csv-import';
import type { Part } from '@/csv-import';

type Item = Omit<Part, 'section' | 'textBlock' | 'createdAt' | 'availabilityFree' | 'availabilityReserved' | 'availabilityExpected'>;

export async function checkData(filePath: string): Promise<Item[]> {
  const records = await readCSV(filePath);
  return records.map(record => ({
    ...record,
    availability: { free: 0, reserved: 0, expected: 0 }
  }));
} 
