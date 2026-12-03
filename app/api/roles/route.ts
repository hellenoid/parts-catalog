import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import Role from '../models/Role';

export async function GET() {
  try {
    await connectToDatabase();
    const roles = await Role.find().sort({ createdAt: 1 });
    return NextResponse.json(roles);
  } catch (error) {
    return NextResponse.json({ error: 'Помилка отримання ролей' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { syncShipmentsLegacyFlag } = await import('@/app/lib/shipments-permissions');
    if (body.permissions) {
      body.permissions = syncShipmentsLegacyFlag(body.permissions);
    }
    await connectToDatabase();
    
    const role = new Role(body);
    await role.save();
    
    return NextResponse.json(role, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Помилка створення ролі' }, { status: 500 });
  }
}
