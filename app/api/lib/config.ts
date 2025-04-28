// MongoDB
export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/catalog';
 
// Google Sheets
export const SPREADSHEET_ID = process.env.SPREADSHEET_ID || '1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ';
export const SERVICE_ACCOUNT_PATH = process.env.NODE_ENV === 'production' 
  ? './config/service-account.json'
  : './config/service-account.json'; 