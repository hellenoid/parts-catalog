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
    const { documentNumber, senderId, returnAddressRef, recipientWarehouse, returnType } = body;
    
    if (!documentNumber || !senderId) {
      return NextResponse.json(
        { error: 'Номер документа та ID відправника обов\'язкові' },
        { status: 400 }
      );
    }
    
    // Визначаємо тип повернення: 'address' (на адресу відправника), 'warehouse' (на нове відділення), 'newAddress' (на нову адресу)
    const type = returnType || (returnAddressRef ? 'address' : recipientWarehouse ? 'warehouse' : null);
    
    if (!type) {
      return NextResponse.json(
        { error: 'Необхідно вказати адресу повернення або відділення' },
        { status: 400 }
      );
    }
    
    // Для повернення на адресу відправника або нове відділення потрібен Ref
    if ((type === 'address' && !returnAddressRef) || (type === 'warehouse' && !recipientWarehouse)) {
      return NextResponse.json(
        { error: 'Відсутній обов\'язковий параметр для обраного типу повернення' },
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
    
    // Викликаємо API Nova Poshta для розрахунку вартості повернення
    // Використовуємо метод AdditionalServiceGeneral.save з OnlyGetPricing: 1
    // Це дозволяє розрахувати вартість БЕЗ створення реальної заявки на повернення
    const url = 'https://api.novaposhta.ua/v2.0/json/';
    
    // Формуємо базові параметри
    const methodProperties: any = {
      IntDocNumber: documentNumber.toString().trim(),
      PaymentMethod: 'Cash',
      Reason: '49754eb2-a9e1-11e3-9fa0-0050568002cf', // Причина повернення
      SubtypeReason: '0679cdb5-898e-11ea-a970-b8830365ade4', // Підтип причини
      Note: '-',
      OrderType: 'orderCargoReturn',
      OnlyGetPricing: 1 // Ключовий параметр: розрахунок БЕЗ створення заявки
    };
    
    // Додаємо параметри залежно від типу повернення
    if (type === 'address') {
      // Повернення на адресу відправника
      methodProperties.ReturnAddressRef = returnAddressRef;
    } else if (type === 'warehouse') {
      // Повернення на нове відділення
      methodProperties.RecipientWarehouse = recipientWarehouse;
    } else if (type === 'newAddress') {
      // Повернення на нову адресу (якщо буде реалізовано)
      if (body.recipientSettlement) methodProperties.RecipientSettlement = body.recipientSettlement;
      if (body.recipientSettlementStreet) methodProperties.RecipientSettlementStreet = body.recipientSettlementStreet;
      if (body.buildingNumber) methodProperties.BuildingNumber = body.buildingNumber;
      if (body.noteAddressRecipient) methodProperties.NoteAddressRecipient = body.noteAddressRecipient;
    }
    
    const payload = {
      apiKey: sender.apiKey,
      modelName: 'AdditionalServiceGeneral',
      calledMethod: 'save',
      methodProperties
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
          error: result.errors?.[0] || 'Помилка розрахунку вартості повернення',
          errors: result.errors
        },
        { status: 400 }
      );
    }
    
    if (!result.data || result.data.length === 0) {
      return NextResponse.json(
        { error: 'Дані для розрахунку не знайдено' },
        { status: 404 }
      );
    }
    
    const data = result.data[0];
    
    // Отримуємо вартість з Pricing, якщо вона є
    const pricing = data.Pricing || {};
    const services = pricing.Services || [];
    
    // З OnlyGetPricing: 1 метод НЕ створює реальну заявку, тільки розраховує вартість
    return NextResponse.json({
      success: true,
      data: {
        Cost: pricing.AssessedCost || pricing.Cost || null,
        CostRedelivery: pricing.CostRedelivery || null,
        TCost: pricing.Total || pricing.TCost || pricing.AssessedCost || pricing.Cost || null,
        ScheduledDeliveryDate: data.ScheduledDeliveryDate || null,
        Services: services.map((service: any) => ({
          Service: service.Service || service.Name || '',
          Cost: service.Cost || 0
        }))
      }
    });
  } catch (error: any) {
    console.error('Помилка розрахунку вартості повернення:', error);
    return NextResponse.json(
      { error: 'Помилка сервера', details: error.message },
      { status: 500 }
    );
  }
}

