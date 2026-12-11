import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartComponent from '../../models/PartComponent';
import { applyHierarchyToComponent, getNameValues, toObjectId } from '../../lib/classification';
import { getRequestAuthor } from '../../lib/report-author';

export async function POST(request: NextRequest) {
  try {
    await connect();

    const body = await request.json();
    const { components } = body;
    const author = await getRequestAuthor(request);

    if (!components || !Array.isArray(components)) {
      return NextResponse.json(
        { error: 'Invalid components data' },
        { status: 400 }
      );
    }

    let importedCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (const rawComponent of components) {
      try {
        const componentData = { ...rawComponent };
        if (!componentData.nameUA || !componentData.nameRU) {
          skippedCount++;
          continue;
        }

        const hierarchy = await applyHierarchyToComponent(componentData);
        if (!hierarchy.ok) {
          skippedCount++;
          errors.push({ nameUA: componentData.nameUA, error: hierarchy.error });
          continue;
        }

        const subgroupId = toObjectId(componentData.subgroupId);
        const names = getNameValues(componentData);
        const existingFilter: Record<string, any> = { subgroupId };
        if (names.length > 0) {
          existingFilter.$or = names.map((name) => ({
            $or: [{ nameUA: name }, { nameRU: name }]
          }));
        } else {
          existingFilter.nameUA = componentData.nameUA;
        }

        const existingComponent = await PartComponent.findOne(existingFilter);
        if (existingComponent) {
          skippedCount++;
          continue;
        }

        const component = new PartComponent({
          nameUA: componentData.nameUA,
          nameRU: componentData.nameRU,
          description: componentData.description || '',
          group: componentData.group || '',
          subgroup: componentData.subgroup || '',
          groupId: toObjectId(componentData.groupId),
          subgroupId,
          sequenceNumber: componentData.sequenceNumber || 0,
          ...author
        });

        await component.save();
        importedCount++;

      } catch (error: any) {
        errors.push({
          nameUA: rawComponent.nameUA,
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
    console.error('Error importing part components:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to import part components' },
      { status: 500 }
    );
  }
}
