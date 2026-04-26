import { NextRequest, NextResponse } from 'next/server';
import { connect } from '@/app/api/lib/mongodb';
import CurrencyRate from '@/app/api/models/CurrencyRate';

export async function GET(request: NextRequest) {
  try {
    await connect();
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');
    const currency = searchParams.get('currency');
    const search = searchParams.get('search');
    
    // Створюємо фільтр
    const filter: any = {};
    
    if (dateFrom && dateTo) {
      filter.date = {
        $gte: new Date(dateFrom),
        $lte: new Date(dateTo)
      };
    }
    
    if (currency) {
      filter.currency = currency;
    }
    
    if (search) {
      // Пошук по всіх текстових полях
      filter.$or = [
        { currency: { $regex: search, $options: 'i' } },
        { buyRate: { $regex: search, $options: 'i' } },
        { sellRate: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Отримуємо загальну кількість
    const totalCount = await CurrencyRate.countDocuments(filter);
    
    // Отримуємо дані з пагінацією
    const skip = (page - 1) * limit;
    const rates = await CurrencyRate.find(filter)
      .sort({ date: -1, currency: 1 })
      .skip(skip)
      .limit(limit)
      .lean();
    
    return NextResponse.json({
      rates,
      totalCount,
      currentPage: page,
      totalPages: Math.ceil(totalCount / limit),
      hasNextPage: page < Math.ceil(totalCount / limit),
      hasPrevPage: page > 1
    });
    
  } catch (error: any) {
    console.error('Error fetching currency rates with pagination:', error);
    return NextResponse.json(
      { error: error?.message || 'Не вдалося отримати курси валют' },
      { status: 500 }
    );
  }
}
