import { NextResponse } from 'next/server';

export async function GET() {
  try {
    // Приклад: отримання курсу з API ПриватБанку
    const res = await fetch('https://api.privatbank.ua/p24api/pubinfo?json&exchange&coursid=5');
    const data = await res.json();
    const usd = data.find((item: any) => item.ccy === 'USD');
    const rate = usd ? parseFloat(usd.sale) : null;
    return NextResponse.json({ rate });
  } catch (error) {
    return NextResponse.json({ rate: null, error: 'Не вдалося отримати курс' }, { status: 500 });
  }
} 