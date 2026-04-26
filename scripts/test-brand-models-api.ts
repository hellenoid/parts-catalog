import dotenv from 'dotenv';

// Завантажуємо змінні середовища
dotenv.config({ path: '.env.local' });

async function testBrandModelsAPI() {
  try {
    console.log('Тестуємо API /api/brand-models...');
    
    const response = await fetch('http://localhost:3000/api/brand-models?limit=1000');
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    console.log(`Отримано ${data.brandModels?.length || 0} марок/моделей`);
    
    // Шукаємо конкретні моделі Audi
    const targetModels = [
      'Audi Q5',
      'Audi Q5 PHEV', 
      'Audi Q5 Sportback',
      'Audi SQ5',
      'Audi SQ5 Sportback'
    ];
    
    console.log('\nПеревіряємо конкретні моделі:');
    targetModels.forEach(model => {
      const found = data.brandModels?.find((item: any) => item.name === model);
      if (found) {
        console.log(`✅ ${model} - знайдено (ID: ${found._id}, активна: ${found.isActive})`);
      } else {
        console.log(`❌ ${model} - не знайдено`);
      }
    });
    
    // Показуємо всі Audi моделі
    const audiModels = data.brandModels?.filter((item: any) => 
      item.name.toLowerCase().includes('audi') && item.name.toLowerCase().includes('q5')
    );
    
    if (audiModels && audiModels.length > 0) {
      console.log('\nУсі моделі Audi Q5:');
      audiModels.forEach((model: any) => {
        console.log(`  - ${model.name} (ID: ${model._id}, активна: ${model.isActive})`);
      });
    }
    
  } catch (error) {
    console.error('Помилка:', error);
  }
}

testBrandModelsAPI();
