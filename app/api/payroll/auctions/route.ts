import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import { getCurrentUser } from '@/app/api/lib/auth';
import { hasAnyRole, resolveUserRoles } from '@/lib/user-roles';

interface AuctionPayment {
  _id: string;
  amount: number;
  paymentDate: string;
  currency?: 'UAH' | 'USD';
  originalCurrency?: 'UAH' | 'USD';
  exchangeRate?: number;
  period: {
    year: number;
    month: number;
  };
  userId: string;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const year = parseInt(searchParams.get('year') || '0');
    const month = parseInt(searchParams.get('month') || '0');
    const userId = searchParams.get('userId');

    if (!year || !month) {
      return NextResponse.json(
        { error: 'Year and month are required' },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const currentUser = await getCurrentUser(request);
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const currentUserId = currentUser._id.toString();
    const targetUserId = (!userId || userId === currentUserId) ? currentUserId : userId;

    // Перевіряємо чи користувач має право переглядати дані
    if (!hasAnyRole(resolveUserRoles(currentUser), ['admin', 'superadmin', 'super-admin']) && targetUserId !== currentUserId) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      );
    }

    // Отримуємо дані про виплати аукціонів з основної зарплатної відомості
    // Оскільки виплати аукціонів зберігаються разом з іншими виплатами,
    // нам потрібно відфільтрувати їх за specialType: 'auctions'
    const payrollUrl = `/api/payroll/user?year=${year}&month=${month}&userId=${targetUserId}`;

    const payrollResponse = await fetch(payrollUrl, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!payrollResponse.ok) {
      return NextResponse.json(
        { error: 'Failed to fetch payroll data' },
        { status: payrollResponse.status }
      );
    }

    const payrollData = await payrollResponse.json();

    // Фільтруємо виплати за specialType: 'auctions'
    const auctionPayments: AuctionPayment[] = [];
    
    if (payrollData && payrollData.payments && Array.isArray(payrollData.payments)) {
      payrollData.payments.forEach((payment: any) => {
        if (payment.specialType === 'auctions') {
          auctionPayments.push({
            _id: payment._id,
            amount: payment.amount,
            paymentDate: payment.paymentDate,
            currency: payment.currency,
            originalCurrency: payment.originalCurrency,
            exchangeRate: payment.exchangeRate,
            period: {
              year: payment.period?.year || year,
              month: payment.period?.month || month
            },
            userId: payment.userId || targetUserId
          });
        }
      });
    }

    // Розраховуємо загальну суму виплат
    const totalPaid = auctionPayments.reduce((sum, payment) => {
      return sum + payment.amount;
    }, 0);

    return NextResponse.json({
      payments: auctionPayments,
      totalPaid,
      count: auctionPayments.length,
      year,
      month,
      userId: targetUserId
    });

  } catch (error: any) {
    console.error('Error fetching auction payments:', error);
    return NextResponse.json(
      { error: 'Failed to fetch auction payments', details: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { year, month, userId, amount, paymentDate, currency = 'USD', originalCurrency, exchangeRate } = body;

    if (!year || !month || !userId || !amount || !paymentDate) {
      return NextResponse.json(
        { error: 'Year, month, userId, amount, and paymentDate are required' },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const currentUser = await getCurrentUser(request);
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Перевіряємо чи користувач має право додавати виплати
    if (!hasAnyRole(resolveUserRoles(currentUser), ['admin', 'superadmin', 'super-admin']) && userId !== currentUser._id.toString()) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      );
    }

    // Створюємо виплату з specialType: 'auctions'
    const paymentData = {
      year,
      month,
      userId,
      amount: parseFloat(amount),
      paymentDate,
      currency,
      originalCurrency,
      exchangeRate,
      specialType: 'auctions' // Спеціальний маркер для виплат аукціонів
    };

    // Використовуємо існуючий API для створення виплати
    const response = await fetch('/api/payroll/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(paymentData),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { error: 'Failed to create auction payment', details: errorData.error || 'Unknown error' },
        { status: response.status }
      );
    }

    const result = await response.json();

    return NextResponse.json({
      message: 'Auction payment created successfully',
      payment: result.payment,
      payroll: result.payroll
    });

  } catch (error: any) {
    console.error('Error creating auction payment:', error);
    return NextResponse.json(
      { error: 'Failed to create auction payment', details: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}
