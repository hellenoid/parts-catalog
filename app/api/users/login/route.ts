import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import connectDB from '../../lib/mongodb';
import User from '../../models/User';

const JWT_SECRET = process.env.JWT_SECRET || 'changeme';

export async function POST(req: Request) {
  try {
    await connectDB();
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ error: 'Всі поля обовʼязкові' }, { status: 400 });
    }
    const user = await User.findOne({ email, active: true });
    if (!user) {
      return NextResponse.json({ error: 'Користувача не знайдено або неактивний' }, { status: 401 });
    }
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return NextResponse.json({ error: 'Невірний пароль' }, { status: 401 });
    }

    const secret = new TextEncoder().encode(JWT_SECRET);
    const token = await new SignJWT({ id: user._id.toString(), email: user.email, name: user.name, role: user.role })
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime('12h')
      .sign(secret);

    return NextResponse.json({ token, user: { email: user.email, name: user.name, role: user.role } });
  } catch (e: any) {
    console.error('[Login API Error]', e);
    return NextResponse.json({ error: 'Помилка сервера' }, { status: 500 });
  }
} 