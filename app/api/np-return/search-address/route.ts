import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Sender from '@/app/api/models/Sender';
import { verifyToken } from '@/app/api/lib/auth';

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    
    // Перевірка авторизації
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }
    
    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }
    
    const body = await request.json();
    const { senderId, counterpartyRef, searchQuery } = body;
    
    if (!senderId || !counterpartyRef || !searchQuery) {
      return NextResponse.json(
        { error: 'ID відправника, Ref контрагента та пошуковий запит обов\'язкові' },
        { status: 400 }
      );
    }
    
    // Отримуємо відправника для отримання API ключа
    const sender = await Sender.findById(senderId);
    if (!sender) {
      return NextResponse.json(
        { error: 'Відправника не знайдено' },
        { status: 404 }
      );
    }
    
    if (!sender.apiKey) {
      return NextResponse.json(
        { error: 'API ключ відсутній у відправника' },
        { status: 400 }
      );
    }
    
    // Пошук адрес контрагента через API Nova Poshta
    const url = 'https://api.novaposhta.ua/v2.0/json/';
    const payload = {
      apiKey: sender.apiKey,
      modelName: 'Counterparty',
      calledMethod: 'getCounterpartyAddresses',
      methodProperties: {
        Ref: counterpartyRef,
        Page: '1',
        Limit: '50' // Збільшуємо ліміт для пошуку
      }
    };
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload)
    });
    
    if (!response.ok) {
      return NextResponse.json(
        { error: 'Помилка запиту до API Nova Poshta' },
        { status: response.status }
      );
    }
    
    const result = await response.json();
    
    if (!result.success) {
      return NextResponse.json(
        { 
          error: result.errors?.[0] || 'Помилка пошуку адрес',
          errors: result.errors
        },
        { status: 400 }
      );
    }
    
    // Фільтруємо адреси за пошуковим запитом
    const searchLower = searchQuery.toLowerCase();
    const filteredAddresses = (result.data || []).filter((address: any) => {
      const description = (address.Description || address.DescriptionRu || address.DescriptionEn || '').toLowerCase();
      return description.includes(searchLower);
    });
    
    return NextResponse.json({
      success: true,
      data: filteredAddresses
    });
  } catch (error: any) {
    console.error('Помилка пошуку адрес:', error);
    return NextResponse.json(
      { error: 'Помилка сервера', details: error.message },
      { status: 500 }
    );
  }
}

