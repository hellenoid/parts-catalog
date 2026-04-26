import connect from '../app/api/lib/mongodb';
import dotenv from 'dotenv';

// Завантажуємо змінні середовища
dotenv.config({ path: '.env.local' });

async function checkBrandModels() {
  try {
    await connect();
    
    const { default: BrandModel } = await import('../app/api/models/BrandModel');
    
    console.log('Перевіряємо всі марки та моделі...');
    
    // Отримуємо всі записи
    const allBrandModels = await BrandModel.find({});
    console.log(`Загальна кількість записів: ${allBrandModels.length}`);
    
    // Групуємо за типом
    const brands = allBrandModels.filter(item => item.type === 'brand');
    const models = allBrandModels.filter(item => item.type === 'model');
    
    console.log(`Марки: ${brands.length}`);
    console.log(`Моделі: ${models.length}`);
    
    // Перевіряємо активність
    const activeBrands = brands.filter(item => item.isActive);
    const inactiveBrands = brands.filter(item => !item.isActive);
    
    const activeModels = models.filter(item => item.isActive);
    const inactiveModels = models.filter(item => !item.isActive);
    
    console.log(`Активні марки: ${activeBrands.length}`);
    console.log(`Неактивні марки: ${inactiveBrands.length}`);
    console.log(`Активні моделі: ${activeModels.length}`);
    console.log(`Неактивні моделі: ${inactiveModels.length}`);
    
    // Показуємо неактивні записи
    if (inactiveBrands.length > 0) {
      console.log('\nНеактивні марки:');
      inactiveBrands.forEach(brand => {
        console.log(`- ${brand.name} (ID: ${brand._id})`);
      });
    }
    
    if (inactiveModels.length > 0) {
      console.log('\nНеактивні моделі:');
      inactiveModels.forEach(model => {
        console.log(`- ${model.name} (ID: ${model._id})`);
      });
    }
    
    // Показуємо перші 10 активних марок
    console.log('\nПерші 10 активних марок:');
    activeBrands.slice(0, 10).forEach(brand => {
      console.log(`- ${brand.name}`);
    });
    
    // Показуємо перші 10 активних моделей
    console.log('\nПерші 10 активних моделей:');
    activeModels.slice(0, 10).forEach(model => {
      console.log(`- ${model.name}`);
    });
    
    // Перевіряємо, чи є записи з isActive: undefined
    const undefinedActive = allBrandModels.filter(item => item.isActive === undefined);
    if (undefinedActive.length > 0) {
      console.log(`\nЗаписи з isActive: undefined: ${undefinedActive.length}`);
      console.log('Виправляємо...');
      
      await BrandModel.updateMany(
        { isActive: { $exists: false } },
        { $set: { isActive: true } }
      );
      
      console.log('Виправлено!');
    }
    
  } catch (error) {
    console.error('Помилка:', error);
  } finally {
    process.exit(0);
  }
}

checkBrandModels();
