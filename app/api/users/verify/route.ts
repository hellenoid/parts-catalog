import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify, SignJWT } from 'jose';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import User from '@/app/api/models/User';
import { syncShipmentsLegacyFlag } from '@/app/lib/shipments-permissions';
import { getRolesFromPayload, getUserRoles, isSuperadminRole, resolveUserRoles } from '@/lib/user-roles';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

const PERMISSION_DEFAULTS: Record<string, boolean | string | null> = {
  catalog: true,
  catalogEdit: false,
  carsDonors: true,
  carsDonorsEdit: false,
  carsRestored: true,
  createRestored: false,
  admin: false,
  users: false,
  reports: false,
  settings: false,
  tools: false,
  toolsAccess: null,
  profile: true,
  manageRoles: false,
  telegram: false,
  incoming: false,
  incomingEdit: false,
  shipments: false,
  shipmentsView: false,
  shipmentsEdit: false,
  shipmentsViewScope: 'all',
  sales: false,
  salesView: false,
  salesEdit: false
};

function applySuperadminDefaults(permissions: Record<string, any>) {
  return {
    ...permissions,
    catalogEdit: true,
    carsDonorsEdit: true,
    createRestored: true,
    admin: true,
    users: true,
    reports: true,
    settings: true,
    tools: true,
    manageRoles: true,
    telegram: true,
    incoming: true,
    incomingEdit: true,
    shipments: true,
    shipmentsView: true,
    shipmentsEdit: true,
    shipmentsViewScope: 'all',
    sales: true,
    salesView: true,
    salesEdit: true
  };
}

function permissionsChanged(a: any, b: any): boolean {
  try {
    return JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
  } catch {
    return true;
  }
}

function rolesChanged(a: unknown, b: unknown): boolean {
  const listA = getUserRoles(a);
  const listB = getUserRoles(b);
  if (listA.length !== listB.length) return true;
  return listA.some((r) => !listB.includes(r));
}

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Токен відсутній' }, { status: 401 });
    }

    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);

    let user = null;
    let plainPermissions: any = payload.permissions;
    let plainRoles = getRolesFromPayload(payload);

    try {
      await connectToDatabase();
      user = await User.findById(payload.userId).select('permissions roles role name phone');
      if (user) {
        const userPermissions: any = user.permissions;
        const current: Record<string, any> = { ...(userPermissions?.toObject?.() ?? userPermissions ?? {}) };
        let needsUpdate = false;

        // Лише додаємо відсутні ключі — НЕ перезаписуємо існуючі значення
        for (const [key, defaultValue] of Object.entries(PERMISSION_DEFAULTS)) {
          if (current[key] === undefined) {
            current[key] = defaultValue;
            needsUpdate = true;
          }
        }

        // toolsAccess з хоча б одним true при tools=false → увімкнути tools
        if (current.toolsAccess && typeof current.toolsAccess === 'object') {
          const hasAnyToolAccess = Object.values(current.toolsAccess).some((v) => v === true);
          if (hasAnyToolAccess && !current.tools) {
            current.tools = true;
            needsUpdate = true;
          }
        }

        // Синхронізація orphaned legacy-прапорця shipments
        const synced = syncShipmentsLegacyFlag(current);
        if (synced.shipments !== current.shipments) {
          Object.assign(current, synced);
          needsUpdate = true;
        }

        // Повний доступ лише для superadmin
        if (isSuperadminRole(resolveUserRoles(user))) {
          const withSuper = applySuperadminDefaults(current) as Record<string, any>;
          const changed = Object.keys(withSuper).some((k) => withSuper[k] !== current[k]);
          if (changed) {
            Object.assign(current, withSuper);
            needsUpdate = true;
          }
        }

        if (needsUpdate) {
          user.permissions = current as typeof user.permissions;
          user.markModified('permissions');
          user.markModified('permissions.toolsAccess');
          await user.save();
        }

        plainPermissions = userPermissions?.toObject?.() ?? userPermissions ?? plainPermissions;
        plainRoles = resolveUserRoles(user);
      }
    } catch {
      // fallback на permissions з токена
    }

    const response = NextResponse.json({
      authenticated: true,
      user: {
        userId: payload.userId,
        phone: payload.phone,
        name: payload.name,
        roles: plainRoles,
        permissions: plainPermissions,
      }
    });

    // Оновлюємо JWT, якщо дозволи/роль у БД відрізняються від знімка в токені
    // Інакше proxy.ts блокує /settings за застарілим JWT (tools=false тощо)
    if (
      user &&
      (permissionsChanged(payload.permissions, plainPermissions) ||
        rolesChanged(getRolesFromPayload(payload), plainRoles))
    ) {
      const exp = typeof payload.exp === 'number' ? payload.exp : null;
      const now = Math.floor(Date.now() / 1000);
      const remainingSec = exp ? Math.max(exp - now, 60) : 60 * 60 * 24;

      const freshToken = await new SignJWT({
        userId: payload.userId,
        phone: payload.phone,
        name: payload.name,
        roles: plainRoles,
        permissions: plainPermissions,
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime(now + remainingSec)
        .sign(secret);

      response.cookies.set('token', freshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV !== 'development',
        sameSite: 'lax',
        path: '/',
        maxAge: remainingSec,
      });
    }

    return response;
  } catch {
    return NextResponse.json({ error: 'Недійсний токен' }, { status: 401 });
  }
}
