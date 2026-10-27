# Архітектура XML Feed Generation для Vercel

## 📋 Огляд

Ця архітектура вирішує проблеми з генерацією великих XML-фідів (70k+ товарів) на Vercel:

- **Проблема:** Таймаути (5 хв на Pro, 10-60 сек на Hobby), OutOfMemory помилки
- **Рішення:** Streaming генерація + Vercel Blob Storage + GitHub Actions (щогодини) + Manual trigger

## 🏗️ Архітектура

```
┌─────────────────────────────────────────────────────────────┐
│              GitHub Actions (щогодини)                         │
│  - HTTP запит до async endpoint                             │
│  - Отримує taskId миттєво                                   │
│  - Поллінг статусу endpoint                                 │
│  - Без обмежень Vercel Hobby                                 │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              Async Endpoint (/api/xml-feed-generator/async)   │
│  - Відповідає миттєво з taskId                              │
│  - Створює task в xmlExportTasks                             │
│  - Запускає генерацію в фоні з after()                      │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              Status Endpoint (/api/xml-feed-generator/status/[taskId]) │
│  - Повертає статус task (queued/running/done/error)         │
│  - GitHub Actions чекає завершення                          │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              Manual Trigger (з адмінки)                       │
│  POST /api/xml-feed-generator/manual (сесія користувача)      │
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

### 2.1. MongoDB Collections

**`xmlExportTasks`** - Асинхронні завдання для GitHub Actions
```typescript
{
  _id: ObjectId,
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled',
  createdAt: Date,
  updatedAt: Date,
  startedAt: Date | null,
  finishedAt: Date | null,
  progress: string | null,
  error: string | null,
  configsToProcess: number,
  configIds: string[],
  results: any[],
  totalDuration: number | null
}
```

**`xmlExportJobs`** - Джоби для відстеження в UI (manual trigger та async)
```typescript
{
  _id: ObjectId,
  configId: string,
  configName: string,
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled',
  createdAt: Date,
  updatedAt: Date,
  startedAt: Date | null,
  finishedAt: Date | null,
  progress: string | null,
  error: string | null,
  bytes: number | null,
  dataVersion: string | null,
  partsCount: number | null,
  lastDataUpdate: string | null
}
```

### 3. `app/api/xml-feed-generator/async/route.ts`
Async endpoint для GitHub Actions.

**Endpoint:** `GET /api/xml-feed-generator/async`

**Параметри:**
- `configId` (опційно) - ID конкретного конфігу
- `force=1` (опційно) - примусове оновлення

**Авторизація:**
```bash
Authorization: Bearer {CRON_SECRET}
```

**Відповідь:**
```json
{
  "success": true,
  "taskId": "507f1f77bcf86cd799439011",
  "message": "Generation started in background",
  "configsToProcess": 3,
  "timestamp": "2026-10-27T12:00:00.000Z"
}
```

**Як працює:**
- Відповідає миттєво (без тайм-ауту)
- Створює task в колекції `xmlExportTasks`
- Запускає генерацію в фоні з `after()`
- GitHub Actions поллінгом перевіряє статус через `/api/xml-feed-generator/status/[taskId]`

### 4. `app/api/xml-feed-generator/status/[taskId]/route.ts`
Endpoint для перевірки статусу асинхронного завдання.

**Endpoint:** `GET /api/xml-feed-generator/status/[taskId]`

**Авторизація:**
```bash
Authorization: Bearer {CRON_SECRET}
```

**Відповідь:**
```json
{
  "taskId": "507f1f77bcf86cd799439011",
  "status": "running",
  "progress": "Processing 2/3: PromUA Feed (5000/72345)",
  "createdAt": "2026-10-27T12:00:00.000Z",
  "startedAt": "2026-10-27T12:00:01.000Z",
  "finishedAt": null,
  "configsToProcess": 3,
  "results": [],
  "error": null,
  "totalDuration": null
}
```

**Статуси:**
- `queued` - завдання в черзі
- `running` - генерується
- `done` - успішно завершено
- `error` - завершено з помилкою
- `cancelled` - скасовано

### 5. `app/api/xml-feed-generator/route.ts`
Legacy Cron Job endpoint для фонової генерації (використовуйте async endpoint для GitHub Actions).

**Endpoint:** `GET /api/xml-feed-generator`

**Параметри:**
- `configId` (опційно) - ID конкретного конфігу
- `force=1` (опційно) - примусове оновлення

**Авторизація:**
```bash
Authorization: Bearer {CRON_SECRET}
```

**Розклад:** Щодня о 3:00 ночі (налаштовано в `vercel.json`)
**Примітка:** Hobby план обмежує cron jobs до одного на день.

### 6. `app/api/xml-feed-generator/manual/route.ts`
Manual trigger endpoint для ручного запуску з адмінки.

**Endpoint:** `POST /api/xml-feed-generator/manual`

**Параметри:**
- `configId` (опційно) - ID конкретного конфігу
- `force=1` (опційно) - примусове оновлення

**Авторизація:** Сесія користувача (через middleware)

**Використання:** Кнопка в адмінці для ручного запуску генерації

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
    "@vercel/blob": "^1.1.1"
  }
}
```

