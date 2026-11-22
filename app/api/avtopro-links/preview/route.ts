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

    // Only use URL-extracted name if it's not just the manufacturer
    const urlExtractedName = extractNameFromAvtoproUrl(url, partNumber);
    const manufacturerToCheck = details.manufacturer || slugManufacturer;

    // Common manufacturer names that should not be used as product names
    const knownManufacturers = new Set([
      'volvo', 'vag', 'bmw', 'audi', 'mercedes', 'vw', ' Volkswagen',
      'ford', 'opel', 'chevrolet', 'toyota', 'nissan', 'honda', 'mazda',
      'kia', 'hyundai', 'mitsubishi', 'subaru', 'suzuki', 'renault',
      'peugeot', 'citroen', 'fiat', 'alfa', 'jeep', 'land rover',
      'skoda', 'seat', 'mini', 'porsche', 'jaguar', 'lexus', 'infiniti',
      'acura', 'genesis', 'ds', 'gaz', 'zaz', 'baz', 'kraz', 'lada',
      'isuzu', 'daf', 'man', 'scania', 'volvo', 'iveco', 'renault truck'
    ]);

    // Check if URL-extracted name looks like a manufacturer
    const looksLikeManufacturer = (
      urlExtractedName === urlExtractedName.toUpperCase() ||
      urlExtractedName.length <= 3 ||
      urlExtractedName.toLowerCase() === manufacturerToCheck.toLowerCase() ||
      knownManufacturers.has(urlExtractedName.toLowerCase())
    );

    const isValidUrlName = urlExtractedName && !looksLikeManufacturer;

    const name = details.name || (isValidUrlName ? urlExtractedName : '') || (partNumber ? await resolveOePartName(partNumber) : '');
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
