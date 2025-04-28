const { MongoClient } = require('mongodb');
const fs = require('fs');
const path = require('path');

// MongoDB connection string
const uri = 'mongodb+srv://hellenoid:24oyOScK6ZkDOOtV.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0';

async function importData() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    console.log('Connected to MongoDB');

    const db = client.db('parts-catalog');
    
    // Read test data
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-data.json'), 'utf8'));
    
    // Clear existing collections
    await db.collection('brands').deleteMany({});
    await db.collection('parts').deleteMany({});
    
    // Import brands
    if (data.brands && data.brands.length > 0) {
      const result = await db.collection('brands').insertMany(data.brands);
      console.log(`${result.insertedCount} brands imported`);
    }
    
    // Import parts
    if (data.parts && data.parts.length > 0) {
      const result = await db.collection('parts').insertMany(data.parts);
      console.log(`${result.insertedCount} parts imported`);
    }

    console.log('Data import completed');
  } catch (error) {
    console.error('Error importing data:', error);
  } finally {
    await client.close();
  }
}

importData(); 