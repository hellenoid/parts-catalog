import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Sale from '@/app/api/models/Sale';
import User from '@/app/api/models/User';
import { resolveUserRoles, getRolesFromPayload, hasAnyRole } from '@/lib/user-roles';

// GET - отримати товари замовлення за номером (для сторінки відправок)
// На відміну від /api/sales, не вимагає дозвіл salesView — достатньо shipmentsView
export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();

    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }

    const { verifyToken } = await import('@/app/api/lib/auth');
    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }

    const currentUserId = decoded.userId || decoded._id;
    const { saleNumber } = Object.fromEntries(new URL(request.url).searchParams);

    if (!saleNumber) {
      return NextResponse.json({ error: 'Номер замовлення обов\'язковий' }, { status: 400 });
    }

    // Завантажуємо актуальні roles/permissions з БД, бо JWT містить застарілий знімок
    let userRoles = getRolesFromPayload(decoded);
    let freshPermissions: any = decoded.permissions;
    try {
      const dbUser = await User.findById(currentUserId).select('roles role permissions').lean();
      if (dbUser) {
        userRoles = resolveUserRoles(dbUser);
        freshPermissions = dbUser.permissions;
      }
    } catch (e) {
      // У разі помилки використовуємо permissions з токена
    }

    const hasViewPermission =
      freshPermissions?.shipmentsView || freshPermissions?.shipmentsEdit || freshPermissions?.shipments;
    if (!hasViewPermission) {
      return NextResponse.json({ error: 'Недостатньо дозволів' }, { status: 403 });
    }

    const viewScope = freshPermissions?.shipmentsViewScope;
    const canViewAllShipments =
      hasAnyRole(userRoles, ['super-admin', 'superadmin']) ||
      viewScope === 'all' ||
      (viewScope == null && hasAnyRole(userRoles, ['admin']));

    const sale = await Sale.findOne({ saleNumber })
      .select('saleNumber invoiceIds saleItems manualItems responsibleUserId')
      .lean();

    if (!sale) {
      return NextResponse.json({ error: 'Замовлення не знайдено' }, { status: 404 });
    }

    // Для scope 'own' дозволяємо перегляд, лише якщо замовлення містить
    // відправлення, доступні поточному користувачу
    if (!canViewAllShipments) {
      const userSales = await Sale.find({
        responsibleUserId: currentUserId
      } as any).select('invoiceIds').lean();

      const allowedShipmentIds = new Set<string>();
      userSales.forEach((s: any) => {
        if (s.invoiceIds && Array.isArray(s.invoiceIds)) {
          s.invoiceIds.forEach((invoiceId: any) => {
            allowedShipmentIds.add(invoiceId?.toString?.() || String(invoiceId));
          });
        }
      });

      const saleShipmentIds = (sale.invoiceIds || []).map((id: any) =>
        id?.toString?.() || String(id)
      );

      const hasAccess =
        String(sale.responsibleUserId || '') === String(currentUserId) ||
        saleShipmentIds.some((id: string) => allowedShipmentIds.has(id));

      if (!hasAccess) {
        return NextResponse.json({ error: 'Доступ до цього замовлення заборонено' }, { status: 403 });
      }
    }

    // Об'єднуємо saleItems та manualItems, уникаючи дублювання за itemNumber
    const allItems: any[] = [];
    const existingItemNumbers = new Set<string>();

    if (Array.isArray(sale.saleItems)) {
      sale.saleItems.forEach((item: any) => {
        allItems.push(item);
        if (item?.itemNumber) {
          existingItemNumbers.add(item.itemNumber);
        }
      });
    }

    if (Array.isArray(sale.manualItems)) {
      sale.manualItems.forEach((item: any) => {
        if (!item?.itemNumber || !existingItemNumbers.has(item.itemNumber)) {
          allItems.push(item);
          if (item?.itemNumber) {
            existingItemNumbers.add(item.itemNumber);
          }
        }
      });
    }

    return NextResponse.json({
      saleNumber: sale.saleNumber,
      items: allItems
    });
  } catch (error: any) {
    console.error('Помилка отримання товарів замовлення:', error);
    return NextResponse.json(
      { error: 'Помилка отримання товарів замовлення', details: error.message },
      { status: 500 }
    );
  }
}
