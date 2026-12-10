import { NextRequest, NextResponse } from 'next/server';
import connect from '../../../lib/mongodb';
import Subgroup from '../../models/Subgroup';
import PartReference from '../../models/PartReference';
import PartNameDirectory from '../../models/PartNameDirectory';
import PartComponent from '../../models/PartComponent';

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
    
    if (missingFields.length > 0) {
      return NextResponse.json(
        { error: `Заповніть обов'язкові поля: ${missingFields.join(', ')}` },
        { status: 400 }
      );
    }
    
    // Отримуємо поточну підгрупу для порівняння назв
    const currentSubgroup = await Subgroup.findById(id);
    
    if (!currentSubgroup) {
      return NextResponse.json(
        { error: 'Підгрупу не знайдено' },
        { status: 404 }
      );
    }

    // Зберігаємо старі назви для каскадного оновлення
    const oldNameUA = currentSubgroup.nameUA;
    const oldNameRU = currentSubgroup.nameRU;
    const oldCategory = currentSubgroup.category;
    
    // Перевірка чи підгрупа вже існує (окрім поточної)
    const existingSubgroup = await Subgroup.findOne({
      _id: { $ne: id },
      $or: [
        { nameUA: body.nameUA, category: body.category },
        { nameRU: body.nameRU, category: body.category }
      ]
    });
    
    if (existingSubgroup) {
      return NextResponse.json(
        { 
          error: `Підгрупа з назвою "${body.nameUA}" / "${body.nameRU}" вже існує в групі "${body.category}"`,
          existingSubgroup: {
            nameUA: existingSubgroup.nameUA,
            nameRU: existingSubgroup.nameRU,
            category: existingSubgroup.category
          }
        },
        { status: 400 }
      );
    }
    
    const updatedSubgroup = await Subgroup.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    // Каскадне оновлення назв в part-references та part-names-directory,
    // якщо назви підгрупи або її група змінилися
    const nameChanged = oldNameUA !== body.nameUA || oldNameRU !== body.nameRU;
    const groupChanged = oldCategory !== body.category;

    if (updatedSubgroup && (nameChanged || groupChanged)) {
      // В PartReference.category зберігається назва підгрупи, у PartReference.group — назва групи
      const setFields: Record<string, string> = {};
      if (nameChanged) setFields.category = body.nameUA;
      if (groupChanged) setFields.group = body.category;

      const filter = {
        $and: [
          {
            $or: [
              { category: oldNameUA },
              { category: oldNameRU }
            ]
          },
          { group: oldCategory }
        ]
      };

      const partRefResult = await PartReference.updateMany(filter, { $set: setFields });
      console.log(`🔄 Оновлено ${partRefResult.modifiedCount} записів в part-references при зміні підгрупи з "${oldNameUA}/${oldNameRU}" на "${body.nameUA}/${body.nameRU}" в групі "${oldCategory}"`);

      // В PartNameDirectory.category зберігається назва підгрупи, у PartNameDirectory.group — назва групи
      const partNameResult = await PartNameDirectory.updateMany(filter, { $set: setFields });
      console.log(`🔄 Оновлено ${partNameResult.modifiedCount} записів в part-names при зміні підгрупи з "${oldNameUA}/${oldNameRU}" на "${body.nameUA}/${body.nameRU}" в групі "${oldCategory}"`);

      // В PartComponent.subgroup зберігається назва підгрупи, у PartComponent.group — назва групи
      const componentSetFields: Record<string, string> = {};
      if (nameChanged) componentSetFields.subgroup = body.nameUA;
      if (groupChanged) componentSetFields.group = body.category;

      const componentFilter = {
        $and: [
          {
            $or: [
              { subgroup: oldNameUA },
              { subgroup: oldNameRU }
            ]
          },
          { group: oldCategory }
        ]
      };

      const componentResult = await PartComponent.updateMany(componentFilter, { $set: componentSetFields });
      console.log(`🔄 Оновлено ${componentResult.modifiedCount} записів в part-components при зміні підгрупи`);
    }
    
    return NextResponse.json(updatedSubgroup);
    
  } catch (error: any) {
    console.error('Error updating subgroup:', error);
    
    // Обробка помилок валідації MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      let errorMessage = 'Підгрупа з такими назвами вже існує в цій групі.';
      
      if (error.keyPattern && error.keyPattern.nameUA && error.keyPattern.category) {
        errorMessage = `Підгрупа з назвою UA "${error.keyValue.nameUA}" вже існує в групі "${error.keyValue.category}".`;
      } else if (error.keyPattern && error.keyPattern.nameRU && error.keyPattern.category) {
        errorMessage = `Підгрупа з назвою RU "${error.keyValue.nameRU}" вже існує в групі "${error.keyValue.category}".`;
      }
      
      return NextResponse.json(
        { error: errorMessage },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      { error: error.message || 'Failed to update subgroup' },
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
    
    const subgroup = await Subgroup.findById(id);
    
    if (!subgroup) {
      return NextResponse.json(
        { error: 'Підгрупу не знайдено' },
        { status: 404 }
      );
    }
    
    // Перевіряємо, чи підгрупа використовується в номерах запчастин
    const names = [subgroup.nameUA, subgroup.nameRU].filter(Boolean);
    const referencesCount = await PartReference.countDocuments({
      category: { $in: names }
    });
    
    if (referencesCount > 0) {
      return NextResponse.json(
        { 
          error: `Неможливо видалити підгрупу: вона використовується в ${referencesCount} номерах запчастин`,
          referencesCount
        },
        { status: 409 }
      );
    }
    
    const deletedSubgroup = await Subgroup.findByIdAndDelete(id);
    
    return NextResponse.json({
      message: 'Підгрупу видалено успішно',
      deletedSubgroup
    });
    
  } catch (error: any) {
    console.error('Error deleting subgroup:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to delete subgroup' },
      { status: 500 }
    );
  }
}
