import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from './auth';
import { hasToolAccess, ToolKey, ToolsPermissions } from '@/app/lib/tools-permissions';
import { connectToDatabase } from './mongodb';
import User from '@/app/api/models/User';

interface PermissionsPayload extends ToolsPermissions {}

export async function requireToolsPermission(
  request: NextRequest,
  tool?: ToolKey
): Promise<NextResponse | null> {
  const token = request.cookies.get('token')?.value;

  if (!token) {
    return NextResponse.json({ error: 'Необхідна автентифікація' }, { status: 401 });
  }

  const payload = await verifyToken(token);

  if (!payload) {
    return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
  }

  // Актуальні permissions з БД (JWT може містити застарілий знімок після зміни прав)
  let permissions = payload.permissions as PermissionsPayload | undefined;
  try {
    const userId = (payload as any).userId || (payload as any)._id || (payload as any).id;
    if (userId) {
      await connectToDatabase();
      const dbUser = await User.findById(userId).select('permissions').lean();
      if (dbUser?.permissions) {
        permissions = dbUser.permissions as PermissionsPayload;
      }
    }
  } catch {
    // fallback на JWT
  }

  const allowed = tool
    ? hasToolAccess(permissions, tool)
    : permissions?.tools === true;

  if (!allowed) {
    return NextResponse.json({ error: 'Недостатньо прав доступу' }, { status: 403 });
  }

  return null;
}
