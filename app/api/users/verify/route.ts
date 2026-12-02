import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import User from '@/app/api/models/User';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: 'Токен відсутній' }, { status: 401 });
    }

    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    
    // Завжди отримуємо актуальні дозволи з бази даних
    
    let user = null;
    try {
      await connectToDatabase();
      user = await User.findById(payload.userId).select('permissions role');
      if (user && user.permissions) {
        // Перевіряємо та виправляємо permissions
        const requiredPermissions = [
          'catalog', 'catalogEdit', 'carsDonors', 'carsDonorsEdit', 'carsRestored', 'createRestored',
          'admin', 'users', 'reports', 'settings', 'tools', 'toolsAccess', 'profile', 'manageRoles',
          'telegram', 'incoming', 'incomingEdit', 'shipments', 'shipmentsView',
          'shipmentsEdit', 'shipmentsViewScope', 'sales', 'salesView', 'salesEdit'
        ];
        let needsUpdate = false;
        
        for (const perm of requiredPermissions) {
          if (user.permissions[perm as keyof typeof user.permissions] === undefined) {
            needsUpdate = true;
          }
        }
        
        if (needsUpdate) {
          
          const defaultPermissions = {
            catalog: user.permissions.catalog ?? true,
            catalogEdit: user.permissions.catalogEdit ?? false,
            carsDonors: user.permissions.carsDonors ?? true,
            carsDonorsEdit: user.permissions.carsDonorsEdit ?? false,
            carsRestored: user.permissions.carsRestored ?? true,
            createRestored: user.permissions.createRestored ?? false,
            admin: user.permissions.admin ?? false,
            users: user.permissions.users ?? false,
            reports: user.permissions.reports ?? false,
            settings: user.permissions.settings ?? false,
            tools: user.permissions.tools ?? false,
            toolsAccess: user.permissions.toolsAccess ?? null,
            profile: user.permissions.profile ?? true,
            manageRoles: user.permissions.manageRoles ?? false,
            telegram: user.permissions.telegram ?? false,
            incoming: user.permissions.incoming ?? false,
            incomingEdit: user.permissions.incomingEdit ?? false,
            shipments: user.permissions.shipments ?? false,
            shipmentsView: user.permissions.shipmentsView ?? false,
            shipmentsEdit: user.permissions.shipmentsEdit ?? false,
            shipmentsViewScope: user.permissions.shipmentsViewScope ?? 'all',
            sales: user.permissions.sales ?? false,
            salesView: user.permissions.salesView ?? false,
            salesEdit: user.permissions.salesEdit ?? false
          };
          
          if (user.role === 'superadmin' || user.role === 'super-admin') {
            defaultPermissions.catalogEdit = true;
            defaultPermissions.createRestored = true;
            defaultPermissions.admin = true;
            defaultPermissions.users = true;
            defaultPermissions.reports = true;
            defaultPermissions.settings = true;
            defaultPermissions.tools = true;
            defaultPermissions.manageRoles = true;
            defaultPermissions.telegram = true;
            defaultPermissions.incoming = true;
            defaultPermissions.incomingEdit = true;
            defaultPermissions.shipments = true;
            defaultPermissions.shipmentsView = true;
            defaultPermissions.shipmentsEdit = true;
            defaultPermissions.shipmentsViewScope = 'all';
          } else if (user.role === 'admin') {
            defaultPermissions.catalogEdit = true;
            defaultPermissions.carsDonorsEdit = true;
            defaultPermissions.createRestored = true;
            defaultPermissions.admin = true;
            defaultPermissions.users = true;
            defaultPermissions.reports = true;
            defaultPermissions.tools = true;
            defaultPermissions.telegram = true;
            defaultPermissions.incoming = true;
            defaultPermissions.incomingEdit = true;
            defaultPermissions.shipments = true;
            defaultPermissions.shipmentsView = true;
            defaultPermissions.shipmentsEdit = true;
            defaultPermissions.shipmentsViewScope = 'all';
            defaultPermissions.sales = true;
            defaultPermissions.salesView = true;
            defaultPermissions.salesEdit = true;
          }
          
          user.permissions = defaultPermissions;
          await user.save();
        }
        
        payload.permissions = user.permissions;
      }
    } catch (error) {
    }

    const finalPermissions = user?.permissions || payload.permissions;
    
    return NextResponse.json({ 
      authenticated: true, 
      user: {
        userId: payload.userId,
        phone: payload.phone,
        name: payload.name,
        role: payload.role,
        permissions: finalPermissions,
      }
    });

  } catch (error) {
    return NextResponse.json({ error: 'Недійсний токен' }, { status: 401 });
  }
}
