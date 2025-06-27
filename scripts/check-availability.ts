import { MongoClient } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || '';

if (!MONGODB_URI) {
  console.error('MONGODB_URI не вказано в змінних середовища');
  process.exit(1);
}

async function checkAvailability() {
  const client = new MongoClient(MONGODB_URI);
  
  try {
    await client.connect();
    console.log('Підключено до MongoDB');
    
    const db = client.db();
    const partsCollection = db.collection('parts');
    
    // Отримуємо кілька записів для перевірки
    const sampleParts = await partsCollection.find({}).limit(5).toArray();
    
    console.log('\n=== ПЕРЕВІРКА СТРУКТУРИ ДАНИХ ===');
    console.log(`Знайдено ${sampleParts.length} записів для перевірки\n`);
    
    sampleParts.forEach((part, index) => {
      console.log(`\n--- Запис ${index + 1} ---`);
      console.log(`itemNumber: ${part.itemNumber}`);
      console.log(`name: ${part.name}`);
      
      // Перевіряємо різні можливі структури availability
      console.log('\nПеревірка поля availability:');
      
      if (part.availability) {
        console.log('  ✅ Поле availability існує');
        console.log(`  Структура: ${JSON.stringify(part.availability)}`);
        
        if (typeof part.availability === 'object') {
          if (part.availability.free !== undefined) {
            console.log(`  ✅ availability.free: ${part.availability.free}`);
          } else {
            console.log('  ❌ availability.free відсутнє');
          }
          
          if (part.availability.reserved !== undefined) {
            console.log(`  ✅ availability.reserved: ${part.availability.reserved}`);
          } else {
            console.log('  ❌ availability.reserved відсутнє');
          }
          
          if (part.availability.expected !== undefined) {
            console.log(`  ✅ availability.expected: ${part.availability.expected}`);
          } else {
            console.log('  ❌ availability.expected відсутнє');
          }
        }
      } else {
        console.log('  ❌ Поле availability відсутнє');
      }
      
      // Перевіряємо окремі поля
      if (part.availabilityFree !== undefined) {
        console.log(`  ✅ availabilityFree: ${part.availabilityFree}`);
      }
      
      if (part.availabilityReserved !== undefined) {
        console.log(`  ✅ availabilityReserved: ${part.availabilityReserved}`);
      }
      
      if (part.availabilityExpected !== undefined) {
        console.log(`  ✅ availabilityExpected: ${part.availabilityExpected}`);
      }
      
      console.log('\nВсі поля запису:');
      console.log(Object.keys(part));
    });
    
    // Перевіряємо загальну статистику
    console.log('\n=== СТАТИСТИКА ===');
    
    const totalParts = await partsCollection.countDocuments({});
    console.log(`Загальна кількість запчастин: ${totalParts}`);
    
    const withAvailability = await partsCollection.countDocuments({ availability: { $exists: true } });
    console.log(`Запчастин з полем availability: ${withAvailability}`);
    
    const withAvailabilityFree = await partsCollection.countDocuments({ availabilityFree: { $exists: true } });
    console.log(`Запчастин з полем availabilityFree: ${withAvailabilityFree}`);
    
    const withFreeValue = await partsCollection.countDocuments({ 
      $or: [
        { 'availability.free': { $gt: 0 } },
        { availabilityFree: { $gt: 0 } }
      ]
    });
    console.log(`Запчастин з кількістю > 0: ${withFreeValue}`);
    
  } catch (error) {
    console.error('Помилка:', error);
  } finally {
    await client.close();
  }
}

checkAvailability(); 