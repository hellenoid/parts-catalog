import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';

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
      const tokens = search.trim().split(/\s+/).filter(Boolean);
      const searchFields = ['nameUA', 'nameRU', 'alternativeNameUA', 'alternativeNameRU'];
      filter.$and = tokens.map(token => {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return {
          $or: searchFields.map(field => ({
            [field]: { $regex: escaped, $options: 'i' }
          }))
        };
      });
    }

    // Фільтр для зведення по користувачах - без фільтра по користувачу
    const summaryFilter: Record<string, any> = { ...filter };
    delete summaryFilter.createdBy;

    const [items, totalCount, byUser, summaryTotal] = await Promise.all([
      PartNameDirectory.find(filter)
        .select('nameUA nameRU category group component createdAt createdBy createdByName')
        .sort({ createdAt: -1 })
        .skip(page * limit)
        .limit(limit)
        .lean(),
      PartNameDirectory.countDocuments(filter),
      PartNameDirectory.aggregate([
        { $match: summaryFilter },
        {
          $group: {
            _id: {
              id: { $ifNull: ['$createdBy', ''] },
              name: { $ifNull: ['$createdByName', ''] },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),
      PartNameDirectory.countDocuments(summaryFilter),
    ]);

    return NextResponse.json({
      items,
      totalCount,
      summaryTotal,
      byUser: byUser.map((u: any) => ({
        userId: u._id.id || '',
        userName: u._id.name || 'Невідомо',
        count: u.count,
      })),
    });
  } catch (error) {
    console.error('Error generating part names report:', error);
    return NextResponse.json(
      { error: 'Failed to generate report' },
      { status: 500 }
    );
  }
}
