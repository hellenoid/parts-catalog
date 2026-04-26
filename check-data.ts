import { readCSV } from '@/csv-import';
import type { Part } from '@/csv-import';

type Item = Omit<Part, 'section' | 'textBlock' | 'createdAt' | 'availabilityFree' | 'availabilityReserved' | 'availabilityExpected'>;

const SIDE_KEY = 'Левый / Правый';

export async function checkData(filePath: string): Promise<Item[]> {
  const records = await readCSV(filePath);
  return records.map((record: any) => ({
    ...record,
    availability: { free: 0, reserved: 0, expected: 0 },
    side: record[SIDE_KEY]?.trim() || ''
  }));
}

// --- Тест-фрагмент ---
if (require.main === module) {
  (async () => {
    const testPath = process.argv[2];
    if (!testPath) {
      console.log('Вкажіть шлях до CSV для тесту: node check-data.js <шлях>');
      process.exit(1);
    }
    const result = await checkData(testPath);
    console.log('Sample result:', result[0]);
    console.log('Всього записів:', result.length);
  })();
} 
