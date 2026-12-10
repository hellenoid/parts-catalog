import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import PartNameDirectory from '../../models/PartNameDirectory';
import PartReference from '../../models/PartReference';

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

    // Валідація обов'язкових полів класифікації
    if (!body.component) {
      return NextResponse.json(
        { error: 'Запчастина (component) є обов\'язковим полем' },
        { status: 400 }
      );
    }

    // Отримуємо старі дані для порівняння
    const oldPartName = await PartNameDirectory.findById(id);
    
    if (!oldPartName) {
      return NextResponse.json(
        { error: 'Part name not found' },
        { status: 404 }
      );
    }
    
    // Оновлюємо запис у довіднику
    const updatedPartName = await PartNameDirectory.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    // Визначаємо, які поля змінилися
    const changedFields: {
      nameUA?: boolean;
      nameRU?: boolean;
      alternativeNameUA?: boolean;
      alternativeNameRU?: boolean;
      category?: boolean;
      group?: boolean;
      component?: boolean;
      mountingSide?: boolean;
    } = {};
    const syncPromises = [];
    
    // Перевіряємо зміни в кожному полі назви
    if (oldPartName.nameUA !== body.nameUA && body.nameUA) {
      changedFields.nameUA = true;
      syncPromises.push(
        syncPartReferences(oldPartName.nameUA, body.nameUA, 'nameUA')
      );
    }
    
    if (oldPartName.nameRU !== body.nameRU && body.nameRU) {
      changedFields.nameRU = true;
      syncPromises.push(
        syncPartReferences(oldPartName.nameRU, body.nameRU, 'nameRU')
      );
    }
    
    if (oldPartName.alternativeNameUA !== body.alternativeNameUA && body.alternativeNameUA) {
      changedFields.alternativeNameUA = true;
      syncPromises.push(
        syncPartReferences(oldPartName.alternativeNameUA, body.alternativeNameUA, 'alternativeNameUA')
      );
    }
    
    if (oldPartName.alternativeNameRU !== body.alternativeNameRU && body.alternativeNameRU) {
      changedFields.alternativeNameRU = true;
      syncPromises.push(
        syncPartReferences(oldPartName.alternativeNameRU, body.alternativeNameRU, 'alternativeNameRU')
      );
    }
    
    // Каскадне оновлення підгрупи (category)
    if (oldPartName.category !== body.category && body.category) {
      changedFields.category = true;
      syncPromises.push(
        syncPartReferencesCategory(oldPartName.category, body.category, oldPartName)
      );
    }
    
    // Каскадне оновлення групи (group)
    if (oldPartName.group !== body.group && body.group) {
      changedFields.group = true;
      syncPromises.push(
        syncPartReferencesGroup(oldPartName.group, body.group, oldPartName)
      );
    }

    // Компонент синхронізується щоразу, поки він заданий — це також
    // покриває записи part-references, де component ще не було проставлено
    if (body.component) {
      if (oldPartName.component !== body.component) {
        changedFields.component = true;
      }
      syncPromises.push(
        syncPartReferencesComponent(oldPartName.component, body.component, oldPartName)
      );
    }

    // Каскадне оновлення сторони монтажу (mountingSide)
    // Виконується послідовно до синхронізації назв, поки в part-references
    // ще зберігаються старі назви для пошуку пов'язаних записів
    let mountingSideSyncResult: {
      fieldName: string;
      matchedCount: number;
      modifiedCount: number;
    } | null = null;
    if (oldPartName.mountingSide !== body.mountingSide) {
      changedFields.mountingSide = true;
      try {
        mountingSideSyncResult = await syncPartReferencesMountingSide(oldPartName, body.mountingSide || '');
      } catch (syncError) {
        console.error('Error syncing mountingSide:', syncError);
      }
    }
    
    // Виконуємо синхронізацію з OE базою
    let syncResults: Array<{
      fieldName: string;
      matchedCount: number;
      modifiedCount: number;
    }> = [];
    if (mountingSideSyncResult) {
      syncResults.push(mountingSideSyncResult);
    }
    if (syncPromises.length > 0) {
      try {
        syncResults.push(...await Promise.all(syncPromises));
        console.log('Sync results:', syncResults);
      } catch (syncError) {
        console.error('Error syncing part references:', syncError);
        // Не перериваємо операцію, але логуємо помилку
      }
    }
    
    return NextResponse.json({
      ...updatedPartName.toObject(),
      syncResults
    });
    
  } catch (error) {
    console.error('Error updating part name:', error);
    return NextResponse.json(
      { error: 'Failed to update part name' },
      { status: 500 }
    );
  }
}

// Функція для синхронізації з OE базою
async function syncPartReferences(oldValue: string, newValue: string, fieldName: string) {
  try {
    await connect();
    
    // Визначаємо, в якому полі шукати старе значення
    let updateQuery: any = {};
    let updateData: any = {};
    
    switch (fieldName) {
      case 'nameUA':
        updateQuery = { nameUA: oldValue };
        updateData = { $set: { nameUA: newValue, updatedAt: new Date() } };
        break;
      case 'nameRU':
        updateQuery = { nameRU: oldValue };
        updateData = { $set: { nameRU: newValue, updatedAt: new Date() } };
        break;
      case 'alternativeNameUA':
        updateQuery = { alternativeNameUA: oldValue };
        updateData = { $set: { alternativeNameUA: newValue, updatedAt: new Date() } };
        break;
      case 'alternativeNameRU':
        updateQuery = { alternativeNameRU: oldValue };
        updateData = { $set: { alternativeNameRU: newValue, updatedAt: new Date() } };
        break;
    }
    
    const result = await PartReference.updateMany(updateQuery, updateData);
    
    return {
      fieldName,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount
    };
    
  } catch (error) {
    console.error(`Error syncing ${fieldName}:`, error);
    throw error;
  }
}

