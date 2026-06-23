import { NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';
import Part from '../../models/Part';
import PartReference from '../../models/PartReference';

// Функція для відновлення дефісів з нормалізованого номера
function restoreDashesFromNormalized(normalized: string): string {
  if (!normalized || normalized.length < 4) return normalized;
  
  // Спробуємо знайти патерн для відновлення: ABC123456789A -> ABC-123-456-789-A
  const match = normalized.match(/^([A-Z0-9]+)([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]+)$/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}-${match[4]}`;
  }
  
  // Спробуємо інший паттерн: ABC12345678 -> ABC-123-456-78
  const match2 = normalized.match(/^([A-Z0-9]+)([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]*)$/);
  if (match2) {
    return `${match2[1]}-${match2[2]}-${match2[3]}${match2[4] ? '-' + match2[4] : ''}`;
  }
  
  return normalized; // Якщо не можемо відновити, повернути оригінал
}

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const partId = resolvedParams.id;
    const body = await request.json();
    
    await connectDB();
    
    // Перевіряємо чи існує запчастина
    const existingPart = await Part.findById(partId);
    if (!existingPart) {
      return new NextResponse(JSON.stringify({ 
        error: 'Запчастина не знайдена' 
      }), {
        status: 404,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }
    
    // Підготовка даних для оновлення
    const updateData: any = {};
    
    // Обробка кожного поля
    for (const [field, value] of Object.entries(body)) {
      if (value !== undefined && value !== null) {
        switch (field) {
          case 'crossNumbers':
            updateData[field] = Array.isArray(value) ? value : [value];
            updateData.normalizedCrossNumbers = updateData[field].map((n: any) => 
              String(n).replace(/[-\s]/g, '').toUpperCase()
            );
            break;
            
          case 'manufacturerNumber':
            const trimmedValue = typeof value === 'string' ? value.trim() : value;
            updateData[field] = trimmedValue;
            updateData.normalizedManufacturerNumber = typeof value === 'string' 
              ? value.replace(/\s/g, '').toUpperCase() // Видаляємо тільки пробіли, зберігаємо дефіси
              : value;
            break;
            
          case 'price':
            updateData[field] = typeof value === 'number' ? value : parseFloat(String(value)) || 0;
            break;
            
          default:
            updateData[field] = value;
            break;
        }
      }
    }
    
    // Оновлюємо запчастину
    const updatedPart = await Part.findByIdAndUpdate(
      partId,
      updateData,
      { new: true, runValidators: true }
    );
    
    // Автоматичне заповнення назв з part-references, якщо manufacturerNumber відповідає partNumber
    if (updatedPart && updatedPart.manufacturerNumber && (!updatedPart.nameUa || !updatedPart.name)) {
      try {
        const partReference = await PartReference.findOne({
          partNumber: updatedPart.manufacturerNumber
        }).select('nameUA nameRU').lean();

        if (partReference) {
          const needsUpdate: any = {};
          if (!updatedPart.nameUa && partReference.nameUA) {
            needsUpdate.nameUa = partReference.nameUA;
          }
          if (!updatedPart.name && partReference.nameUA) {
            needsUpdate.name = partReference.nameUA;
          }

          if (Object.keys(needsUpdate).length > 0) {
            updatedPart.set(needsUpdate);
            await updatedPart.save();
          }
        }
      } catch (error) {
        console.error('Error fetching part reference for name auto-fill:', error);
      }
    }
    
    return new NextResponse(JSON.stringify({
      success: true,
      data: updatedPart
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
    
  } catch (error) {
    console.error('Error in PATCH /api/parts/[id]:', error);
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при оновленні запчастини',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const resolvedParams = await params;
    const partId = resolvedParams.id;
    
    await connectDB();
    
    const part = await Part.findById(partId);

    if (!part) {
      return new NextResponse(JSON.stringify({ 
        error: 'Запчастина не знайдена' 
      }), {
        status: 404,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }
    
    // Автоматичне заповнення назв з part-references, якщо manufacturerNumber відповідає partNumber
    if (part.manufacturerNumber && (!part.nameUa || !part.name)) {
      try {
        const partReference = await PartReference.findOne({
          partNumber: part.manufacturerNumber
        }).select('nameUA nameRU').lean();

        if (partReference) {
          if (!part.nameUa && partReference.nameUA) {
            part.nameUa = partReference.nameUA;
          }
          if (!part.name && partReference.nameUA) {
            part.name = partReference.nameUA;
          }
        }
      } catch (error) {
        console.error('Error fetching part reference for name auto-fill:', error);
      }
    }
    
    return new NextResponse(JSON.stringify(part), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
    
  } catch (error) {
    console.error('Error in GET /api/parts/[id]:', error);
    return new NextResponse(JSON.stringify({ 
      error: 'Помилка при отриманні запчастини',
      details: error instanceof Error ? error.message : 'Невідома помилка'
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
}