import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Year from '../../models/Year';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const year = await Year.findById(id);
    
    if (!year) {
      return NextResponse.json(
        { error: 'Year not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(year);
    
  } catch (error) {
    console.error('Error fetching year:', error);
    return NextResponse.json(
      { error: 'Failed to fetch year' },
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
    
    // Перевіряємо унікальність назви (виключаючи поточний запис)
    if (body.name) {
      const existingYear = await Year.findOne({
        _id: { $ne: id },
        name: body.name
      });
      
      if (existingYear) {
        return NextResponse.json(
          { error: `Year with name "${body.name}" already exists` },
          { status: 400 }
        );
      }
    }
    
    const year = await Year.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    if (!year) {
      return NextResponse.json(
        { error: 'Year not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(year);
    
  } catch (error) {
    console.error('Error updating year:', error);
    
    if (error instanceof Error && error.message.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Year with this name already exists' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'Failed to update year' },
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
    
    const year = await Year.findByIdAndDelete(id);
    
    if (!year) {
      return NextResponse.json(
        { error: 'Year not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Year deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting year:', error);
    return NextResponse.json(
      { error: 'Failed to delete year' },
      { status: 500 }
    );
  }
}