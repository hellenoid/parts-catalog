const { MongoClient } = require('mongodb');
const csv = require('csv-parser');
const fetch = require('node-fetch');
const { Readable } = require('stream');

// Google Sheets CSV URL
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSCkqgz71AYDgRVfnfWTQyFEBwrpb3e6WUlpfW4mKIuQXPXuhJzDKPTjih6v9HLBXPUDP37CI9dhadd/pub?gid=336370675&single=true&output=csv';

// MongoDB connection
const MONGODB_URI = 'mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0';

async function fetchCSV() {
  const response = await fetch(SHEET_URL);
  const text = await response.text();
  return text;
}

async function processCSVData(csvData) {
  return new Promise((resolve, reject) => {
    const results = [];
    const stream = Readable.from(csvData);
    
    stream
      .pipe(csv({
        mapValues: ({ header, value }) => value.trim()
      }))
      .on('data', (data) => results.push(data))
      .on('end', () => resolve(results))
      .on('error', (error) => reject(error));
  });
}

async function transformData(rawData) {
  // Збираємо унікальні бренди та їх моделі
  const brandsMap = new Map();
  
  rawData.forEach(row => {
    const brand = row['Марка'];
    const model = row['Модель'];
    if (brand && model) {
      if (!brandsMap.has(brand)) {
        brandsMap.set(brand, new Set());
      }
      brandsMap.get(brand).add(model);
    }
  });

  // Форматуємо бренди
  const brands = Array.from(brandsMap).map(([name, models]) => ({
    name,
    models: Array.from(models).filter(model => model)
  }));

  // Форматуємо запчастини
  const parts = rawData.map(row => ({
    itemNumber: row['Номер товара'],
    name: row['Запчасть'],
    brand: row['Марка'],
    model: row['Модель'],
    body: row['Кузов'],
    equipment: row['Комплектация'],
    engine: row['Двигатель'],
    year: row['Год выпуска'],
    position: {
      frontRear: row['Передний / Задний'],
      leftRight: row['Левый / Правый']
    },
    donorNumber: row['Номер донора'],
    price: parseFloat(row['Цена']) || 0,
    delivery: row['Поставка'],
    color: row['Цвет'],
    manufacturer: row['Производитель'],
    manufacturerNumber: row['Номер производителя'],
    crossNumbers: row['Кросс-номера'] ? row['Кросс-номера'].split(', ') : [],
    comment: row['Комментарий'],
    note: row['Заметка'],
    condition: row['Состояние'],
    marking: row['Маркировка'],
    images: row['Превью'] ? row['Превью'].split(', ').map(url => url.trim()) : [],
    availability: {
      free: parseInt(row['Украина (свободно)']) || 0,
      reserved: parseInt(row['Украина (резерв)']) || 0,
      expected: parseInt(row['Украина (ожидается)']) || 0
    },
    createdAt: row['Создан']
  })).filter(part => part.name && part.brand); // Фільтруємо тільки валідні записи

  return { brands, parts };
}

async function importToMongoDB(data) {
  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    console.log('Connected to MongoDB');

    const db = client.db('parts-catalog');
    
    // Очищаємо існуючі колекції
    await db.collection('brands').deleteMany({});
    await db.collection('parts').deleteMany({});
    
    // Імпортуємо нові дані
    if (data.brands.length > 0) {
      await db.collection('brands').insertMany(data.brands);
      console.log(`Imported ${data.brands.length} brands`);
    }
    
    if (data.parts.length > 0) {
      await db.collection('parts').insertMany(data.parts);
      console.log(`Imported ${data.parts.length} parts`);
    }

  } catch (error) {
    console.error('Error importing to MongoDB:', error);
    throw error;
  } finally {
    await client.close();
  }
}

async function main() {
  try {
    console.log('Fetching CSV data...');
    const csvData = await fetchCSV();
    
    console.log('Processing CSV data...');
    const rawData = await processCSVData(csvData);
    
    console.log('Transforming data...');
    const transformedData = await transformData(rawData);
    
    console.log('Importing to MongoDB...');
    await importToMongoDB(transformedData);
    
    console.log('Import completed successfully!');
  } catch (error) {
    console.error('Import failed:', error);
    process.exit(1);
  }
}

main(); 
