import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import { requireToolsPermission } from '../../lib/require-tools-permission';
import {
  extractManufacturerFromAvtoproUrl,
  extractNameFromAvtoproUrl,
  extractPartNumberFromAvtoproUrl,
  normalizeAvtoproUrl,
  resolveAvtoproPartDetails,
  resolveOePartName
} from '../../lib/avtopro-link-utils';

export async function GET(request: NextRequest) {
  const authError = await requireToolsPermission(request, 'avtoproLinks');
  if (authError) return authError;

  try {
    await connect();

    const { searchParams } = new URL(request.url);
    const providedPartNumber = searchParams.get('partNumber')?.trim() || '';
    const url = normalizeAvtoproUrl(searchParams.get('url')?.trim() || '');
    const extractedPartNumber = url ? extractPartNumberFromAvtoproUrl(url) : '';
    const partNumber = providedPartNumber || extractedPartNumber;

    if (!url && !partNumber) {
      return NextResponse.json(
        { error: 'Вкажіть номер на запчастині або посилання на avtopro.ua' },
        { status: 400 }
      );
    }

    const slugManufacturer = url ? extractManufacturerFromAvtoproUrl(url, partNumber) : '';
    const details = url
      ? await resolveAvtoproPartDetails(partNumber, url)
      : { name: '', manufacturer: '' };

    // Only use URL-extracted name if it's not just the manufacturer
    const urlExtractedName = url ? extractNameFromAvtoproUrl(url, partNumber) : '';
    const manufacturerToCheck = details.manufacturer || slugManufacturer;

    // Common manufacturer names that should not be used as product names
    const knownManufacturers = new Set([
      'volvo', 'vag', 'bmw', 'audi', 'mercedes', 'vw', 'volkswagen',
      'ford', 'opel', 'chevrolet', 'toyota', 'nissan', 'honda', 'mazda',
      'kia', 'hyundai', 'mitsubishi', 'subaru', 'suzuki', 'renault',
      'peugeot', 'citroen', 'fiat', 'alfa', 'jeep', 'land rover',
      'skoda', 'seat', 'mini', 'porsche', 'jaguar', 'lexus', 'infiniti',
      'acura', 'genesis', 'ds', 'gaz', 'zaz', 'baz', 'kraz', 'lada',
      'isuzu', 'daf', 'man', 'scania', 'iveco', 'renault truck'
    ]);

    // Check if URL-extracted name looks like a manufacturer
    const looksLikeManufacturer = (
      urlExtractedName === urlExtractedName.toUpperCase() ||
      urlExtractedName.length <= 3 ||
      urlExtractedName.toLowerCase() === manufacturerToCheck.toLowerCase() ||
      knownManufacturers.has(urlExtractedName.toLowerCase())
    );

    const isValidUrlName = urlExtractedName && !looksLikeManufacturer;

    // Назва першочергово береться з довідника part-references
    const oeName = partNumber ? await resolveOePartName(partNumber) : '';
    const name = oeName || details.name || (isValidUrlName ? urlExtractedName : '');
    const manufacturer = details.manufacturer || slugManufacturer;

    return NextResponse.json(
      { name, manufacturer, partNumber },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      }
    );
  } catch (error) {
    console.error('Error resolving avtopro link preview:', error);
    return NextResponse.json(
      { error: 'Failed to resolve avtopro link preview' },
      { status: 500 }
    );
  }
}
