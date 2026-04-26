// MongoDB
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/catalog';
 
// Google Sheets
export const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ';

// Load and parse service account credentials
import { readFileSync } from 'fs';
import path from 'path';

export const getServiceAccountCredentials = () => {
  try {
    // 1) Базові окремі змінні середовища
    if (process.env.GCP_SA_CLIENT_EMAIL && process.env.GCP_SA_PRIVATE_KEY) {
      const rawKey = process.env.GCP_SA_PRIVATE_KEY;
      
      // Якщо це JSON, парсимо його
      if (rawKey?.includes('"private_key"')) {
        try {
          const parsed = JSON.parse(rawKey);
          return {
            client_email: process.env.GCP_SA_CLIENT_EMAIL,
            private_key: parsed.private_key?.replace(/\\n/g, '\n') || rawKey,
          };
        } catch (e) {
        }
      }
      
      const normalizedKey = (rawKey || '')
        .replace(/\\n/g, '\n')
        .replace(/\r\n/g, '\n')
        .trim();
      return {
        client_email: process.env.GCP_SA_CLIENT_EMAIL,
        private_key: normalizedKey,
      };
    }

    // 2) Base64 з повним JSON (зручно для Vercel)
    if (process.env.GOOGLE_SERVICE_ACCOUNT_BASE64 || process.env.GCP_SA_BASE64) {
      const b64 = process.env.GOOGLE_SERVICE_ACCOUNT_BASE64 || process.env.GCP_SA_BASE64 || '';
      try {
        const json = Buffer.from(b64, 'base64').toString('utf-8');
        const parsed = JSON.parse(json);
        if (parsed.private_key) {
          parsed.private_key = String(parsed.private_key)
            .replace(/\\n/g, '\n')
            .replace(/\r\n/g, '\n');
        }
        return parsed;
      } catch (e) {
      }
    }

    // Старий спосіб: перевіряємо змінну середовища GOOGLE_SERVICE_ACCOUNT
    if (process.env.GOOGLE_SERVICE_ACCOUNT) {
      try {
        const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT);
        // Виправлення для екранованих символів нового рядка у приватному ключі
        if (credentials.private_key) {
          credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
        }
        return credentials;
      } catch (e) {
      }
    }

    // Якщо змінні середовища відсутні, спробуємо прочитати з файлу
    const filePath = process.env.NODE_ENV === 'production' 
      ? './config/service-account.json'
      : './service-account.json';

  try {
    const credentials = JSON.parse(
        readFileSync(path.resolve(process.cwd(), filePath), 'utf-8')
    );
    return credentials;
    } catch (fileError) {
    }

    // Якщо обидва методи не працювали, викидаємо помилку
    throw new Error('No valid service account credentials found');
  } catch (error) {
    throw new Error('Failed to load service account credentials');
  }
}; 
