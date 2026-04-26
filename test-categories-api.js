const fetch = require('node-fetch');

async function testCategoriesAPI() {
  try {
    console.log('Testing /api/categories endpoint...');
    
    const response = await fetch('http://localhost:3000/api/categories?limit=5');
    const data = await response.json();
    
    console.log('Response status:', response.status);
    console.log('Response data:', JSON.stringify(data, null, 2));
    
    if (data.categories && data.categories.length > 0) {
      console.log(`Found ${data.categories.length} categories`);
      data.categories.forEach((cat, index) => {
        console.log(`${index + 1}. ${cat.nameUA} / ${cat.nameRU}`);
      });
    } else {
      console.log('No categories found');
    }
  } catch (error) {
    console.error('Error testing API:', error.message);
  }
}

testCategoriesAPI();
