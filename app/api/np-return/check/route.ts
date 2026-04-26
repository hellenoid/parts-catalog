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
    const { documentNumber, senderId } = body;
    
    if (!documentNumber || !senderId) {
      return NextResponse.json(
        { error: 'Номер документа та ID відправника обов\'язкові' },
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
    
    // Викликаємо API Nova Poshta для перевірки можливості повернення
    const url = 'https://api.novaposhta.ua/v2.0/json/';
    const payload = {
      apiKey: sender.apiKey,
      modelName: 'AdditionalServiceGeneral',
      calledMethod: 'CheckPossibilityCreateReturn',
      methodProperties: {
        Number: documentNumber.toString().trim()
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
          error: result.errors?.[0] || 'Помилка перевірки можливості повернення',
          errors: result.errors
        },
        { status: 400 }
      );
    }
    
    if (!result.data || result.data.length === 0) {
      return NextResponse.json(
        { error: 'Дані для повернення не знайдено' },
        { status: 404 }
      );
    }
    
    const data = result.data[0];
    
    return NextResponse.json({
      success: true,
      data: {
        City: data.City || null,
        Counterparty: data.Counterparty || null,
        CounterpartyRef: data.CounterpartyRef || null,
        ContactPerson: data.ContactPerson || null,
        ContactPersonRef: data.ContactPersonRef || null,
        Address: data.Address || null,
        Phone: data.Phone || null,
        Ref: data.Ref || null
      }
    });
  } catch (error: any) {
    console.error('Помилка перевірки можливості повернення:', error);
    return NextResponse.json(
      { error: 'Помилка сервера', details: error.message },
      { status: 500 }
    );
  }
}

