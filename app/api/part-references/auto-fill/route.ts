import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';
import { applyPartNameToReference, toObjectId } from '../../lib/classification';

// Backfill ID-зв'язків та відсутніх класифікаційних даних для наявних записів
export async function POST(request: NextRequest) {
  try {
    await connect();

    // Знаходимо всі запчастини без partNameId або з відсутніми класифікаційними полями
    const partsToUpdate = await PartReference.find({
      $or: [
        { partNameId: { $exists: false } },
        { partNameId: null },
        { alternativeNameUA: { $exists: false } },
        { alternativeNameUA: '' },
        { nameRU: { $exists: false } },
        { nameRU: '' },
        { category: { $exists: false } },
        { category: '' },
        { group: { $exists: false } },
        { group: '' },
        { component: { $exists: false } },
        { component: '' }
      ]
    });

    let updatedCount = 0;
    let filledCount = 0;
    const errors: string[] = [];

    for (const part of partsToUpdate) {
      try {
        const data = part.toObject() as Record<string, any>;
        const result = await applyPartNameToReference(data);

        const hasNewData =
          result.ok ||
          (data.partNameId && !part.partNameId) ||
          (data.alternativeNameUA && !part.alternativeNameUA) ||
          (data.nameRU && !part.nameRU) ||
          (data.category && !part.category) ||
          (data.group && !part.group) ||
          (data.component && !part.component) ||
          (toObjectId(data.groupId) && !toObjectId(part.groupId)) ||
          (toObjectId(data.subgroupId) && !toObjectId(part.subgroupId)) ||
          (toObjectId(data.componentId) && !toObjectId(part.componentId));

        if (hasNewData) {
          await PartReference.findByIdAndUpdate(part._id, data);
          filledCount++;
        }

        updatedCount++;
      } catch (error) {
        errors.push(`Помилка обробки ${part.partNumber || part._id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    return NextResponse.json({
      message: 'Auto-fill completed',
      totalChecked: updatedCount,
      filled: filledCount,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to auto-fill part references' },
      { status: 500 }
    );
  }
}
