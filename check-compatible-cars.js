const mongoose = require('mongoose');
require('dotenv').config();

// Прямий коннект до MongoDB
const MONGODB_URI = process.env.MONGODB_URI || process.env.DATABASE_URL;

async function checkCompatibleCars() {
  try {
    await mongoose.connect(MONGODB_URI);
    
    // Визначаємо схему динамічно
    const PartReferenceSchema = new mongoose.Schema({}, { strict: false, collection: 'partreferences' });
    const PartReference = mongoose.model('PartReference', PartReferenceSchema);
    
    const parts = await PartReference.find({ compatibleCars: { $exists: true, $ne: '' } }).limit(3);
    console.log('Parts with compatibleCars:');
    parts.forEach(part => {
      console.log('Part:', part.partNumber);
      console.log('CompatibleCars:', part.compatibleCars);
      console.log('---');
    });
    
    // Перевіримо конкретну запчастину
    const anyPart = await PartReference.findOne().sort({ createdAt: -1 });
    if (anyPart) {
      console.log('Latest part:');
      console.log('Part:', anyPart.partNumber);
      console.log('Has compatibleCars field:', 'compatibleCars' in anyPart);
      console.log('CompatibleCars value:', anyPart.compatibleCars);
    }
    
    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

checkCompatibleCars();
