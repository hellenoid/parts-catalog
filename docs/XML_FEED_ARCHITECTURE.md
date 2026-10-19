# Архітектура XML Feed Generation для Vercel

## 📋 Огляд

Ця архітектура вирішує проблеми з генерацією великих XML-фідів (70k+ товарів) на Vercel:

- **Проблема:** Таймаути (5 хв на Pro, 10-60 сек на Hobby), OutOfMemory помилки
- **Рішення:** Streaming генерація + Vercel Blob Storage + Cron Job для фонової генерації

## 🏗️ Архітектура

```
┌─────────────────────────────────────────────────────────────┐
│                   Vercel Cron Job (кожні 6 годин)             │
│  GET /api/xml-feed-generator (CRON_SECRET авторизація)        │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              Streaming XML Generator                         │
│  - Завантажує дані батчами (1000 товарів)                    │
│  - Генерує XML частинами без завантаження в пам'ять         │
│  - Підтримує abort для скасування                           │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              Vercel Blob Storage                             │
│  - Зберігає XML файли (обмеження: 500MB на файл)            │
│  - TTL: 6 годин                                              │
│  - Публічний доступ через CDN                                 │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              Публічний ендпоінт                              │
│  GET /api/xml-export-public/[token]                          │
│  - Віддає файл з Blob за мілісекунди                         │
│  - Fallback до прямої генерації для прев'ю                   │
└─────────────────────────────────────────────────────────────┘
```

## 📁 Нові файли

### 1. `app/api/lib/xml-stream-generator.ts`
Streaming генератор XML без завантаження всіх даних в пам'ять.

**Ключові особливості:**
- Batch processing: 1000 товарів за ітерацію
- Streaming з Node.js Readable stream
- Підтримка AbortSignal для скасування
- Progress callback для моніторингу
- OE дані завантажуються батчами по 5000 записів

**Використання:**
```typescript
import { generateXmlStream } from '@/app/api/lib/xml-stream-generator';

const { stream, metadata } = await generateXmlStream(db, {
  config,
  signal: abortSignal,
  onProgress: (processed, total) => {
    console.log(`Progress: ${processed}/${total}`);
  },
});
```

### 2. `app/api/lib/blob-storage.ts`
Service для роботи з Vercel Blob Storage.

**Функції:**
- `storeXmlFile()` - зберігає XML файл
- `getXmlFileUrl()` - отримує URL файлу
- `hasValidXmlFile()` - перевіряє актуальність
- `deleteXmlFile()` - видаляє файл
- `cleanupOldFiles()` - очищає застарілі файли
- `listAllXmlFiles()` - список всіх файлів

**TTL:** 6 годин (налаштовується в константі)

### 3. `app/api/xml-feed-generator/route.ts`
Cron Job endpoint для фонової генерації.

**Endpoint:** `GET /api/xml-feed-generator`

**Параметри:**
- `configId` (опційно) - ID конкретного конфігу
- `force=1` (опційно) - примусове оновлення

**Авторизація:**
```bash
Authorization: Bearer {CRON_SECRET}
```

**Розклад:** Кожні 6 годин (налаштовано в `vercel.json`)

## ⚙️ Налаштування

### 1. Environment Variables

Додайте в Vercel Dashboard → Settings → Environment Variables:

```bash
# Секрет для авторизації Cron Job
CRON_SECRET=your-random-secret-here

# Vercel Blob Storage (автоматично на Vercel)
BLOB_READ_WRITE_TOKEN=...
```

**Генерація CRON_SECRET:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Vercel Blob Storage

#### Якщо ще не налаштовано:

1. Встановіть пакет:
```bash
npm install @vercel/blob
```

2. Додайте в `package.json` (вже додано):
```json
{
  "dependencies": {
    "@vercel/blob": "^1.0.0"
  }
}
```

3. Після деплою Vercel автоматично запропонує налаштувати Blob Storage.

#### Manual налаштування:

Перейдіть в Vercel Dashboard → Storage → Create Database → Blob.

### 3. vercel.json

Конфігурація вже оновлена:

```json
{
  "crons": [
    {
      "path": "/api/xml-feed-generator",
      "schedule": "0 */6 * * *"
    }
  ],
  "functions": {
    "app/api/xml-feed-generator/route.ts": {
      "maxDuration": 600
    }
  }
}
```

**Примітка:** `maxDuration: 600` (10 хв) вимагає Pro план Vercel.

### 4. Ліміти Vercel

| Plan | maxDuration | Memory | Blob Storage |
|------|-------------|--------|--------------|
| Free | 10-60 сек   | 1GB    | 500MB        |
| Pro  | 60-600 сек  | 4GB    | 500GB       |

**Рекомендація:** Pro план для Cron Job (10 хв достатньо для 70k+ товарів).

## 🚀 Деплой

