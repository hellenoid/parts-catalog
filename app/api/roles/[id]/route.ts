import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Role from '../../models/Role';

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await req.json();
    const { syncShipmentsLegacyFlag } = await import('@/app/lib/shipments-permissions');
    if (body.permissions) {
      body.permissions = syncShipmentsLegacyFlag(body.permissions);
    }
    await connectToDatabase();
    const resolvedParams = await params;
    const id = resolvedParams.id;
    const role = await Role.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    if (!role) {
      return NextResponse.json({ error: 'Роль не знайдена' }, { status: 404 });
    }
    
    return NextResponse.json(role);
  } catch (error) {
    console.error('Error updating role:', error);
    return NextResponse.json({ error: 'Помилка оновлення ролі' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    const resolvedParams = await params;
    const id = resolvedParams.id;
    const role = await Role.findById(id);
    if (!role) {
      return NextResponse.json({ error: 'Роль не знайдена' }, { status: 404 });
    }
    
    if (role.isSystem) {
      return NextResponse.json({ error: 'Системні ролі не можна видаляти' }, { status: 400 });
    }
    
    await Role.findByIdAndDelete(id);
    
    return NextResponse.json({ message: 'Роль видалена успішно' });
  } catch (error) {
    console.error('Error deleting role:', error);
    return NextResponse.json({ error: 'Помилка видалення ролі' }, { status: 500 });
  }
}
