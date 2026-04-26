// Скрипт для перевірки роботи курсу USD

console.log('🔍 Testing USD rate functionality...');

// Перевірка 1: API endpoint
const testApi = async () => {
  try {
    const response = await fetch('/api/currency-rates/by-date?date=2026-04-02&forceUpdate=false', {
      credentials: 'include'
    });
    const data = await response.json();
    console.log('📊 API Response:', data);
    console.log('💰 USD Rate:', data.rates?.USD || 'Not found');
  } catch (error) {
    console.error('❌ API Error:', error);
  }
};

// Перевірка 2: Логіка умов
const testLogic = () => {
  const testCases = [
    { editingSale: false, isUsdRateManual: false, expected: true },
    { editingSale: false, isUsdRateManual: true, expected: true },
    { editingSale: true, isUsdRateManual: false, expected: true },
    { editingSale: true, isUsdRateManual: true, expected: false }
  ];
  
  testCases.forEach((testCase, index) => {
    const result = !testCase.editingSale || !testCase.isUsdRateManual;
    console.log(`Test ${index + 1}: editingSale=${testCase.editingSale}, isUsdRateManual=${testCase.isUsdRateManual}`);
    console.log(`  Expected: ${testCase.expected}, Got: ${result}, ${result === testCase.expected ? '✅' : '❌'}`);
  });
};

// Перевірка 3: Відображення null значень
const testDisplay = () => {
  const testValues = [null, undefined, 0, 44.53];
  
  testValues.forEach(value => {
    const displayValue = value || 0;
    console.log(`Value: ${value}, Display: ${displayValue}`);
  });
};

console.log('🚀 Running tests...');
testApi();
testLogic();
testDisplay();
console.log('✅ Tests completed');
