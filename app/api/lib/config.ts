// MongoDB
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/catalog';
 
// Google Sheets
export const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ';

// Load and parse service account credentials
import { readFileSync } from 'fs';
import path from 'path';

export const getServiceAccountCredentials = () => {
  try {
    // Спочатку спробуємо отримати дані з змінної середовища
    if (process.env.GOOGLE_SERVICE_ACCOUNT) {
      return JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT);
    }

    // Якщо змінної середовища немає, спробуємо прочитати з файлу
    const filePath = process.env.NODE_ENV === 'production' 
      ? process.env.SERVICE_ACCOUNT_PATH || './config/service-account.json'
      : './service-account.json';

    const credentials = JSON.parse(
      readFileSync(path.resolve(process.cwd(), filePath), 'utf-8')
    );
    return credentials;
  } catch (error) {
    console.error('Error loading service account credentials:', error);
    throw new Error('Failed to load service account credentials');
  }
}; 