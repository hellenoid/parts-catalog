import { NextRequest, NextResponse } from 'next/server';

// POST - тестовий запит до Nova Poshta API для перевірки API ключа
export async function POST(request: NextRequest) {
  try {
    const { apiKey } = await request.json();
    
    if (!apiKey) {
      return NextResponse.json(
        { error: 'API ключ обов\'язковий' },
        { status: 400 }
      );
    }
    
    // Тестовий запит - отримуємо список міст (не потребує спеціальних прав)
    const testBody = {
      apiKey,
      modelName: 'Address',
      calledMethod: 'getCities',
      methodProperties: {
        Limit: 1
      }
    };
    
    console.log('Тестовий запит до Nova Poshta API:', {
      modelName: testBody.modelName,
      calledMethod: testBody.calledMethod,
      apiKeyLength: apiKey?.length || 0
    });
    
    const res = await fetch('https://api.novaposhta.ua/v2.0/json/', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(testBody)
    });
    
    const responseText = await res.text();
    
    // Перевіряємо, чи відповідь є JSON
    if (responseText.trim().startsWith('<')) {
      return NextResponse.json({
        success: false,
        error: 'API повернув HTML замість JSON',
        details: 'Можливо, API ключ невірний або не має доступу',
        htmlPreview: responseText.substring(0, 500)
      });
    }
    
    let data;
    try {
      data = JSON.parse(responseText);
    } catch (parseError: any) {
      return NextResponse.json({
        success: false,
        error: 'Помилка парсингу JSON',
        details: parseError.message,
        responsePreview: responseText.substring(0, 500)
      });
    }
    
    if (!data.success) {
      return NextResponse.json({
        success: false,
        error: data.errors?.[0] || 'Помилка API',
        errors: data.errors,
        errorCodes: data.errorCodes
      });
    }
    
    // Якщо тестовий запит пройшов успішно, спробуємо getDocumentList
    // Спробуємо кілька варіантів форматів дат та параметрів
    const dateFrom = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const dateTo = new Date().toISOString().split('T')[0];
    
    // Формат YYYY-MM-DD (ISO)
    const documentListBody1 = {
      apiKey,
      modelName: 'InternetDocument',
      calledMethod: 'getDocumentList',
      methodProperties: {
        DateTimeFrom: dateFrom,
        DateTimeTo: dateTo,
        Page: '1',
        Limit: '1'
      }
    };
    
    // Формат DD.MM.YYYY
    const dateFromAlt = dateFrom.split('-').reverse().join('.');
    const dateToAlt = dateTo.split('-').reverse().join('.');
    const documentListBody2 = {
      apiKey,
      modelName: 'InternetDocument',
      calledMethod: 'getDocumentList',
      methodProperties: {
        DateTimeFrom: dateFromAlt,
        DateTimeTo: dateToAlt,
        Page: '1',
        Limit: '1'
      }
    };
    
    // Без Page та Limit, з GetFullList
    const documentListBody3 = {
      apiKey,
      modelName: 'InternetDocument',
      calledMethod: 'getDocumentList',
      methodProperties: {
        DateTimeFrom: dateFrom,
        DateTimeTo: dateTo,
        GetFullList: '1'
      }
    };
    
    // Тільки з датами
    const documentListBody4 = {
      apiKey,
      modelName: 'InternetDocument',
      calledMethod: 'getDocumentList',
      methodProperties: {
        DateTimeFrom: dateFrom,
        DateTimeTo: dateTo
      }
    };
    
    const alternatives = [
      { name: 'YYYY-MM-DD з Page/Limit', body: documentListBody1 },
      { name: 'DD.MM.YYYY з Page/Limit', body: documentListBody2 },
      { name: 'YYYY-MM-DD з GetFullList', body: documentListBody3 },
      { name: 'YYYY-MM-DD тільки дати', body: documentListBody4 }
    ];
    
    let docData = null;
    let docListError = null;
    let workingFormat = null;
    
    for (let i = 0; i < alternatives.length; i++) {
      const alt = alternatives[i];
      
      // Додаємо затримку між спробами (крім першої)
      if (i > 0) {
        await new Promise(resolve => setTimeout(resolve, 1000)); // 1 секунда затримки
      }
      
      try {
        const docRes = await fetch('https://api.novaposhta.ua/v2.0/json/', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(alt.body)
        });
        
        // Перевіряємо статус 429 (Too Many Requests)
        if (docRes.status === 429) {
          docListError = 'Забагато запитів до API. Спробуйте пізніше.';
          break;
        }
        
        const docResponseText = await docRes.text();
        
        if (docResponseText.trim().startsWith('<')) {
          // Спробуємо наступний варіант
          continue;
        }
        
        try {
          const parsedData = JSON.parse(docResponseText);
          if (parsedData.success) {
            docData = parsedData;
            workingFormat = alt.name;
            break;
          } else {
            // Якщо це валідний JSON але з помилкою, перевіряємо тип помилки
            const errorMsg = parsedData.errors?.[0] || '';
            const errorCodes = parsedData.errorCodes || [];
            
            // Перевіряємо на помилки пов'язані з датами
            if (errorMsg.toLowerCase().includes('date') || 
                errorMsg.toLowerCase().includes('дат') ||
                errorCodes.some((code: string) => code.toString().includes('2000001'))) {
              // Проблема з форматом дати - спробуємо наступний варіант
              continue;
            }
            
            // Перевіряємо на помилки прав доступу
            if (errorMsg.toLowerCase().includes('access') || 
                errorMsg.toLowerCase().includes('прав') ||
                errorCodes.some((code: string) => code.toString().includes('2000003'))) {
              // Проблема з правами доступу - немає сенсу пробувати інші варіанти
              docListError = errorMsg || 'Недостатньо прав для методу getDocumentList';
              break;
            }
            
            // Інша помилка - зберігаємо її
            docListError = errorMsg || 'Помилка getDocumentList';
            break;
          }
        } catch (e) {
          // Помилка парсингу - спробуємо наступний варіант
          continue;
        }
      } catch (e) {
        // Помилка мережі - спробуємо наступний варіант
        continue;
      }
    }
    
    // Якщо жоден варіант не спрацював
    if (!docData && !docListError) {
      docListError = 'API повернув HTML для всіх варіантів запиту getDocumentList';
    }
    
    return NextResponse.json({
      success: true,
      apiKeyValid: true,
      testMethod: 'getCities - працює',
      getDocumentList: docListError ? {
        works: false,
        error: docListError
      } : {
        works: true,
        hasData: docData?.data ? (Array.isArray(docData.data) ? docData.data.length : 1) : 0,
        workingFormat: workingFormat
      },
      message: docListError 
        ? 'API ключ валідний, але метод getDocumentList не працює. Можливо, потрібні додаткові права або інший метод.'
        : `API ключ валідний і метод getDocumentList працює (формат: ${workingFormat})`
    });
    
  } catch (error: any) {
    console.error('Помилка тестування API:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Помилка тестування API', 
        details: error.message 
      },
      { status: 500 }
    );
  }
}

