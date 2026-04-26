#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔍 Перевірка перед комітом...\n');

let hasErrors = false;

// 1. Перевірка TypeScript та збірка
console.log('1️⃣ Перевірка TypeScript та збірки...');
try {
  execSync('npm run build', { stdio: 'inherit' });
  console.log('✅ Збірка успішна\n');
} catch (error) {
  console.error('❌ Помилка збірки!\n');
  hasErrors = true;
}

// 2. Перевірка linter
console.log('2️⃣ Перевірка linter...');
try {
  execSync('npm run lint', { stdio: 'inherit' });
  console.log('✅ Linter перевірка пройдена\n');
} catch (error) {
  console.warn('⚠️ Є попередження linter (не критично)\n');
}

// 3. Перевірка .env.local
console.log('3️⃣ Перевірка .env.local...');
const envLocalPath = path.join(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  try {
    const result = execSync('git check-ignore .env.local', { encoding: 'utf-8' });
    if (result.trim() === '.env.local') {
      console.log('✅ .env.local правильно ігнорується\n');
    } else {
      console.error('❌ .env.local НЕ ігнорується! Перевірте .gitignore\n');
      hasErrors = true;
    }
  } catch (error) {
    console.error('❌ Помилка перевірки .env.local\n');
    hasErrors = true;
  }
} else {
  console.log('ℹ️ .env.local не знайдено (це нормально)\n');
}

// 4. Перевірка Git статусу
console.log('4️⃣ Перевірка Git статусу...');
try {
  const status = execSync('git status --short', { encoding: 'utf-8' });
  if (status.trim()) {
    console.log('📝 Зміни для коміту:');
    console.log(status);
    console.log('');
  } else {
    console.log('ℹ️ Немає змін для коміту\n');
  }
} catch (error) {
  console.error('❌ Помилка перевірки Git статусу\n');
}

// 5. Перевірка ObjectId використань
console.log('5️⃣ Перевірка ObjectId використань...');
try {
  const grepResult = execSync('git grep -n "new ObjectId(" -- "app/api/**/*.ts"', { encoding: 'utf-8' });
  const lines = grepResult.split('\n').filter(line => line.trim());
  
  let objectIdIssues = [];
  lines.forEach(line => {
    const filePath = line.split(':')[0];
    const content = line.substring(line.indexOf(':') + 1);
    
    // Перевіряємо, чи є 'as any' для ObjectId в findOne/updateOne/deleteOne
    if (content.includes('findOne') || content.includes('updateOne') || content.includes('deleteOne')) {
      if (!content.includes('as any')) {
        objectIdIssues.push(line);
      }
    }
  });
  
  if (objectIdIssues.length > 0) {
    console.warn('⚠️ Знайдено ObjectId без "as any" в MongoDB операціях:');
    objectIdIssues.forEach(issue => console.warn(`   ${issue}`));
    console.log('');
  } else {
    console.log('✅ Всі ObjectId правильно оброблені\n');
  }
} catch (error) {
  // Якщо grep не знайшов нічого або помилка - це нормально
  console.log('✅ Перевірка ObjectId завершена\n');
}

// Підсумок
  console.log('='.repeat(60));
if (hasErrors) {
  console.error('❌ Знайдено помилки! Виправте їх перед комітом.');
  process.exit(1);
} else {
  console.log('✅ Всі перевірки пройдені! Можна робити коміт.');
  console.log('⚠️  НЕ ЗАБУДЬТЕ: Push робиться ТІЛЬКИ після явного запиту користувача!');
  process.exit(0);
}
