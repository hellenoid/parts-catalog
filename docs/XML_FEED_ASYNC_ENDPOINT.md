# Async XML Feed Generation Endpoint

## Огляд

Async endpoint вирішує проблему тайм-аутів Vercel (504 FUNCTION_INVOCATION_TIMEOUT) при генерації XML фідів через GitHub Actions.

## Проблема

GitHub Actions робить HTTP запит до Vercel endpoint для генерації XML фідів. Якщо генерація займає більше 60 секунд (Hobby план) або 300 секунд (Pro план), Vercel повертає помилку 504 FUNCTION_INVOCATION_TIMEOUT.

## Рішення

Асинхронний підхід:
1. GitHub Actions викликає `/api/xml-feed-generator/async`
2. Endpoint відповідає миттєво з `taskId`
3. Генерація запускається в фоні з `after()`
4. GitHub Actions поллінгом перевіряє статус через `/api/xml-feed-generator/status/[taskId]`
5. Коли статус `done` або `error`, workflow завершується

## API Endpoints

### 1. Async Start Endpoint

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

**Приклад запиту:**
```bash
curl -X GET "https://your-domain.vercel.app/api/xml-feed-generator/async" \
  -H "Authorization: Bearer $CRON_SECRET"
```

### 2. Status Check Endpoint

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

**Приклад запиту:**
```bash
curl -X GET "https://your-domain.vercel.app/api/xml-feed-generator/status/507f1f77bcf86cd799439011" \
  -H "Authorization: Bearer $CRON_SECRET"
```

## Статуси Task

| Статус | Опис |
|--------|------|
| `queued` | Завдання створено, очікує запуску |
| `running` | Генерація в процесі |
| `done` | Успішно завершено |
| `error` | Завершено з помилкою |
| `cancelled` | Скасовано користувачем |

## MongoDB Collections

### xmlExportTasks

Колекція для відстеження асинхронних завдань.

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

### xmlExportJobs

Колекція для відстеження джобів в UI (manual trigger та async).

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

## GitHub Actions Workflow

Workflow автоматично використовує async endpoint:

```yaml
jobs:
  generate:
    runs-on: ubuntu-latest
    
    steps:
    - name: Start async XML generation
      id: start
      run: |
        # Запускає асинхронну генерацію
        # Отримує taskId
        ...
      
    - name: Wait for generation to complete
      run: |
        # Поллінг статусу кожні 10 секунд
        # Максимум 60 спроб (10 хвилин)
        # Чекає статус 'done' або 'error'
        ...
```

## Моніторинг

### GitHub Actions

Перегляньте логи в:
- GitHub Repository → Actions → XML Feeds Generation

Прогрес відображається в реальному часі:
```
[0/60] Статус: running, Прогрес: Processing 1/3: PromUA Feed (1000/72345)
[1/60] Статус: running, Прогрес: Processing 1/3: PromUA Feed (2000/72345)
...
✅ Генерація успішно завершена
```

### Vercel Dashboard

Перегляньте логи в:
- Vercel Dashboard → Functions → xml-feed-generator-async

### MongoDB

Перевірте статус завдань:

```javascript
// Останні завдання
db.xmlExportTasks.find().sort({ createdAt: -1 }).limit(10)

// Завдання в процесі
db.xmlExportTasks.find({ status: { $in: ['queued', 'running'] } })

// Завдання з помилками
db.xmlExportTasks.find({ status: 'error' })
```

## Troubleshooting

### 1. Task не запускається

**Перевірте:**
- `CRON_SECRET` налаштований в GitHub Secrets
- `CRON_SECRET` налаштований в Vercel Environment Variables
- Секрети збігаються
- Endpoint доступний (`/api/xml-feed-generator/async`)

### 2. Task застряг в статусі "queued"

**Причина:** Фонова генерація не запустилася

**Рішення:**
- Перевірте логи Vercel для endpoint `/api/xml-feed-generator/async`
- Переконайтеся, що `after()` працює коректно
- Перевірте, що task створюється в `xmlExportTasks` колекції

### 3. Тайм-аут поллінгу

**Причина:** Генерація займає більше 10 хвилин (60 спроб × 10 секунд)

**Рішення:**
- Збільште `MAX_RETRIES` в workflow (зараз 60)
- Зменшіть розмір батчів в `xml-stream-generator.ts`
- Перевірте наявність індексів в MongoDB
- Розгляньте Pro план для більших лімітів

### 4. Помилка авторизації

**Причина:** Неправильний `CRON_SECRET`

**Рішення:**
- Перевірте, що секрети однакові в GitHub та Vercel
- Оновіть секрети в обох місцях
- Переконайтеся, що header правильний: `Authorization: Bearer {CRON_SECRET}`

### 5. Генерація завершується з помилкою

**Перевірте:**
- Логи Vercel для endpoint `/api/xml-feed-generator/async`
- `xmlExportTasks` колекцію для деталей помилки
- `xmlExportJobs` колекцію для кожного конфігу
- MongoDB з'єднання працює коректно
- Blob Storage налаштований (якщо використовується)

## Переваги

✅ **Миттєва відповідь:** Endpoint відповідає менше ніж за 1 секунду
✅ **Без тайм-аутів:** Генерація продовжується в фоні без обмежень
✅ **Моніторинг:** Прогрес відображається в реальному часі
✅ **Надійність:** GitHub Actions чекає завершення або повідомляє про помилку
✅ **Масштабованість:** Працює на Hobby плані без обмежень

## Порівняння з прямим викликом

| Параметр | Прямий виклик | Async endpoint |
|----------|---------------|----------------|
| Час відповіді | 5-10 хв | < 1 сек |
| Тайм-аут ризик | Високий | Низький |
| Моніторинг | Немає | Так |
| Скасування | Немає | Немає (можна додати) |
| GitHub Actions | ❌ 504 помилка | ✅ Працює |

## Далі

- Дивіться детальну архітектуру в [XML_FEED_ARCHITECTURE.md](./XML_FEED_ARCHITECTURE.md)
- Дивіться GitHub Actions інструкцію в [XML_FEED_GITHUB_ACTIONS.md](./XML_FEED_GITHUB_ACTIONS.md)
