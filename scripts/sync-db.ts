import cron from 'node-cron';
import fetch from 'node-fetch';

const SYNC_URL = process.env.NEXT_PUBLIC_API_URL + '/api/sync';

// Запускаємо синхронізацію кожну хвилину
cron.schedule('* * * * *', async () => {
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

console.log('Database sync service started. Will run every minute.'); 