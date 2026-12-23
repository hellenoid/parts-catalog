import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '../lib/mongodb';
import ConditionAssessment from '../models/ConditionAssessment';
import { requireToolsPermission } from '../lib/require-tools-permission';
import { getRequestAuthor } from '../lib/report-author';
import { ensureConditionAssessmentDictionary } from '../lib/condition-assessments';

export async function GET(request: NextRequest) {
  const authError = await requireToolsPermission(request, 'conditionAssessments');
  if (authError) return authError;

  try {
    const db = await connectToDatabase();
    // Довідник автоімпортує значення, що вже є в каталозі (напр., з Google Sheets)
    await ensureConditionAssessmentDictionary(db);

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const includeInactive = searchParams.get('includeInactive') === 'true';

    const filters: Record<string, unknown> = {
      // На сторінці управління — лише значення, додані користувачем.
      // Автоімпортовані з каталогу (Google Sheets) лишаються в довіднику для перекладів.
      isAutoImported: { $ne: true },
    };
    if (!includeInactive) {
      filters.isActive = true;
    }
    if (search) {
      filters.$or = [
        { nameUA: { $regex: search, $options: 'i' } },
        { nameRU: { $regex: search, $options: 'i' } },
      ];
    }

    const items = await ConditionAssessment.find(filters)
      .collation({ locale: 'uk', strength: 2 })
      .sort({ sequenceNumber: 1, nameUA: 1 });

    return NextResponse.json({ items });
  } catch (error) {
    console.error('Error fetching condition assessments:', error);
    return NextResponse.json(
      { error: 'Failed to fetch condition assessments' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authError = await requireToolsPermission(request, 'conditionAssessments');
  if (authError) return authError;

  try {
    await connectToDatabase();

    const body = await request.json();

    const nameUA = typeof body.nameUA === 'string' ? body.nameUA.trim() : '';
    if (!nameUA) {
      return NextResponse.json(
        { error: 'Назва українською є обов\'язковою' },
        { status: 400 }
      );
    }

    const nameRU = typeof body.nameRU === 'string' ? body.nameRU.trim() : '';

    const existing = await ConditionAssessment.findOne({ nameUA });
    if (existing) {
      // Якщо запис створено автоімпортом із каталогу — «привласнюємо» його
      // користувачу, щоб він з'явився на сторінці управління.
      if (existing.isAutoImported) {
        existing.isAutoImported = false;
        existing.nameRU = nameRU || undefined;
        existing.isActive = body.isActive !== false;
        Object.assign(existing, await getRequestAuthor(request));
        await existing.save();
        return NextResponse.json(existing.toObject(), { status: 200 });
      }
      return NextResponse.json(
        { error: `Оцінка "${nameUA}" вже існує` },
        { status: 409 }
      );
    }

    const maxOrder = await ConditionAssessment.findOne(
      { sequenceNumber: { $gt: 0 } },
      {},
      { sort: { sequenceNumber: -1 } }
    );

    const item = new ConditionAssessment({
      nameUA,
      nameRU: nameRU || undefined,
      isActive: body.isActive !== false,
      sequenceNumber: maxOrder ? maxOrder.sequenceNumber + 1 : 1,
      ...(await getRequestAuthor(request)),
    });
    await item.save();

    return NextResponse.json(item.toObject(), { status: 201 });
  } catch (error) {
    console.error('Error creating condition assessment:', error);
    if ((error as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: 'Оцінка з такою назвою вже існує' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: 'Failed to create condition assessment' },
      { status: 500 }
    );
  }
}
