import { JSDOM } from 'jsdom';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

// Завантажуємо змінні оточення
dotenv.config();

// Модель CurrencyRate (визначена тут для незалежного виконання)
const CurrencyRateSchema = new mongoose.Schema({
  date: { type: Date, required: true },
  currency: { type: String, required: true },
  buyRate: { type: Number, required: true },
  sellRate: { type: Number, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const CurrencyRate = mongoose.models.CurrencyRate || mongoose.model('CurrencyRate', CurrencyRateSchema);

const DEFAULT_URL = 'https://rulya-bank.com.ua/';

// Конфігурація CSS селекторів для парсингу
const SELECTORS = {
  date: 'section > div > div > div:first-child > div > center',
  table: 'section > div > div > div:first-child > div > table tbody',
  usd: {
    buy: 'tr:nth-child(2) td:nth-child(3) h3',
    sell: 'tr:nth-child(2) td:nth-child(4) h3'
  },
  eur: {
    buy: 'tr:nth-child(3) td:nth-child(3) h3',
    sell: 'tr:nth-child(3) td:nth-child(4) h3'
  },
  eurUsd: {
    buy: 'tr:nth-child(8) td:nth-child(2) h3',
    sell: 'tr:nth-child(8) td:nth-child(3) h3'
  }
};

// Функція для парсингу дати з тексту
function parseDate(dateText: string): Date | null {
  const dateMatch = dateText.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (dateMatch) {
    const [, day, month, year] = dateMatch;
    const date = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day), 0, 0, 0, 0));
    return date;
  }
  return null;
}

// Функція для витягування числа з тексту
function extractNumber(text: string): number | null {
  const match = text.match(/^([\d.]+)/);
  return match ? parseFloat(match[1]) : null;
}

// Конвертація mongodb+srv:// в стандартний формат (те саме, що в mongodb.ts)
async function convertSrvToStandard(srvUri: string): Promise<string> {
  const match = srvUri.match(/mongodb\+srv:\/\/([^:]+):([^@]+)@([^/]+)\/([^?]+)(\?.*)?/);
  if (!match) {
    throw new Error('Invalid mongodb+srv:// URI format');
  }

  const [, username, password, hostname, database, queryString] = match;
  
  // Використовуємо fallback хости для GitHub Actions середовища
  const fallbackHosts = [
    'ac-vlewxpj-shard-00-00.mgcijwx.mongodb.net:27017',
    'ac-vlewxpj-shard-00-01.mgcijwx.mongodb.net:27017',
    'ac-vlewxpj-shard-00-02.mgcijwx.mongodb.net:27017'
  ];
  const hostsString = fallbackHosts.join(',');
  
  let queryParams = '';
  if (queryString) {
    const cleanQuery = queryString.startsWith('?') ? queryString.slice(1) : queryString;
    queryParams = `?${cleanQuery}`;
  } else {
    queryParams = '?retryWrites=true&w=majority';
  }
  
  if (!queryParams.includes('authSource')) {
    queryParams += '&authSource=admin';
  }
  queryParams += '&tls=true&tlsAllowInvalidCertificates=false&directConnection=false';
  
  const fallbackUri = `mongodb://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${hostsString}/${database}${queryParams}`;
  return fallbackUri;
}

