import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import AvtoproLink from '../../models/AvtoproLink';
import { requireToolsPermission } from '../../lib/require-tools-permission';
import {
  extractManufacturerFromAvtoproUrl,
  extractNameFromAvtoproUrl,
  normalizeAvtoproUrl,
  normalizePartNumber,
  resolveAvtoproPartDetails,
  resolveOePartName
} from '../../lib/avtopro-link-utils';

interface AvtoproLinkInput {
  partNumber?: unknown;
  name?: unknown;
  manufacturer?: unknown;
  url?: unknown;
}

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const authError = await requireToolsPermission(request, 'avtoproLinks');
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

    if (body.manufacturer !== undefined && body.manufacturer !== null && typeof body.manufacturer !== 'string') {
      return NextResponse.json({ error: 'Виробник має бути рядком' }, { status: 400 });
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

    if (/\p{Script=Cyrillic}/u.test(partNumber)) {
      return NextResponse.json({ error: 'Номер на запчастині не може містити кирилицю' }, { status: 400 });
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
    const hasNameField = Object.prototype.hasOwnProperty.call(body, 'name');
    const hasManufacturerField = Object.prototype.hasOwnProperty.call(body, 'manufacturer');
    const providedName = hasNameField && typeof body.name === 'string' ? body.name.trim() : '';
    const providedManufacturer = hasManufacturerField && typeof body.manufacturer === 'string'
      ? body.manufacturer.trim()
      : '';
    const slugManufacturer = extractManufacturerFromAvtoproUrl(resolvedUrl, partNumber);
    const slugName = extractNameFromAvtoproUrl(resolvedUrl, partNumber);

    const shouldResolveName = hasNameField
      ? !providedName
      : linkDataChanged && !link.name;
    const shouldResolveManufacturer = hasManufacturerField
      ? !providedManufacturer
      : linkDataChanged && !link.manufacturer;

    // Назва першочергово береться з довідника part-references
    const oeName = shouldResolveName && !providedName
      ? await resolveOePartName(partNumber)
      : '';

    const details = (shouldResolveName && !oeName) || shouldResolveManufacturer
      ? await resolveAvtoproPartDetails(partNumber, resolvedUrl)
      : { name: '', manufacturer: '' };

    let name = link.name;
    let nameSource = link.nameSource || '';
    if (hasNameField) {
      if (providedName) {
        name = providedName;
        nameSource = 'manual';
      } else {
        name = oeName || details.name || slugName;
        nameSource = oeName ? 'oe' : name ? 'avtopro' : '';
      }
    } else if (linkDataChanged && !link.name) {
      name = oeName || details.name || slugName;
      nameSource = oeName ? 'oe' : name ? 'avtopro' : '';
    }

    let manufacturer = link.manufacturer || '';
    if (hasManufacturerField) {
      manufacturer = providedManufacturer || details.manufacturer || slugManufacturer;
    } else if (linkDataChanged && !manufacturer) {
      manufacturer = details.manufacturer || slugManufacturer;
    }

    link.partNumber = partNumber;
    link.normalizedPartNumber = normalizedPartNumber;
    link.name = name;
    link.nameSource = nameSource;
    link.manufacturer = manufacturer;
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
  const authError = await requireToolsPermission(request, 'avtoproLinks');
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
