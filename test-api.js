// Простий тест для API без автентифікації
const testSalesAPI = async () => {
  try {
    console.log('🧪 Тестуємо API продажів...');
    
    // Спробуємо завантажити дані з API без автентифікації
    const response = await fetch('http://localhost:3000/api/sales?limit=3');
    
    if (response.status === 401) {
      console.log('🔒 API вимагає автентифікацію (статус 401) - це нормально');
      return;
    }
    
    if (!response.ok) {
      console.log('❌ Помилка API:', response.status, response.statusText);
      const text = await response.text();
      console.log('📄 Текст відповіді:', text.substring(0, 500));
      return;
    }
    
    const data = await response.json();
    console.log('✅ API працює!');
    console.log('📊 Дані:', {
      hasSales: !!data.sales,
      salesCount: data.sales?.length || 0,
      hasPagination: !!data.pagination,
      total: data.pagination?.total || 'unknown'
    });
    
  } catch (error) {
    console.error('❌ Помилка тестування API:', error.message);
  }
};

testSalesAPI();
