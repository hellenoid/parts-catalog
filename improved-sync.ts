import { readCSV, type Part } from './app/lib/csv-import';
import connectDB from './app/api/lib/mongodb';
import PartModel from './app/api/models/Part';

interface SyncResult {
  success: number;
  failed: number;
  errors: Array<{ itemNumber: string; error: string }>;
}

async function syncData(): Promise<SyncResult> {
  const result: SyncResult = {
    success: 0,
    failed: 0,
    errors: []
  };

  try {
    console.log('Підключення до бази даних...');
    await connectDB();
    
    console.log('Читання CSV файлу...');
    const parts = await readCSV('./data/import.csv');
    console.log(`Знайдено ${parts.length} запчастин для обробки`);
    
    for (const part of parts) {
      try {
        console.log(`Обробка запчастини: ${part.itemNumber}`);
        
        // Перевірка обов'язкових полів
        if (!part.itemNumber || !part.name || !part.brand || !part.model || !part.price) {
          throw new Error('Відсутні обов\'язкові поля');
        }

        // Нормалізація даних перед збереженням
        const normalizedPart = {
          ...part,
          price: Number(part.price),
          availability: {
            free: Number(part.availabilityFree) || 0,
            reserved: Number(part.availabilityReserved) || 0,
            expected: Number(part.availabilityExpected) || 0
          },
          crossNumbers: Array.isArray(part.crossNumbers) 
            ? part.crossNumbers.filter(Boolean)
            : [],
          images: Array.isArray(part.images)
            ? part.images.filter(Boolean)
            : []
        };

        // Оновлення або створення запчастини
        await PartModel.findOneAndUpdate(
          { itemNumber: part.itemNumber },
          normalizedPart,
          { 
            upsert: true, 
            new: true, 
            runValidators: true,
            setDefaultsOnInsert: true
          }
        );

        result.success++;
        console.log(`✅ Успішно оброблено: ${part.itemNumber}`);
      } catch (error) {
        result.failed++;
        result.errors.push({
          itemNumber: part.itemNumber || 'Невідомий номер',
          error: error instanceof Error ? error.message : 'Невідома помилка'
        });
        console.error(`❌ Помилка обробки ${part.itemNumber}:`, error);
      }
    }
    
  } catch (error) {
    console.error('Критична помилка синхронізації:', error);
    throw error;
  } finally {
    console.log('\nРезультати синхронізації:');
    console.log(`✅ Успішно: ${result.success}`);
    console.log(`❌ Помилок: ${result.failed}`);
    if (result.errors.length > 0) {
      console.log('\nДеталі помилок:');
      result.errors.forEach(({ itemNumber, error }) => {
        console.log(`- ${itemNumber}: ${error}`);
      });
    }
  }

  return result;
}

// Запускаємо синхронізацію
if (require.main === module) {
  syncData()
    .then(result => {
      if (result.failed > 0) {
        process.exit(1);
      }
      process.exit(0);
    })
    .catch(error => {
      console.error('Помилка виконання синхронізації:', error);
      process.exit(1);
    });
} 
