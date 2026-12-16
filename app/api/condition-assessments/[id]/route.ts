import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import ConditionAssessment from '../../models/ConditionAssessment';
import { requireToolsPermission } from '../../lib/require-tools-permission';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const authError = await requireToolsPermission(request, 'conditionAssessments');
  if (authError) return authError;

  try {
    await connect();

    const { id } = await params;
    const body = await request.json();

    const update: Record<string, unknown> = {};
    if (body.nameUA !== undefined) {
      const nameUA = typeof body.nameUA === 'string' ? body.nameUA.trim() : '';
      if (!nameUA) {
        return NextResponse.json(
          { error: 'Назва українською не може бути порожньою' },
          { status: 400 }
        );
      }
      const existing = await ConditionAssessment.findOne({
        nameUA,
        _id: { $ne: id },
      });
      if (existing) {
        return NextResponse.json(
          { error: `Оцінка "${nameUA}" вже існує` },
          { status: 409 }
        );
      }
      update.nameUA = nameUA;
    }
    if (body.nameRU !== undefined) {
      update.nameRU = typeof body.nameRU === 'string' ? body.nameRU.trim() : '';
    }
    if (body.isActive !== undefined) {
      update.isActive = Boolean(body.isActive);
    }
    if (body.sequenceNumber !== undefined) {
      update.sequenceNumber = Number(body.sequenceNumber) || 0;
    }

    const item = await ConditionAssessment.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    });

    if (!item) {
      return NextResponse.json({ error: 'Condition assessment not found' }, { status: 404 });
    }

    return NextResponse.json(item.toObject());
  } catch (error) {
    console.error('Error updating condition assessment:', error);
    if ((error as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: 'Оцінка з такою назвою вже існує' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: 'Failed to update condition assessment' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const authError = await requireToolsPermission(request, 'conditionAssessments');
  if (authError) return authError;

  try {
    await connect();

    const { id } = await params;
    const item = await ConditionAssessment.findByIdAndDelete(id);

    if (!item) {
      return NextResponse.json({ error: 'Condition assessment not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Condition assessment deleted successfully' });
  } catch (error) {
    console.error('Error deleting condition assessment:', error);
    return NextResponse.json(
      { error: 'Failed to delete condition assessment' },
      { status: 500 }
    );
  }
}
