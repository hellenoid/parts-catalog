import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';

export async function GET(request: NextRequest) {
  try {
    await connect();

    const { searchParams } = new URL(request.url);
    const page = Math.max(0, parseInt(searchParams.get('page') || '0'));
    const limit = Math.min(100, parseInt(searchParams.get('limit') || '50'));
    const userId = searchParams.get('userId') || '';
    const dateFrom = searchParams.get('dateFrom') || '';
    const dateTo = searchParams.get('dateTo') || '';
    const search = searchParams.get('search') || '';

    const filter: Record<string, any> = {};

    if (userId) {
      // 'none' — записи без автора (старі документи без createdBy)
      filter.createdBy = userId === 'none' ? null : userId;
    }

    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) {
        filter.createdAt.$gte = new Date(dateFrom);
      }
      if (dateTo) {
        filter.createdAt.$lte = new Date(`${dateTo}T23:59:59.999`);
      }
    }

    if (search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { partNumber: regex },
        { copiedFromPartNumber: regex },
        { nameUA: regex },
        { nameRU: regex },
      ];
    }

    // Фільтр для зведення по користувачах - без фільтра по користувачу
    const summaryFilter: Record<string, any> = { ...filter };
    delete summaryFilter.createdBy;

    const [items, totalCount, byUser, summaryTotal, typeCounts] = await Promise.all([
      PartReference.find(filter)
        .select('partNumber nameUA nameRU component createdAt createdBy createdByName isCopy copiedFromPartNumber')
        .sort({ createdAt: -1 })
        .skip(page * limit)
        .limit(limit)
        .lean(),
      PartReference.countDocuments(filter),
      PartReference.aggregate([
        { $match: summaryFilter },
        {
          $group: {
            _id: {
              id: { $ifNull: ['$createdBy', ''] },
              name: { $ifNull: ['$createdByName', ''] },
              isCopy: { $eq: ['$isCopy', true] },
            },
            count: { $sum: 1 },
          },
        },
      ]),
      PartReference.countDocuments(summaryFilter),
      PartReference.aggregate([
        { $match: summaryFilter },
        {
          $group: {
            _id: { $cond: [{ $eq: ['$isCopy', true] }, 'copy', 'entered'] },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const enteredCount = typeCounts.find((t: any) => t._id === 'entered')?.count || 0;
    const copyCount = typeCounts.find((t: any) => t._id === 'copy')?.count || 0;

    // Об'єднуємо записи користувача (внесені + скопійовані) в один рядок
    const usersMap = new Map<string, { userId: string; userName: string; count: number; enteredCount: number; copyCount: number }>();
    for (const u of byUser as any[]) {
      const key = u._id.id || '';
      const existing = usersMap.get(key) || {
        userId: key,
        userName: u._id.name || 'Невідомо',
        count: 0,
        enteredCount: 0,
        copyCount: 0,
      };
      existing.count += u.count;
      if (u._id.isCopy) {
        existing.copyCount += u.count;
      } else {
        existing.enteredCount += u.count;
      }
      usersMap.set(key, existing);
    }
    const byUserList = Array.from(usersMap.values()).sort((a, b) => b.count - a.count);

    return NextResponse.json({
      items,
      totalCount,
      summaryTotal,
      enteredCount,
      copyCount,
      byUser: byUserList,
    });
  } catch (error) {
    console.error('Error generating part references report:', error);
    return NextResponse.json(
      { error: 'Failed to generate report' },
      { status: 500 }
    );
  }
}
