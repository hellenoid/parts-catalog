const fetch = require('node-fetch');

async function testArchivedShipments() {
  console.log('=== Тестування архівних відправлень ===');
  
  try {
    // Тест 1: Пошук за ID (має знайти незалежно від архівного статусу)
    console.log('\n1. Тест пошуку за ID:');
    const testId = '65a1b2c3d4e5f6a7b8c9d0e1'; // Замініть на реальний ID
    
    const responseById = await fetch(`http://localhost:3000/api/shipments?ids=${testId}`, {
      headers: {
        'Cookie': 'next-auth.session-token=your-token-here' // Потрібен реальний токен
      }
    });
    
    if (responseById.ok) {
      const data = await responseById.json();
      console.log(`✅ Знайдено відправлень за ID: ${data.shipments?.length || 0}`);
      if (data.shipments && data.shipments.length > 0) {
        console.log('Приклад:', {
          _id: data.shipments[0]._id,
          documentNumber: data.shipments[0].documentNumber,
          status: data.shipments[0].status,
          isArchived: data.shipments[0].isArchived
        });
      }
    } else {
      console.log(`❌ Помилка пошуку за ID: ${responseById.status}`);
    }
    
    // Тест 2: Загальний список (повинен фільтрувати архівні)
    console.log('\n2. Тест загального списку:');
    const responseAll = await fetch('http://localhost:3000/api/shipments?limit=10', {
      headers: {
        'Cookie': 'next-auth.session-token=your-token-here'
      }
    });
    
    if (responseAll.ok) {
      const dataAll = await responseAll.json();
      console.log(`✅ Загальна кількість: ${dataAll.total}`);
      console.log(`✅ Активних відправлень: ${dataAll.shipments?.length || 0}`);
      
      const archivedCount = dataAll.shipments?.filter(s => s.isArchived)?.length || 0;
      console.log(`✅ Архівних у результатах: ${archivedCount}`);
    } else {
      console.log(`❌ Помилка загального списку: ${responseAll.status}`);
    }
    
    // Тест 3: Пошук з includeArchived=true
    console.log('\n3. Тест пошуку з includeArchived=true:');
    const responseArchived = await fetch('http://localhost:3000/api/shipments?includeArchived=true&limit=10', {
      headers: {
        'Cookie': 'next-auth.session-token=your-token-here'
      }
    });
    
    if (responseArchived.ok) {
      const dataArchived = await responseArchived.json();
      console.log(`✅ Всього з includeArchived=true: ${dataArchived.total}`);
      console.log(`✅ Архівних у результатах: ${dataArchived.shipments?.filter(s => s.isArchived)?.length || 0}`);
    } else {
      console.log(`❌ Помилка з includeArchived=true: ${responseArchived.status}`);
    }
    
  } catch (error) {
    console.error('❌ Помилка тестування:', error.message);
  }
}

testArchivedShipments();