async function importCurrencyRates(): Promise<void> {
  const url = DEFAULT_URL;
  console.log('Початок завантаження курсів валют з:', url);
  
  // Отримуємо MongoDB URI
  const originalUri = process.env.MONGODB_URI || process.env.DATABASE_URL;
  if (!originalUri) {
    throw new Error('MONGODB_URI або DATABASE_URL не визначено');
  }
  
  // Конвертуємо URI якщо потрібно
  let connectionUri = originalUri;
  if (originalUri.startsWith('mongodb+srv://')) {
    console.log('Конвертуємо mongodb+srv:// URI в стандартний формат...');
    connectionUri = await convertSrvToStandard(originalUri);
  }
  
  // Підключаємося до MongoDB
  console.log('Підключення до MongoDB...');
  await mongoose.connect(connectionUri, {
    bufferCommands: false,
    maxPoolSize: 16,
    serverSelectionTimeoutMS: 30000,
    connectTimeoutMS: 30000,
    socketTimeoutMS: 300000,
    family: 4,
    retryWrites: true,
    tls: connectionUri.startsWith('mongodb://') && !connectionUri.startsWith('mongodb+srv://'),
    tlsAllowInvalidCertificates: false,
  });
  console.log('✅ Підключено до MongoDB');
  
  // Отримуємо HTML з сайту
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'uk-UA,uk;q=0.9,en-US;q=0.8,en;q=0.7',
        'Connection': 'keep-alive',
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
  } catch (fetchError: any) {
    clearTimeout(timeoutId);
    if (fetchError.name === 'AbortError') {
      throw new Error('Час очікування вичерпано. Спробуйте пізніше.');
    }
    throw new Error(`Помилка підключення до сайту: ${fetchError.message || 'Невідома помилка'}`);
  }
  
  if (!res.ok) {
    throw new Error(`Помилка завантаження сайту: ${res.status} ${res.statusText}`);
  }
  
  const html = await res.text();
  
  if (!html || html.length === 0) {
    throw new Error('Отримано порожню відповідь від сервера');
  }
  
  console.log('Отримано HTML, розмір:', html.length, 'символів');
  
  // Парсимо HTML
  const { document } = new JSDOM(html).window;
  
  // Парсимо дату
  let rateDate: Date | null = null;
  try {
    const dateElement = document.querySelector(SELECTORS.date);
    if (dateElement) {
      const dateText = dateElement.textContent ?? '';
      rateDate = parseDate(dateText);
    }
  } catch (error) {
    console.warn('Помилка парсингу дати:', error);
  }
  
  if (!rateDate) {
    const now = new Date();
    rateDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
  }
  
  const rates: Array<{
    currency: 'USD' | 'EUR' | 'EUR/USD';
    buyRate: number;
    sellRate: number;
  }> = [];
  
  const table = document.querySelector(SELECTORS.table);
  
  const getValue = (selector: string): string | null => {
    try {
      const element = table?.querySelector(selector);
      if (element) {
        return element.textContent?.trim() ?? null;
      }
      return null;
    } catch (error) {
      console.warn(`Помилка парсингу селектора ${selector}:`, error);
      return null;
    }
  };
  
  // Парсимо USD
  const usdBuyText = getValue(SELECTORS.usd.buy);
  const usdSellText = getValue(SELECTORS.usd.sell);
  if (usdBuyText && usdSellText) {
    const usdBuy = extractNumber(usdBuyText);
    const usdSell = extractNumber(usdSellText);
    if (usdBuy !== null && usdSell !== null) {
      rates.push({
        currency: 'USD',
        buyRate: usdBuy,
        sellRate: usdSell
      });
    }
  }
  
  // Парсимо EUR
  const eurBuyText = getValue(SELECTORS.eur.buy);
  const eurSellText = getValue(SELECTORS.eur.sell);
  if (eurBuyText && eurSellText) {
    const eurBuy = extractNumber(eurBuyText);
    const eurSell = extractNumber(eurSellText);
    if (eurBuy !== null && eurSell !== null) {
      rates.push({
        currency: 'EUR',
        buyRate: eurBuy,
        sellRate: eurSell
      });
    }
  }
  
  // Парсимо EUR/USD
  const eurUsdBuyText = getValue(SELECTORS.eurUsd.buy);
  const eurUsdSellText = getValue(SELECTORS.eurUsd.sell);
  if (eurUsdBuyText && eurUsdSellText) {
    const eurUsdBuy = extractNumber(eurUsdBuyText);
    const eurUsdSell = extractNumber(eurUsdSellText);
    if (eurUsdBuy !== null && eurUsdSell !== null) {
      rates.push({
        currency: 'EUR/USD',
        buyRate: eurUsdBuy,
        sellRate: eurUsdSell
      });
    }
  }
  
  if (rates.length === 0) {
    throw new Error('Не вдалося знайти курси валют на сайті');
  }
  
  console.log(`Знайдено ${rates.length} курсів валют, зберігаємо в базу даних...`);
  
  // Зберігаємо курси в базу даних
  const savedRates = [];
  for (const rate of rates) {
    const startOfDay = new Date(rateDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(rateDate);
    endOfDay.setHours(23, 59, 59, 999);
    
    const existingRate = await CurrencyRate.findOne({
      date: {
        $gte: startOfDay,
        $lte: endOfDay
      },
      currency: rate.currency
    });
    
    if (existingRate) {
      existingRate.buyRate = rate.buyRate;
      existingRate.sellRate = rate.sellRate;
      existingRate.updatedAt = new Date();
      await existingRate.save();
      savedRates.push(existingRate);
    } else {
      const newRate = new CurrencyRate({
        date: rateDate,
        currency: rate.currency,
        buyRate: rate.buyRate,
        sellRate: rate.sellRate
      });
      await newRate.save();
      savedRates.push(newRate);
    }
  }
  
  console.log(`✅ Завантажено ${savedRates.length} курсів валют на дату ${rateDate.toLocaleDateString('uk-UA')}`);
  console.log('Деталі:', savedRates.map(r => `${r.currency}: купівля ${r.buyRate}, продаж ${r.sellRate}`).join(', '));
  
  await mongoose.disconnect();
}

// Запуск
importCurrencyRates()
  .then(() => {
    console.log('✅ Імпорт курсів валют успішно завершено');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Помилка імпорту курсів валют:', error.message);
    process.exit(1);
  });
