import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from './auth';
import { hasToolAccess, ToolKey, ToolsPermissions } from '@/app/lib/tools-permissions';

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

  const permissions = payload.permissions as PermissionsPayload | undefined;

  const allowed = tool
    ? hasToolAccess(permissions, tool)
    : permissions?.tools === true;

  if (!allowed) {
    return NextResponse.json({ error: 'Недостатньо прав доступу' }, { status: 403 });
  }

  return null;
}
