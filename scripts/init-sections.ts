import connectToDatabase from '../app/api/lib/mongodb';
import Section from '../app/api/models/Section';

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
    displayName: 'Відновлені',
    description: 'Відновлені автомобілі',
    type: 'cars',
    category: 'restored',
    order: 3
  }
];

async function initSections() {
  try {
    await connectToDatabase();
    console.log('🔗 Connected to database');

    // Очищаємо існуючі розділи
    await Section.deleteMany({});
    console.log('🗑️ Cleared existing sections');

    // Створюємо нові розділи
    for (const sectionData of defaultSections) {
      const section = new Section(sectionData);
      await section.save();
      console.log(`✅ Created section: ${section.displayName}`);
    }

    console.log('🎉 Sections initialization completed');
  } catch (error) {
    console.error('❌ Error initializing sections:', error);
  } finally {
    process.exit(0);
  }
}

initSections();
