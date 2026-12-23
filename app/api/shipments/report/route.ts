import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/lib/mongodb';
import Shipment from '@/app/api/models/Shipment';
import Sender from '@/app/api/models/Sender';

const MONTH_NAMES = [
  'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'
];

type ReportCell = {
  shipments: number;
  declaredValue: number;
  moneyTransfer: number;
  originalDate?: Date;
};

type ReportData = {
  [date: string]: {
    [senderName: string]: ReportCell;
  };
};

const getServerTimeZone = () => {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
};

const formatReportDateKey = (dateKey: string) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const monthName = MONTH_NAMES[month - 1];

  if (!monthName || Number.isNaN(year) || Number.isNaN(day)) {
    return dateKey;
  }

  return `${day} ${monthName} ${year} р.`;
};

const getSenderKeyExpression = () => ({
  $cond: {
    if: {
      $gt: [
        { $strLenCP: { $ifNull: ['$senderName', ''] } },
        0
      ]
    },
    then: '$senderName',
    else: '$documentNumber'
  }
});

const getDateKeyExpression = (field: any, timeZone: string) => ({
  $dateToString: {
    format: '%Y-%m-%d',
    date: field,
    timezone: timeZone
  }
});

const isEarlierDate = (candidate: Date, current?: Date) => {
  if (!current) return true;
  return new Date(candidate).getTime() < new Date(current).getTime();
};

// Parse 'YYYY-MM-DD' as a server-local date (consistent with /api/shipments dateFrom/dateTo)
const parseLocalDate = (value: string, endOfDay = false) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(
    year, month - 1, day,
    endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0
  );
};

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    if (!startDate && !endDate) {
      return NextResponse.json(
        { error: 'Потрібно вказати startDate та/або endDate' },
        { status: 400 }
      );
    }

    const timeZone = getServerTimeZone();
    const senderKeyExpression = getSenderKeyExpression();

    // Server-local day bounds, matching the shipments list date filter
    const dateRange: { $gte?: Date; $lte?: Date } = {};
    if (startDate) dateRange.$gte = parseLocalDate(startDate);
    if (endDate) dateRange.$lte = parseLocalDate(endDate, true);

    // Effective shipment date: dateCreated, fallback to createdAt (same as list)
    const effectiveDateExpression = { $ifNull: ['$dateCreated', '$createdAt'] };

    // Shipments for the period (count and declared value)
    const shipmentsFilter = {
      $or: [
        {
          dateCreated: {
            $exists: true,
            $ne: null,
            ...dateRange
          }
        },
        {
          $or: [
            { dateCreated: { $exists: false } },
            { dateCreated: null }
          ],
          createdAt: dateRange
        }
      ],
      status: { $ne: 'Відмова від отримання' }
    };

    // Money transfers for the period (recipient date)
    const transfersFilter = {
      recipientDateTime: dateRange,
      afterpaymentOnGoodsCost: { $gt: 0 },
      status: { $ne: 'Відмова від отримання' }
    };

    const [shipmentGroups, transferGroups] = await Promise.all([
      Shipment.aggregate([
        { $match: shipmentsFilter },
        {
          $group: {
            _id: {
              dateKey: getDateKeyExpression(effectiveDateExpression, timeZone),
              senderId: '$senderId',
              senderKey: senderKeyExpression
            },
            shipments: { $sum: 1 },
            declaredValue: { $sum: { $ifNull: ['$announcedPrice', 0] } },
            originalDate: { $min: effectiveDateExpression }
          }
        }
      ]),
      Shipment.aggregate([
        { $match: transfersFilter },
        {
          $group: {
            _id: {
              dateKey: getDateKeyExpression('$recipientDateTime', timeZone),
              senderId: '$senderId',
              senderKey: senderKeyExpression
            },
            moneyTransfer: { $sum: { $ifNull: ['$afterpaymentOnGoodsCost', 0] } },
            originalDate: { $min: '$recipientDateTime' }
          }
        }
      ])
    ]);

    const senderIdByKey = new Map<string, any>();
    const collectSenderId = (senderId: any) => {
      if (!senderId) return;
      const key = senderId.toString();
      if (!senderIdByKey.has(key)) {
        senderIdByKey.set(key, senderId);
      }
    };

    shipmentGroups.forEach((group: any) => collectSenderId(group._id.senderId));

    const senders = senderIdByKey.size > 0
      ? await Sender.find({ _id: { $in: Array.from(senderIdByKey.values()) } })
          .select('name')
          .lean()
      : [];

    const senderMap = senders.reduce((acc, sender: any) => {
      acc[sender._id.toString()] = sender.name;
      return acc;
    }, {} as { [key: string]: string });

    const resolveSenderName = (senderId: any, senderKey?: string) => {
      const senderIdKey = senderId == null ? '' : senderId.toString();
      return senderMap[senderIdKey] || senderKey || 'Невідомий відправник';
    };

    const reportData: ReportData = {};
    const ensureCell = (dateKey: string, senderName: string) => {
      if (!reportData[dateKey]) {
        reportData[dateKey] = {};
      }
      if (!reportData[dateKey][senderName]) {
        reportData[dateKey][senderName] = {
          shipments: 0,
          declaredValue: 0,
          moneyTransfer: 0
        };
      }
      return reportData[dateKey][senderName];
    };

    let totalShipments = 0;

    shipmentGroups.forEach((group: any) => {
      if (!group._id.dateKey) return;
      const senderName = resolveSenderName(group._id.senderId, group._id.senderKey);
      const cell = ensureCell(formatReportDateKey(group._id.dateKey), senderName);

      cell.shipments += group.shipments || 0;
      cell.declaredValue += group.declaredValue || 0;
      totalShipments += group.shipments || 0;

      if (group.originalDate && isEarlierDate(group.originalDate, cell.originalDate)) {
        cell.originalDate = group.originalDate;
      }
    });

    transferGroups.forEach((group: any) => {
      if (!group._id.dateKey) return;
      const senderName = resolveSenderName(group._id.senderId, group._id.senderKey);
      const cell = ensureCell(formatReportDateKey(group._id.dateKey), senderName);

      cell.moneyTransfer += group.moneyTransfer || 0;

      // If shipments already exist for this day/sender, originalDate should stay
      // tied to the shipment creation date rather than the transfer receipt date.
      if (group.originalDate && cell.shipments === 0 && isEarlierDate(group.originalDate, cell.originalDate)) {
        cell.originalDate = group.originalDate;
      } else if (group.originalDate && !cell.originalDate) {
        cell.originalDate = group.originalDate;
      }
    });

    return NextResponse.json({
      success: true,
      data: reportData,
      totalShipments
    });
  } catch (error) {
    console.error('Помилка в API звіту:', error);
    return NextResponse.json(
      { error: 'Внутрішня помилка сервера' },
      { status: 500 }
    );
  }
}
