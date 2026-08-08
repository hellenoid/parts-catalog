import { NextRequest, NextResponse } from 'next/server';

/**
 * Автоматичне завантаження курсів валют
 * Цей endpoint викликається планувальником (cron) для автоматичного завантаження курсів
 */
export async function GET(request: NextRequest) {
  try {
    // Перевірка секретного ключа для захисту від несанкціонованих викликів
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET || 'default-secret-change-in-production';
    
    // Якщо передано секретний ключ, перевіряємо його
    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');
      if (token !== cronSecret) {
        return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
      }
    }
    
    // Викликаємо endpoint для імпорту курсів
    // Визначаємо базовий URL
    const host = request.headers.get('host') || 'localhost:3000';
    const protocol = request.headers.get('x-forwarded-proto') || 'http';
    const baseUrl = `${protocol}://${host}`;
    
    // Видаляємо трейлінг слеш з baseUrl, якщо він є
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    const importUrl = `${cleanBaseUrl}/api/currency-rates/import`;
    
    console.log(`[AutoImport] Викликаємо імпорт курсів: ${importUrl}`);
    
    const response = await fetch(importUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
      redirect: 'follow'
    });
    
    let data: any = {};
    if (response.ok) {
      try {
        const text = await response.text();
        if (text) {
          data = JSON.parse(text);
        }
      } catch (e) {
        console.error('Error parsing import response:', e);
        return NextResponse.json(
          { 
            error: 'Помилка завантаження курсів валют',
            details: 'Не вдалося розпарсити відповідь сервера'
          },
          { status: 500 }
        );
      }
    } else {
      try {
        const text = await response.text();
        if (text) {
          data = JSON.parse(text);
        }
      } catch (e) {
        // Якщо не вдалося розпарсити, використовуємо порожній об'єкт
        data = {};
      }
    }
    
    if (!response.ok) {
      return NextResponse.json(
        { 
          error: 'Помилка завантаження курсів валют',
          details: data.error || data.message || 'Невідома помилка'
        },
        { status: response.status }
      );
    }
    
    return NextResponse.json({
      success: true,
      message: data.message || 'Курси валют успішно завантажено',
      date: data.date,
      ratesCount: data.rates?.length || 0,
      timestamp: new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('Error in auto-import currency rates:', error);
    return NextResponse.json(
      { 
        error: 'Помилка автоматичного завантаження курсів валют',
        details: error.message 
      },
      { status: 500 }
    );
  }
}

