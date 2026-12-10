import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';
import PartNameDirectory from '../../models/PartNameDirectory';
import { findPartNumberConflict } from '../../lib/part-reference-enrichment';

// Функція для автоматичного заповнення відсутніх даних
async function autoFillMissingData(partData: any) {
  console.log('PUT autoFillMissingData input:', JSON.stringify(partData, null, 2));
  
  // Якщо є назва UA, спробуємо знайти відповідні дані в довіднику
  if (partData.nameUA && !partData.alternativeNameUA) {
    const partName = await PartNameDirectory.findOne({ nameUA: partData.nameUA });
    if (partName) {
      partData.alternativeNameUA = partName.alternativeNameUA || '';
      partData.nameRU = partName.nameRU || '';
      partData.alternativeNameRU = partName.alternativeNameRU || '';
      partData.category = partName.category || '';
      partData.group = partName.group || '';
      partData.component = partName.component || '';
      partData.mountingSide = partName.mountingSide || '';
    }
  }

  // Якщо назва вказана, але запчастина не заповнена - дозаповнюємо з довідника
  if (partData.nameUA && !partData.component) {
    const partName = await PartNameDirectory.findOne({ nameUA: partData.nameUA });
    if (partName) {
      partData.component = partName.component || '';
    }
  }
  
  // Перевіряємо compatibleCars
  if (partData.compatibleCars && typeof partData.compatibleCars === 'string') {
    console.log('PUT autoFillMissingData compatibleCars length:', partData.compatibleCars.length);
    console.log('PUT autoFillMissingData compatibleCars preview:', partData.compatibleCars.substring(0, 100));
  }
  
  console.log('PUT autoFillMissingData output:', JSON.stringify(partData, null, 2));
  return partData;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const partReference = await PartReference.findById(id);
    
    if (!partReference) {
      return NextResponse.json(
        { error: 'Part reference not found' },
        { status: 404 }
      );
    }
    
    console.log('GET part reference:', {
      id: partReference._id,
      partNumber: partReference.partNumber,
      hasCompatibleCars: 'compatibleCars' in partReference,
      compatibleCars: partReference.compatibleCars,
      allFields: Object.keys(partReference.toObject())
    });
    
    return NextResponse.json(partReference);
    
  } catch (error) {
    console.error('Error fetching part reference:', error);
    return NextResponse.json(
      { error: 'Failed to fetch part reference' },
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
    console.log('API PUT received data for ID:', id, JSON.stringify(body, null, 2));
    
    // Перевіряємо унікальність номера запчастини (якщо він змінюється)
    // Порівнюємо лише з полем partNumber інших записів, щоб не блокувати
    // редагування пов'язаних запчастин, номери яких перетинаються в crossNumbers
    if (body.partNumber) {
      const conflict = await findPartNumberConflict(body.partNumber, {
        excludeIds: [id],
      });

      if (conflict) {
        return NextResponse.json(
          { error: `Номер запчастини "${body.partNumber}" вже існує (${conflict.part.partNumber})` },
          { status: 400 }
        );
      }
    }
    
    // Автоматично заповнюємо відсутні дані
    const filledData = await autoFillMissingData(body);
    
    // Якщо nameUA порожнє, встановлюємо значення за замовчуванням
    if (!filledData.nameUA || filledData.nameUA.trim() === '') {
      filledData.nameUA = `Запчастина ${filledData.partNumber}`;
    }
    
    console.log('PUT filled data:', JSON.stringify(filledData, null, 2));
    
    // Знаходимо документ і оновлюємо його напряму
    const partReference = await PartReference.findById(id);
    if (!partReference) {
      return NextResponse.json(
        { error: 'Part reference not found' },
        { status: 404 }
      );
    }
    
    // Оновлюємо кожне поле окремо для надійності
    Object.keys(filledData).forEach(key => {
      if (key !== '_id') { // Не оновлюємо _id
        partReference[key] = filledData[key];
      }
    });
    
    await partReference.save();
    
    console.log('PUT updated part reference:', partReference?._id);
    console.log('Updated part compatibleCars length:', partReference?.compatibleCars?.length || 0);
    console.log('Updated part compatibleCars preview:', partReference?.compatibleCars ? partReference.compatibleCars.substring(0, 100) : '');
    
    return NextResponse.json(partReference);
    
  } catch (error) {
    console.error('Error updating part reference:', error);
    
    // Обробка помилок MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json(
        { error: 'Номер запчастини вже існує' },
        { status: 400 }
      );
    }
    
    // Обробка помилок валідації
    if (error && typeof error === 'object' && 'name' in error && error.name === 'ValidationError') {
      const validationErrors = Object.values((error as any).errors).map((err: any) => err.message);
      return NextResponse.json(
        { error: `Помилка валідації: ${validationErrors.join(', ')}` },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: (error as any)?.message || 'Failed to update part reference' },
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
    
    const partReference = await PartReference.findByIdAndDelete(id);
    
    if (!partReference) {
      return NextResponse.json(
        { error: 'Part reference not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ message: 'Part reference deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting part reference:', error);
    return NextResponse.json(
      { error: 'Failed to delete part reference' },
      { status: 500 }
    );
  }
}