3. Після деплою Vercel автоматично запропонує налаштувати Blob Storage.

#### Manual налаштування:

Перейдіть в Vercel Dashboard → Storage → Create Database → Blob.

### 3. vercel.json

Конфігурація вже оновлена для Hobby плану:

```json
{
  "crons": [
    {
      "path": "/api/currency-rates/auto-import",
      "schedule": "0 9 * * *"
    },
    {
      "path": "/api/xml-feed-generator",
      "schedule": "0 3 * * *"
    }
  ],
  "functions": {
    "app/api/currency-rates/import/route.ts": {
      "maxDuration": 60
    },
    "app/api/xml-feed-generator/route.ts": {
      "maxDuration": 300
    }
  }
}
```

**Примітки:**
- `schedule: "0 3 * * *"` - щодня о 3:00 ночі (Hobby план обмежує до одного cron job на день)
- `maxDuration: 300` (5 хв) - максимум для Hobby плану
- Для Pro плану можна змінити на `maxDuration: 600` та schedule `0 */6 * * *` (кожні 6 годин)

### 4. Ліміти Vercel

| Plan | maxDuration | Memory | Blob Storage |
|------|-------------|--------|--------------|
| Free | 10-60 сек   | 1GB    | 500MB        |
| Pro  | 60-600 сек  | 4GB    | 500GB       |

**Рекомендація:** GitHub Actions для щогодинної генерації (без обмежень Vercel Hobby).

## 🚀 Деплой

### 1. Підготовка

```bash
git add .
git commit -m "Add streaming XML generation with Blob Storage and GitHub Actions"
git push
```

### 2. Налаштування Vercel

1. Deploy на Vercel
2. Додайте `CRON_SECRET` в Environment Variables
3. Додайте `BLOB_READ_WRITE_TOKEN` (автоматично при створенні Blob Storage)

### 3. Налаштування GitHub Actions

1. Перейдіть в GitHub Repository → Settings → Secrets and variables → Actions
2. Додайте secrets:
   - `VERCEL_URL`: URL вашого Vercel додатку (наприклад: `at-ua.vercel.app`)
   - `CRON_SECRET`: той самий, що в Vercel Environment Variables
3. Перевірте workflow в Actions → XML Feeds Generation

Дивіться детальну інструкцію в [XML_FEED_GITHUB_ACTIONS.md](./XML_FEED_GITHUB_ACTIONS.md)

### 4. Тестування

#### Тест manual trigger (з адмінки):
```bash
curl -X POST \
  "https://your-domain.vercel.app/api/xml-feed-generator/manual?configId=507f1f77bcf86cd799439011"
```

#### Тест публічного фіду:
```bash
curl "https://your-domain.vercel.app/api/xml-export-public/YOUR_TOKEN"
```

#### Тест GitHub Actions вручну:
1. GitHub Repository → Actions → XML Feeds Generation
2. Click "Run workflow"

## 📊 Моніторинг

### Логи

Перевірте логи в:
- **Vercel Dashboard:** Functions → xml-feed-generator, xml-feed-generator/manual
- **GitHub Actions:** Repository → Actions → XML Feeds Generation
- Functions → xml-feed-generator/manual
- Functions → xml-export-public

### Метрики

Cron Job та manual trigger повертають JSON з результатами:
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

## 🎛️ Кнопка в адмінці

Для ручного запуску генерації додайте кнопку в адмінку на сторінці `XML Export Config`:

```tsx
// admin/xml-export-config/page.tsx
<button
  onClick={async () => {
    const response = await fetch('/api/xml-feed-generator/manual', {
      method: 'POST',
    });
    const result = await response.json();
    alert(result.success ? 'Генерація запущена' : 'Помилка');
  }}
>
  Генерувати всі фіди
</button>
```

