import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import BrandModel from '../../models/BrandModel';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const brandModel = await BrandModel.findById(id);
    
    if (!brandModel) {
      return NextResponse.json(
        { error: 'Brand/Model not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(brandModel);
    
  } catch (error) {
    console.error('Error fetching brand model:', error);
    return NextResponse.json(
      { error: 'Failed to fetch brand model' },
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
      const existingBrandModel = await BrandModel.findOne({
        _id: { $ne: id },
        name: body.name,
        type: body.type || 'brand',
        parentId: body.parentId || null
      });
      
      if (existingBrandModel) {
        return NextResponse.json(
          { error: `Brand/Model with name "${body.name}" already exists` },
          { status: 400 }
        );
      }
    }
    
    const brandModel = await BrandModel.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    if (!brandModel) {
      return NextResponse.json(
        { error: 'Brand/Model not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(brandModel);
    
  } catch (error) {
    console.error('Error updating brand model:', error);
    
    if (error instanceof Error && error.message.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Brand/Model with this name already exists' },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: 'Failed to update brand model' },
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
    
    const brandModel = await BrandModel.findByIdAndDelete(id);
    
    if (!brandModel) {
      return NextResponse.json(
        { error: 'Brand/Model not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Brand/Model deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting brand model:', error);
    return NextResponse.json(
      { error: 'Failed to delete brand model' },
      { status: 500 }
    );
  }
}
