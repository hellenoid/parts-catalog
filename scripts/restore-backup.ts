import { MongoClient } from 'mongodb';
import fs from 'fs';
import path from 'path';

const MONGODB_URI = process.env.MONGODB_URI || '';
const BACKUP_DIR = path.join(process.cwd(), 'backups');

async function restoreBackup(backupFile: string) {
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI not set');
  }

  console.log('Reading backup file:', backupFile);
  const backupData = JSON.parse(fs.readFileSync(backupFile, 'utf-8'));

  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    console.log('Connected to MongoDB');

    const db = client.db('parts-catalog');

    // Відновлюємо колекцію parts
    if (backupData.parts && backupData.parts.length > 0) {
      await db.collection('parts').deleteMany({});
      await db.collection('parts').insertMany(backupData.parts);
      console.log(`Restored ${backupData.parts.length} parts`);
    }

    // Відновлюємо колекцію brands
    if (backupData.brands && backupData.brands.length > 0) {
      await db.collection('brands').deleteMany({});
      await db.collection('brands').insertMany(backupData.brands);
      console.log(`Restored ${backupData.brands.length} brands`);
    }

    console.log('Backup restored successfully');
  } catch (error) {
    console.error('Error restoring backup:', error);
    throw error;
  } finally {
    await client.close();
  }
}

// Отримуємо шлях до файлу бекапу з аргументів командного рядка
const backupFile = process.argv[2];
if (!backupFile) {
  console.error('Please provide backup file path');
  process.exit(1);
}

// Запускаємо відновлення
restoreBackup(backupFile)
  .then(() => {
    console.log('Restore completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Restore failed:', error);
    process.exit(1);
  }); 