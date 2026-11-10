import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import AvtoproLink from '../../models/AvtoproLink';
import { requireToolsPermission } from '../../lib/require-tools-permission';
import {
  normalizeAvtoproUrl,
  normalizePartNumber,
  resolveAvtoproPartName,
  resolveOePartName
} from '../../lib/avtopro-link-utils';

interface AvtoproLinkInput {
  partNumber?: unknown;
  name?: unknown;
  url?: unknown;
}

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const authError = await requireToolsPermission(request);
  if (authError) return authError;

  try {
    await connect();

    const { id } = await params;
    const body = (await request.json()) as AvtoproLinkInput;
    const link = await AvtoproLink.findById(id);

    if (!link) {
      return NextResponse.json({ error: 'Avtopro link not found' }, { status: 404 });
    }

    if (body.partNumber !== undefined && typeof body.partNumber !== 'string') {
      return NextResponse.json({ error: 'Номер на запчастині має бути рядком' }, { status: 400 });
    }

    if (body.name !== undefined && body.name !== null && typeof body.name !== 'string') {
      return NextResponse.json({ error: 'Назва має бути рядком' }, { status: 400 });
    }

    if (body.url !== undefined && typeof body.url !== 'string') {
      return NextResponse.json({ error: 'Посилання має бути рядком' }, { status: 400 });
    }

    const partNumber = body.partNumber === undefined
      ? link.partNumber
      : (body.partNumber as string).trim();

    if (!partNumber) {
      return NextResponse.json({ error: 'Номер на запчастині є обов\'язковим' }, { status: 400 });
    }

    const url = body.url === undefined
      ? link.url
      : normalizeAvtoproUrl(body.url);

    if (body.url !== undefined && !url) {
      return NextResponse.json({ error: 'Вкажіть коректне посилання на avtopro.ua' }, { status: 400 });
    }

    const normalizedPartNumber = normalizePartNumber(partNumber);
    if (!normalizedPartNumber) {
      return NextResponse.json({ error: 'Номер на запчастині містить лише службові символи' }, { status: 400 });
    }

    if (normalizedPartNumber !== link.normalizedPartNumber) {
      const existingLink = await AvtoproLink.findOne({
        normalizedPartNumber,
        _id: { $ne: link._id }
      });

      if (existingLink) {
        return NextResponse.json(
          { error: `Номер запчастини "${existingLink.partNumber}" вже внесено` },
          { status: 409 }
        );
      }
    }

    const resolvedUrl = url || link.url;
    const linkDataChanged = partNumber !== link.partNumber || resolvedUrl !== link.url;
    let name = link.name;
    const hasNameField = Object.prototype.hasOwnProperty.call(body, 'name');

    if (hasNameField) {
      const providedName = typeof body.name === 'string' ? body.name.trim() : '';
      name = providedName
        || await resolveAvtoproPartName(partNumber, resolvedUrl)
        || await resolveOePartName(partNumber);
    } else if (linkDataChanged && !link.name) {
      name = await resolveAvtoproPartName(partNumber, resolvedUrl)
        || await resolveOePartName(partNumber);
    }

    link.partNumber = partNumber;
    link.normalizedPartNumber = normalizedPartNumber;
    link.name = name;
    link.url = resolvedUrl;

    await link.save();

    return NextResponse.json(link.toObject());
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: 'Номер запчастини вже внесено' },
        { status: 409 }
      );
    }

    console.error('Error updating avtopro link:', error);
    return NextResponse.json(
      { error: 'Failed to update avtopro link' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const authError = await requireToolsPermission(request);
  if (authError) return authError;

  try {
    await connect();

    const { id } = await params;
    const link = await AvtoproLink.findByIdAndDelete(id);

    if (!link) {
      return NextResponse.json({ error: 'Avtopro link not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Avtopro link deleted successfully' });
  } catch (error) {
    console.error('Error deleting avtopro link:', error);
    return NextResponse.json(
      { error: 'Failed to delete avtopro link' },
      { status: 500 }
    );
  }
}
