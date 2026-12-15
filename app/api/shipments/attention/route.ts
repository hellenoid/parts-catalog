import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import { ObjectId } from 'mongodb';
import Shipment from '@/app/api/models/Shipment';
import Sale from '@/app/api/models/Sale';
import User from '@/app/api/models/User';

const PAID_STORAGE_WARN_DAYS = 2;

interface AttentionShipment {
  _id: string;
  documentNumber: string;
  status: string;
  recipientFullName?: string;
  recipientPhone?: string;
  datePayedKeeping?: string;
  daysUntilPaidStorage: number | null;
  orderNumbers: string[];
  reasons: ('refusal' | 'paidStorage')[];
}

// GET - відправки поточного користувача, що потребують уваги
// (відмова від отримання або наближення/настання дати платного зберігання)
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

    const currentUserId = (decoded.userId || decoded._id || '').toString();
    if (!currentUserId) {
      return NextResponse.json({ shipments: [] });
    }

    // Актуальні permissions з БД (JWT може містити застарілий знімок)
    let hasViewPermission = false;
    try {
      const dbUser = await User.findById(currentUserId).select('roles role permissions').lean();
      if (dbUser) {
        const { canViewShipments } = await import('@/app/lib/shipments-permissions');
        hasViewPermission = canViewShipments(dbUser.permissions);
      }
    } catch (e) {
      // У разі помилки повертаємо порожній список
    }

    if (!hasViewPermission) {
      return NextResponse.json({ shipments: [] });
    }

    // Знаходимо замовлення, де поточний користувач — відповідальний
    const userSales = await Sale.find({
      responsibleUserId: currentUserId
    }).select('invoiceIds saleNumber').lean();

    if (userSales.length === 0) {
      return NextResponse.json({ shipments: [] });
    }

    // Збираємо ID накладних та номери замовлень
    const shipmentIdSet = new Set<string>();
    const shipmentToOrderNumbers = new Map<string, Set<string>>();

    for (const sale of userSales) {
      const saleNumber = (sale as any).saleNumber;
      const invoiceIds: string[] = (sale as any).invoiceIds || [];
      for (const rawId of invoiceIds) {
        const idStr = rawId?.toString?.() || String(rawId);
        if (!idStr) continue;
        shipmentIdSet.add(idStr);
        if (!shipmentToOrderNumbers.has(idStr)) {
          shipmentToOrderNumbers.set(idStr, new Set());
        }
        if (saleNumber) {
          shipmentToOrderNumbers.get(idStr)!.add(saleNumber);
        }
      }
    }

    if (shipmentIdSet.size === 0) {
      return NextResponse.json({ shipments: [] });
    }

    // Конвертуємо в ObjectId там, де можливо
    const objectIds = Array.from(shipmentIdSet).map(id => {
      if (id.length === 24 && /^[0-9a-fA-F]{24}$/.test(id)) {
        try {
          return new ObjectId(id);
        } catch {
          return id;
        }
      }
      return id;
    });

    // Тільки неархівні відправки
    const shipments = await Shipment.find({
      _id: { $in: objectIds },
      isArchived: { $ne: true }
    }).select('_id documentNumber status recipientFullName recipientPhone datePayedKeeping').lean();

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const result: AttentionShipment[] = [];

    for (const shipment of shipments) {
      const shipmentIdStr = shipment._id.toString();
      const status = (shipment.status || '').trim().toLowerCase();

      const reasons: ('refusal' | 'paidStorage')[] = [];

      if (status.includes('відмова')) {
        reasons.push('refusal');
      }

      let daysUntilPaidStorage: number | null = null;
      const datePayedKeeping = (shipment as any).datePayedKeeping;
      if (datePayedKeeping) {
        const storageDate = new Date(datePayedKeeping);
        storageDate.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((storageDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= PAID_STORAGE_WARN_DAYS) {
          daysUntilPaidStorage = diffDays;
          reasons.push('paidStorage');
        }
      }

      if (reasons.length === 0) continue;

      result.push({
        _id: shipmentIdStr,
        documentNumber: shipment.documentNumber,
        status: shipment.status,
        recipientFullName: (shipment as any).recipientFullName,
        recipientPhone: (shipment as any).recipientPhone,
        datePayedKeeping: datePayedKeeping ? new Date(datePayedKeeping).toISOString() : undefined,
        daysUntilPaidStorage,
        orderNumbers: Array.from(shipmentToOrderNumbers.get(shipmentIdStr) || []),
        reasons
      });
    }

    // Сортування: відмова першочергово, потім найближча дата зберігання
    result.sort((a, b) => {
      const aRefusal = a.reasons.includes('refusal') ? 0 : 1;
      const bRefusal = b.reasons.includes('refusal') ? 0 : 1;
      if (aRefusal !== bRefusal) return aRefusal - bRefusal;
      const aDays = a.daysUntilPaidStorage ?? Number.MAX_SAFE_INTEGER;
      const bDays = b.daysUntilPaidStorage ?? Number.MAX_SAFE_INTEGER;
      return aDays - bDays;
    });

    return NextResponse.json({ shipments: result });
  } catch (error: any) {
    console.error('Помилка отримання відправок для уваги:', error);
    return NextResponse.json(
      { error: 'Помилка отримання даних', details: error.message },
      { status: 500 }
    );
  }
}
