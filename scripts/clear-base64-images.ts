import { MongoClient } from 'mongodb';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const DATABASE_URL = process.env.DATABASE_URL || process.env.MONGODB_URI;

if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL або MONGODB_URI не знайдено в .env.local');
  process.exit(1);
}

// TypeScript тепер знає, що DATABASE_URL точно string після перевірки
const dbUrl: string = DATABASE_URL;

async function clearBase64Images(dryRun: boolean = false) {
  const client = new MongoClient(dbUrl);

  try {
    await client.connect();
    console.log('✅ Підключено до MongoDB\n');

    const db = client.db();
    
    // Спробуємо знайти колекцію (може бути 'parts', 'Part', або інша назва)
    const collections = await db.listCollections().toArray();
    const partsCollectionName = collections.find(c => 
      c.name.toLowerCase() === 'parts' || c.name.toLowerCase() === 'part'
    )?.name || 'parts';
    
    const partsCollection = db.collection(partsCollectionName);
    console.log(`📁 Використовується колекція: ${partsCollectionName}\n`);

    if (dryRun) {
      console.log('🔍 РЕЖИМ ПЕРЕГЛЯДУ (dry-run) - нічого не буде видалено\n');
    } else {
      console.log('⚠️  РЕЖИМ ВИДАЛЕННЯ - base64 зображення будуть видалені!\n');
    }

    // Знаходимо всі документи з base64 зображеннями
    // Base64 data URL завжди починається з "data:image/"
    const partsWithImages = await partsCollection.find({
      images: { $exists: true, $ne: [] }
    }).toArray();

    console.log(`📊 Знайдено ${partsWithImages.length} запчастин з зображеннями\n`);

    let totalCleared = 0;
    let totalImagesCleared = 0;
    let totalBase64Size = 0;

    for (const part of partsWithImages) {
      if (!part.images || !Array.isArray(part.images)) continue;

      // Фільтруємо тільки base64 зображення (починаються з "data:image/")
      const base64Images = part.images.filter((img: string) => 
        typeof img === 'string' && img.startsWith('data:image/')
      );

      if (base64Images.length === 0) continue;

      // Підраховуємо розмір base64
      const base64Size = base64Images.reduce((sum, img) => sum + img.length, 0);
      totalBase64Size += base64Size;

      // Видаляємо base64 зображення, залишаємо тільки URL (якщо є)
      const nonBase64Images = part.images.filter((img: string) => 
        typeof img === 'string' && !img.startsWith('data:image/')
      );

      if (!dryRun) {
        // Оновлюємо документ
        await partsCollection.updateOne(
          { _id: part._id },
          { $set: { images: nonBase64Images } }
        );
      }

      totalCleared++;
      totalImagesCleared += base64Images.length;

      const sizeMB = (base64Size / 1024 / 1024).toFixed(2);
      console.log(`${dryRun ? '🔍' : '✅'} ${dryRun ? 'Знайдено' : 'Очищено'} ${base64Images.length} base64 зображень (${sizeMB} MB) з запчастини ${part.itemNumber || part._id}`);
    }

    const totalSizeMB = (totalBase64Size / 1024 / 1024).toFixed(2);
    console.log(`\n📊 Підсумок:`);
    console.log(`   - Оброблено запчастин: ${totalCleared}`);
    console.log(`   - ${dryRun ? 'Знайдено' : 'Видалено'} base64 зображень: ${totalImagesCleared}`);
    console.log(`   - Загальний розмір base64: ${totalSizeMB} MB`);
    
    if (dryRun) {
      console.log(`\n💡 Для видалення запустіть: npm run clear-base64-images -- --delete`);
    } else {
      console.log(`\n✅ Готово! Base64 зображення видалено.`);
    }

  } catch (error) {
    console.error('❌ Помилка:', error);
    process.exit(1);
  } finally {
    await client.close();
    console.log('\n🔌 Відключено від MongoDB');
  }
}

// Перевіряємо аргументи командного рядка
const args = process.argv.slice(2);
const dryRun = !args.includes('--delete');

// Запускаємо скрипт
clearBase64Images(dryRun);

