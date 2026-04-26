// Скрипт для перевірки та оновлення існуючих записів PartReference
const mongoose = require('mongoose');

async function updatePartReferences() {
  try {
    // Підключення до MongoDB (потрібно встановити MONGODB_URI)
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/parts-catalog';
    
    if (!MONGODB_URI || MONGODB_URI === 'mongodb://localhost:27017/parts-catalog') {
      console.log('Будь ласка, встановіть MONGODB_URI в .env файлі');
      process.exit(1);
    }
    
    await mongoose.connect(MONGODB_URI);
    console.log('Підключено до MongoDB');
    
    // Отримуємо колекцію напряму
    const db = mongoose.connection.db;
    const collection = db.collection('partreferences');
    
    // Перевіряємо скільки записів мають поле compatibleCars
    const totalParts = await collection.countDocuments();
    const partsWithCompatibleCars = await collection.countDocuments({ 
      compatibleCars: { $exists: true } 
    });
    const partsWithCompatibleCarsData = await collection.countDocuments({ 
      compatibleCars: { $exists: true, $ne: '', $ne: null } 
    });
    
    console.log(`Всього записів: ${totalParts}`);
    console.log(`Записів з полем compatibleCars: ${partsWithCompatibleCars}`);
    console.log(`Записів з даними в compatibleCars: ${partsWithCompatibleCarsData}`);
    
    // Показуємо приклади записів
    const sampleParts = await collection.find({}).limit(3).toArray();
    console.log('\nПриклади записів:');
    sampleParts.forEach((part, index) => {
      console.log(`${index + 1}. Part: ${part.partNumber}`);
      console.log(`   Has compatibleCars field: ${'compatibleCars' in part}`);
      console.log(`   CompatibleCars value: "${part.compatibleCars || ''}"`);
      console.log('---');
    });
    
    await mongoose.disconnect();
    console.log('Відключено від MongoDB');
    
  } catch (error) {
    console.error('Помилка:', error);
    process.exit(1);
  }
}

updatePartReferences();
