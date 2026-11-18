import { NextRequest, NextResponse } from 'next/server';
import { requireToolsPermission } from '../../lib/require-tools-permission';
import {
  extractManufacturerFromAvtoproUrl,
  extractNameFromAvtoproUrl,
  normalizeAvtoproUrl,
  resolveAvtoproPartDetails,
  resolveOePartName
} from '../../lib/avtopro-link-utils';

export async function GET(request: NextRequest) {
  const authError = await requireToolsPermission(request);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(request.url);
    const partNumber = searchParams.get('partNumber')?.trim() || '';
    const url = normalizeAvtoproUrl(searchParams.get('url')?.trim() || '');

    if (!url) {
      return NextResponse.json({ error: 'Вкажіть коректне посилання на avtopro.ua' }, { status: 400 });
    }

    const slugManufacturer = extractManufacturerFromAvtoproUrl(url, partNumber);
    const details = await resolveAvtoproPartDetails(partNumber, url);

    const name = details.name || extractNameFromAvtoproUrl(url, partNumber) || (partNumber ? await resolveOePartName(partNumber) : '');
    const manufacturer = details.manufacturer || slugManufacturer;

    return NextResponse.json({ name, manufacturer });
  } catch (error) {
    console.error('Error resolving avtopro link preview:', error);
    return NextResponse.json(
      { error: 'Failed to resolve avtopro link preview' },
      { status: 500 }
    );
  }
}
