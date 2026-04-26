const fetch = require('node-fetch');

async function testFinalConnection() {
  console.log('=== Фінальний тест зв\'язку замовлень та відправлень ===');
  
  try {
    // Тест: Пошук замовлення з архівними відправленнями
    console.log('\n🔍 Пошук замовлень з invoiceIds...');
    
    const response = await fetch('http://localhost:3000/api/sales?limit=5', {
      headers: {
        'Cookie': 'next-auth.session-token=test' // Спробуємо без токена
      }
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log(`✅ Знайдено замовлень: ${data.sales?.length || 0}`);
      
      const salesWithInvoices = data.sales?.filter(sale => 
        sale.invoiceIds && 
        Array.isArray(sale.invoiceIds) && 
        sale.invoiceIds.length > 0
      ) || [];
      
      console.log(`📦 Замовлень з invoiceIds: ${salesWithInvoices.length}`);
      
      for (const sale of salesWithInvoices.slice(0, 3)) {
        console.log(`\n📋 Замовлення: ${sale.saleNumber || sale._id}`);
        console.log(`   Invoice IDs: ${sale.invoiceIds.join(', ')}`);
        
        // Тестуємо пошук кожного invoiceId
        for (const invoiceId of sale.invoiceIds) {
          try {
            const shipmentResponse = await fetch(`http://localhost:3000/api/shipments?ids=${invoiceId}`, {
              headers: {
                'Cookie': 'next-auth.session-token=test'
              }
            });
            
            if (shipmentResponse.ok) {
              const shipmentData = await shipmentResponse.json();
              const shipment = shipmentData.shipments?.[0];
              
              if (shipment) {
                console.log(`   ✅ ${invoiceId}: ${shipment.documentNumber} (${shipment.status}) [${shipment.isArchived ? 'Архівне' : 'Активне'}]`);
              } else {
                console.log(`   ❌ ${invoiceId}: Не знайдено`);
              }
            } else {
              console.log(`   ❌ ${invoiceId}: Помилка API: ${shipmentResponse.status}`);
            }
          } catch (error) {
            console.log(`   ❌ ${invoiceId}: Помилка: ${error.message}`);
          }
        }
      }
    } else {
      console.log(`❌ Помилка отримання замовлень: ${response.status}`);
    }
    
  } catch (error) {
    console.error('❌ Загальна помилка:', error.message);
  }
}

testFinalConnection();
