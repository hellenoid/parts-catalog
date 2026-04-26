import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const { type, oldValue, newValue } = await request.json();
    
    
    let updateQuery: any = {};
    let updateData: any = {};
    
    switch (type) {
      case 'brandModel':
        // Оновлюємо brandModel в запчастинах (обробляємо множинні значення)
        updateQuery = { 
          $or: [
            { brandModel: oldValue },
            { brandModel: { $regex: `^${oldValue};`, $options: 'i' } },
            { brandModel: { $regex: `; ${oldValue};`, $options: 'i' } },
            { brandModel: { $regex: `; ${oldValue}$`, $options: 'i' } }
          ]
        };
        updateData = { 
          $set: { 
            updatedAt: new Date()
          }
        };
        // Використовуємо $replaceAll для заміни всіх входжень
        updateData.$set.brandModel = { 
          $replaceAll: { 
            input: "$brandModel", 
            find: oldValue, 
            replacement: newValue 
          }
        };
        break;
        
      case 'year':
        // Оновлюємо year в запчастинах (обробляємо множинні значення)
        updateQuery = { 
          $or: [
            { year: oldValue },
            { year: { $regex: `^${oldValue};`, $options: 'i' } },
            { year: { $regex: `; ${oldValue};`, $options: 'i' } },
            { year: { $regex: `; ${oldValue}$`, $options: 'i' } }
          ]
        };
        updateData = { 
          $set: { 
            updatedAt: new Date()
          }
        };
        updateData.$set.year = { 
          $replaceAll: { 
            input: "$year", 
            find: oldValue, 
            replacement: newValue 
          }
        };
        break;
        
      case 'siteSection':
        // Оновлюємо siteSection в запчастинах (обробляємо множинні значення)
        updateQuery = { 
          $or: [
            { siteSection: oldValue },
            { siteSection: { $regex: `^${oldValue};`, $options: 'i' } },
            { siteSection: { $regex: `; ${oldValue};`, $options: 'i' } },
            { siteSection: { $regex: `; ${oldValue}$`, $options: 'i' } }
          ]
        };
        updateData = { 
          $set: { 
            updatedAt: new Date()
          }
        };
        updateData.$set.siteSection = { 
          $replaceAll: { 
            input: "$siteSection", 
            find: oldValue, 
            replacement: newValue 
          }
        };
        break;
        
      default:
        return NextResponse.json({ error: 'Невідомий тип синхронізації' }, { status: 400 });
    }
    
    // Виконуємо оновлення
    const result = await PartReference.updateMany(updateQuery, updateData);
    
    return NextResponse.json({ 
      success: true, 
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
      message: `Оновлено ${result.modifiedCount} запчастин`
    });
    
  } catch (error) {
    return NextResponse.json({ 
      error: 'Помилка синхронізації даних' 
    }, { status: 500 });
  }
}
