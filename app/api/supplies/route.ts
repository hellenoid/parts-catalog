import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Car from '../models/Car';

export async function GET() {
  try {
    await connectDB();
    
    // Отримуємо унікальні поставки з автомобілів-донорів
    const supplies = await Car.distinct('supply', {
      $or: [
        { carType: 'donor' },
        { carType: { $exists: false } },
        { carType: null }
      ],
      supply: { $exists: true, $nin: [null, ''] }
    });

    // Фільтруємо та сортуємо поставки
    const filteredSupplies = supplies
      .filter(supply => supply && supply.trim() !== '')
      .sort((a, b) => {
        // Спочатку "Контейнер" з цифрами (від більшої до меншої)
        const aIsContainer = a.toLowerCase().includes('контейнер');
        const bIsContainer = b.toLowerCase().includes('контейнер');
        
        if (aIsContainer && bIsContainer) {
          // Обидва контейнери - сортуємо за цифрою (від більшої до меншої)
          const aNumber = parseInt(a.replace(/\D/g, '')) || 0;
          const bNumber = parseInt(b.replace(/\D/g, '')) || 0;
          return bNumber - aNumber;
        }
        
        if (aIsContainer && !bIsContainer) {
          return -1; // Контейнер спочатку
        }
        
        if (!aIsContainer && bIsContainer) {
          return 1; // Контейнер спочатку
        }
        
        // Інші поставки - алфавітний порядок
        return a.localeCompare(b);
      });

    // Повертаємо список поставок
    const suppliesList = filteredSupplies.map((supply, index) => ({
      id: `supply_${index}`,
      name: supply
    }));

    return NextResponse.json({
      success: true,
      data: suppliesList
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при отриманні списку поставок' },
      { status: 500 }
    );
  }
}
