import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/lib/mongodb';
import Shipment from '@/app/api/models/Shipment';
import Sender from '@/app/api/models/Sender';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    
    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'Потрібно вказати startDate та endDate' },
        { status: 400 }
      );
    }
    
    // Виправляємо endDate - додаємо час кінця дня
    const endDateTime = new Date(endDate + 'T23:59:59.999Z');
    
    // Отримуємо відправлення за період (для кількості та оголошеної вартості)
    const shipmentsFilter = {
      dateCreated: { $gte: new Date(startDate), $lte: endDateTime },
      status: { $ne: 'Відмова від отримання' } // Виключаємо відмови
    };
    
    const shipments = await Shipment.find(shipmentsFilter)
      .sort({ dateCreated: 1 })
      .lean();
    
    // Отримуємо грошові перекази за період (для сум переказів)
    const transfersFilter = {
      recipientDateTime: { $gte: new Date(startDate), $lte: endDateTime },
      afterpaymentOnGoodsCost: { $gt: 0 },
      status: { $ne: 'Відмова від отримання' } // Виключаємо відмови
    };
    
    const transfers = await Shipment.find(transfersFilter)
      .sort({ recipientDateTime: 1 })
      .lean();
    
    // Отримуємо унікальні senderId та їх імена
    const uniqueSenderIds = [...new Set(shipments.map(s => s.senderId).filter(Boolean))];
    const senders = await Sender.find({ _id: { $in: uniqueSenderIds } }).lean();
    const senderMap = senders.reduce((acc, sender) => {
      acc[sender._id.toString()] = sender.name;
      return acc;
    }, {} as { [key: string]: string });
    
    // Групуємо дані за датами та відправниками
    const reportData: { [date: string]: { [senderName: string]: { shipments: number; declaredValue: number; moneyTransfer: number; originalDate: Date } } } = {};
    
    // Обробляємо відправки (для кількості та оголошеної вартості)
    shipments.forEach((shipment: any) => {
      const shipmentDate = new Date(shipment.dateCreated);
      
      // Формуємо ключ дати для звіту (за датою створення відправки)
      const day = shipmentDate.getDate();
      const monthNames = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 
                         'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
      const month = monthNames[shipmentDate.getMonth()];
      const year = shipmentDate.getFullYear();
      const dateKey = `${day} ${month} ${year} р.`;
      
      const senderName = senderMap[shipment.senderId?.toString()] || shipment.senderName || shipment.documentNumber || 'Невідомий відправник';
      
      if (!reportData[dateKey]) {
        reportData[dateKey] = {};
      }
      
      if (!reportData[dateKey][senderName]) {
        reportData[dateKey][senderName] = {
          shipments: 0,
          declaredValue: 0,
          moneyTransfer: 0,
          originalDate: shipmentDate
        };
      }
      
      reportData[dateKey][senderName].shipments++;
      reportData[dateKey][senderName].declaredValue += shipment.announcedPrice || 0;
    });
    
    // Обробляємо грошові перекази (для сум переказів)
    transfers.forEach((transfer: any) => {
      const transferDate = new Date(transfer.recipientDateTime);
      
      // Формуємо ключ дати для звіту (за датою отримання переказу)
      const day = transferDate.getDate();
      const monthNames = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 
                         'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
      const month = monthNames[transferDate.getMonth()];
      const year = transferDate.getFullYear();
      const dateKey = `${day} ${month} ${year} р.`;
      
      const senderName = senderMap[transfer.senderId?.toString()] || transfer.senderName || transfer.documentNumber || 'Невідомий відправник';
      
      if (!reportData[dateKey]) {
        reportData[dateKey] = {};
      }
      
      if (!reportData[dateKey][senderName]) {
        reportData[dateKey][senderName] = {
          shipments: 0,
          declaredValue: 0,
          moneyTransfer: 0,
          originalDate: transferDate
        };
      }
      
      reportData[dateKey][senderName].moneyTransfer += transfer.afterpaymentOnGoodsCost || 0;
    });
    
    return NextResponse.json({
      success: true,
      data: reportData,
      totalShipments: shipments.length
    });
    
  } catch (error) {
    console.error('Помилка в API звіту:', error);
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}
