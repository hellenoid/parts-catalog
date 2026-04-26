const fetch = require('node-fetch');

// Тестовий запит до API sales
async function testSalesAPI() {
  try {
    console.log('🧪 Тестуємо API sales...');
    
    // Спочатку отримаємо токен (потрібно буде вставити реальний токен)
    // Це потрібно буде оновити з реальними даними автентифікації
    const token = 'YOUR_TOKEN_HERE'; // Замініть на реальний токен
    
    console.log('📤 Робимо запит до /api/sales...');
    
    const response = await fetch('http://localhost:3000/api/sales?limit=10', {
      method: 'GET',
      headers: {
        'Cookie': `token=${token}`,
        'Content-Type': 'application/json'
      }
    });
    
    console.log('📥 Статус відповіді:', response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Помилка API:', errorText);
      return;
    }
    
    const data = await response.json();
    console.log('📊 Дані з API:', {
      hasSales: !!data.sales,
      salesCount: data.sales?.length || 0,
      hasPagination: !!data.pagination,
      totalCount: data.pagination?.total || data.count || 'unknown'
    });
    
    if (data.sales && data.sales.length > 0) {
      console.log('📋 Перші 3 записи:');
      data.sales.slice(0, 3).forEach((sale, index) => {
        console.log(`  ${index + 1}. ${sale.saleNumber} - ${sale.amount}$ - ${sale.saleDate}`);
        console.log(`     invoiceIds: ${sale.invoiceIds?.length || 0}`);
        console.log(`     status: ${sale.status}`);
      });
    }
    
  } catch (error) {
    console.error('❌ Помилка тесту:', error);
  }
}

testSalesAPI();
