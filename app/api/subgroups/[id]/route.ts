import { NextRequest, NextResponse } from 'next/server';
import connect from '../../../lib/mongodb';
import Subgroup from '../../models/Subgroup';
import PartReference from '../../models/PartReference';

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
    
    // Каскадне оновлення назв в part-references, якщо назви змінилися
    if (updatedSubgroup && (oldNameUA !== body.nameUA || oldNameRU !== body.nameRU)) {
      // Оновлюємо записи де category співпадає з oldNameUA або oldNameRU
      // І group співпадає з oldCategory (група, до якої належить підгрупа)
      const updateResult = await PartReference.updateMany(
        {
          $and: [
            {
              $or: [
                { category: oldNameUA },
                { category: oldNameRU }
              ]
            },
            { group: oldCategory }
          ]
        },
        { $set: { category: body.nameUA } }
      );
      
      console.log(`🔄 Оновлено ${updateResult.modifiedCount} записів в part-references при зміні підгрупи з "${oldNameUA}/${oldNameRU}" на "${body.nameUA}/${body.nameRU}" в групі "${oldCategory}"`);
    }
    
    // Каскадне оновлення групи в part-references, якщо змінилася група підгрупи
    if (updatedSubgroup && oldCategory !== body.category) {
      // Оновлюємо записи де category співпадає з oldNameUA або oldNameRU
      // Змінюємо group з oldCategory на body.category
      const updateResult = await PartReference.updateMany(
        {
          $and: [
            {
              $or: [
                { category: oldNameUA },
                { category: oldNameRU }
              ]
            },
            { group: oldCategory }
          ]
        },
        { $set: { group: body.category } }
      );
      
      console.log(`🔄 Оновлено ${updateResult.modifiedCount} записів в part-references при зміні групи підгрупи з "${oldCategory}" на "${body.category}"`);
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
    
    const deletedSubgroup = await Subgroup.findByIdAndDelete(id);
    
    if (!deletedSubgroup) {
      return NextResponse.json(
        { error: 'Підгрупу не знайдено' },
        { status: 404 }
      );
    }
    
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
