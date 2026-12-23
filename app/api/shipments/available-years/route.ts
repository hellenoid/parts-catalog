import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Shipment from '@/app/api/models/Shipment';

const getServerTimeZone = () => {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
};

const getYearExpression = (field: string, timeZone: string) => ({
  $cond: {
    if: { $eq: [{ $type: field }, 'date'] },
    then: { $year: { date: field, timezone: timeZone } },
    else: null
  }
});

export async function GET() {
  try {
    await connectToDatabase();

    const timeZone = getServerTimeZone();

    const yearResults = await Shipment.aggregate([
      {
        $project: {
          dateCreatedYear: getYearExpression('$dateCreated', timeZone),
          recipientDateTimeYear: getYearExpression('$recipientDateTime', timeZone)
        }
      },
      {
        $project: {
          years: {
            $setUnion: [
              {
                $cond: [
                  { $eq: ['$dateCreatedYear', null] },
                  [],
                  ['$dateCreatedYear']
                ]
              },
              {
                $cond: [
                  { $eq: ['$recipientDateTimeYear', null] },
                  [],
                  ['$recipientDateTimeYear']
                ]
              }
            ]
          }
        }
      },
      { $unwind: '$years' },
      { $group: { _id: '$years' } },
      { $sort: { _id: -1 } }
    ]);

    const years = yearResults
      .map((item: any) => item._id)
      .filter((year: any): year is number => typeof year === 'number' && Number.isFinite(year));

    // Fall back to the current year when no shipment dates exist
    if (years.length === 0) {
      years.push(new Date().getFullYear());
    }

    return NextResponse.json({
      success: true,
      years
    });

  } catch (error) {
    console.error('Error fetching available years:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch available years' },
      { status: 500 }
    );
  }
}
