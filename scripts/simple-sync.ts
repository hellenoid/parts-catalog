import { MongoClient } from 'mongodb';
import axios from 'axios';
import { parse } from 'csv-parse/sync';

// --- КОНФІГУРАЦІЯ ---
// Отримуємо URL та URI з змінних середовища
const SHEETS_URL_PARTS = process.env.SHEETS_URL_PARTS;
const SHEETS_URL_CARS = process.env.SHEETS_URL_CARS;
const MONGODB_URI = process.env.MONGODB_URI;

// --- ЛОГІКА ДЛЯ ЗАПЧАСТИН ---
async function fetchParts(): Promise<any[]> {
    if (!SHEETS_URL_PARTS) throw new Error('SHEETS_URL_PARTS не вказано');
    console.log(`Завантаження запчастин з: ${SHEETS_URL_PARTS}`);
    const response = await axios.get(SHEETS_URL_PARTS);
    const records = parse(response.data, { columns: true, skip_empty_lines: true, trim: true });
    
    return records.map((record: any) => ({
        itemNumber: record['Номер товара'],
        images: record['Превью'] ? record['Превью'].split(',').map((url: string) => url.trim()) : [],
        name: record['Запчасть'] || '',
        brand: record['Марка'] || '',
        model: record['Модель'] || '',
        body: record['Кузов'] || '',
        equipment: record['Комплектация'] || '',
        engine: record['Двигатель'] || '',
        year: record['Год выпуска'] || '',
        position: record['Передний / Задний'] || '',
        side: record['Левый / Правый'] || '',
        donorNumber: record['Номер донора'] || '',
        price: parseFloat(record['Цена']) || 0,
        supply: record['Поставка'] || '',
        color: record['Цвет'] || '',
        manufacturer: record['Производитель'] || '',
        manufacturerNumber: record['Номер производителя'] || '',
        crossNumbers: record['Кросс-номера'] ? record['Кросс-номера'].split(',').map((s: string) => s.trim()) : [],
        comment: record['Комментарий'] || '',
        note: record['Заметка'] || '',
        condition: record['Состояние'] || '',
        marking: record['Маркировка'] || '',
        createdAt: record['Создан'] || new Date().toISOString(),
        availability: {
            free: parseInt(record['Украина (свободно)']) || 0,
            reserved: parseInt(record['Украина (резерв)']) || 0,
            expected: parseInt(record['Украина (ожидается)']) || 0
        }
    }));
}

// --- ЛОГІКА ДЛЯ АВТОМОБІЛІВ ---
async function fetchCars(): Promise<any[]> {
    if (!SHEETS_URL_CARS) throw new Error('SHEETS_URL_CARS не вказано');
    console.log(`Завантаження автомобілів з: ${SHEETS_URL_CARS}`);
    const response = await axios.get(SHEETS_URL_CARS);
    const records = parse(response.data, { columns: true, skip_empty_lines: true, trim: true });

    return records.map((record: any) => {
        const mileageRaw = record['Пробіг'] || '';
        let mileage;
        const mileageMatch = mileageRaw.match(/^(\d+)/);
        if (mileageMatch) {
            mileage = parseInt(mileageMatch[1], 10);
        }
        if (!mileage || mileageRaw.includes('Not Actual')) {
            mileage = undefined;
        }
        const car: any = {
            donorNumber: record['Номер донора'] || '',
            images: record['Превью'] ? record['Превью'].split(',').map((url: string) => url.trim()) : [],
            storage: record['Поставка'] || '',
            brand: record['Марка'] || '',
            modelName: record['Модель'] || '',
            body: record['Кузов'] || '',
            equipment: record['Комплектация'] || '',
            engine: record['Двигатель'] || '',
            year: record['Год выпуска'] || '',
            color: record['Цвет'] || '',
            status: record['Статус'] || '',
            description: record['Описание'] || '',
            steeringWheel: record['Руль'] || '',
            driveTrain: record['Привід'] || '',
            transmissionType: record['Тип КПП'] || '',
            transmissionModel: record['Модель КПП'] || '',
            vin: record['VIN'] || null,
            note: record['Заметка'] || '',
            price: parseFloat(record['Цена']) || null,
            createdAt: record['Создан'] || new Date().toISOString(),
        };
        if (mileage !== undefined) {
            car.mileage = mileage;
        }
        if (!car.vin) {
            delete car.vin;
        }
        return car;
    });
}

// --- ОСНОВНА ФУНКЦІЯ ---
async function main() {
    if (!MONGODB_URI) {
        console.error('MONGODB_URI не вказано');
        process.exit(1);
    }
    const client = new MongoClient(MONGODB_URI);

    try {
        await client.connect();
        console.log('Підключено до MongoDB');
        const db = client.db('parts-catalog');

        // Синхронізація запчастин
        if (SHEETS_URL_PARTS) {
            const parts = await fetchParts();
            const partsCollection = db.collection('parts');
            await partsCollection.deleteMany({});
            await partsCollection.insertMany(parts);
            console.log(`Синхронізовано ${parts.length} запчастин.`);
        } else {
            console.log('Пропущено синхронізацію запчастин: SHEETS_URL_PARTS не вказано.');
        }

        // Синхронізація автомобілів
        if (SHEETS_URL_CARS) {
            const cars = await fetchCars();
            const carsCollection = db.collection('cars');
            await carsCollection.deleteMany({});
            await carsCollection.insertMany(cars);
            console.log(`Синхронізовано ${cars.length} автомобілів.`);
        } else {
            console.log('Пропущено синхронізацію автомобілів: SHEETS_URL_CARS не вказано.');
        }

    } catch (error) {
        console.error('Помилка під час синхронізації:', error);
        process.exit(1);
    } finally {
        await client.close();
        console.log('Відключено від MongoDB');
    }
}

main(); 