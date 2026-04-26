import { NextRequest, NextResponse } from 'next/server';
import connect from '@/app/api/lib/mongodb';
import Payroll from '@/app/api/models/Payroll';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    // Отримуємо всі унікальні роки з даних
    const yearsResult = await Payroll.aggregate([
      {
        $group: {
          _id: '$year'
        }
      },
      {
        $sort: {
          _id: -1
        }
      }
    ]);
    
    const years = yearsResult.map(item => item._id);
    
    // Отримуємо всі унікальні комбінації року та місяця
    const periodsResult = await Payroll.aggregate([
      {
        $group: {
          _id: {
            year: '$year',
            month: '$month'
          }
        }
      },
      {
        $sort: {
          '_id.year': -1,
          '_id.month': 1
        }
      }
    ]);
    
    // Створюємо об'єкт з місяцями для кожного року
    const yearMonths: { [key: number]: Set<number> } = {};
    
    periodsResult.forEach(item => {
      const year = item._id.year;
      const month = item._id.month;
      
      if (!yearMonths[year]) {
        yearMonths[year] = new Set<number>();
      }
      yearMonths[year].add(month);
    });
    
    // Для сумісності з існуючим кодом, повертаємо місяці для всіх років об'єднані
    const allMonths = new Set<number>();
    Object.values(yearMonths).forEach(months => {
      months.forEach(month => allMonths.add(month));
    });
    
    return NextResponse.json({
      years,
      months: Array.from(allMonths),
      yearMonths: Object.keys(yearMonths).reduce((acc, year) => {
        acc[parseInt(year)] = Array.from(yearMonths[parseInt(year)]);
        return acc;
      }, {} as { [key: number]: number[] })
    });
    
  } catch (error) {
    console.error('Error fetching available periods:', error);
    return NextResponse.json(
      { error: 'Не вдалося завантажити доступні періоди' },
      { status: 500 }
    );
  }
}
