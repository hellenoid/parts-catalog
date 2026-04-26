// Простий тест для перевірки, чи працює fetch з браузера
const fetch = require('node-fetch');

async function testGroupsPageFetch() {
  try {
    console.log('Testing fetch as it would work in browser...');
    
    // Симулюємо запит, як робить сторінка
    const response = await fetch('http://localhost:3000/api/categories?page=1&limit=1000');
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    
    console.log('Response status:', response.status);
    console.log('Categories count:', data.categories?.length || 0);
    console.log('Total count:', data.totalCount);
    
    if (data.categories && data.categories.length > 0) {
      console.log('Sample category:', data.categories[0]);
      console.log('✅ Fetch works correctly');
    } else {
      console.log('❌ No categories found');
    }
    
  } catch (error) {
    console.error('❌ Fetch error:', error.message);
  }
}

testGroupsPageFetch();
