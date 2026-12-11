import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';
import {
  applyHierarchyToPartName,
  assertPartNameUnique,
  getNameValues,
  toObjectId
} from '../../lib/classification';
import { verifyToken } from '../../lib/auth';

export async function POST(request: NextRequest) {
  try {
    await connect();

    // Фіксуємо, хто виконав імпорт (для звіту по нових записах)
    let importedBy = '';
    let importedByName = '';
    const token = request.cookies.get('token')?.value;
    if (token) {
      const payload = await verifyToken(token);
      if (payload) {
        importedBy = (payload as any).userId || '';
        importedByName = (payload as any).name || '';
      }
    }

    const body = await request.json();
    const { partNames } = body;

    if (!partNames || !Array.isArray(partNames)) {
      return NextResponse.json(
        { error: 'Invalid data format' },
        { status: 400 }
      );
    }

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < partNames.length; i++) {
      const rawPartName = { ...partNames[i] };
      const label = rawPartName.nameUA || `рядок ${i + 1}`;
      try {
        if (!rawPartName.nameUA) {
          errors.push(`Пропущено рядок ${i + 1}: відсутня nameUA`);
          skippedCount++;
          continue;
        }

        const hierarchy = await applyHierarchyToPartName(rawPartName);
        if (!hierarchy.ok) {
          errors.push(`Помилка ієрархії для "${label}": ${hierarchy.error}`);
          skippedCount++;
          continue;
        }

        const uniqueCheck = await assertPartNameUnique(rawPartName);
        if (!uniqueCheck.ok) {
          errors.push(`Дублікат для "${label}": ${uniqueCheck.error}`);
          skippedCount++;
          continue;
        }

        rawPartName.nameUA = String(rawPartName.nameUA).trim();
        const componentId = toObjectId(rawPartName.componentId);
        const names = getNameValues(rawPartName);

        const existingFilter: Record<string, any> = { componentId };
        if (names.length > 0) {
          existingFilter.$or = names.map((name) => ({
            $or: [
              { nameUA: name },
              { nameRU: name },
              { alternativeNameUA: name },
              { alternativeNameRU: name }
            ]
          }));
        } else {
          existingFilter.nameUA = rawPartName.nameUA;
        }

        const existingPart = await PartNameDirectory.findOne(existingFilter);

        if (existingPart) {
          await PartNameDirectory.findByIdAndUpdate(existingPart._id, {
            ...rawPartName,
            updatedAt: new Date()
          });
          updatedCount++;
        } else {
          const newPartName = new PartNameDirectory({
            ...rawPartName,
            createdBy: importedBy,
            createdByName: importedByName
          });
          await newPartName.save();
          importedCount++;
        }
      } catch (error) {
        errors.push(`Помилка обробки "${label}": ${error instanceof Error ? error.message : 'Unknown error'}`);
        skippedCount++;
      }
    }

    return NextResponse.json({
      message: `Successfully processed ${partNames.length} part names`,
      imported: importedCount,
      updated: updatedCount,
      skipped: skippedCount,
      total: partNames.length,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('Import API error:', error);
    return NextResponse.json(
      { error: `Failed to import part names: ${error instanceof Error ? error.message : 'Unknown error'}` },
      { status: 500 }
    );
  }
}
