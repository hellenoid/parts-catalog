import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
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
      console.log(`[Login API] User not found for email: ${email}`);
      return NextResponse.json({ error: 'Користувача не знайдено або неактивний' }, { status: 401 });
    }
    console.log(`[Login API] User found: ${user.email}. Comparing passwords...`);
    const valid = await bcrypt.compare(password, user.password);
    console.log(`[Login API] Password validation result: ${valid}`);
    if (!valid) {
      console.log(`[Login API] Invalid password for user: ${email}`);
      return NextResponse.json({ error: 'Невірний пароль' }, { status: 401 });
    }
    console.log(`[Login API] Login successful for user: ${email}. Generating token...`);
    const token = jwt.sign({ id: user._id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '12h' });
    return NextResponse.json({ token, user: { email: user.email, name: user.name, role: user.role } });
  } catch (e) {
    return NextResponse.json({ error: 'Помилка сервера' }, { status: 500 });
  }
} 