// MongoDB
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/catalog';
 
// Google Sheets
export const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ';
export const SERVICE_ACCOUNT_PATH = process.env.NODE_ENV === 'production' 
  ? process.env.SERVICE_ACCOUNT_PATH || './config/service-account.json'
  : './service-account.json';

// Load and parse service account credentials
import { readFileSync } from 'fs';
import path from 'path';

export const getServiceAccountCredentials = () => {
  try {
    const credentials = JSON.parse(
      readFileSync(path.resolve(process.cwd(), SERVICE_ACCOUNT_PATH), 'utf-8')
    );
    return credentials;
  } catch (error) {
    console.error('Error loading service account credentials:', error);
    throw new Error('Failed to load service account credentials');
  }
}; 