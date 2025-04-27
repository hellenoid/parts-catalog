import { google } from 'googleapis';
import * as path from 'path';

const SPREADSHEET_ID = '1Fmhj8EFEqQXxGmh6Qad4YAJLCua0eZwpRCLQ87yUYYQ';
const RANGE = 'Catalog!A2:AE';

interface MissingDataItem {
  rowNumber: number;
  itemNumber: string;
  missingFields: string[];
  availableData: {
    name: string;
    brand: string;
    model: string;
  };
}

async function checkMissingData() {
  try {
    // Отримуємо авторизацію
    const auth = new google.auth.GoogleAuth({
      keyFile: path.join(process.cwd(), 'config', 'service-account.json'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });

    const sheets = google.sheets({ version: 'v4', auth });
    
    // Отримуємо дані
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: RANGE,
    });

    const rows = response.data.values || [];
    console.log(`Total rows in sheet: ${rows.length}`);

    // Перевіряємо рядки з відсутніми обов'язковими полями
    const missingData: MissingDataItem[] = rows.map((row, index) => {
      const rowNumber = index + 2; // +2 бо починаємо з A2
      const issues: string[] = [];

      if (!row[2]) issues.push('name');
      if (!row[3]) issues.push('brand.name');
      if (!row[4]) issues.push('model');

      if (issues.length > 0) {
        return {
          rowNumber,
          itemNumber: row[0] || 'N/A',
          missingFields: issues,
          availableData: {
            name: row[2] || 'N/A',
            brand: row[3] || 'N/A',
            model: row[4] || 'N/A'
          }
        };
      }
      return null;
    }).filter((item): item is MissingDataItem => item !== null);

    console.log('\nRows with missing required fields:');
    missingData.forEach(item => {
      console.log(`\nRow ${item.rowNumber} (Item ${item.itemNumber}):`);
      console.log('Missing fields:', item.missingFields.join(', '));
      console.log('Available data:', item.availableData);
    });

    console.log(`\nTotal rows with issues: ${missingData.length}`);
  } catch (error) {
    console.error('Error:', error);
  }
}

checkMissingData(); 