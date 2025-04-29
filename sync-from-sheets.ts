import { MongoClient } from 'mongodb';
import axios from 'axios';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';

// Отримуємо URL та URI з змінних середовища
const SHEETS_URL = process.env.SHEETS_URL || 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSCkqgz71AYDgRVfnfWTQyFEBwrpb3e6WUlpfW4mKIuQXPXuhJzDKPTjih6v9HLBXPUDP37CI9dhadd/pub?gid=336370675&single=true&output=csv';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0';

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

async function fetchDataFromSheets(): Promise<Part[]> {
    try {
        const response = await axios.get(SHEETS_URL);
        const records = parse(response.data, {
            columns: true,
            skip_empty_lines: true,
            trim: true
        });

        return records.map((record: any) => ({
            itemNumber: record['Номер товара'],
            images: record['Превью'] ? record['Превью'].split(',').map((url: string) => url.trim()) : [],
            name: record['Запчасть'],
            brand: record['Марка'],
            model: record['Модель'],
            body: record['Кузов'],
            equipment: record['Комплектация'],
            engine: record['Двигатель'],
            year: record['Год выпуска'],
            position: record['Передний / Задний'],
            side: record['Левый / Правый'],
            donorNumber: record['Номер донора'],
            price: parseFloat(record['Цена']),
            supply: record['Поставка'],
            color: record['Цвет'],
            manufacturer: record['Производитель'],
            manufacturerNumber: record['Номер производителя'],
            crossNumbers: record['Кросс-номера'] ? record['Кросс-номера'].split(',').map((s: string) => s.trim()) : [],
            comment: record['Комментарий'],
            note: record['Заметка'],
            condition: record['Состояние'],
            marking: record['Маркировка'],
            section: record['Секция'],
            textBlock: record['Текстовый блок'],
            createdAt: record['Создан'],
            availabilityFree: parseInt(record['Украина (свободно)']) || 0,
            availabilityReserved: parseInt(record['Украина (резерв)']) || 0,
            availabilityExpected: parseInt(record['Украина (ожидается)']) || 0
        }));
    } catch (error) {
        console.error('Error fetching data from Google Sheets:', error);
        throw error;
    }
}

async function syncToMongoDB(parts: Part[]) {
    const client = new MongoClient(MONGODB_URI);

    try {
        await client.connect();
        console.log('Connected to MongoDB');

        const db = client.db('parts-catalog');
        const collection = db.collection('parts');

        // Clear existing data
        await collection.deleteMany({});
        console.log('Cleared existing data');

        // Insert new data
        const result = await collection.insertMany(parts);
        console.log(`Inserted ${result.insertedCount} documents`);

    } catch (error) {
        console.error('Error syncing to MongoDB:', error);
        throw error;
    } finally {
        await client.close();
        console.log('Disconnected from MongoDB');
    }
}

async function main() {
    try {
        console.log('Starting sync process...');
        console.log(`Using Sheets URL: ${SHEETS_URL}`);
        console.log(`Using MongoDB URI: ${MONGODB_URI}`);
        
        const parts = await fetchDataFromSheets();
        console.log(`Fetched ${parts.length} parts from Google Sheets`);
        
        await syncToMongoDB(parts);
        console.log('Sync completed successfully');
    } catch (error) {
        console.error('Sync failed:', error);
        process.exit(1);
    }
}

main(); 
