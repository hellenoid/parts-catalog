import { NextRequest, NextResponse } from 'next/server';
import connect from '../../../lib/mongodb';
import PartComponent from '../../models/PartComponent';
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
    
    const component = await PartComponent.findById(id);
    
    if (!component) {
      return NextResponse.json(
        { error: 'Part component not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(component);
    
  } catch (error) {
    console.error('Error fetching part component:', error);
    return NextResponse.json(
      { error: 'Failed to fetch part component' },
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
    
    const body = await request.json();
    const { id } = await params;
    
    // Валідація обов'язкових полів
    const missingFields = [];
    if (!body.nameUA) missingFields.push('Назва UA');
    if (!body.nameRU) missingFields.push('Назва RU');
    if (!body.group) missingFields.push('Група');
    if (!body.subgroup) missingFields.push('Підгрупа');
    
    if (missingFields.length > 0) {
      return NextResponse.json(
        { error: `Заповніть обов'язкові поля: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }
    
    const currentComponent = await PartComponent.findById(id);
    
    if (!currentComponent) {
      return NextResponse.json(
        { error: 'Запчастину не знайдено' },
        { status: 404 }
      );
    }
    
    // Перевірка чи запчастина вже існує (окрім поточної)
    const existingComponent = await PartComponent.findOne({
      _id: { $ne: id },
      $or: [
        { nameUA: body.nameUA, subgroup: body.subgroup },
        { nameRU: body.nameRU, subgroup: body.subgroup }
      ]
    });
    
    if (existingComponent) {
      return NextResponse.json(
        { 
          error: `Запчастина з назвою "${body.nameUA}" / "${body.nameRU}" вже існує в підгрупі "${body.subgroup}"`,
          existingComponent: {
            nameUA: existingComponent.nameUA,
            nameRU: existingComponent.nameRU,
            subgroup: existingComponent.subgroup
          }
        },
        { status: 400 }
      );
    }
    
    const updatedComponent = await PartComponent.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );

    // Каскадне оновлення в найменуваннях та номерах запчастин,
    // якщо назва запчастини або її підгрупа/група змінилися.
    // У PartNameDirectory/PartReference: component = назва запчастини,
    // category = назва підгрупи, group = назва групи.
    const nameChanged = currentComponent.nameUA !== body.nameUA || currentComponent.nameRU !== body.nameRU;
    const parentChanged = currentComponent.subgroup !== body.subgroup || currentComponent.group !== body.group;

    if (updatedComponent && (nameChanged || parentChanged)) {
      const setFields: Record<string, string> = {};
      if (nameChanged) setFields.component = body.nameUA;
      if (parentChanged) {
        setFields.category = body.subgroup;
        setFields.group = body.group;
      }

      // Фільтр обмежений старою підгрупою та групою, бо назви запчастин
      // унікальні лише в межах підгрупи
      const filter = {
        $and: [
          {
            $or: [
              { component: currentComponent.nameUA },
              { component: currentComponent.nameRU }
            ]
          },
          { category: currentComponent.subgroup },
          { group: currentComponent.group }
        ]
      };

      const [partNameResult, partRefResult] = await Promise.all([
        PartNameDirectory.updateMany(filter, { $set: setFields }),
        PartReference.updateMany(filter, { $set: setFields })
      ]);

      console.log(`🔄 Оновлено ${partNameResult.modifiedCount} найменувань та ${partRefResult.modifiedCount} номерів при зміні запчастини з "${currentComponent.nameUA}/${currentComponent.nameRU}" на "${body.nameUA}/${body.nameRU}"`);
    }

    return NextResponse.json(updatedComponent);
    
  } catch (error: any) {
    console.error('Error updating part component:', error);
    
    // Обробка помилок валідації MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      let errorMessage = 'Запчастина з такими назвами вже існує в цій підгрупі.';
      
      if (error.keyPattern && error.keyPattern.nameUA && error.keyPattern.subgroup) {
        errorMessage = `Запчастина з назвою UA "${error.keyValue.nameUA}" вже існує в підгрупі "${error.keyValue.subgroup}".`;
      } else if (error.keyPattern && error.keyPattern.nameRU && error.keyPattern.subgroup) {
        errorMessage = `Запчастина з назвою RU "${error.keyValue.nameRU}" вже існує в підгрупі "${error.keyValue.subgroup}".`;
      }
      
      return NextResponse.json(
        { error: errorMessage },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: error.message || 'Failed to update part component' },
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
    
    const { id } = await params;
    
    const component = await PartComponent.findById(id);

    if (!component) {
      return NextResponse.json(
        { error: 'Запчастину не знайдено' },
        { status: 404 }
      );
    }

    // Перевіряємо, чи запчастина використовується в найменуваннях та номерах
    const names = [component.nameUA, component.nameRU].filter(Boolean);
    const nameFilter = {
      component: { $in: names },
      category: component.subgroup,
      group: component.group
    };

    const [namesCount, referencesCount] = await Promise.all([
      PartNameDirectory.countDocuments(nameFilter),
      PartReference.countDocuments(nameFilter)
    ]);
    const totalCount = namesCount + referencesCount;

    if (totalCount > 0) {
      return NextResponse.json(
        {
          error: `Неможливо видалити запчастину: вона використовується в ${totalCount} записах (найменування та номери)`,
          referencesCount: totalCount
        },
        { status: 409 }
      );
    }

    const deletedComponent = await PartComponent.findByIdAndDelete(id);
    
    return NextResponse.json({
      message: 'Запчастину видалено успішно',
      deletedComponent
    });
    
  } catch (error: any) {
    console.error('Error deleting part component:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to delete part component' },
      { status: 500 }
    );
  }
}
