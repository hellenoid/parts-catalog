import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Group from '../../models/Group';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const group = await Group.findById(id);
    
    if (!group) {
      return NextResponse.json(
        { error: 'Group not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(group);
    
  } catch (error) {
    console.error('Error fetching group:', error);
    return NextResponse.json(
      { error: 'Failed to fetch group' },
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
    
    // Валідація обов'язкових полів
    const missingFields = [];
    if (!body.nameUA) missingFields.push('Назва UA');
    if (!body.nameRU) missingFields.push('Назва RU');
    
    if (missingFields.length > 0) {
      return NextResponse.json(
        { error: `Заповніть обов'язкові поля: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }
    
    // Перевірка чи група вже існує (виключаючи поточну)
    const existingGroup = await Group.findOne({
      $or: [
        { nameUA: body.nameUA, _id: { $ne: id } },
        { nameRU: body.nameRU, _id: { $ne: id } }
      ]
    });
    
    if (existingGroup) {
      return NextResponse.json(
        { 
          error: `Група з назвами "${body.nameUA}" / "${body.nameRU}" вже існує`,
          existingGroup: {
            nameUA: existingGroup.nameUA,
            nameRU: existingGroup.nameRU
          }
        },
        { status: 400 }
      );
    }
    
    const group = await Group.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    if (!group) {
      return NextResponse.json(
        { error: 'Group not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(group);
    
  } catch (error: any) {
    console.error('Error updating group:', error);
    
    // Обробка помилок валідації MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json(
        { error: 'Група з такими назвами вже існує' },
        { status: 400 }
      );
    }
    
    // Обробка помилок валідації Mongoose
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map((err: any) => err.message);
      return NextResponse.json(
        { error: `Помилка валідації: ${validationErrors.join(', ')}` },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: error.message || 'Failed to update group' },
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
    
    const group = await Group.findByIdAndDelete(id);
    
    if (!group) {
      return NextResponse.json(
        { error: 'Group not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Group deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting group:', error);
    return NextResponse.json(
      { error: 'Failed to delete group' },
      { status: 500 }
    );
  }
}
