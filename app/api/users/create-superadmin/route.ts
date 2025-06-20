import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectDB from '../../lib/mongodb';
import User from '../../models/User';

export async function POST(req: Request) {
  try {
    await connectDB();
    const { email, name, password } = await req.json();
    if (!email || !name || !password) {
      return NextResponse.json({ error: 'Всі поля обовʼязкові' }, { status: 400 });
    }
    // Перевіряємо, чи вже є суперадмін
    const superadmin = await User.findOne({ role: 'superadmin' });
    if (superadmin) {
      return NextResponse.json({ error: 'Суперадмін вже існує' }, { status: 400 });
    }
    // Перевіряємо, чи є такий email
    const exists = await User.findOne({ email });
    if (exists) {
      return NextResponse.json({ error: 'Користувач з таким email вже існує' }, { status: 400 });
    }
    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      email,
      name,
      password: hashed,
      role: 'superadmin',
      active: true
    });
    return NextResponse.json({ success: true, user: { email: user.email, name: user.name, role: user.role } });
  } catch (e) {
    return NextResponse.json({ error: 'Помилка сервера' }, { status: 500 });
  }
} 