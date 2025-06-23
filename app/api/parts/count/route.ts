import { NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';
import Part from '../../models/Part';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const donorNumber = searchParams.get('donorNumber');

    if (!donorNumber) {
      return new NextResponse(JSON.stringify({ error: 'Необхідно вказати номер донора' }), { status: 400 });
    }

    await connectDB();

    const count = await Part.countDocuments({ donorNumber: donorNumber });

    return NextResponse.json({ count });

  } catch (error) {
    console.error('Error in GET /api/parts/count:', error);
    return new NextResponse(
      JSON.stringify({
        error: 'Помилка при підрахунку запчастин',
        details: error instanceof Error ? error.message : 'Невідома помилка',
      }),
      {
        status: 500,
      }
    );
  }
} 