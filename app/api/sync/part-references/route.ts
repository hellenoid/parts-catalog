import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import connect from '../../lib/mongodb';
import PartReference from '../../models/PartReference';
import PartNameDirectory from '../../models/PartNameDirectory';
import { partNameUsageFilter } from '../../lib/classification';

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
        
      case 'partName': {
        // Оновлюємо назви запчастин в OE базі за ID-зв'язком з довідником найменувань
        const partNameId = body?.partNameId;
        let usageFilter: Record<string, unknown> | null = null;

        if (partNameId && Types.ObjectId.isValid(partNameId)) {
          const partName = await PartNameDirectory.findById(partNameId).lean();
          if (!partName) {
            return NextResponse.json({ error: 'Part name not found' }, { status: 404 });
          }
          usageFilter = partNameUsageFilter(new Types.ObjectId(partNameId), partName);
        } else if (oldValue) {
          usageFilter = {
            $or: [
              { nameUA: oldValue },
              { nameRU: oldValue },
              { alternativeNameUA: oldValue },
              { alternativeNameRU: oldValue }
            ]
          };
        }

        if (!usageFilter) {
          return NextResponse.json({ error: 'partNameId або oldValue обов\'язковий' }, { status: 400 });
        }

        updateQuery = usageFilter;
        updateData = { $set: { updatedAt: new Date() } };
        const { fields } = body || {};
        if (fields?.nameUA !== undefined) updateData.$set.nameUA = newValue;
        if (fields?.nameRU !== undefined) updateData.$set.nameRU = newValue;
        if (fields?.alternativeNameUA !== undefined) updateData.$set.alternativeNameUA = newValue;
        if (fields?.alternativeNameRU !== undefined) updateData.$set.alternativeNameRU = newValue;
        if (fields?.mountingSide !== undefined) updateData.$set.mountingSide = newValue;
        break;
      }
        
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
