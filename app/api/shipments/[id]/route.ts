import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Shipment from '@/app/api/models/Shipment';
import Sender from '@/app/api/models/Sender';
import Sale from '@/app/api/models/Sale';
import User from '@/app/api/models/User';
import { resolveUserRoles, getRolesFromPayload, hasAnyRole } from '@/lib/user-roles';

// GET - отримати відправлення за ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const includeAll = searchParams.get('includeAll') === 'true';

    // Перевірка авторизації та прав доступу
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

    const { canViewShipments } = await import('@/app/lib/shipments-permissions');
    const hasShipmentsView = canViewShipments(freshPermissions);
    // Користувачі з доступом до /sales бачать відправки, прив'язані до замовлень
    const hasSalesPermission = !!(
      freshPermissions?.sales ||
      freshPermissions?.salesView ||
      freshPermissions?.salesEdit
    );

    let shipment;
    if (includeAll) {
      // Шукаємо серед всіх відправлень (включаючи архівні)
      shipment = await Shipment.findById(id).lean();
    } else {
      // За замовчуванням не показуємо архівовані відправлення
      shipment = await Shipment.findOne({ 
        _id: id, 
        isArchived: { $ne: true } 
      }).lean();
    }
    
    if (!shipment) {
      return NextResponse.json(
        { error: 'Відправлення не знайдено' },
        { status: 404 }
      );
    }

    // Перевірка доступу: права на відправки (з урахуванням scope) або
    // доступ до /sales для відправок, прив'язаних до замовлень
    const viewScope = freshPermissions?.shipmentsViewScope;
    const canViewAllShipments =
      hasAnyRole(userRoles, ['super-admin', 'superadmin']) ||
      viewScope === 'all' ||
      (viewScope == null && hasAnyRole(userRoles, ['admin']));

    let hasAccess = false;

    if (hasShipmentsView) {
      if (canViewAllShipments) {
        hasAccess = true;
      } else {
        // Scope 'own': відправка має бути в invoiceIds замовлень користувача
        const shipmentIdStr = shipment._id.toString();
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

        hasAccess = allowedShipmentIds.has(shipmentIdStr) || allowedShipmentIds.has(String(shipment._id));
      }
    }

    if (!hasAccess && hasSalesPermission) {
      const shipmentIdStr = shipment._id.toString();
      const linkedSale = await Sale.findOne({
        invoiceIds: { $in: [shipmentIdStr, shipment._id] }
      }).select('_id').lean();
      hasAccess = !!linkedSale;
    }

    if (!hasAccess) {
      return NextResponse.json({ error: 'Доступ до цієї відправки заборонено' }, { status: 403 });
    }

    // Додаємо інформацію про замовлення та відповідального користувача
    const shipmentIdStr = shipment._id.toString();
    
    // Знаходимо всі продажі, де це відправлення використовується
    const sales = await Sale.find({
      invoiceIds: { $in: [shipmentIdStr, shipment._id] }
    }).select('_id saleNumber invoiceIds responsibleUserId').lean();
    
    // Додаємо orderNumbers
    const orderNumbers = sales
      .map((sale: any) => sale.saleNumber)
      .filter((num: string) => num) // Видаляємо порожні значення
      .sort();
    
    // Додаємо responsibleUser
    let responsibleUser = null;
    if (sales.length > 0) {
      // Знаходимо відповідального користувача (беремо першого знайденого)
      for (const sale of sales) {
        if (sale.responsibleUserId) {
          const user = await User.findById(sale.responsibleUserId).select('_id name').lean();
          if (user) {
            responsibleUser = {
              _id: user._id.toString(),
              name: user.name
            };
            break;
          }
        }
      }
    }
    
    // Формуємо відповідь з доданими полями
    const response = {
      ...shipment,
      orderNumbers: orderNumbers.length > 0 ? orderNumbers : undefined,
      responsibleUser: responsibleUser || undefined
    };
    
    return NextResponse.json(response);
  } catch (error: any) {
    console.error('Помилка отримання відправлення:', error);
    return NextResponse.json(
      { error: 'Помилка отримання відправлення', details: error.message },
      { status: 500 }
    );
  }
}

