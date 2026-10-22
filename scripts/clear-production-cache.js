/**
 * Скрипт для очищення кешу XML експорту на production
 * Використання: node scripts/clear-production-cache.js <configId>
 */

const https = require('https');

async function makeRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(data);
        }
      });
    });
    req.on('error', reject);
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

async function main() {
  const args = process.argv.slice(2);
  const configId = args[0];

  if (!configId) {
    console.log('Використання: node scripts/clear-production-cache.js <configId>');
    console.log('Приклад: node scripts/clear-production-cache.js 6ad8585e0e6c9ad33aa6887e');
    process.exit(1);
  }

  console.log(`Очищення кешу для конфігурації ${configId} на production...`);

  try {
    const result = await makeRequest('https://at-ua.vercel.app/api/xml-export-config/invalidate-cache', {
      method: 'POST'
    });

    console.log('Результат:', JSON.stringify(result, null, 2));

    if (result.success) {
      console.log('✓ Кеш успішно очищено');
    } else {
      console.log('✗ Помилка очищення кешу');
    }
  } catch (error) {
    console.error('Помилка:', error.message);
    process.exit(1);
  }

  process.exit(0);
}

main();
