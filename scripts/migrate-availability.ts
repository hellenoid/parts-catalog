import { MongoClient } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || '';

if (!MONGODB_URI) {
  console.error('MONGODB_URI не вказано в змінних середовища');
  process.exit(1);
}

async function migrateAvailability() {
  const client = new MongoClient(MONGODB_URI);
  
  try {
    await client.connect();
    console.log('Підключено до MongoDB');
    
    const db = client.db();
    const partsCollection = db.collection('parts');
    
    console.log('Початок міграції даних availability...');
    
    // Знаходимо всі документи з окремими полями availability
    const partsToMigrate = await partsCollection.find({
      $or: [
        { availabilityFree: { $exists: true } },
        { availabilityReserved: { $exists: true } },
        { availabilityExpected: { $exists: true } }
      ]
    }).toArray();
    
    console.log(`Знайдено ${partsToMigrate.length} документів для міграції`);
    
    let updatedCount = 0;
    
    for (const part of partsToMigrate) {
      // Створюємо об'єкт availability
      const availability = {
        free: part.availabilityFree || 0,
        reserved: part.availabilityReserved || 0,
        expected: part.availabilityExpected || 0
      };
      
      // Оновлюємо документ
      await partsCollection.updateOne(
        { _id: part._id },
        {
          $set: { availability },
          $unset: { 
            availabilityFree: "",
            availabilityReserved: "",
            availabilityExpected: ""
          }
        }
      );
      
      updatedCount++;
      
      if (updatedCount % 1000 === 0) {
        console.log(`Оновлено ${updatedCount} документів...`);
      }
    }
    
    console.log(`Міграція завершена! Оновлено ${updatedCount} документів`);
    
    // Перевіряємо результат
    const withNewAvailability = await partsCollection.countDocuments({ 
      availability: { $exists: true } 
    });
    console.log(`Документів з новим полем availability: ${withNewAvailability}`);
    
    const withOldFields = await partsCollection.countDocuments({
      $or: [
        { availabilityFree: { $exists: true } },
        { availabilityReserved: { $exists: true } },
        { availabilityExpected: { $exists: true } }
      ]
    });
    console.log(`Документів зі старими полями: ${withOldFields}`);
    
  } catch (error) {
    console.error('Помилка міграції:', error);
  } finally {
    await client.close();
  }
}

migrateAvailability(); 