import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Sender from '@/app/api/models/Sender';
import Shipment from '@/app/api/models/Shipment';

// POST - імпорт відправлень з CSV/XLSX файлу
export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const senderId = formData.get('senderId') as string;
    
    if (!file) {
      return NextResponse.json(
        { error: 'Файл не надано' },
        { status: 400 }
      );
    }
    
    if (!senderId) {
      return NextResponse.json(
        { error: 'ID відправника обов\'язковий' },
        { status: 400 }
      );
    }
    
    const sender = await Sender.findById(senderId);
    if (!sender) {
      return NextResponse.json(
        { error: 'Відправника не знайдено' },
        { status: 404 }
      );
    }
    
    const fileContent = await file.text();
    const fileName = file.name.toLowerCase();
    
    let rows: any[] = [];
    
    // Парсимо CSV
    if (fileName.endsWith('.csv')) {
      const lines = fileContent.split('\n').filter(line => line.trim());
      if (lines.length < 2) {
        return NextResponse.json(
          { error: 'Файл повинен містити заголовки та дані' },
          { status: 400 }
        );
      }
      
      // Функція для парсингу CSV рядка з урахуванням лапок
      const parseCSVLine = (line: string): string[] => {
        const result: string[] = [];
        let current = '';
        let inQuotes = false;
        
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          
          if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
              current += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
          } else {
            current += char;
          }
        }
        result.push(current.trim());
        return result;
      };
      
      const headers = parseCSVLine(lines[0]);
      
      // Знаходимо індекси колонок (можуть бути різні назви)
      const getColumnIndex = (possibleNames: string[]): number => {
        for (const name of possibleNames) {
          const index = headers.findIndex(h => 
            h.toLowerCase().includes(name.toLowerCase())
          );
          if (index !== -1) return index;
        }
        return -1;
      };
      
      const docNumberIndex = getColumnIndex(['номер', 'ttn', 'документ', 'number', 'номер ттн']);
      const statusIndex = getColumnIndex(['статус', 'status', 'статус доставки']);
      const recipientIndex = getColumnIndex(['отримувач', 'recipient', 'отримувач піб']);
      const phoneIndex = getColumnIndex(['телефон', 'phone', 'номер телефону']);
      const cityIndex = getColumnIndex(['місто', 'city', 'місто отримувача']);
      const addressIndex = getColumnIndex(['адреса', 'address', 'адреса доставки']);
      const costIndex = getColumnIndex(['вартість', 'cost', 'сума', 'price']);
      const dateIndex = getColumnIndex(['дата', 'date', 'дата створення', 'дата відправки']);
      
      for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);
        if (values.length < headers.length) continue;
        
        const docNumber = docNumberIndex !== -1 ? values[docNumberIndex] : '';
        if (!docNumber) continue;
        
        rows.push({
          documentNumber: docNumber,
          status: statusIndex !== -1 ? values[statusIndex] : '',
          recipientFullName: recipientIndex !== -1 ? values[recipientIndex] : '',
          recipientPhone: phoneIndex !== -1 ? values[phoneIndex] : '',
          cityRecipient: cityIndex !== -1 ? values[cityIndex] : '',
          recipientAddress: addressIndex !== -1 ? values[addressIndex] : '',
          cost: costIndex !== -1 ? parseFloat(values[costIndex]) || 0 : 0,
          dateCreated: dateIndex !== -1 ? values[dateIndex] : undefined
        });
      }
    } else {
      return NextResponse.json(
        { error: 'Підтримуються тільки CSV файли. XLSX підтримка буде додана пізніше.' },
        { status: 400 }
      );
    }
    
    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'Не вдалося розпізнати дані у файлі' },
        { status: 400 }
      );
    }
    
    // Зберігаємо відправлення
    const savedShipments = [];
    const updatedShipments = [];
    
    for (const row of rows) {
      try {
        const existingShipment = await Shipment.findOne({
          documentNumber: row.documentNumber
        });
        
        const shipmentDoc = {
          senderId: sender._id,
          senderName: sender.name,
          documentNumber: row.documentNumber,
          documentRef: row.documentRef || row.documentNumber, // Якщо немає Ref, використовуємо номер
          status: row.status || '',
          statusCode: 0, // Не знаємо код статусу з CSV
          isActual: true,
          recipientFullName: row.recipientFullName || '',
          recipientPhone: row.recipientPhone || '',
          cityRecipient: row.cityRecipient || '',
          recipientAddress: row.recipientAddress || '',
          cost: row.cost || 0,
          dateCreated: row.dateCreated ? new Date(row.dateCreated) : undefined,
          additionalData: row
        };
        
        if (existingShipment) {
          Object.assign(existingShipment, shipmentDoc);
          await existingShipment.save();
          updatedShipments.push(existingShipment);
        } else {
          const newShipment = new Shipment(shipmentDoc);
          await newShipment.save();
          savedShipments.push(newShipment);
        }
      } catch (err: any) {
        console.error('Помилка збереження відправлення:', err);
      }
    }
    
    // Оновлюємо час останньої синхронізації
    sender.lastSyncAt = new Date();
    await sender.save();
    
    return NextResponse.json({
      success: true,
      message: `Імпортовано ${rows.length} відправлень`,
      saved: savedShipments.length,
      updated: updatedShipments.length,
      total: rows.length
    });
  } catch (error: any) {
    console.error('Помилка імпорту відправлень:', error);
    return NextResponse.json(
      { 
        error: 'Помилка імпорту відправлень', 
        details: error.message 
      },
      { status: 500 }
    );
  }
}

