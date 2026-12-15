import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectDB from '../../lib/mongodb';
import User from '../../models/User';

export async function POST(req: Request) {
  try {
    await connectDB();
    const { email, name, phone, password } = await req.json();
    if (!name || !phone || !password) {
      return NextResponse.json({ error: 'Обовʼязкові поля: ім\'я, телефон, пароль' }, { status: 400 });
    }
    // Перевіряємо, чи вже є суперадмін
    const superadmin = await User.findOne({ roles: 'superadmin' });
    if (superadmin) {
      return NextResponse.json({ error: 'Суперадмін вже існує' }, { status: 400 });
    }
    // Перевіряємо, чи є такий email або телефон
    if (email) {
      const existsByEmail = await User.findOne({ email });
      if (existsByEmail) {
        return NextResponse.json({ error: 'Користувач з таким email вже існує' }, { status: 400 });
      }
    }
    
    const existsByPhone = await User.findOne({ phone });
    if (existsByPhone) {
      return NextResponse.json({ error: 'Користувач з таким телефоном вже існує' }, { status: 400 });
    }
    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      email,
      name,
      phone,
      password: hashed,
      roles: ['superadmin'],
      permissions: {
        catalog: true,
        catalogEdit: true,
        carsDonors: true,
        carsRestored: true,
        createRestored: true,
        admin: true,
        users: true,
        reports: true,
        settings: true,
        tools: true,
        profile: true,
        manageRoles: true,
        telegram: true,
        incoming: true,
        incomingEdit: true,
        shipments: true,
        shipmentsView: true,
        shipmentsEdit: true,
        sales: true,
        salesView: true,
        salesEdit: true
      },
      active: true
    });
    return NextResponse.json({ success: true, user: { email: user.email, name: user.name, roles: user.roles } });
  } catch (e) {
    return NextResponse.json({ error: 'Помилка сервера' }, { status: 500 });
  }
} 
