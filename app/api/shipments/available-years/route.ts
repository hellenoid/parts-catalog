import { NextResponse } from 'next/server';
import Shipment from '@/app/api/models/Shipment';

export async function GET() {
  try {
    // Отримуємо всі відправки з потрібними полями
    const shipments = await Shipment.find({})
      .select('dateCreated recipientDateTime')
      .lean();

    const allYears = new Set<number>();
    
    shipments.forEach((shipment: any) => {
      // Додаємо рік з dateCreated
      if (shipment.dateCreated) {
        const year = new Date(shipment.dateCreated).getFullYear();
        if (!isNaN(year)) {
          allYears.add(year);
        }
      }
      
      // Додаємо рік з recipientDateTime
      if (shipment.recipientDateTime) {
        const year = new Date(shipment.recipientDateTime).getFullYear();
        if (!isNaN(year)) {
          allYears.add(year);
        }
      }
    });

    // Якщо років не знайдено, додаємо поточний рік
    if (allYears.size === 0) {
      allYears.add(new Date().getFullYear());
    }

    const years = Array.from(allYears).sort((a, b) => b - a);

    console.log('Available years:', years);

    return NextResponse.json({
      success: true,
      years: years
    });

  } catch (error) {
    console.error('Error fetching available years:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch available years' },
      { status: 500 }
    );
  }
}
