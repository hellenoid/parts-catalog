// Тест для перевірки нескінченного рендерингу
// Запустіть цей тест у браузерній консолі на сторінці продажів

console.log('🔍 Починаю тестування нескінченного рендерингу...');

// Відстежуємо кількість рендерів
let renderCount = 0;
const originalLog = console.log;
let lastLogTime = Date.now();

console.log = function(...args) {
  if (args[0] && args[0].includes && args[0].includes('useEffect')) {
    renderCount++;
    const currentTime = Date.now();
    const timeDiff = currentTime - lastLogTime;
    
    if (renderCount % 10 === 0) {
      console.warn(`⚠️ Зафіксовано ${renderCount} рендерів useEffect за ${(currentTime - lastLogTime) / 1000}с`);
    }
    
    // Якщо рендери йдуть занадто швидко, це може бути нескінченний цикл
    if (timeDiff < 100 && renderCount > 50) {
      console.error('🚨 Виявлено можливий нескінченний рендеринг!');
      console.trace('Stack trace:');
    }
    
    lastLogTime = currentTime;
  }
  originalLog.apply(console, args);
};

// Моніторинг змін стану React DevTools
if (window.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
  const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
  const originalOnCommitFiberRoot = hook.onCommitFiberRoot;
  
  hook.onCommitFiberRoot = function(...args) {
    renderCount++;
    if (renderCount % 20 === 0) {
      console.warn(`⚠️ React рендер #${renderCount}`);
    }
    return originalOnCommitFiberRoot.apply(this, args);
  };
}

// Перевірка конкретних станів, які можуть спричиняти проблеми
setInterval(() => {
  // Перевіряємо, чи є в DOM елементи, що постійно оновлюються
  const inputs = document.querySelectorAll('input');
  inputs.forEach(input => {
    const value = input.value;
    // Якщо значення змінюється занадто часто, це може бути проблемою
    if (input.dataset.lastValue && input.dataset.lastValue !== value) {
      const changeCount = parseInt(input.dataset.changeCount || '0') + 1;
      input.dataset.changeCount = changeCount.toString();
      
      if (changeCount > 10) {
        console.warn(`⚠️ Input ${input.name || input.id} змінився ${changeCount} разів`);
      }
    }
    input.dataset.lastValue = value;
  });
}, 1000);

console.log('✅ Моніторинг активовано. Відкрийте консоль для спостереження.');