### 1. Підготовка

```bash
git add .
git commit -m "Add streaming XML generation with Blob Storage"
git push
```

### 2. Налаштування Vercel

1. Deploy на Vercel
2. Додайте `CRON_SECRET` в Environment Variables
3. Додайте `BLOB_READ_WRITE_TOKEN` (автоматично при створенні Blob Storage)
4. Перевірте Cron Job в Settings → Cron Jobs

### 3. Тестування

#### Тест Cron Job:
```bash
curl -H "Authorization: Bearer YOUR_CRON_SECRET" \
  "https://your-domain.vercel.app/api/xml-feed-generator"
```

#### Тест конкретного конфігу:
```bash
curl -H "Authorization: Bearer YOUR_CRON_SECRET" \
  "https://your-domain.vercel.app/api/xml-feed-generator?configId=507f1f77bcf86cd799439011"
```

#### Тест публічного фіду:
```bash
curl "https://your-domain.vercel.app/api/xml-export-public/YOUR_TOKEN"
```

## 📊 Моніторинг

### Логи

Перевірте логи в Vercel Dashboard:
- Functions → xml-feed-generator
- Functions → xml-export-public

### Метрики

Cron Job повертає JSON з результатами:
```json
{
  "success": true,
  "processed": 3,
  "results": [
    {
      "configId": "507f1f77bcf86cd799439011",
      "configName": "PromUA Feed",
      "status": "success",
      "size": 12548392,
      "totalItems": 72345,
      "url": "https://..."
    }
  ],
  "timestamp": "2026-10-19T12:00:00.000Z"
}
```

## 🔧 Troubleshooting

### 1. Cron Job не запускається

**Перевірте:**
- `CRON_SECRET` налаштований в Environment Variables
- Авторизаційний header правильний
- Cron Job активний в Settings → Cron Jobs

### 2. Blob Storage помилки

**Перевірте:**
- `BLOB_READ_WRITE_TOKEN` налаштований
- Blob Storage створений в Dashboard
- Достатньо місця (ліміт 500MB на Free)

### 3. Таймаут генерації

**Рішення:**
- Зменшіть BATCH_SIZE в `xml-stream-generator.ts`
- Зменшіть OE_BATCH_SIZE
- Перейдіть на Pro план для 10 хв maxDuration

### 4. Memory overflow

**Рішення:**
- Streaming вже мінімізує споживання пам'яті
- Перевірте наявність індексів в MongoDB
- Зменшіть розмір батчів

## 🔄 Fallback логіка

Публічний ендпоінт `/api/xml-export-public/[token]` працює так:

1. **Повний фід (не прев'ю):**
   - Спочатку шукає в Blob Storage
   - Якщо знайдено і актуальний → віддає за мілісекунди
   - Якщо не знайдено → fallback до старої логіки з MongoDB кешем

2. **Прев'ю (?limit=N):**
   - Завжди використовує пряму генерацію
   - Не залежить від Blob Storage
   - Швидко (до 2000 товарів)

## 📈 Порівняння з старою архітектурою

| Параметр | Стара архітектура | Нова архітектура |
|----------|------------------|------------------|
| Генерація в пам'яті | ✅ (весь XML) | ❌ (streaming) |
| Вантаження всіх товарів | ✅ (70k+) | ❌ (batch by 1000) |
| Таймаут ризик | ⚠️ (5 хв) | ✅ (кожні 6 годин у фоні) |
| Відповідь роботу | ⚠️ (5-10 хв) | ✅ (< 100ms) |
| Моніторинг прогресу | ❌ | ✅ (progress callback) |
| Abort підтримка | ✅ | ✅ |
| Blob Storage | ❌ | ✅ |
| Cron Job | ❌ (видалено) | ✅ |

## 🎯 Подальші оптимізації

### 1. Edge Functions для віддачі файлу

Можна додати Edge Function для CDN кешування:
```typescript
// app/api/xml-export-public/[token]/route.ts
export const runtime = 'edge';
```

### 2. S3 fallback

Якщо Vercel Blob недоступний, можна додати AWS S3:
```typescript
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
```

### 3. Redis для координації

Для захисту від повторних запусків Cron Job:
```typescript
const lock = await redis.set('xml-gen-lock', '1', { EX: 3600, NX });
if (!lock) return { error: 'Already running' };
```

## 📝 Резюме

Нова архітектура:
- ✅ Вирішує проблеми з таймаутами
- ✅ Мінімізує споживання пам'яті
- ✅ Забезпечує швидку відповідь для роботів
- ✅ Підтримує скасування генерації
- ✅ Автоматичне оновлення кожні 6 годин
- ✅ Моніторинг та логування

**Вимоги:**
- Vercel Pro план (для 10 хв maxDuration)
- Vercel Blob Storage (автоматично)
- CRON_SECRET в Environment Variables