Або для конкретного конфігу:

```tsx
<button
  onClick={async () => {
    const response = await fetch(`/api/xml-feed-generator/manual?configId=${configId}`, {
      method: 'POST',
    });
    const result = await response.json();
    alert(result.success ? 'Генерація запущена' : 'Помилка');
  }}
>
  Оновити цей фід
</button>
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

### 3. Таймаут генерації (GitHub Actions 504)

**Рішення:**
- Використовуйте async endpoint `/api/xml-feed-generator/async` замість прямого виклику
- GitHub Actions автоматично використовує поллінг для чекання завершення
- Якщо тайм-аут все ще відбувається, збільшіть `MAX_RETRIES` в workflow (зараз 60)
- Зменшіть BATCH_SIZE в `xml-stream-generator.ts` (зараз 1000)
- Зменшіть OE_BATCH_SIZE (зараз 5000)

### 4. Hobby Plan обмеження

**Рішення:**
- Cron Job обмежений до одного на день (налаштовано на 3:00 ночі)
- Використовуйте GitHub Actions для щогодинної генерації (async endpoint)
- Використовуйте manual trigger з адмінки для додаткових оновлень
- Або розгляньте Pro план для частіших cron jobs (кожні 6 годин)

### 5. Async endpoint не запускає генерацію

**Перевірте:**
- Логи Vercel для endpoint `/api/xml-feed-generator/async`
- `after()` працює коректно
- Task створюється в `xmlExportTasks` колекції
- Маєте достатньо ресурсів для генерації

### 6. Memory overflow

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
| Cron Job | ❌ (видалено) | ✅ (щодня) |
| Manual trigger | ❌ | ✅ (з адмінки) |

## 💰 Порівняння Vercel планів

| Функція | Hobby (Free) | Pro ($20/міс) |
|---------|--------------|---------------|
| Cron Jobs | 1 на день | Безліміт |
| maxDuration | 60 сек (Hobby) | 60-600 сек (Pro) |
| Blob Storage | 500MB | 500GB |
| Memory | 1GB | 4GB |
| Рекомендовано для | Тестування, MVP | Production |

**Рекомендація:**
- Hobby план: достатньо для тестування та неактивних маркетплейсів
- Pro план: рекомендовано для production з частими оновленнями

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

## � GitHub Actions Integration

### Workflow Flow

1. **Start Generation:**
   ```bash
   GET /api/xml-feed-generator/async
   Authorization: Bearer {CRON_SECRET}
   ```
   - Endpoint відповідає миттєво з `taskId`
   - Створює task в `xmlExportTasks` колекції
   - Запускає генерацію в фоні з `after()`

2. **Poll Status:**
   ```bash
   GET /api/xml-feed-generator/status/[taskId]
   Authorization: Bearer {CRON_SECRET}
   ```
   - GitHub Actions чекає 10 секунд між спробами
   - Максимум 60 спроб (10 хвилин)
   - Перевіряє статус: `queued` → `running` → `done`/`error`

3. **Result:**
   - Якщо `done`: workflow успішно завершується
   - Якщо `error`: workflow завершується з помилкою
   - Якщо тайм-аут: workflow завершується з помилкою

### Статуси Task

| Статус | Опис |
|--------|------|
| `queued` | Завдання створено, очікує запуску |
| `running` | Генерація в процесі |
| `done` | Успішно завершено |
| `error` | Завершено з помилкою |
| `cancelled` | Скасовано користувачем |

### Моніторинг

Перегляньте логи в:
- **GitHub Actions:** Repository → Actions → XML Feeds Generation
- **Vercel Dashboard:** Functions → xml-feed-generator-async
- **MongoDB:** `db.xmlExportTasks.find().sort({ createdAt: -1 })`

## �📝 Резюме

Нова архітектура:
- ✅ Вирішує проблеми з таймаутами (async endpoint + polling)
- ✅ Мінімізує споживання пам'яті
- ✅ Забезпечує швидку відповідь для роботів
- ✅ Підтримує скасування генерації
- ✅ Автоматичне оновлення щогодини через GitHub Actions
- ✅ Моніторинг та логування

**Вимоги:**
- Vercel Hobby план достатньо (async endpoint вирішує тайм-аути)
- Vercel Blob Storage (автоматично)
- CRON_SECRET в Environment Variables та GitHub Secrets
