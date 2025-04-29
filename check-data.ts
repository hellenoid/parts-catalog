import { readCSV } from './csv-import';

interface Item {
  itemNumber: string;
  images: string[];
  name: string;
  brand: string;
  model: string;
  body: string;
  equipment: string;
  engine: string;
  year: string;
  position: string;
  side: string;
  donorNumber: string;
  price: number;
  supply: string;
  color: string;
  manufacturer: string;
  manufacturerNumber: string;
  crossNumbers: string[];
  comment: string;
  note: string;
  condition: string;
  marking: string;
  section: string;
  textBlock: string;
  createdAt: string;
  availabilityFree: number;
  availabilityReserved: number;
  availabilityExpected: number;
}

async function checkData() {
  try {
    const items = await readCSV('./data/import.csv');
    
    // Перевірка даних
    for (const item of items) {
      // Перевірка обов'язкових полів
      if (!item.itemNumber) {
        console.error(`Missing itemNumber in record`);
        continue;
      }
      
      // Перевірка формату даних
      if (typeof item.price !== 'number' || isNaN(item.price)) {
        console.error(`Invalid price for item ${item.itemNumber}`);
      }
      
      // Перевірка наявності зображень
      if (!item.images || item.images.length === 0) {
        console.warn(`No images for item ${item.itemNumber}`);
      }
      
      // Додайте інші перевірки за потребою
    }
    
    console.log('Data check completed');
    
  } catch (error) {
    console.error('Error during data check:', error);
  }
}

// Запускаємо перевірку
checkData(); 