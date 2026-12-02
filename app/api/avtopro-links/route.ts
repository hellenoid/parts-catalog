import { NextRequest, NextResponse } from 'next/server';
import type { Filter } from 'mongodb';
import connect from '../lib/mongodb';
import AvtoproLink from '../models/AvtoproLink';
import type { IAvtoproLink } from '../models/AvtoproLink';
import { requireToolsPermission } from '../lib/require-tools-permission';
import {
  escapeRegExp,
  extractManufacturerFromAvtoproUrl,
  extractNameFromAvtoproUrl,
  normalizeAvtoproUrl,
  normalizePartNumber,
  resolveAvtoproPartDetails,
  resolveOePartName
} from '../lib/avtopro-link-utils';

interface AvtoproLinkInput {
  partNumber?: unknown;
  name?: unknown;
  manufacturer?: unknown;
  url?: unknown;
}

const MAX_LIMIT = 200;
const DEFAULT_LIMIT = 50;
type AvtoproLinkFilter = Filter<IAvtoproLink>;

function parsePage(value: string | null): number {
  const parsed = parseInt(value || '0', 10);
  return Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
}

function parseLimit(value: string | null): number {
  const parsed = parseInt(value || String(DEFAULT_LIMIT), 10);
  if (Number.isNaN(parsed) || parsed < 1) {
    return DEFAULT_LIMIT;
  }
  return Math.min(parsed, MAX_LIMIT);
}

export async function GET(request: NextRequest) {
  const authError = await requireToolsPermission(request, 'avtoproLinks');
  if (authError) return authError;

  try {
    await connect();

    const { searchParams } = new URL(request.url);
    const page = parsePage(searchParams.get('page'));
    const limit = parseLimit(searchParams.get('limit'));
    const search = searchParams.get('search')?.trim() || '';
    const exactPartNumber = searchParams.get('partNumber')?.trim() || '';

    const filters: AvtoproLinkFilter = {};

    if (exactPartNumber) {
      const normalizedExact = normalizePartNumber(exactPartNumber);
      if (normalizedExact) {
        filters.normalizedPartNumber = normalizedExact;
      }
    } else if (search) {
      const escapedSearch = escapeRegExp(search);
      const searchConditions: AvtoproLinkFilter[] = [
        { partNumber: { $regex: escapedSearch, $options: 'i' } },
        { name: { $regex: escapedSearch, $options: 'i' } },
        { manufacturer: { $regex: escapedSearch, $options: 'i' } },
        { url: { $regex: escapedSearch, $options: 'i' } }
      ];

      const normalizedSearch = normalizePartNumber(search);
      if (normalizedSearch) {
        searchConditions.push({
          normalizedPartNumber: { $regex: escapeRegExp(normalizedSearch), $options: 'i' }
        });
      }

      filters.$or = searchConditions;
    }

    const links = await AvtoproLink.find(filters)
      .sort({ createdAt: -1, _id: -1 })
      .skip(page * limit)
      .limit(limit);

    const totalCount = await AvtoproLink.countDocuments(filters);

    return NextResponse.json({
      links,
      totalCount,
      hasMore: (page + 1) * limit < totalCount
    });
  } catch (error) {
    console.error('Error fetching avtopro links:', error);
    return NextResponse.json(
      { error: 'Failed to fetch avtopro links' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authError = await requireToolsPermission(request, 'avtoproLinks');
  if (authError) return authError;

  try {
    await connect();

    const body = (await request.json()) as AvtoproLinkInput;
    const partNumber = typeof body.partNumber === 'string' ? body.partNumber.trim() : '';
    const url = typeof body.url === 'string' ? normalizeAvtoproUrl(body.url) : null;

    if (!partNumber) {
      return NextResponse.json({ error: 'Номер на запчастині є обов\'язковим' }, { status: 400 });
    }

    if (/\p{Script=Cyrillic}/u.test(partNumber)) {
      return NextResponse.json({ error: 'Номер на запчастині не може містити кирилицю' }, { status: 400 });
    }

    if (body.name !== undefined && body.name !== null && typeof body.name !== 'string') {
      return NextResponse.json({ error: 'Назва має бути рядком' }, { status: 400 });
    }

    if (body.manufacturer !== undefined && body.manufacturer !== null && typeof body.manufacturer !== 'string') {
      return NextResponse.json({ error: 'Виробник має бути рядком' }, { status: 400 });
    }

    if (!url) {
      return NextResponse.json({ error: 'Вкажіть коректне посилання на avtopro.ua' }, { status: 400 });
    }

    const normalizedPartNumber = normalizePartNumber(partNumber);
    if (!normalizedPartNumber) {
      return NextResponse.json({ error: 'Номер на запчастині містить лише службові символи' }, { status: 400 });
    }

    const existingLink = await AvtoproLink.findOne({ normalizedPartNumber });
    if (existingLink) {
      return NextResponse.json(
        { error: `Номер запчастини "${existingLink.partNumber}" вже внесено` },
        { status: 409 }
      );
    }

    const providedName = typeof body.name === 'string' ? body.name.trim() : '';
    const providedManufacturer = typeof body.manufacturer === 'string' ? body.manufacturer.trim() : '';
    const slugManufacturer = extractManufacturerFromAvtoproUrl(url, partNumber);
    const slugName = extractNameFromAvtoproUrl(url, partNumber);
    const needsPageLookup = !providedName || !providedManufacturer;
    const details = needsPageLookup
      ? await resolveAvtoproPartDetails(partNumber, url)
      : { name: '', manufacturer: '' };

    const name = providedName
      || details.name
      || slugName
      || await resolveOePartName(partNumber);
    const manufacturer = providedManufacturer || details.manufacturer || slugManufacturer;

    const link = new AvtoproLink({
      partNumber,
      normalizedPartNumber,
      name,
      manufacturer,
      url
    });

    await link.save();

    return NextResponse.json(link.toObject(), { status: 201 });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: 'Номер запчастини вже внесено' },
        { status: 409 }
      );
    }

    console.error('Error creating avtopro link:', error);
    return NextResponse.json(
      { error: 'Failed to create avtopro link' },
      { status: 500 }
    );
  }
}
