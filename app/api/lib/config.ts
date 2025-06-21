// MongoDB
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/catalog';
 
// Google Sheets
export const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ';

// Load and parse service account credentials
import { readFileSync } from 'fs';
import path from 'path';

export const getServiceAccountCredentials = () => {
  try {
    // Спочатку перевіряємо змінну середовища
    if (process.env.GOOGLE_SERVICE_ACCOUNT) {
      try {
        const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT);
        // Виправлення для екранованих символів нового рядка у приватному ключі
        if (credentials.private_key) {
          credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
        }
        return credentials;
      } catch (e) {
        console.error('Error parsing GOOGLE_SERVICE_ACCOUNT:', e);
      }
    }

    // Якщо змінна середовища відсутня або невалідна, спробуємо прочитати з файлу
    const filePath = process.env.NODE_ENV === 'production' 
      ? './config/service-account.json'
      : './service-account.json';

  try {
    const credentials = JSON.parse(
        readFileSync(path.resolve(process.cwd(), filePath), 'utf-8')
    );
    return credentials;
    } catch (fileError) {
      console.error('Error reading service account file:', fileError);
    }

    // Якщо обидва методи не працювали, викидаємо помилку
    throw new Error('No valid service account credentials found');
  } catch (error) {
    console.error('Error loading service account credentials:', error);
    throw new Error('Failed to load service account credentials');
  }
}; 