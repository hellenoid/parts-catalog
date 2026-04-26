import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const { cityRef, number } = await req.json();
  const apiKey = process.env.NOVAPOSHTA_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'API key not set' }, { status: 500 });
  }
  const body = {
    apiKey,
    modelName: 'Address',
    calledMethod: 'getWarehouses',
    methodProperties: {
      CityRef: cityRef,
      FindByString: number,
      Limit: 10
    }
  };
  const res = await fetch('https://api.novaposhta.ua/v2.0/json/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!data.success) {
    return NextResponse.json({ error: data.errors?.[0] || 'API error' }, { status: 500 });
  }
  // Знаходимо відділення з точним номером
  const warehouse = data.data.find((w: any) => w.Number === number || w.Description.includes(number));
  return NextResponse.json({ warehouse: warehouse || null });
} 
