import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Category from '../../models/Category';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const category = await Category.findById(id);
    
    if (!category) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(category);
    
  } catch (error) {
    console.error('Error fetching category:', error);
    return NextResponse.json(
      { error: 'Failed to fetch category' },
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
    
    // Перевірка чи категорія вже існує (виключаючи поточну)
    const existingCategory = await Category.findOne({
      nameUA: body.nameUA,
      nameRU: body.nameRU,
      _id: { $ne: id }
    });
    
    if (existingCategory) {
      return NextResponse.json(
        { 
          error: `Категорія з назвами "${body.nameUA}" / "${body.nameRU}" вже існує`,
          existingCategory: {
            nameUA: existingCategory.nameUA,
            nameRU: existingCategory.nameRU
          }
        },
        { status: 400 }
      );
    }
    
    const category = await Category.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    if (!category) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      );
    }
    
    console.log(`✅ Оновлено категорію "${category.nameUA}" з sequenceNumber: ${category.sequenceNumber}`);
    
    return NextResponse.json(category);
    
  } catch (error: any) {
    console.error('Error updating category:', error);
    
    // Обробка помилок валідації MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json(
        { error: 'Категорія з такими назвами вже існує' },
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
      { error: error.message || 'Failed to update category' },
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
    
    const category = await Category.findByIdAndDelete(id);
    
    if (!category) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Category deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting category:', error);
    return NextResponse.json(
      { error: 'Failed to delete category' },
      { status: 500 }
    );
  }
}