// DELETE - видалити відправлення
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    
    // Перевірка дозволів
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }
    
    const { verifyToken } = await import('@/app/api/lib/auth');
    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }
    
    // Перевіряємо дозвіл на редагування
    const hasEditPermission = (decoded.permissions as any)?.shipmentsEdit || (decoded.permissions as any)?.shipments;
    if (!hasEditPermission) {
      return NextResponse.json({ error: 'Недостатньо дозволів' }, { status: 403 });
    }
    
    const { id } = await params;
    
    // Спочатку знаходимо відправлення, щоб отримати documentNumber та senderId
    const shipment = await Shipment.findById(id);
    
    if (!shipment) {
      return NextResponse.json(
        { error: 'Відправлення не знайдено' },
        { status: 404 }
      );
    }
    
    const documentNumber = shipment.documentNumber;
    const senderId = shipment.senderId;
    
    // Видаляємо відправлення
    await Shipment.findByIdAndDelete(id);
    
    // Видаляємо номер ЕН зі списку синхронізації відправника
    if (senderId && documentNumber) {
      const sender = await Sender.findById(senderId);
        if (sender) {
        // Видаляємо з documentNumbers
        if (sender.documentNumbers && sender.documentNumbers.includes(documentNumber)) {
          sender.documentNumbers = sender.documentNumbers.filter((num: string) => num !== documentNumber);
          await sender.save();
        }
        
        // Також видаляємо з excludedDocumentNumbers, якщо він там є
        if (sender.excludedDocumentNumbers && sender.excludedDocumentNumbers.includes(documentNumber)) {
          sender.excludedDocumentNumbers = sender.excludedDocumentNumbers.filter((num: string) => num !== documentNumber);
          await sender.save();
        }
      }
    }
    
    return NextResponse.json({ message: 'Відправлення видалено' });
  } catch (error: any) {
    console.error('Помилка видалення відправлення:', error);
    return NextResponse.json(
      { error: 'Помилка видалення відправлення', details: error.message },
      { status: 500 }
    );
  }
}

// PUT - оновити відправлення
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    
    // Перевірка дозволів
    const token = request.cookies.get('token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }
    
    const { verifyToken } = await import('@/app/api/lib/auth');
    const decoded = await verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: 'Невалідний токен' }, { status: 401 });
    }
    
    // Перевіряємо дозвіл на редагування
    const hasEditPermission = (decoded.permissions as any)?.shipmentsEdit || (decoded.permissions as any)?.shipments;
    if (!hasEditPermission) {
      return NextResponse.json({ error: 'Недостатньо дозволів' }, { status: 403 });
    }
    
    const { id } = await params;
    const body = await request.json();
    const shipment = await Shipment.findById(id);
    
    if (!shipment) {
      return NextResponse.json(
        { error: 'Відправлення не знайдено' },
        { status: 404 }
      );
    }
    
    // Перевіряємо, чи відправка має статус "Відмова від отримання"
    const status = (shipment.status || '').trim().toLowerCase();
    const isRefusalStatus = status === 'відмова від отримання' || status.includes('відмова від отримання');
    
    // Забороняємо оновлення даних отримувача для відправок зі статусом "Відмова від отримання"
    if (isRefusalStatus) {
      const recipientFields = ['recipientFullName', 'recipientPhone', 'recipientAddress', 'recipientFullNameEW', 'cityRecipient', 'warehouseRecipient', 'warehouseRecipientNumber'];
      const hasRecipientFieldUpdate = recipientFields.some(field => body[field] !== undefined);
      
      if (hasRecipientFieldUpdate) {
        return NextResponse.json(
          { 
            error: 'Заборонено оновлювати дані отримувача для відправок зі статусом "Відмова від отримання"',
            blockedFields: recipientFields.filter(field => body[field] !== undefined)
          },
          { status: 403 }
        );
      }
    }
    
    // Оновлюємо поля
    Object.assign(shipment, body);
    await shipment.save();
    
    return NextResponse.json(shipment);
  } catch (error: any) {
    console.error('Помилка оновлення відправлення:', error);
    return NextResponse.json(
      { error: 'Помилка оновлення відправлення', details: error.message },
      { status: 500 }
    );
  }
}

