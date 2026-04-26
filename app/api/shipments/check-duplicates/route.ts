import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Shipment from '../../models/Shipment';
import Sender from '../../models/Sender';

// POST - перевірка дублікатів номерів накладних
export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    
    const { documentNumbers, currentSenderId } = await request.json();
    
    if (!documentNumbers || !Array.isArray(documentNumbers)) {
      return NextResponse.json(
        { error: 'Номери документів обов\'язкові' },
        { status: 400 }
      );
    }
    
    const duplicates = [];
    
    // Перевіряємо кожен номер
    for (const number of documentNumbers) {
      if (!number || number.trim() === '') continue;
      
      // Шукаємо існуючі відправлення з цим номером
      const existingShipments = await Shipment.find({
        documentNumber: number.trim()
      }).select('senderId senderName recipientFullName recipientPhone announcedPrice').lean();
      
      if (existingShipments.length > 0) {
        // Перевіряємо, чи є відправлення в інших відправниках
        const shipmentsInOtherSenders = existingShipments.filter((shipment: any) => {
          // Пропускаємо поточного відправника
          if (currentSenderId && shipment.senderId.toString() === currentSenderId) {
            return false;
          }
          
          return true; // Будь-яке відправлення в іншому відправнику - це дублікат
        });
        
        if (shipmentsInOtherSenders.length > 0) {
          // Перевіряємо, чи є коректні дані в цих відправленнях
          const validShipmentsInOtherSenders = shipmentsInOtherSenders.filter((shipment: any) => {
            const isDataValid = shipment.recipientFullName && 
                               shipment.recipientFullName.trim() !== '' &&
                               shipment.recipientPhone && 
                               shipment.recipientPhone.trim() !== '' &&
                               (shipment.announcedPrice || 0) > 0;
            return isDataValid;
          });
          
          // Якщо є хоча б одне відправлення в іншому відправнику - це дублікат
          // Неважливо, коректні дані чи ні - не дозволяємо дублювати номери
          duplicates.push({
            number: number,
            existingSender: shipmentsInOtherSenders[0].senderName,
            existingSenderId: shipmentsInOtherSenders[0].senderId,
            hasValidData: validShipmentsInOtherSenders.length > 0,
            allSenders: shipmentsInOtherSenders.map((s: any) => ({
              name: s.senderName,
              hasValidData: (s.recipientFullName && s.recipientFullName.trim() !== '' &&
                              s.recipientPhone && s.recipientPhone.trim() !== '' &&
                              (s.announcedPrice || 0) > 0)
            }))
          });
        }
      }
    }
    
    return NextResponse.json({
      hasDuplicates: duplicates.length > 0,
      duplicates: duplicates
    });
    
  } catch (error: any) {
    console.error('Помилка перевірки дублікатів:', error);
    return NextResponse.json(
      { error: 'Помилка сервера' },
      { status: 500 }
    );
  }
}
