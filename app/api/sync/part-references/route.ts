import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';

export async function POST(request: NextRequest) {
  try {
    await connect();
    
    const body = await request.json();
    const { type, oldValue, newValue } = body;
    
    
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
        
      case 'partName':
        // Оновлюємо назви запчастин в OE базі при зміні в довіднику найменувань
        updateQuery = { 
          $or: [
            { nameUA: oldValue },
            { nameRU: oldValue },
            { alternativeNameUA: oldValue },
            { alternativeNameRU: oldValue }
          ]
        };
        updateData = { 
          $set: { 
            updatedAt: new Date()
          }
        };
        // Оновлюємо відповідні поля назв в залежності від того, що змінилося
        // Передаємо додаткову інформацію про те, які поля саме оновлювати
        if (body && body.fields) {
          const { fields } = body;
          if (fields.nameUA) updateData.$set.nameUA = newValue;
          if (fields.nameRU) updateData.$set.nameRU = newValue;
          if (fields.alternativeNameUA) updateData.$set.alternativeNameUA = newValue;
          if (fields.alternativeNameRU) updateData.$set.alternativeNameRU = newValue;
        } else {
          // Якщо поля не вказані, оновлюємо всі можливі поля з новим значенням
          updateData.$set.nameUA = newValue;
          updateData.$set.nameRU = newValue;
          updateData.$set.alternativeNameUA = newValue;
          updateData.$set.alternativeNameRU = newValue;
        }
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
