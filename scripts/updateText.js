const fs = require('fs');
const path = require('path');

// Функція для оновлення тексту в файлі
function updateFileContent(filePath, replacements) {
  let content = fs.readFileSync(filePath, 'utf8');
  
  replacements.forEach(({ from, to }) => {
    content = content.replace(from, to);
  });
  
  fs.writeFileSync(filePath, content);
}

// Шлях до файлу сторінки входу
const loginPagePath = path.join(__dirname, '../app/page.tsx');

// Заміни для тексту
const textReplacements = [
  { from: 'Baz on', to: 'AT Catalog' },
  { from: 'Вход в систему', to: 'Вхід в систему' },
  { from: 'Забыли пароль?', to: 'Забули пароль?' },
  { from: 'Возникли сложности? Свяжитесь со службой поддержки', to: 'Виникли труднощі? Зв\'яжіться з службою підтримки' },
  { from: '8 800 100 15 15', to: '0 000 000 00 00' }
];

// Оновлюємо текст
updateFileContent(loginPagePath, textReplacements);

console.log('Текст успішно оновлено!'); 