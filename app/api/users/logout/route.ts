import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const response = NextResponse.json({ message: 'Вихід успішний' });
    
    // Очищаємо токен з cookies
    response.cookies.set('token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV !== 'development',
      sameSite: 'strict',
      path: '/',
      maxAge: 0, // Немедленне видалення
    });

    return response;
  } catch (error) {
    return NextResponse.json({ error: 'Внутрішня помилка сервера' }, { status: 500 });
  }
}
