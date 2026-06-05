#!/bin/bash

# Скрипт для налаштування збірки Vercel

echo "🚀 Початок збірки..."

# Генеруємо Prisma клієнт
echo "📦 Генерація Prisma клієнта..."
npx prisma generate --schema=./prisma/schema.prisma

# Генеруємо build version файл
echo "🔢 Генерація build version..."
node scripts/generate-build-version.js

# Перевіряємо змінні середовища
echo "🔍 Перевірка змінних середовища..."
if [ -z "$DATABASE_URL" ]; then
    echo "❌ Помилка: DATABASE_URL не встановлено"
    exit 1
fi

echo "✅ DATABASE_URL встановлено"

# Збірка Next.js
echo "🏗️ Збірка Next.js..."
npm run build

echo "✅ Збірка завершена успішно!" 