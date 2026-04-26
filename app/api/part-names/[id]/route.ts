import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const partName = await PartNameDirectory.findById(id);
    
    if (!partName) {
      return NextResponse.json(
        { error: 'Part name not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(partName);
    
  } catch (error) {
    console.error('Error fetching part name:', error);
    return NextResponse.json(
      { error: 'Failed to fetch part name' },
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
    
    const partName = await PartNameDirectory.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    if (!partName) {
      return NextResponse.json(
        { error: 'Part name not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(partName);
    
  } catch (error) {
    console.error('Error updating part name:', error);
    return NextResponse.json(
      { error: 'Failed to update part name' },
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
    
    const partName = await PartNameDirectory.findByIdAndDelete(id);
    
    if (!partName) {
      return NextResponse.json(
        { error: 'Part name not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Part name deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting part name:', error);
    return NextResponse.json(
      { error: 'Failed to delete part name' },
      { status: 500 }
    );
  }
}
