import { NextResponse } from 'next/server';
import fetch from 'node-fetch';
import * as cheerio from 'cheerio';

// Кешуємо курс на 10 хвилин
let cachedRate: number | null = null;
let lastUpdate = 0;
const CACHE_TIME = 10 * 60 * 1000; // 10 хвилин

export async function GET() {
  try {
    // Перевіряємо чи є актуальний кеш
    const now = Date.now();
    if (cachedRate && (now - lastUpdate) < CACHE_TIME) {
      return NextResponse.json({ rate: cachedRate, lastUpdate });
    }

    // Отримуємо дані з rulya-bank.com.ua
    const res = await fetch('https://rulya-bank.com.ua/index.php');
    const html = await res.text();
    const $ = cheerio.load(html);
    
    // Знаходимо курс USD в таблиці (значення продажу)
    const sellRate = $('img[src="img/usd.gif"]')
      .closest('tr')
      .find('td')
      .eq(3)
      .text()
      .trim()
      .split(' ')[0];

    if (!sellRate) {
      throw new Error('Не вдалося отримати курс валют');
    }

    // Оновлюємо кеш
    cachedRate = parseFloat(sellRate);
    lastUpdate = now;

    return NextResponse.json({ rate: cachedRate, lastUpdate });
  } catch (error) {
    console.error('Помилка при отриманні курсу:', error);
    
    // Якщо є кешований курс, повертаємо його навіть якщо він застарів
    if (cachedRate) {
      return NextResponse.json({ rate: cachedRate, lastUpdate });
    }

    return NextResponse.json(
      { rate: null, error: 'Не вдалося отримати курс' },
      { status: 500 }
    );
  }
} 