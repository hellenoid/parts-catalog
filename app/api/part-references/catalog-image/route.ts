import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import Part from '../../models/Part';
import { normalizePartNumber, buildFlexibleNumberRegex } from '../../lib/part-reference-enrichment';

const PART_SELECT = 'images itemNumber name nameUa brand model';

// Повертає перше зображення каталожної запчастини (Part), що відповідає
// OE-номеру з PartReference (manufacturerNumber або crossNumbers).
export async function GET(request: NextRequest) {
  try {
    const number = request.nextUrl.searchParams.get('number')?.trim() || '';
    const normalized = normalizePartNumber(number);
    if (!normalized) {
      return NextResponse.json({ image: null });
    }

    await connectToDatabase();

    // Спочатку точний збіг за нормалізованими полями (індексовані)
    let candidates = await Part.find({
      $or: [
        { normalizedManufacturerNumber: normalized },
        { normalizedCrossNumbers: normalized },
        { manufacturerNumber: number },
        { crossNumbers: number },
      ],
      'images.0': { $exists: true },
    })
      .select(PART_SELECT)
      .limit(5)
      .lean();

    // Fallback: гнучкий regex для старих записів без normalized*-полів
    if (candidates.length === 0) {
      const regex = buildFlexibleNumberRegex(normalized);
      candidates = await Part.find({
        $or: [
          { manufacturerNumber: regex },
          { crossNumbers: regex },
        ],
        'images.0': { $exists: true },
      })
        .select(PART_SELECT)
        .limit(5)
        .lean();
    }

    const part = candidates[0] || null;

    return NextResponse.json({
      images: (part?.images || []).slice(0, 2),
      itemNumber: part?.itemNumber || null,
      name: part?.nameUa || part?.name || null,
    });
  } catch (error) {
    console.error('Catalog image lookup error:', error);
    return NextResponse.json({ image: null }, { status: 500 });
  }
}
