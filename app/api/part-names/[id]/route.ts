import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';
import PartReference from '../../models/PartReference';
import {
  applyHierarchyToPartName,
  assertPartNameUnique,
  countPartReferencesForPartName,
  getDuplicateNameFields,
  toObjectId
} from '../../lib/classification';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();

    const resolvedParams = await params;
    const id = resolvedParams.id;

    const partName = await PartNameDirectory.findById(id);

    if (!partName) {
      return NextResponse.json({ error: 'Part name not found' }, { status: 404 });
    }

    return NextResponse.json(partName);
  } catch (error) {
    console.error('Error fetching part name:', error);
    return NextResponse.json({ error: 'Failed to fetch part name' }, { status: 500 });
  }
}

function legacyPartNameReferenceFilter(partName: any) {
  const names = [
    partName.nameUA,
    partName.nameRU,
    partName.alternativeNameUA,
    partName.alternativeNameRU
  ].filter(Boolean);

  if (names.length === 0) return null;

  const nameOr = names.map((name: string) => ({
    $or: [
      { nameUA: name },
      { nameRU: name },
      { alternativeNameUA: name },
      { alternativeNameRU: name }
    ]
  }));

  const and: Record<string, unknown>[] = [{ partNameId: null }, { $or: nameOr }];

  // Legacy-збіг має бути обмежений повною ієрархією, бо назви можуть повторюватись
  const componentScope: Record<string, unknown>[] = [];
  const componentId = toObjectId(partName.componentId);
  if (componentId) componentScope.push({ componentId });
  if (partName.component) componentScope.push({ component: partName.component });
  if (componentScope.length > 0) and.push({ $or: componentScope });

  const subgroupScope: Record<string, unknown>[] = [];
  const subgroupId = toObjectId(partName.subgroupId);
  if (subgroupId) subgroupScope.push({ subgroupId });
  if (partName.category) subgroupScope.push({ category: partName.category });
  if (subgroupScope.length > 0) and.push({ $or: subgroupScope });

  const groupScope: Record<string, unknown>[] = [];
  const groupId = toObjectId(partName.groupId);
  if (groupId) groupScope.push({ groupId });
  if (partName.group) groupScope.push({ group: partName.group });
  if (groupScope.length > 0) and.push({ $or: groupScope });

  return { $and: and };
}

function partNameReferenceFilter(partNameId: Types.ObjectId, partName: any) {
  const legacy = legacyPartNameReferenceFilter(partName);
  const or: Record<string, unknown>[] = [{ partNameId }];
  if (legacy) or.push(legacy);
  return { $or: or };
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();

    const resolvedParams = await params;
    const id = resolvedParams.id;
    const body = await request.json();

    const oldPartName = await PartNameDirectory.findById(id);
    if (!oldPartName) {
      return NextResponse.json({ error: 'Part name not found' }, { status: 404 });
    }

    const duplicateFields = getDuplicateNameFields(body);
    if (duplicateFields.length > 0) {
      return NextResponse.json(
        { error: `Назви не можуть повторюватись в одному записі: ${duplicateFields.join(', ')}` },
        { status: 400 }
      );
    }

    const hierarchy = await applyHierarchyToPartName(body);
    if (!hierarchy.ok) {
      return NextResponse.json({ error: hierarchy.error }, { status: 400 });
    }

    const uniqueCheck = await assertPartNameUnique(body, id);
    if (!uniqueCheck.ok) {
      return NextResponse.json({ error: uniqueCheck.error }, { status: 400 });
    }

    const updatedPartName = await PartNameDirectory.findByIdAndUpdate(id, body, { new: true, runValidators: true });
    if (!updatedPartName) {
      return NextResponse.json({ error: 'Part name not found' }, { status: 404 });
    }

    const partNameObjectId = new Types.ObjectId(id);
    const setFields: Record<string, unknown> = {
      partNameId: partNameObjectId,
      nameUA: updatedPartName.nameUA || '',
      alternativeNameUA: updatedPartName.alternativeNameUA || '',
      nameRU: updatedPartName.nameRU || '',
      alternativeNameRU: updatedPartName.alternativeNameRU || '',
      mountingSide: updatedPartName.mountingSide || '',
      groupId: toObjectId(updatedPartName.groupId),
      subgroupId: toObjectId(updatedPartName.subgroupId),
      componentId: toObjectId(updatedPartName.componentId),
      group: updatedPartName.group || '',
      category: updatedPartName.category || '',
      component: updatedPartName.component || '',
      updatedAt: new Date()
    };

    const syncResult = await PartReference.updateMany(
      partNameReferenceFilter(partNameObjectId, oldPartName),
      { $set: setFields }
    );

    return NextResponse.json({
      ...updatedPartName.toObject(),
      syncResults: [
        {
          fieldName: 'partName',
          matchedCount: syncResult.matchedCount,
          modifiedCount: syncResult.modifiedCount
        }
      ]
    });
  } catch (error: any) {
    console.error('Error updating part name:', error);
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'Назва вже існує в цьому ж рівні класифікації' }, { status: 400 });
    }
    return NextResponse.json({ error: error.message || 'Failed to update part name' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();

    const resolvedParams = await params;
    const id = resolvedParams.id;

    const partName = await PartNameDirectory.findById(id);
    if (!partName) {
      return NextResponse.json({ error: 'Part name not found' }, { status: 404 });
    }

    const partNameObjectId = new Types.ObjectId(id);
    const referencesCount = await countPartReferencesForPartName(partNameObjectId, partName);

    if (referencesCount > 0) {
      return NextResponse.json(
        {
          error: `Неможливо видалити найменування: воно використовується в ${referencesCount} номерах запчастин`,
          referencesCount
        },
        { status: 409 }
      );
    }

    await PartNameDirectory.findByIdAndDelete(id);

    return NextResponse.json({ message: 'Part name deleted successfully' });
  } catch (error) {
    console.error('Error deleting part name:', error);
    return NextResponse.json({ error: 'Failed to delete part name' }, { status: 500 });
  }
}
