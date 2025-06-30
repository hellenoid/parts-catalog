import { MongoClient, ObjectId, Filter, AnyBulkWriteOperation } from 'mongodb';
import axios from 'axios';
import { parse } from 'csv-parse/sync';
import { createLogger, format, transports } from 'winston';

const logger = createLogger({
  format: format.combine(format.timestamp(), format.json()),
  transports: [
    new transports.Console({
      format: format.combine(format.colorize(), format.simple()),
    }),
  ],
});

const { MONGODB_URI, SHEETS_URL_PARTS, SHEETS_URL_CARS } = process.env;

if (!MONGODB_URI || !SHEETS_URL_PARTS || !SHEETS_URL_CARS) {
  logger.error('Missing environment variables: MONGODB_URI, SHEETS_URL_PARTS, SHEETS_URL_CARS are required.');
  process.exit(1);
}

// --- Універсальні функції ---

async function fetchCsvFromUrl<T>(url: string, mapping: Record<string, keyof T>, numericFields: (keyof T)[] = [], arrayFields: (keyof T)[] = []): Promise<T[]> {
  logger.info(`Fetching data from ${url.substring(0, 80)}...`);
  const response = await axios.get(url);
  const records = parse(response.data, { columns: true, skip_empty_lines: true, trim: true });
  logger.info(`Found ${records.length} records in CSV.`);

  return records.map((record: any) => {
    const item: any = {};
    for (const header in mapping) {
      const key = mapping[header] as keyof T;
      const value = record[header];

      if (numericFields.includes(key)) {
        item[key] = value === undefined || value === null || value === '' ? 0 : parseFloat(value.replace(/[^\d.-]/g, '')) || 0;
      } else if (arrayFields.includes(key)) {
        if (value === undefined || value === null || value === '') {
          item[key] = [];
        } else {
          const values = value.split(',').map((s: string) => s.trim()).filter(Boolean);
          if (key === 'images') {
            item[key] = values.map((url: string) => url.startsWith('http') ? url : `https://${url}`);
          } else {
            item[key] = values;
          }
        }
      } else {
        // Для текстових полів явно підставляємо порожній рядок, якщо value порожнє
        item[key] = value === undefined || value === null ? '' : value.trim();
      }
    }
    return item as T;
  });
}

async function syncCollection<T extends { [key: string]: any }>(
  client: MongoClient,
  collectionName: string,
  newData: T[],
  identifierKey: keyof T
) {
  logger.info(`--- Starting sync for collection: ${collectionName} ---`);
  const collection = client.db('parts-catalog').collection<T>(collectionName);
  const currentData = await collection.find({}).toArray();
  logger.info(`Found ${currentData.length} items in DB collection.`);

  const currentMap = new Map(currentData.map(item => [item[identifierKey as string], item]));
  const newMap = new Map(newData.map(item => [item[identifierKey as string], item]));

  const toInsert: T[] = [];
  const toUpdate: { _id: ObjectId; data: T }[] = [];
  const toDelete: ObjectId[] = [];

  for (const [id, newItem] of newMap.entries()) {
    if (!currentMap.has(id)) {
      toInsert.push(newItem);
    } else {
      const currentItem = currentMap.get(id)!;
      const { _id, ...currentDataWithoutId } = currentItem;
      if (JSON.stringify(currentDataWithoutId) !== JSON.stringify(newItem)) {
        toUpdate.push({ _id: currentItem._id as ObjectId, data: newItem });
      }
    }
  }

  for (const [id, currentItem] of currentMap.entries()) {
    if (!newMap.has(id)) {
      toDelete.push(currentItem._id as ObjectId);
    }
  }

  if (toInsert.length > 0) {
    await collection.insertMany(toInsert as any[]);
    logger.info(`Inserted ${toInsert.length} new items.`);
  }
  if (toUpdate.length > 0) {
    const bulkOps: AnyBulkWriteOperation<T>[] = toUpdate.map(item => ({
      updateOne: {
        filter: { _id: item._id } as Filter<T>,
        update: { $set: item.data },
      },
    }));
    await collection.bulkWrite(bulkOps);
    logger.info(`Updated ${toUpdate.length} items.`);
  }
  if (toDelete.length > 0) {
    await collection.deleteMany({ _id: { $in: toDelete } } as Filter<T>);
    logger.info(`Deleted ${toDelete.length} items.`);
  }

  // Після вставки/оновлення видаляємо всі зайві записи
  const newIds = newData.map(item => item[identifierKey]);
  await collection.deleteMany({ [identifierKey]: { $nin: newIds } } as Filter<T>);
  logger.info(`Видалено всі зайві записи з ${collectionName}.`);

  logger.info(`--- Sync finished for collection: ${collectionName}. ---`);
}


