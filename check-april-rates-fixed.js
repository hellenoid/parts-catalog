require('dotenv').config();
const { MongoClient } = require('mongodb');

async function checkAprilRates() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('❌ MONGODB_URI не знайдено в змінних середовища');
    return;
  }
  
  const client = new MongoClient(uri);
  
  try {
    await client.connect();
    console.log('✅ Підключено до MongoDB');
    
    const db = client.db('parts-catalog');
    const collection = db.collection('currencyrates');
    
    // Квітень 2026
    const aprilStart = new Date('2026-04-01T00:00:00.000Z');
    const aprilEnd = new Date('2026-04-30T23:59:59.999Z');
    
    console.log('\n🔍 Перевіряю курси за Квітень 2026...');
    console.log('Діапазон:', aprilStart.toISOString(), 'до', aprilEnd.toISOString());
    
    const aprilRates = await collection.find({
      date: { $gte: aprilStart, $lte: aprilEnd }
    }).sort({ date: 1 }).toArray();
    
    console.log('\n📊 Знайдено курсів за Квітень:', aprilRates.length);
    
    if (aprilRates.length > 0) {
      console.log('📋 Список курсів:');
      aprilRates.forEach((rate, index) => {
        console.log(`${index + 1}. ${rate.date.toISOString().split('T')[0]} - ${rate.currency}: купівля ${rate.buyRate}, продаж ${rate.sellRate}`);
      });
    } else {
      console.log('❌ Курсів за Квітень не знайдено');
    }
    
    // Перевіримо всі курси в базі
    const allRates = await collection.find({}).sort({ date: -1 }).limit(10).toArray();
    console.log('\n📊 Останні курси в базі:');
    allRates.forEach((rate, index) => {
      console.log(`${index + 1}. ${rate.date.toISOString().split('T')[0]} - ${rate.currency}`);
    });
    
    // Перевіримо чи є взагалі якісь курси
    const totalCount = await collection.countDocuments();
    console.log('\n📊 Загальна кількість курсів у базі:', totalCount);
    
    // Перевіримо чи є курси за 2026 рік
    const year2026Start = new Date('2026-01-01T00:00:00.000Z');
    const year2026End = new Date('2026-12-31T23:59:59.999Z');
    const rates2026 = await collection.find({
      date: { $gte: year2026Start, $lte: year2026End }
    }).sort({ date: 1 }).toArray();
    
    console.log('\n📊 Курси за 2026 рік:', rates2026.length);
    if (rates2026.length > 0) {
      const months = [...new Set(rates2026.map(rate => rate.date.toISOString().split('T')[0].substring(0, 7)))];
      console.log('Місяці з курсами:', months.join(', '));
    }
    
  } catch (error) {
    console.error('❌ Помилка:', error);
  } finally {
    await client.close();
  }
}

checkAprilRates();
