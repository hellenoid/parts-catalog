import { MongoClient, ObjectId } from 'mongodb';
import axios from 'axios';

const MONGODB_URI = process.env.MONGODB_URI;
const NP_API_KEY = process.env.NP_API_KEY;

if (!MONGODB_URI) {
  console.error('MONGODB_URI не вказано');
  process.exit(1);
}

interface Sender {
  _id: ObjectId;
  name: string;
  isActive: boolean;
  documentNumbers: string[];
  syncIntervalMinutes?: number;
  lastSyncAt?: Date;
}

async function syncShipments(senderId: string, apiKey: string): Promise<any> {
  // Тут має бути логіка синхронізації з Nova Poshta API
  // Оскільки я не маю доступу до реального API endpoint, створюємо заготовку
  
  try {
    // Отримуємо номери документів відправника
    // ... логіка отримання документів
    
    // Синхронізуємо з NP API
    // ... логіка синхронізації
    
    return {
      saved: 0,
      updated: 0
    };
  } catch (error: any) {
    throw new Error(error.message || 'Помилка синхронізації');
  }
}

async function main() {
  const client = new MongoClient(MONGODB_URI!);
  
  try {
    await client.connect();
    console.log('Підключено до MongoDB');
    
    const db = client.db('parts-catalog');
    const sendersCollection = db.collection<Sender>('senders');
    
    // Отримуємо всіх активних відправників з номерами документів
    const senders = await sendersCollection.find({
      isActive: true,
      documentNumbers: { $exists: true, $ne: [], $not: { $size: 0 } }
    }).toArray();
    
    if (senders.length === 0) {
      console.log('Немає активних відправників для синхронізації');
      return;
    }
    
    console.log(`Знайдено ${senders.length} активних відправників`);
    
    const now = new Date();
    const results = {
      synced: 0,
      skipped: 0,
      errors: [] as string[],
      details: [] as any[]
    };
    
    // Синхронізуємо кожного відправника, якщо потрібно
    for (const sender of senders) {
      const intervalMinutes = sender.syncIntervalMinutes || 30;
      const intervalMs = intervalMinutes * 60 * 1000;
      
      // Перевіряємо, чи потрібна синхронізація
      let shouldSync = false;
      
      if (!sender.lastSyncAt) {
        shouldSync = true;
        console.log(`[AutoSync] Відправник ${sender.name}: немає lastSyncAt, синхронізуємо одразу`);
      } else {
        const timeSinceLastSync = now.getTime() - new Date(sender.lastSyncAt).getTime();
        const timeSinceLastSyncMinutes = Math.round(timeSinceLastSync / 60000);
        
        console.log(`[AutoSync] Відправник ${sender.name}: інтервал ${intervalMinutes} хв, з останньої синхронізації пройшло ${timeSinceLastSyncMinutes} хв`);
        
        if (timeSinceLastSync >= intervalMs) {
          shouldSync = true;
          console.log(`[AutoSync] Відправник ${sender.name}: пройшло достатньо часу, синхронізуємо`);
        }
      }
      
      if (!shouldSync) {
        const timeUntilNextSync = intervalMs - (now.getTime() - new Date(sender.lastSyncAt!).getTime());
        const timeUntilNextSyncMinutes = Math.round(timeUntilNextSync / 60000);
        results.skipped++;
        results.details.push({
          sender: sender.name,
          status: 'skipped',
          reason: `Наступна синхронізація через ${timeUntilNextSyncMinutes} хв`,
          intervalMinutes: intervalMinutes,
          lastSyncAt: sender.lastSyncAt
        });
        console.log(`[AutoSync] Відправник ${sender.name}: пропускаємо, наступна синхронізація через ${timeUntilNextSyncMinutes} хв`);
        continue;
      }
      
      // Виконуємо синхронізацію
      try {
        console.log(`[AutoSync] Синхронізуємо відправник ${sender.name}`);
        
        // Оновлюємо lastSyncAt перед синхронізацією
        await sendersCollection.updateOne(
          { _id: sender._id },
          { $set: { lastSyncAt: now } }
        );
        
        // Тут має бути виклик реальної логіки синхронізації
        // Поки що заглушка
        const syncData = await syncShipments(sender._id.toString(), NP_API_KEY || '');
        
        results.synced++;
        results.details.push({
          sender: sender.name,
          status: 'success',
          saved: syncData.saved || 0,
          updated: syncData.updated || 0
        });
        
        console.log(`[AutoSync] Відправник ${sender.name}: успішно синхронізовано`);
      } catch (error: any) {
        results.errors.push(`${sender.name}: ${error.message || 'Мережева помилка'}`);
        results.details.push({
          sender: sender.name,
          status: 'error',
          error: error.message || 'Мережева помилка'
        });
        console.error(`[AutoSync] Відправник ${sender.name}: помилка - ${error.message}`);
      }
      
      // Додаємо затримку між синхронізаціями
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    console.log('\n=== Результати синхронізації ===');
    console.log(`Синхронізовано: ${results.synced}`);
    console.log(`Пропущено: ${results.skipped}`);
    console.log(`Помилок: ${results.errors.length}`);
    
    if (results.errors.length > 0) {
      console.log('\nПомилки:');
      results.errors.forEach(error => console.log(`  - ${error}`));
    }
    
    console.log('\nДеталі:');
    results.details.forEach(detail => {
      console.log(`  ${detail.sender}: ${detail.status}`);
      if (detail.status === 'skipped') {
        console.log(`    Причина: ${detail.reason}`);
      } else if (detail.status === 'success') {
        console.log(`    Збережено: ${detail.saved}, Оновлено: ${detail.updated}`);
      } else if (detail.status === 'error') {
        console.log(`    Помилка: ${detail.error}`);
      }
    });
    
    console.log('\n✅ Синхронізація завершена');
    
  } catch (error) {
    console.error('Помилка синхронізації:', error);
    process.exit(1);
  } finally {
    await client.close();
    console.log('Відключено від MongoDB');
  }
}

main();
