// Простий тест для перевірки API рекламних витрат
const fetch = require('node-fetch');

async function testAPI() {
  try {
    console.log('Testing GET /api/advertising-expenses?year=2026&month=2');
    
    const response = await fetch('http://localhost:3002/api/advertising-expenses?year=2026&month=2', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    console.log('Response status:', response.status);
    console.log('Response headers:', response.headers.raw());
    
    const data = await response.text();
    console.log('Response data:', data);
    
  } catch (error) {
    console.error('Error:', error);
  }
}

testAPI();
