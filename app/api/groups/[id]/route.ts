import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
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
    
    // Перевірка чи назва групи вже існує (виключаючи поточну)
    const existingGroup = await Group.findOne({
      _id: { $ne: id },
      $or: [
        { nameUA: body.nameUA },
        { nameRU: body.nameRU }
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
    
    // Каскадне оновлення text cache при зміні назв.
    // Зв'язки вже йдуть за groupId, тому назви оновлюємо лише для сумісності.
    if (group && (oldNameUA !== body.nameUA || oldNameRU !== body.nameRU)) {
      const groupObjectId = new Types.ObjectId(id);

      const [partRefResult, subgroupResult, partNameResult, componentResult] = await Promise.all([
        PartReference.updateMany(
          {
            $or: [
              { groupId: groupObjectId },
              {
                groupId: { $exists: false },
                $or: [{ group: oldNameUA }, { group: oldNameRU }]
              }
            ]
          },
          { $set: { group: body.nameUA, updatedAt: new Date() } }
        ),
        Subgroup.updateMany(
          {
            $or: [
              { groupId: groupObjectId },
              {
                groupId: { $exists: false },
                $or: [{ category: oldNameUA }, { category: oldNameRU }]
              }
            ]
          },
          { $set: { category: body.nameUA, updatedAt: new Date() } }
        ),
        PartNameDirectory.updateMany(
          {
            $or: [
              { groupId: groupObjectId },
              {
                groupId: { $exists: false },
                $or: [{ group: oldNameUA }, { group: oldNameRU }]
              }
            ]
          },
          { $set: { group: body.nameUA, updatedAt: new Date() } }
        ),
        PartComponent.updateMany(
          {
            $or: [
              { groupId: groupObjectId },
              {
                groupId: { $exists: false },
                $or: [{ group: oldNameUA }, { group: oldNameRU }]
              }
            ]
          },
          { $set: { group: body.nameUA, updatedAt: new Date() } }
        )
      ]);

      console.log(`🔄 Оновлено text cache: ${partRefResult.modifiedCount} part-references, ${subgroupResult.modifiedCount} підгруп, ${partNameResult.modifiedCount} найменувань та ${componentResult.modifiedCount} запчастин при зміні групи`);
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
    
    // Перевіряємо, чи група використовується в номерах запчастин та дочірніх довідниках за ID
    // Fallback на старі text cache потрібен лише для ще не мігрованих записів.
    const groupObjectId = new Types.ObjectId(id);
    const names = [group.nameUA, group.nameRU].filter(Boolean);

    const [referencesCount, subgroupsCount, componentsCount, partNamesCount] = await Promise.all([
      PartReference.countDocuments({
        $or: [{ groupId: groupObjectId }, { groupId: { $exists: false }, group: { $in: names } }]
      }),
      Subgroup.countDocuments({
        $or: [{ groupId: groupObjectId }, { groupId: { $exists: false }, category: { $in: names } }]
      }),
      PartComponent.countDocuments({
        $or: [{ groupId: groupObjectId }, { groupId: { $exists: false }, group: { $in: names } }]
      }),
      PartNameDirectory.countDocuments({
        $or: [{ groupId: groupObjectId }, { groupId: { $exists: false }, group: { $in: names } }]
      })
    ]);

    const totalCount = referencesCount + subgroupsCount + componentsCount + partNamesCount;
    if (totalCount > 0) {
      return NextResponse.json(
        {
          error: `Неможливо видалити групу: вона використовується в ${totalCount} записах`,
          referencesCount: totalCount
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