// Функція для синхронізації підгрупи (category) з OE базою
async function syncPartReferencesCategory(oldCategory: string, newCategory: string, oldPartName: any) {
  try {
    await connect();
    
    // Оновлюємо записи де category співпадає з oldCategory
    // І nameUA або nameRU співпадає зі старими назвами
    const result = await PartReference.updateMany(
      {
        $and: [
          {
            $or: [
              { nameUA: oldPartName.nameUA },
              { nameRU: oldPartName.nameRU }
            ]
          },
          { category: oldCategory }
        ]
      },
      { $set: { category: newCategory, updatedAt: new Date() } }
    );
    
    console.log(`🔄 Оновлено ${result.modifiedCount} записів в part-references при зміні підгрупи з "${oldCategory}" на "${newCategory}" для назви "${oldPartName.nameUA}"`);
    
    return {
      fieldName: 'category',
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount
    };
    
  } catch (error) {
    console.error(`Error syncing category:`, error);
    throw error;
  }
}

// Функція для синхронізації групи (group) з OE базою
async function syncPartReferencesGroup(oldGroup: string, newGroup: string, oldPartName: any) {
  try {
    await connect();
    
    // Оновлюємо записи де group співпадає з oldGroup
    // І nameUA або nameRU співпадає зі старими назвами
    const result = await PartReference.updateMany(
      {
        $and: [
          {
            $or: [
              { nameUA: oldPartName.nameUA },
              { nameRU: oldPartName.nameRU }
            ]
          },
          { group: oldGroup }
        ]
      },
      { $set: { group: newGroup, updatedAt: new Date() } }
    );
    
    console.log(`🔄 Оновлено ${result.modifiedCount} записів в part-references при зміні групи з "${oldGroup}" на "${newGroup}" для назви "${oldPartName.nameUA}"`);
    
    return {
      fieldName: 'group',
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount
    };
    
  } catch (error) {
    console.error(`Error syncing group:`, error);
    throw error;
  }
}

// Функція для синхронізації запчастини (component) з OE базою
async function syncPartReferencesComponent(oldComponent: string, newComponent: string, oldPartName: any) {
  try {
    await connect();

    // Оновлюємо записи, де component відрізняється від нового значення.
    // $ne у MongoDB також захоплює документи, де поле component
    // відсутнє або null — це покриває старі записи без запчастини
    const result = await PartReference.updateMany(
      {
        $and: [
          {
            $or: [
              { nameUA: oldPartName.nameUA },
              { nameRU: oldPartName.nameRU }
            ]
          },
          { component: { $ne: newComponent } }
        ]
      },
      { $set: { component: newComponent, updatedAt: new Date() } }
    );

    console.log(`🔄 Оновлено ${result.modifiedCount} записів в part-references при зміні запчастини з "${oldComponent}" на "${newComponent}" для назви "${oldPartName.nameUA}"`);

    return {
      fieldName: 'component',
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount
    };

  } catch (error) {
    console.error(`Error syncing component:`, error);
    throw error;
  }
}

// Функція для синхронізації сторони монтажу (mountingSide) з OE базою
async function syncPartReferencesMountingSide(oldPartName: any, newMountingSide: string) {
  try {
    await connect();

    // Шукаємо записи за старими назвами довідника (усі 4 поля назв)
    const nameConditions = [
      { nameUA: oldPartName.nameUA },
      { nameRU: oldPartName.nameRU },
      { alternativeNameUA: oldPartName.alternativeNameUA },
      { alternativeNameRU: oldPartName.alternativeNameRU }
    ].filter(condition => Object.values(condition)[0]);

    if (nameConditions.length === 0) {
      return {
        fieldName: 'mountingSide',
        matchedCount: 0,
        modifiedCount: 0
      };
    }

    const result = await PartReference.updateMany(
      { $or: nameConditions },
      { $set: { mountingSide: newMountingSide, updatedAt: new Date() } }
    );

    console.log(`🔄 Оновлено ${result.modifiedCount} записів в part-references при зміні сторони монтажу на "${newMountingSide}" для назви "${oldPartName.nameUA}"`);

    return {
      fieldName: 'mountingSide',
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount
    };

  } catch (error) {
    console.error(`Error syncing mountingSide:`, error);
    throw error;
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
    
    const partName = await PartNameDirectory.findById(id);
    
    if (!partName) {
      return NextResponse.json(
        { error: 'Part name not found' },
        { status: 404 }
      );
    }
    
    // Перевіряємо, чи найменування використовується в номерах запчастин
    const names = [
      partName.nameUA,
      partName.nameRU,
      partName.alternativeNameUA,
      partName.alternativeNameRU
    ].filter(Boolean);
    
    const referencesCount = names.length > 0
      ? await PartReference.countDocuments({
          $or: [
            { nameUA: { $in: names } },
            { nameRU: { $in: names } },
            { alternativeNameUA: { $in: names } },
            { alternativeNameRU: { $in: names } }
          ]
        })
      : 0;
    
    if (referencesCount > 0) {
      return NextResponse.json(
        { 
          error: `Неможливо видалити найменування: воно використовується в ${referencesCount} номерах запчастин`,
          referencesCount
        },
        { status: 409 }
      );
    }
    
    await PartNameDirectory.findByIdAndDelete(id);
    
    return NextResponse.json({ message: 'Part name deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting part name:', error);
    return NextResponse.json(
      { error: 'Failed to delete part name' },
      { status: 500 }
    );
  }
}
