import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connect from '../../../lib/mongodb';
import Subgroup from '../../models/Subgroup';
import PartReference from '../../models/PartReference';
import PartNameDirectory from '../../models/PartNameDirectory';
import PartComponent from '../../models/PartComponent';
import { applyHierarchyToSubgroup, assertScopedNameUnique, toObjectId } from '../../lib/classification';

function legacyOrIdFilter(idField: string, id: Types.ObjectId, legacyField: string, legacyValues: string[]) {
  return {
    $or: [
      { [idField]: id },
      {
        [idField]: { $exists: false },
        [legacyField]: { $in: legacyValues }
      }
    ]
  };
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();

    const body = await request.json();
    const { id } = await params;

    const missingFields = [];
    if (!body.nameUA) missingFields.push('Назва UA');
    if (!body.nameRU) missingFields.push('Назва RU');

    if (missingFields.length > 0) {
      return NextResponse.json(
        { error: `Заповніть обов'язкові поля: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }

    const currentSubgroup = await Subgroup.findById(id);
    if (!currentSubgroup) {
      return NextResponse.json({ error: 'Підгрупу не знайдено' }, { status: 404 });
    }

    const hierarchy = await applyHierarchyToSubgroup(body);
    if (!hierarchy.ok) {
      return NextResponse.json({ error: hierarchy.error }, { status: 400 });
    }

    const subgroupObjectId = new Types.ObjectId(id);
    const uniqueCheck = await assertScopedNameUnique(
      Subgroup,
      body,
      { idField: 'groupId', id: hierarchy.group.id, nameField: 'category', name: hierarchy.group.nameUA },
      id
    );
    if (!uniqueCheck.ok) {
      return NextResponse.json({ error: uniqueCheck.error }, { status: 400 });
    }

    const oldGroupId = toObjectId(currentSubgroup.groupId);
    const oldNameUA = currentSubgroup.nameUA;
    const oldNameRU = currentSubgroup.nameRU;
    const nameChanged = oldNameUA !== body.nameUA || oldNameRU !== body.nameRU;
    const groupChanged = !oldGroupId?.equals(hierarchy.group.id as Types.ObjectId);

    const updatedSubgroup = await Subgroup.findByIdAndUpdate(id, body, { new: true, runValidators: true });
    if (!updatedSubgroup) {
      return NextResponse.json({ error: 'Підгрупу не знайдено' }, { status: 404 });
    }

    if (nameChanged || groupChanged) {
      const oldNames = [oldNameUA, oldNameRU].filter(Boolean);
      const componentSet: Record<string, unknown> = { updatedAt: new Date() };
      const childSet: Record<string, unknown> = { updatedAt: new Date() };

      if (nameChanged) {
        componentSet.subgroup = body.nameUA;
        childSet.category = body.nameUA;
      }
      if (groupChanged) {
        componentSet.groupId = hierarchy.group.id;
        componentSet.group = hierarchy.group.nameUA;
        childSet.groupId = hierarchy.group.id;
        childSet.group = hierarchy.group.nameUA;
      }

      const partComponentFilter = legacyOrIdFilter('subgroupId', subgroupObjectId, 'subgroup', oldNames);
      const partNameFilter = legacyOrIdFilter('subgroupId', subgroupObjectId, 'category', oldNames);
      const partReferenceFilter = legacyOrIdFilter('subgroupId', subgroupObjectId, 'category', oldNames);

      const [componentResult, partNameResult, partRefResult] = await Promise.all([
        PartComponent.updateMany(partComponentFilter, { $set: componentSet }),
        PartNameDirectory.updateMany(partNameFilter, { $set: childSet }),
        PartReference.updateMany(partReferenceFilter, { $set: childSet })
      ]);

      console.log(`🔄 Оновлено text cache/ID: ${componentResult.modifiedCount} components, ${partNameResult.modifiedCount} part-names, ${partRefResult.modifiedCount} part-references для підгрупи ${id}`);
    }

    return NextResponse.json(updatedSubgroup);
  } catch (error: any) {
    console.error('Error updating subgroup:', error);

    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'Підгрупа з такими назвами вже існує в цій групі.' }, { status: 400 });
    }

    return NextResponse.json({ error: error.message || 'Failed to update subgroup' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();

    const { id } = await params;
    const subgroup = await Subgroup.findById(id);

    if (!subgroup) {
      return NextResponse.json({ error: 'Підгрупу не знайдено' }, { status: 404 });
    }

    const subgroupObjectId = new Types.ObjectId(id);
    const names = [subgroup.nameUA, subgroup.nameRU].filter(Boolean);
    const legacyFilter = {
      subgroupId: { $exists: false },
      category: { $in: names }
    };

    const [referencesCount, componentsCount, partNamesCount] = await Promise.all([
      PartReference.countDocuments({ $or: [{ subgroupId: subgroupObjectId }, legacyFilter] }),
      PartComponent.countDocuments({
        $or: [
          { subgroupId: subgroupObjectId },
          { subgroupId: { $exists: false }, subgroup: { $in: names } }
        ]
      }),
      PartNameDirectory.countDocuments({
        $or: [
          { subgroupId: subgroupObjectId },
          { subgroupId: { $exists: false }, category: { $in: names } }
        ]
      })
    ]);

    const totalCount = referencesCount + componentsCount + partNamesCount;
    if (totalCount > 0) {
      return NextResponse.json(
        {
          error: `Неможливо видалити підгрупу: вона використовується в ${totalCount} записах`,
          referencesCount: totalCount
        },
        { status: 409 }
      );
    }

    const deletedSubgroup = await Subgroup.findByIdAndDelete(id);

    return NextResponse.json({
      message: 'Підгрупу видалено успішно',
      deletedSubgroup
    });
  } catch (error: any) {
    console.error('Error deleting subgroup:', error);
    return NextResponse.json({ error: error.message || 'Failed to delete subgroup' }, { status: 500 });
  }
}
