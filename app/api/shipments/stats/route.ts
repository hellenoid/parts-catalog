import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Shipment from '@/app/api/models/Shipment';

// GET - отримати статистику по відправленням
export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    
    const { searchParams } = new URL(request.url);
    const senderId = searchParams.get('senderId');
    const includeArchived = searchParams.get('includeArchived') === 'true';
    
    const filter: any = {};
    if (senderId) {
      filter.senderId = senderId;
    }
    
    // Фільтр для архіву
    if (includeArchived) {
      // Показуємо тільки архівовані відправлення (isArchived === true)
      filter.isArchived = true;
    } else {
      // Показуємо тільки неархівовані відправлення (isArchived !== true)
      filter.isArchived = { $ne: true };
    }
    
    // Загальна статистика
    const total = await Shipment.countDocuments(filter);
    const actual = await Shipment.countDocuments({ ...filter, isActual: true });
    const notActual = await Shipment.countDocuments({ ...filter, isActual: false });
    
    // Статистика по статусам
    const statusStats = await Shipment.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    // Статистика по статус-кодам
    const statusCodeStats = await Shipment.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$statusCode',
          status: { $first: '$status' },
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    // Загальна вартість
    const costStats = await Shipment.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalCost: { $sum: '$cost' },
          avgCost: { $avg: '$cost' },
          minCost: { $min: '$cost' },
          maxCost: { $max: '$cost' }
        }
      }
    ]);
    
    // Статистика по відправникам
    const senderStats = await Shipment.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$senderId',
          senderName: { $first: '$senderName' },
          count: { $sum: 1 },
          actualCount: {
            $sum: { $cond: ['$isActual', 1, 0] }
          }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    return NextResponse.json({
      total,
      actual,
      notActual,
      statusStats,
      statusCodeStats,
      costStats: costStats[0] || { totalCost: 0, avgCost: 0, minCost: 0, maxCost: 0 },
      senderStats
    });
  } catch (error: any) {
    console.error('Помилка отримання статистики:', error);
    return NextResponse.json(
      { error: 'Помилка отримання статистики', details: error.message },
      { status: 500 }
    );
  }
}