// --- Конфігурація для ЗАПЧАСТИН ---

interface Part {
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

const partsMapping: Record<string, keyof Part> = {
  'Номер товара': 'itemNumber', 'Превью': 'images', 'Запчасть': 'name',
  'Марка': 'brand', 'Модель': 'model', 'Кузов': 'body', 'Комплектация': 'equipment',
  'Двигатель': 'engine', 'Год выпуска': 'year', 'Передний / Задний': 'position',
  'Левый / Правый': 'side', 'Номер донора': 'donorNumber', 'Цена': 'price',
  'Поставка': 'supply', 'Цвет': 'color', 'Производитель': 'manufacturer',
  'Номер производителя': 'manufacturerNumber', 'Кросс-номера': 'crossNumbers',
  'Комментарий': 'comment', 'Заметка': 'note', 'Состояние': 'condition', 'Маркировка': 'marking',
  'Создан': 'createdAt', 'Украина (свободно)': 'availabilityFree',
};
const partsNumericFields: (keyof Part)[] = ['price', 'availabilityFree'];
const partsArrayFields: (keyof Part)[] = ['images', 'crossNumbers'];

// --- Конфігурація для АВТОМОБІЛІВ ---

interface Car {
  donorNumber: string;
  images: string[];
  supply: string;
  brand: string;
  modelName: string;
  body: string;
  equipment: string;
  engine: string;
  year: string;
  color: string;
  status: string;
  description: string;
  steeringWheel: string;
  driveTrain: string;
  transmissionType: string;
  transmissionModel: string;
  vin: string | null;
  mileage: number;
  note: string;
  price?: number;
}

const carsMapping: Record<string, keyof Car> = {
  'Номер донора': 'donorNumber',
  'Превью': 'images',
  'Поставка': 'supply',
  'Марка': 'brand',
  'Модель': 'modelName',
  'Кузов': 'body',
  'Комплектация': 'equipment',
  'Двигатель': 'engine',
  'Год выпуска': 'year',
  'Цвет': 'color',
  'Статус': 'status',
  'Описание': 'description',
  'Руль': 'steeringWheel',
  'Привод': 'driveTrain',
  'Тип КПП': 'transmissionType',
  'Модель КПП': 'transmissionModel',
  'VIN': 'vin',
  'Пробег': 'mileage',
  'Заметка': 'note',
  'Цена': 'price',
};
const carsNumericFields: (keyof Car)[] = ['mileage', 'price'];
const carsArrayFields: (keyof Car)[] = ['images'];

// --- Основна функція ---

async function main() {
  const client = new MongoClient(MONGODB_URI!);
  try {
    await client.connect();
    logger.info('Connected to MongoDB.');
        
    const partsData = await fetchCsvFromUrl<Part>(SHEETS_URL_PARTS!, partsMapping, partsNumericFields, partsArrayFields);
    // Формуємо сучасну структуру availability
    const partsDataWithAvailability = partsData.filter(p => p.itemNumber).map(p => {
      return {
        ...p,
        availability: {
          free: p.availabilityFree || 0,
          reserved: p.availabilityReserved || 0,
          expected: p.availabilityExpected || 0
        }
      };
    });
    (partsDataWithAvailability as any[]).forEach(p => {
      if ('availabilityFree' in p) delete p.availabilityFree;
      if ('availabilityReserved' in p) delete p.availabilityReserved;
      if ('availabilityExpected' in p) delete p.availabilityExpected;
    });
    await syncCollection(client, 'parts', partsDataWithAvailability, 'itemNumber');

    const carsData = await fetchCsvFromUrl<Car>(SHEETS_URL_CARS!, carsMapping, carsNumericFields, carsArrayFields);
    const carsDataProcessed = carsData.filter(c => c.donorNumber).map(car => {
        if (car.vin === '' || car.vin === null) {
            delete (car as any).vin;
        }
        return car;
    });
    await syncCollection(client, 'cars', carsDataProcessed, 'donorNumber');

    logger.info('Sync completed successfully.');
    } catch (error) {
    logger.error('Sync failed:', error);
        process.exit(1);
  } finally {
    await client.close();
    logger.info('Disconnected from MongoDB.');
    }
}

main(); 
