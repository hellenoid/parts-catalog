import { NextResponse } from 'next/server';
import connectDB from '../lib/mongodb';
import Part from '../models/Part';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const normalizeSearchValue = (value: string) => {
  return value.replace(/[-\s]/g, '').toUpperCase();
};

export async function GET(request: Request) {
  console.log('GET /api/parts - Start');
  try {
    const { searchParams } = new URL(request.url);

    const searchTerm = searchParams.get('searchTerm');
    const brand = searchParams.get('brand');
    const model = searchParams.get('model');
    const part_name = searchParams.get('part_name');
    const limit = parseInt(searchParams.get('limit') || '20');
    const skip = parseInt(searchParams.get('skip') || '0');
    const inStock = searchParams.get('inStock');
    const noImages = searchParams.get('noImages');

    await connectDB();
    console.log('Connected to DB');

    // Базовий запит
    let query: any = { vin: { $exists: false } };

    if (part_name) {
      query.name = new RegExp(part_name, 'i');
    } else if (searchTerm) {
      const searchRegex = new RegExp(searchTerm.replace(/ /g, ''), 'i');
      query.name = searchRegex;
    }

    if (brand) {
      query.brand = brand;
    }

    if (model) {
      query.model = model;
    }

    if (inStock) {
      query.inStock = true;
    }

    if (noImages) {
      query.noImages = true;
    }

    if (searchParams.has('price')) {
      const price = parseFloat(searchParams.get('price') || '0');
      if (!isNaN(price)) {
        query.price = price;
      }
    }

    if (searchParams.has('manufacturerNumber')) {
      const value = searchParams.get('manufacturerNumber');
      if (value) {
        const searchRegex = new RegExp(normalizeSearchValue(value).split('').join('[-\\s]*'), 'i');
        query.manufacturerNumber = searchRegex;
      }
    }

    if (searchParams.has('crossNumbers')) {
      const value = searchParams.get('crossNumbers');
      if (value) {
        const searchRegex = new RegExp(normalizeSearchValue(value).split('').join('[-\\s]*'), 'i');
        query.crossNumbers = { $in: [searchRegex] };
      }
    }

    if (searchParams.has('numberSearch')) {
      const value = searchParams.get('numberSearch');
      if (value) {
        const searchRegex = new RegExp(normalizeSearchValue(value).split('').join('[-\\s]*'), 'i');
        query.$or = [
          { manufacturerNumber: searchRegex },
          { crossNumbers: { $in: [searchRegex] } }
        ];
      }
    }

    if (searchParams.has('itemNumber')) {
      const value = searchParams.get('itemNumber');
      if (value) {
        query.itemNumber = value.replace(/\D/g, '');
      }
    }

    if (searchParams.has('donorNumber')) {
      const value = searchParams.get('donorNumber');
      if (value) {
        query.donorNumber = new RegExp(value, 'i');
      }
    }

    const total = await Part.countDocuments(query);
    
    const parts = await Part.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    
    return new NextResponse(JSON.stringify({ 
      parts,
      total,
      hasMore: skip + parts.length < total
    }), { status: 200 });
  } catch (error) {
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при отриманні запчастин',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    await connectDB();
    
    if (body.crossNumbers) {
      body.normalizedCrossNumbers = body.crossNumbers.map(normalizeSearchValue);
    }
    if (body.manufacturerNumber) {
      body.manufacturerNumber = normalizeSearchValue(body.manufacturerNumber);
    }
    
    const part = await Part.create(body);
    return new NextResponse(JSON.stringify(part), { status: 201 });
  } catch (error) {
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при створенні запчастини',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), { status: 500 });
  }
} 