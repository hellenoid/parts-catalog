import { NextResponse } from 'next/server';
import connectDB from '../../lib/mongodb';
import Section from '../../models/Section';

const defaultSections = [
  {
    name: 'catalog',
    displayName: 'Запчастини',
    description: 'Основний каталог запчастин',
    type: 'catalog',
    order: 1
  },
  {
    name: 'cars-donors',
    displayName: 'Донори',
    description: 'Автомобілі-донори',
    type: 'cars',
    category: 'donors',
    order: 2
  },
  {
    name: 'cars-restored',
    displayName: 'На продаж',
    description: 'Автомобілі на продаж',
    type: 'cars',
    category: 'restored',
    order: 3
  }
];

export async function POST() {
  try {
    await connectDB();

    // Очищаємо існуючі розділи
    await Section.deleteMany({});

    // Створюємо нові розділи
    const createdSections = [];
    for (const sectionData of defaultSections) {
      const section = new Section(sectionData);
      const savedSection = await section.save();
      createdSections.push(savedSection);
    }


    return NextResponse.json({ 
      success: true, 
      message: 'Розділи успішно створені',
      sections: createdSections 
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Помилка при створенні розділів' },
      { status: 500 }
    );
  }
}
