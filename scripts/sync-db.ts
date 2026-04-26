import cron from 'node-cron';
import fetch from 'node-fetch';

// Використовуємо повний URL для синхронізації
const SYNC_URL = 'http://localhost:3000/api/sync';

// Запускаємо синхронізацію кожні 30 хвилин
cron.schedule('*/30 * * * *', async () => {
  try {
    console.log('Starting database sync...');
    const response = await fetch(SYNC_URL);
    const data = await response.json();
    
    if (response.ok) {
      console.log(`Database sync successful. Updated ${data.updatedParts} parts.`);
    } else {
      console.error('Database sync failed:', data.error);
    }
  } catch (error) {
    console.error('Error during database sync:', error);
  }
});

console.log('Database sync service started. Will run every 30 minutes.'); 