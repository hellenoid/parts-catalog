import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import SiteSection from '../../models/SiteSection';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const siteSection = await SiteSection.findById(id);
    
    if (!siteSection) {
      return NextResponse.json(
        { error: 'Site section not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(siteSection);
    
  } catch (error) {
    console.error('Error fetching site section:', error);
    return NextResponse.json(
      { error: 'Failed to fetch site section' },
      { status: 500 }
    );
  }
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
    
    console.log('PUT /api/site-sections/[id] - отримано тіло:', body);
    
    // Перевіряємо унікальність назви (виключаючи поточний запис)
    if (body.name) {
      const existingSiteSection = await SiteSection.findOne({
        _id: { $ne: id },
        name: body.name
      });
      
      if (existingSiteSection) {
        return NextResponse.json(
          { error: `Site section with name "${body.name}" already exists` },
          { status: 400 }
        );
      }
    }
    
    // Явно вказуємо, що потрібно оновити всі поля, включаючи нові
    const updateData: any = { ...body };
    console.log('PUT /api/site-sections/[id] - дані для оновлення:', updateData);
    
    const siteSection = await SiteSection.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true, upsert: false }
    );
    
    console.log('PUT /api/site-sections/[id] - збережено:', siteSection);
    
    if (!siteSection) {
      return NextResponse.json(
        { error: 'Site section not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(siteSection);
    
  } catch (error) {
    console.error('Error updating site section:', error);
    
    if (error instanceof Error && error.message.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Site section with this name already exists' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'Failed to update site section' },
      { status: 500 }
    );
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
    
    const siteSection = await SiteSection.findByIdAndDelete(id);
    
    if (!siteSection) {
      return NextResponse.json(
        { error: 'Site section not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Site section deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting site section:', error);
    return NextResponse.json(
      { error: 'Failed to delete site section' },
      { status: 500 }
    );
  }
}