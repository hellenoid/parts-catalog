import { MongoClient } from 'mongodb';
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || '';
const BACKUP_DIR = path.join(process.cwd(), 'backups');

async function resetDatabase() {
  if (!MONGODB_URI) {
    console.error('MONGODB_URI не налаштовано в .env файлі');
    process.exit(1);
  }

  const client = new MongoClient(MONGODB_URI);
  
  try {
    await client.connect();
    console.log('Підключено до MongoDB');

    const db = client.db('parts-catalog');
    
    // Створюємо резервну копію
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(BACKUP_DIR, `backup-before-reset-${timestamp}.json`);

    if (!fs.existsSync(BACKUP_DIR)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }

    const collections = ['parts', 'brands'];
    const backup: { [key: string]: any[] } = {};

    for (const collectionName of collections) {
      console.log(`Створення резервної копії колекції ${collectionName}...`);
      const data = await db.collection(collectionName).find({}).toArray();
      backup[collectionName] = data;
    }

    fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2));
    console.log(`Резервну копію збережено в ${backupPath}`);

    // Очищаємо колекції
    for (const collectionName of collections) {
      console.log(`Очищення колекції ${collectionName}...`);
      await db.collection(collectionName).deleteMany({});
    }

    console.log('Базу даних успішно очищено');
    console.log('Тепер можна запустити синхронізацію для імпорту нових даних');

  } catch (error) {
    console.error('Помилка при скиданні бази даних:', error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

// Запускаємо скидання
resetDatabase().catch(console.error); 