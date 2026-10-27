# XML Feeds Generation via GitHub Actions

## Опис

GitHub Actions workflow для автоматичної генерації XML фідів щогодини з використанням асинхронного підходу.

## Як працює

1. GitHub Actions викликає `/api/xml-feed-generator/async` для запуску генерації
2. Endpoint відповідає миттєво з `taskId`
3. GitHub Actions поллінгом перевіряє статус через `/api/xml-feed-generator/status/[taskId]`
4. Коли статус `done` або `error`, workflow завершується

Цей підхід вирішує проблему тайм-аутів Vercel (504 FUNCTION_INVOCATION_TIMEOUT).

## Налаштування

### 1. Додайте Secrets в GitHub Repository

Перейдіть в GitHub Repository → Settings → Secrets and variables → Actions → New repository secret

Додайте наступні secrets:

- **`VERCEL_URL`**: URL вашого Vercel додатку (наприклад: `at-ua.vercel.app`)
- **`CRON_SECRET`**: Секрет для авторизації Cron Job (той самий, що в Vercel Environment Variables)

### 2. Згенеруйте CRON_SECRET (якщо ще немає)

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Додайте CRON_SECRET в Vercel Environment Variables

Vercel Dashboard → Settings → Environment Variables:
- Name: `CRON_SECRET`
- Value: ваш згенерований секрет

### 4. Запустіть workflow вручну для тестування

GitHub Repository → Actions → XML Feeds Generation → Run workflow

## Розклад

- **Автоматично:** Щогодини (`0 * * * *`)
- **Вручну:** Через GitHub Actions UI → Run workflow

## API Endpoints

### Async Start Endpoint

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

### Status Check Endpoint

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

## Перевірка

Перегляньте логи в GitHub Actions → XML Feeds Generation → останній запуск

Логи також будуть доступні в Vercel Dashboard → Functions → xml-feed-generator-async

## Моніторинг

### MongoDB

Перевірте статус завдань в колекції `xmlExportTasks`:

```javascript
db.xmlExportTasks.find().sort({ createdAt: -1 }).limit(10)
```

### GitHub Actions

GitHub Actions покаже прогрес в реальному часі:
```
[0/60] Статус: running, Прогрес: Processing 1/3: PromUA Feed (1000/72345)
[1/60] Статус: running, Прогрес: Processing 1/3: PromUA Feed (2000/72345)
...
✅ Генерація успішно завершена
```

## Troubleshooting

### 1. Task не запускається

**Перевірте:**
- `CRON_SECRET` налаштований в GitHub Secrets
- `CRON_SECRET` налаштований в Vercel Environment Variables
- Секрети збігаються

### 2. Task застряг в статусі "queued"

**Причина:** Фонова генерація не запустилася

**Рішення:**
- Перевірте логи Vercel для endpoint `/api/xml-feed-generator/async`
- Переконайтеся, що `after()` працює коректно

### 3. Тайм-аут поллінгу

**Причина:** Генерація займає більше 10 хвилин (60 спроб × 10 секунд)

**Рішення:**
- Збільште `MAX_RETRIES` в workflow (зараз 60)
- Зменшіть розмір батчів в `xml-stream-generator.ts`
- Перевірте наявність індексів в MongoDB

### 4. Помилка авторизації

**Причина:** Неправильний `CRON_SECRET`

**Рішення:**
- Перевірте, що секрети однакові в GitHub та Vercel
- Оновіть секрети в обох місцях
