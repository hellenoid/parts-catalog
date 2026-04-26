const mongoose = require('mongoose');

async function checkSubgroupsCollection() {
  try {
    // Підключення до бази даних
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/catalog');
    console.log('Connected to MongoDB');

    // Перевіримо колекцію subgroups
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    
    console.log('Available collections:');
    collections.forEach(col => console.log(`- ${col.name}`));
    
    // Перевіримо, чи є дані в subgroups
    const subgroupsCollection = db.collection('subgroups');
    const count = await subgroupsCollection.countDocuments();
    console.log(`\nSubgroups collection count: ${count}`);
    
    if (count > 0) {
      const samples = await subgroupsCollection.find().limit(3).toArray();
      console.log('Sample subgroups:');
      samples.forEach((doc, index) => {
        console.log(`${index + 1}.`, JSON.stringify(doc, null, 2));
      });
    }
    
    // Перевіримо структуру даних
    if (count > 0) {
      const sample = await subgroupsCollection.findOne();
      console.log('\nSubgroup document structure:');
      console.log('Fields:', Object.keys(sample));
    }

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

checkSubgroupsCollection();
