import { NextRequest, NextResponse } from 'next/server';
import connect from '../../lib/mongodb';
import Group from '../../models/Group';
import PartReference from '../../models/PartReference';
import PartNameDirectory from '../../models/PartNameDirectory';
import Subgroup from '../../models/Subgroup';
import PartComponent from '../../models/PartComponent';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connect();
    
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    const group = await Group.findById(id);
    
    if (!group) {
      return NextResponse.json(
        { error: 'Group not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(group);
    
  } catch (error) {
    console.error('Error fetching group:', error);
    return NextResponse.json(
      { error: 'Failed to fetch group' },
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
    
    // Отримуємо поточну групу для порівняння назв
    const currentGroup = await Group.findById(id);
    
    if (!currentGroup) {
      return NextResponse.json(
        { error: 'Group not found' },
        { status: 404 }
      );
    }

    // Зберігаємо старі назви для каскадного оновлення
    const oldNameUA = currentGroup.nameUA;
    const oldNameRU = currentGroup.nameRU;
    
    // Перевірка чи група вже існує (виключаючи поточну)
    const existingGroup = await Group.findOne({
      $or: [
        { nameUA: body.nameUA, _id: { $ne: id } },
        { nameRU: body.nameRU, _id: { $ne: id } }
      ]
    });
    
    if (existingGroup) {
      return NextResponse.json(
        { 
          error: `Група з назвами "${body.nameUA}" / "${body.nameRU}" вже існує`,
          existingGroup: {
            nameUA: existingGroup.nameUA,
            nameRU: existingGroup.nameRU
          }
        },
        { status: 400 }
      );
    }
    
    const group = await Group.findByIdAndUpdate(
      id,
      body,
      { new: true, runValidators: true }
    );
    
    // Каскадне оновлення назв в part-references, якщо назви змінилися
    if (group && (oldNameUA !== body.nameUA || oldNameRU !== body.nameRU)) {
      // Оновлюємо записи де group співпадає з oldNameUA або oldNameRU
      const updateResult = await PartReference.updateMany(
        {
          $or: [
            { group: oldNameUA },
            { group: oldNameRU }
          ]
        },
        { $set: { group: body.nameUA } }
      );
      
      console.log(`🔄 Оновлено ${updateResult.modifiedCount} записів в part-references при зміні групи з "${oldNameUA}/${oldNameRU}" на "${body.nameUA}/${body.nameRU}"`);

      // Каскадне оновлення назв у довідниках підгруп та найменувань запчастин
      const oldNamesFilter = { $in: [oldNameUA, oldNameRU] };

      const subgroupResult = await Subgroup.updateMany(
        { category: oldNamesFilter },
        { $set: { category: body.nameUA } }
      );

      const partNameResult = await PartNameDirectory.updateMany(
        { group: oldNamesFilter },
        { $set: { group: body.nameUA } }
      );

      const componentResult = await PartComponent.updateMany(
        { group: oldNamesFilter },
        { $set: { group: body.nameUA } }
      );

      console.log(`🔄 Оновлено ${subgroupResult.modifiedCount} підгруп, ${partNameResult.modifiedCount} найменувань та ${componentResult.modifiedCount} запчастин при зміні групи`);
    }
    
    return NextResponse.json(group);
    
  } catch (error: any) {
    console.error('Error updating group:', error);
    
    // Обробка помилок валідації MongoDB
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json(
        { error: 'Група з такими назвами вже існує' },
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
      { error: error.message || 'Failed to update group' },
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
    
    const group = await Group.findById(id);
    
    if (!group) {
      return NextResponse.json(
        { error: 'Group not found' },
        { status: 404 }
      );
    }
    
    // Перевіряємо, чи група використовується в номерах запчастин
    const names = [group.nameUA, group.nameRU].filter(Boolean);
    const referencesCount = await PartReference.countDocuments({
      group: { $in: names }
    });
    
    if (referencesCount > 0) {
      return NextResponse.json(
        { 
          error: `Неможливо видалити групу: вона використовується в ${referencesCount} номерах запчастин`,
          referencesCount
        },
        { status: 409 }
      );
    }
    
    await Group.findByIdAndDelete(id);
    
    return NextResponse.json({ message: 'Group deleted successfully' });
    
  } catch (error) {
    console.error('Error deleting group:', error);
    return NextResponse.json(
      { error: 'Failed to delete group' },
      { status: 500 }
    );
  }
}
