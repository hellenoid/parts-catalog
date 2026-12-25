import { NextRequest, NextResponse } from 'next/server';
import { JSDOM } from 'jsdom';
import connect from '../../lib/mongodb';
import CurrencyRate from '../../models/CurrencyRate';

// Налаштування для Vercel: збільшуємо час виконання до 60 секунд (для Pro плану)
export const maxDuration = 60;
export const runtime = 'nodejs';

const DEFAULT_URL = 'https://rulya-bank.com.ua/';

// Конфігурація CSS селекторів для парсингу (легше та швидше ніж xPath)
const SELECTORS = {
  // Дата знаходиться в center елементі (другий текстовий вузол)
  date: 'section > div > div > div:first-child > div > center',
  // Таблиця з курсами валют
  table: 'section > div > div > div:first-child > div > table tbody',
  // USD: другий рядок (tr:nth-child(2))
  usd: {
    buy: 'tr:nth-child(2) td:nth-child(3) h3',
    sell: 'tr:nth-child(2) td:nth-child(4) h3'
  },
  // EUR: третій рядок (tr:nth-child(3))
  eur: {
    buy: 'tr:nth-child(3) td:nth-child(3) h3',
    sell: 'tr:nth-child(3) td:nth-child(4) h3'
  },
  // EUR/USD: восьмий рядок (tr:nth-child(8))
  eurUsd: {
    buy: 'tr:nth-child(8) td:nth-child(2) h3',
    sell: 'tr:nth-child(8) td:nth-child(3) h3'
  }
};

// Функція для парсингу дати з тексту
function parseDate(dateText: string): Date | null {
  // Формат: "Курс валют станом на [12:48] 27.12.2025"
  // Або просто "27.12.2025"
  const dateMatch = dateText.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (dateMatch) {
    const [, day, month, year] = dateMatch;
    // Використовуємо UTC, щоб уникнути проблем з часовими поясами
    // Створюємо дату в UTC: year, month (0-based), day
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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const url = body.url || DEFAULT_URL;
    
    console.log('Початок завантаження курсів валют з:', url);
    
    // Створюємо AbortController для timeout (15 секунд - достатньо для будь-якого середовища)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    
    // Отримуємо дані з вказаного URL з заголовками для уникнення блокування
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
      // Обробка SSL/TLS помилок
      if (fetchError.message?.includes('SSL') || fetchError.message?.includes('ssl') || fetchError.message?.includes('TLS') || fetchError.message?.includes('tls')) {
        throw new Error('Помилка SSL/TLS з\'єднання з сайтом банку. Спробуйте пізніше або використайте ручне введення курсу.');
      }
      throw new Error(`Помилка підключення до сайту: ${fetchError.message || 'Невідома помилка'}`);
    }
    
    if (!res.ok) {
      return NextResponse.json(
        { error: `Помилка завантаження сайту: ${res.status} ${res.statusText}` },
        { status: res.status }
      );
    }
    
    const html = await res.text();
    
    if (!html || html.length === 0) {
      return NextResponse.json(
        { error: 'Отримано порожню відповідь від сервера' },
        { status: 400 }
      );
    }
    
    console.log('Отримано HTML, розмір:', html.length, 'символів');
    
    // Парсимо HTML за допомогою jsdom
    let document: Document;
    try {
      document = new JSDOM(html).window.document;
    } catch (error: any) {
      console.error('Помилка парсингу HTML:', error);
      return NextResponse.json(
        { error: `Помилка парсингу HTML: ${error.message}` },
        { status: 500 }
      );
    }
    
    // Парсимо дату з center елемента
    let rateDate: Date | null = null;
    try {
      const dateElement = document.querySelector(SELECTORS.date);
      if (dateElement) {
        // Отримуємо весь текст з елемента та шукаємо дату
        const dateText = dateElement.textContent ?? '';
        rateDate = parseDate(dateText);
      }
    } catch (error) {
      console.warn('Помилка парсингу дати:', error);
    }
    
    // Якщо не вдалося отримати дату, використовуємо поточну дату в UTC
    if (!rateDate) {
      const now = new Date();
      rateDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
    }
    
    const rates: Array<{
      currency: 'USD' | 'EUR' | 'EUR/USD';
      buyRate: number;
      sellRate: number;
    }> = [];
    
    // Отримуємо таблицю
    const table = document.querySelector(SELECTORS.table);
    
    // Функція для отримання значення за селектором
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
      console.error('Не знайдено жодного курсу валют');
      return NextResponse.json(
        { error: 'Не вдалося знайти курси валют на сайті' },
        { status: 400 }
      );
    }
    
    console.log(`Знайдено ${rates.length} курсів валют, зберігаємо в базу даних...`);
    
    // Підключаємося до бази даних
    await connect();
    
    // Зберігаємо курси в базу даних з урахуванням дати з сайту
    const savedRates = [];
    for (const rate of rates) {
      // Використовуємо дату з сайту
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
        // Оновлюємо існуючий курс
        existingRate.buyRate = rate.buyRate;
        existingRate.sellRate = rate.sellRate;
        await existingRate.save();
        savedRates.push(existingRate);
      } else {
        // Створюємо новий курс з датою з сайту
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
    
    return NextResponse.json({
      success: true,
      message: `Завантажено ${savedRates.length} курсів валют на дату ${rateDate.toLocaleDateString('uk-UA')}`,
      date: rateDate.toISOString(),
      rates: savedRates
    });
    
  } catch (error: any) {
    console.error('Error importing currency rates:', error);

    // Обробка SSL/TLS помилок MongoDB
    if (error.message?.includes('SSL') || error.message?.includes('ssl') || error.message?.includes('TLS') || error.message?.includes('tls')) {
      return NextResponse.json(
        { error: 'Помилка з\'єднання з базою даних (SSL/TLS). Спробуйте пізніше.' },
        { status: 500 }
      );
    }

    // Обробка помилок з'єднань
    if (error.message?.includes('connection') || error.message?.includes('Connection') || error.name === 'MongooseServerSelectionError') {
      return NextResponse.json(
        { error: 'Перевищено ліміт з\'єднань з базою даних. Зачекайте кілька секунд і спробуйте знову.' },
        { status: 503 }
      );
    }

    // Обробка специфічних помилок
    let errorMessage = 'Помилка завантаження курсів валют';
    let statusCode = 500;

    if (error.name === 'AbortError' || error.message?.includes('timeout') || error.message?.includes('Час очікування')) {
      errorMessage = 'Час очікування вичерпано. Спробуйте пізніше.';
      statusCode = 408;
    } else if (error.message?.includes('fetch') || error.message?.includes('підключення до сайту')) {
      errorMessage = error.message || 'Помилка підключення до сайту. Перевірте інтернет-з\'єднання.';
      statusCode = 503;
    } else if (error.message?.includes('бази даних') || error.message?.includes('MongoDB') || error.message?.includes('mongoose')) {
      errorMessage = error.message || 'Помилка підключення до бази даних.';
      statusCode = 503;
    } else if (error.message) {
      errorMessage = error.message;
    }

    return NextResponse.json(
      {
        error: errorMessage,
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: statusCode }
    );
  }
}

