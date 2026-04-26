import { MongoClient } from 'mongodb';
import fetch from 'node-fetch';
import { parse } from 'csv-parse';
import * as fs from 'fs';

const MONGODB_URI = process.env.MONGODB_URI || '';

if (!MONGODB_URI) {
  console.error('MONGODB_URI не вказано в змінних середовища');
  process.exit(1);
}

const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSCkqgz71AYDgRVfnfWTQyFEBwrpb3e6WUlpfW4mKIuQXPXuhJzDKPTjih6v9HLBXPUDP37CI9dhadd/pub?gid=336370675&single=true&output=csv';

async function importData() {
  const client = new MongoClient(MONGODB_URI);
  
  try {
    // Підключаємось до MongoDB
    await client.connect();
    console.log('Підключено до MongoDB');
    const db = client.db('parts-catalog');

    // Отримуємо CSV дані
    console.log('Завантажуємо CSV...');
    const response = await fetch(CSV_URL);
    const csvText = await response.text();

    // Парсимо CSV
    const records: any[] = [];
    const parser = parse(csvText, {
      columns: true,
      skip_empty_lines: true
    });

    for await (const record of parser) {
      const part = {
        itemNumber: record['Номер товара'] || '',
        images: record['Превью'] ? record['Превью'].split(',').map((url: string) => url.trim()) : [],
        name: record['Запчасть'] || '',
        brand: record['Марка'] || '',
        model: record['Модель'] || '',
        body: record['Кузов'] || '',
        equipment: record['Комплектация'] || '',
        engine: record['Двигатель'] || '',
        year: record['Год выпуска'] || '',
        position: {
          frontRear: record['Передний / Задний'] || '',
          leftRight: record['Левый / Правый'] || ''
        },
        donorNumber: record['Номер донора'] || '',
        price: Number(record['Цена']) || 0,
        supply: record['Поставка'] || '',
        color: record['Цвет'] || '',
        manufacturer: record['Производитель'] || '',
        manufacturerNumber: record['Номер производителя'] || '',
        crossNumbers: record['Кросс-номера'] ? record['Кросс-номера'].split(',').map((num: string) => num.trim()) : [],
        comment: record['Комментарий'] || '',
        note: record['Заметка'] || '',
        condition: record['Состояние'] || '',
        marking: record['Маркировка'] || '',
        availability: {
          free: Number(record['Украина (свободно)']) || 0,
          reserved: Number(record['Украина (резерв)']) || 0,
          expected: Number(record['Украина (ожидается)']) || 0
        },
        createdAt: record['Создан'] ? new Date(record['Создан']) : new Date()
      };

      if (part.itemNumber) {
        records.push(part);
      }
    }

    // Очищаємо колекції
    console.log('Очищення колекцій...');
    await db.collection('parts').deleteMany({});
    await db.collection('brands').deleteMany({});

    // Імпортуємо деталі
    if (records.length > 0) {
      console.log(`Імпортуємо ${records.length} деталей...`);
      await db.collection('parts').insertMany(records);
    }

    // Створюємо бренди
    const brandsMap = new Map();
    records.forEach(part => {
      if (part.brand && part.model) {
        if (!brandsMap.has(part.brand)) {
          brandsMap.set(part.brand, new Set());
        }
        brandsMap.get(part.brand).add(part.model);
      }
    });

    const brands = Array.from(brandsMap).map(([name, models]) => ({
      name,
      models: Array.from(models)
    }));

    if (brands.length > 0) {
      console.log(`Імпортуємо ${brands.length} брендів...`);
      await db.collection('brands').insertMany(brands);
    }

    console.log('Імпорт завершено успішно!');

  } catch (error) {
    console.error('Помилка при імпорті:', error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

// Запускаємо імпорт
importData().catch(console.error); 
