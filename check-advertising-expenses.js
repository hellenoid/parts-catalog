// Простий скрипт для перевірки роботи витрат на рекламу
// Запустіть: node check-advertising-expenses.js

const { MongoClient } = require('mongodb');

async function checkAdvertisingExpenses() {
  const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017');
  
  try {
    await client.connect();
    const db = client.db();
    
    console.log('🔍 Перевірка витрат на рекламу...\n');
    
    // Перевіряємо наявність колекцій
    const collections = await db.listCollections().toArray();
    const advertisingCollections = collections.filter(c => 
      c.name.includes('advertising') || c.name.includes('expenses')
    );
    
    console.log('📁 Знайдені колекції:');
    advertisingCollections.forEach(c => {
      console.log(`  - ${c.name}`);
    });
    
    // Перевіряємо категорії
    const categoriesCollection = db.collection('advertisingcategories');
    const categoriesCount = await categoriesCollection.countDocuments();
    const categories = await categoriesCollection.find({}).toArray();
    
    console.log(`\n📊 Категорії рекламних витрат: ${categoriesCount}`);
    if (categories.length > 0) {
      console.log('Доступні категорії:');
      categories.forEach(cat => {
        console.log(`  - ${cat.name} (бюджет: ${cat.defaultBudgetLimit} ${cat.defaultBudgetCurrency})`);
      });
    }
    
    // Перевіряємо витрати
    const expensesCollection = db.collection('advertisingexpenses');
    const expensesCount = await expensesCollection.countDocuments();
    const expenses = await expensesCollection.find({}).toArray();
    
    console.log(`\n💰 Записи витрат: ${expensesCount}`);
    if (expenses.length > 0) {
      console.log('Знайдені періоди:');
      expenses.forEach(exp => {
        console.log(`  - ${exp.year}-${exp.month.toString().padStart(2, '0')} (${exp.categories?.length || 0} категорій)`);
      });
    }
    
    // Перевіряємо API моделі
    console.log('\n🔧 Перевірка API моделі...');
    try {
      const AdvertisingExpenses = require('./app/api/models/AdvertisingExpenses.ts');
      const AdvertisingCategory = require('./app/api/models/AdvertisingCategory.ts');
      console.log('✅ Моделі успішно завантажені');
    } catch (error) {
      console.log('❌ Помилка завантаження моделей:', error.message);
    }
    
    // Перевіряємо файли
    const fs = require('fs');
    const path = require('path');
    
    console.log('\n📁 Перевірка файлів...');
    const filesToCheck = [
      'app/api/models/AdvertisingExpenses.ts',
      'app/api/models/AdvertisingCategory.ts',
      'app/api/advertising-expenses/route.ts',
      'app/api/advertising-categories/route.ts',
      'app/api/advertising-categories/initialize/route.ts',
      'app/settings/advertising-expenses/page.tsx'
    ];
    
    filesToCheck.forEach(file => {
      if (fs.existsSync(path.join(__dirname, file))) {
        console.log(`✅ ${file}`);
      } else {
        console.log(`❌ ${file} - файл не знайдено`);
      }
    });
    
    console.log('\n🎉 Перевірку завершено!');
    
  } catch (error) {
    console.error('❌ Помилка під час перевірки:', error);
  } finally {
    await client.close();
  }
}

// Перевіряємо, чи запущено скрипт напряму
if (require.main === module) {
  checkAdvertisingExpenses();
}

module.exports = checkAdvertisingExpenses;
