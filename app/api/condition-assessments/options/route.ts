import { NextResponse } from 'next/server';
import { connectToDatabase } from '../../lib/mongodb';
import ConditionAssessment from '../../models/ConditionAssessment';
import { ensureConditionAssessmentDictionary } from '../../lib/condition-assessments';

export const dynamic = 'force-dynamic';

// Публічний (для автентифікованих користувачів) список активних оцінок стану.
// Використовується каталогом та діалогами запчастин для підказок.
export async function GET() {
  try {
    const db = await connectToDatabase();
    // Довідник автоімпортує значення, що вже є в каталозі (напр., з Google Sheets)
    await ensureConditionAssessmentDictionary(db);

    const items = await ConditionAssessment.find({ isActive: { $ne: false } })
      .collation({ locale: 'uk', strength: 2 })
      .sort({ sequenceNumber: 1, nameUA: 1 })
      .select('nameUA nameRU')
      .lean();

    return NextResponse.json({ items });
  } catch (error) {
    console.error('Error fetching condition assessment options:', error);
    return NextResponse.json({ items: [] });
  }
}
