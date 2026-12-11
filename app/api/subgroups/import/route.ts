import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Subgroup from '../../models/Subgroup';
import { applyHierarchyToSubgroup, getNameValues, toObjectId } from '../../lib/classification';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();

    const body = await request.json();
    const { subgroups } = body;
    const author = await getRequestAuthor(request);

    if (!subgroups || !Array.isArray(subgroups)) {
      return NextResponse.json(
        { error: 'Invalid subgroups data' },
        { status: 400 }
      );
    }

    let importedCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (const rawSubgroup of subgroups) {
      try {
        const subgroupData = { ...rawSubgroup };
        const hierarchy = await applyHierarchyToSubgroup(subgroupData);
        if (!hierarchy.ok) {
          skippedCount++;
          errors.push({ nameUA: subgroupData.nameUA, error: hierarchy.error });
          continue;
        }

        const groupId = toObjectId(subgroupData.groupId);
        const names = getNameValues(subgroupData);
        const existingFilter: Record<string, any> = { groupId };
        if (names.length > 0) {
          existingFilter.$or = names.map((name) => ({
            $or: [{ nameUA: name }, { nameRU: name }]
          }));
        } else {
          existingFilter.nameUA = subgroupData.nameUA;
        }

        const existingSubgroup = await Subgroup.findOne(existingFilter);
        if (existingSubgroup) {
          skippedCount++;
          continue;
        }

        const subgroup = new Subgroup({
          nameUA: subgroupData.nameUA,
          nameRU: subgroupData.nameRU,
          description: subgroupData.description || '',
          category: subgroupData.category || '',
          groupId,
          sequenceNumber: subgroupData.sequenceNumber || 0,
          ...author
        });

        await subgroup.save();
        importedCount++;

      } catch (error: any) {
        errors.push({
          nameUA: rawSubgroup.nameUA,
          error: error.message
        });
      }
    }

    return NextResponse.json({
      message: `Імпорт завершено. Імпортовано: ${importedCount}, Пропущено: ${skippedCount}`,
      importedCount,
      skippedCount,
      errors: errors.slice(0, 10)
    });

  } catch (error: any) {
    console.error('Error importing subgroups:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to import subgroups' },
      { status: 500 }
    );
  }
}
