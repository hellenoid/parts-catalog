import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connect from '../../../lib/mongodb';
import PartComponent from '../../models/PartComponent';
import PartNameDirectory from '../../models/PartNameDirectory';
import PartReference from '../../models/PartReference';
import { applyHierarchyToComponent, assertScopedNameUnique, toObjectId } from '../../lib/classification';

function legacyComponentFilter(componentId: Types.ObjectId, component: any) {
  const names = [component.nameUA, component.nameRU].filter(Boolean);
  return {
    $or: [
      { componentId },
      {
        componentId: { $exists: false },
        component: { $in: names },
        category: component.subgroup,
        group: component.group
      }
    ]
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();

    const resolvedParams = await params;
    const id = resolvedParams.id;

    const component = await PartComponent.findById(id);

    if (!component) {
      return NextResponse.json({ error: 'Part component not found' }, { status: 404 });
    }

    return NextResponse.json(component);
  } catch (error) {
    console.error('Error fetching part component:', error);
    return NextResponse.json({ error: 'Failed to fetch part component' }, { status: 500 });
  }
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
    if (!body.groupId && !body.group && !body.subgroupId && !body.subgroup) {
      missingFields.push('Батьківська класифікація');
    }

    if (missingFields.length > 0) {
      return NextResponse.json(
        { error: `Заповніть обов'язкові поля: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }

    const currentComponent = await PartComponent.findById(id);
    if (!currentComponent) {
      return NextResponse.json({ error: 'Запчастину не знайдено' }, { status: 404 });
    }

    const hierarchy = await applyHierarchyToComponent(body);
    if (!hierarchy.ok) {
      return NextResponse.json({ error: hierarchy.error }, { status: 400 });
    }

    const uniqueCheck = await assertScopedNameUnique(
      PartComponent,
      body,
      { idField: 'subgroupId', id: hierarchy.subgroup.id, nameField: 'subgroup', name: hierarchy.subgroup.nameUA },
      id
    );
    if (!uniqueCheck.ok) {
      return NextResponse.json({ error: uniqueCheck.error }, { status: 400 });
    }

    const oldSubgroupId = toObjectId(currentComponent.subgroupId);
    const oldGroupId = toObjectId(currentComponent.groupId);
    const nameChanged = currentComponent.nameUA !== body.nameUA || currentComponent.nameRU !== body.nameRU;
    const parentChanged =
      !oldSubgroupId?.equals(hierarchy.subgroup.id as Types.ObjectId) ||
      !oldGroupId?.equals(hierarchy.group.id as Types.ObjectId);

    const updatedComponent = await PartComponent.findByIdAndUpdate(id, body, { new: true, runValidators: true });
    if (!updatedComponent) {
      return NextResponse.json({ error: 'Запчастину не знайдено' }, { status: 404 });
    }

    if (nameChanged || parentChanged) {
      const componentObjectId = new Types.ObjectId(id);
      const setFields: Record<string, unknown> = {
        componentId: componentObjectId,
        updatedAt: new Date()
      };

      if (nameChanged) setFields.component = body.nameUA;
      if (parentChanged) {
        setFields.subgroupId = hierarchy.subgroup.id;
        setFields.groupId = hierarchy.group.id;
        setFields.category = hierarchy.subgroup.nameUA;
        setFields.group = hierarchy.group.nameUA;
      }

      const filter = legacyComponentFilter(componentObjectId, currentComponent);
      const [partNameResult, partRefResult] = await Promise.all([
        PartNameDirectory.updateMany(filter, { $set: setFields }),
        PartReference.updateMany(filter, { $set: setFields })
      ]);

      console.log(`🔄 Оновлено ${partNameResult.modifiedCount} part-names та ${partRefResult.modifiedCount} part-references для component ${id}`);
    }

    return NextResponse.json(updatedComponent);
  } catch (error: any) {
    console.error('Error updating part component:', error);

    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'Запчастина з такими назвами вже існує в цій підгрупі.' }, { status: 400 });
    }

    return NextResponse.json({ error: error.message || 'Failed to update part component' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();

    const { id } = await params;
    const component = await PartComponent.findById(id);

    if (!component) {
      return NextResponse.json({ error: 'Запчастину не знайдено' }, { status: 404 });
    }

    const componentObjectId = new Types.ObjectId(id);
    const filter = legacyComponentFilter(componentObjectId, component);

    const [namesCount, referencesCount] = await Promise.all([
      PartNameDirectory.countDocuments(filter),
      PartReference.countDocuments(filter)
    ]);
    const totalCount = namesCount + referencesCount;

    if (totalCount > 0) {
      return NextResponse.json(
        {
          error: `Неможливо видалити запчастину: вона використовується в ${totalCount} записах`,
          referencesCount: totalCount
        },
        { status: 409 }
      );
    }

    const deletedComponent = await PartComponent.findByIdAndDelete(id);

    return NextResponse.json({
      message: 'Запчастину видалено успішно',
      deletedComponent
    });
  } catch (error: any) {
    console.error('Error deleting part component:', error);
    return NextResponse.json({ error: error.message || 'Failed to delete part component' }, { status: 500 });
  }
}
