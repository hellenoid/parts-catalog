#!/usr/bin/env ts-node

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

console.log('🔍 Перевірка конфігурації для Vercel...\n');

// Перевірка package.json
console.log('1. Перевірка package.json...');
try {
  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
  
  if (packageJson.scripts.build?.includes('prisma generate')) {
    console.log('✅ Скрипт build містить prisma generate');
  } else {
    console.log('❌ Скрипт build не містить prisma generate');
  }
  
  if (packageJson.dependencies['@prisma/client']) {
    console.log('✅ @prisma/client встановлено');
  } else {
    console.log('❌ @prisma/client не встановлено');
  }
  
  if (packageJson.devDependencies.prisma) {
    console.log('✅ prisma встановлено як dev dependency');
  } else {
    console.log('❌ prisma не встановлено');
  }
} catch (error) {
  console.log('❌ Помилка читання package.json:', error);
}

// Перевірка vercel.json
console.log('\n2. Перевірка vercel.json...');
try {
  const vercelJson = JSON.parse(readFileSync('vercel.json', 'utf8'));
  
  if (vercelJson.functions) {
    console.log('✅ Функції API налаштовані');
  } else {
    console.log('❌ Функції API не налаштовані');
  }
  
  if (vercelJson.builds) {
    console.log('✅ Збірки налаштовані');
  } else {
    console.log('❌ Збірки не налаштовані');
  }
} catch (error) {
  console.log('❌ Помилка читання vercel.json:', error);
}

// Перевірка tsconfig.json
console.log('\n3. Перевірка tsconfig.json...');
try {
  const tsconfigJson = JSON.parse(readFileSync('tsconfig.json', 'utf8'));
  
  if (tsconfigJson.compilerOptions.moduleResolution === 'node') {
    console.log('✅ moduleResolution встановлено як "node"');
  } else {
    console.log('❌ moduleResolution не встановлено як "node"');
  }
  
  if (tsconfigJson.compilerOptions.paths) {
    console.log('✅ Paths налаштовані');
  } else {
    console.log('❌ Paths не налаштовані');
  }
} catch (error) {
  console.log('❌ Помилка читання tsconfig.json:', error);
}

// Перевірка prisma/schema.prisma
console.log('\n4. Перевірка prisma/schema.prisma...');
if (existsSync('prisma/schema.prisma')) {
  console.log('✅ Prisma схема існує');
  
  const schema = readFileSync('prisma/schema.prisma', 'utf8');
  if (schema.includes('provider = "mongodb"')) {
    console.log('✅ MongoDB провайдер налаштований');
  } else {
    console.log('❌ MongoDB провайдер не налаштований');
  }
  
  if (schema.includes('env("DATABASE_URL")')) {
    console.log('✅ DATABASE_URL використовується в схемі');
  } else {
    console.log('❌ DATABASE_URL не використовується в схемі');
  }
} else {
  console.log('❌ Prisma схема не існує');
}

// Перевірка змінних середовища
console.log('\n5. Перевірка змінних середовища...');
if (process.env.DATABASE_URL) {
  console.log('✅ DATABASE_URL встановлено');
} else {
  console.log('❌ DATABASE_URL не встановлено');
}

if (process.env.JWT_SECRET) {
  console.log('✅ JWT_SECRET встановлено');
} else {
  console.log('❌ JWT_SECRET не встановлено');
}

console.log('\n📋 Рекомендації:');
console.log('1. Переконайтеся, що всі змінні середовища встановлені в Vercel Dashboard');
console.log('2. Перевірте логи збірки в Vercel Dashboard');
console.log('3. Переконайтеся, що MongoDB доступний з Vercel');
console.log('4. Якщо є помилки, перевірте файл VERCEL_SETUP.md');

console.log('\n✅ Перевірка завершена!'); 