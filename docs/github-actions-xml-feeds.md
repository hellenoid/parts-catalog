# GitHub Actions XML Feeds Generation

## Огляд

Цей workflow генерує XML фіди для маркетплейсів без обмежень Vercel (60 секунд). Скрипт запускається безпосередньо в GitHub Actions з доступом до MongoDB та Vercel Blob Storage.

## Переваги

- **Без обмежень часу:** На відміну від Vercel Serverless Functions (60 секунд), GitHub Actions не має жорстких обмежень на виконання
- **Прямий доступ до MongoDB:** Генерація відбувається безпосередньо з базою даних
- **Автоматичне оновлення:** Запускається кожні 30 хвилин через cron
- **Ручний запуск:** Можна запустити вручну з параметрами через `workflow_dispatch`

## GitHub Secrets

Для роботи workflow потрібно додати наступні секрети в GitHub repository settings:

### Обов'язкові секрети

1. **`MONGODB_URI`**
   - MongoDB connection string
   - Формат: `mongodb+srv://username:password@cluster.mongodb.net/database`
   - Отримується з Vercel environment variables або MongoDB Atlas

2. **`BLOB_READ_WRITE_TOKEN`**
   - Vercel Blob Storage token для запису файлів
   - Отримується з Vercel project settings > Storage > Blob
   - Формат: `vercel_blob_rw_<token>`

### Необов'язкові (для старого API endpoint)

3. **`VERCEL_URL`** (необов'язково для нового workflow)
   - Ваш Vercel domain
   - Формат: `your-project.vercel.app`
   - Вже налаштований в старому workflow

4. **`CRON_SECRET`** (необов'язково для нового workflow)
   - Секрет для авторизації cron job
   - Генерується: `openssl rand -base64 32`
   - Вже налаштований в старому workflow

## Додавання секретів

1. Перейдіть в GitHub repository
2. Settings > Secrets and variables > Actions
3. Натисніть "New repository secret"
4. Додайте кожен секрет з його значенням

## Використання

### Автоматичний запуск

Workflow запускається автоматично кожні 30 хвилин за розкладом:
```yaml
schedule:
  - cron: '*/30 * * * *'
```

### Ручний запуск

1. Перейдіть в GitHub repository > Actions
2. Виберіть "XML Feeds Generation"
3. Натисніть "Run workflow"
4. Виберіть параметри:
   - **Force refresh:** `true` для примусового оновлення всіх фідів, `false` для використання кешу
   - **Config ID:** ID конкретного конфігу (порожньо для всіх)

## Локальний запуск

Для локального тестування скрипта:

```bash
# Встановити змінні середовища
export MONGODB_URI="mongodb+srv://..."
export BLOB_READ_WRITE_TOKEN="vercel_blob_rw_..."
export FORCE_REFRESH="false"
export CONFIG_ID=""

# Запустити скрипт
npm run generate-xml-feeds
```

## Моніторинг

Переглянути логи виконання можна в GitHub Actions:
- Repository > Actions > XML Feeds Generation
- Клік на конкретний run для перегляду логів

## Структура файлів

- **`.github/workflows/xml-feeds-sync.yml`** - GitHub Actions workflow
- **`scripts/generate-xml-feeds.ts`** - TypeScript скрипт для генерації XML
- **`app/api/lib/xml-stream-generator.ts`** - Streaming XML generator
- **`app/api/lib/blob-storage.ts`** - Vercel Blob Storage service

## Вирішення проблем

### Помилка "MONGODB_URI not set"
- Перевірте, що секрет `MONGODB_URI` доданий в GitHub Secrets
- Перевірте, що connection string коректний

### Помилка "Blob Storage not configured"
- Перевірте, що секрет `BLOB_READ_WRITE_TOKEN` доданий в GitHub Secrets
- Перевірте, що token дійсний і має права на запис

### Помилка "Configuration not found"
- Перевірте, що конфігурація існує в базі даних
- Перевірте, що параметр `CONFIG_ID` коректний (якщо вказано)

## Порівняння з API endpoint

| Характеристика | API Endpoint (Vercel) | GitHub Actions |
|----------------|----------------------|----------------|
| Обмеження часу | 60 секунд (Pro план) | Без обмежень |
| Виконання | Serverless Function | CI/CD runner |
| Доступ до MongoDB | Через API | Прямий доступ |
| Складність | Простіше | Потрібні секрети |
| Надійність | Залежить від Vercel | Залежить від GitHub |

## Майбутні покращення

- [ ] Додати сповіщення про помилки через Slack/Email
- [ ] Додати метрики генерации (час, розмір файлів)
- [ ] Додати можливість генерації тільки для конкретних маркетплейсів
- [ ] Додати автоматичне видалення застарілих файлів старших за 7 днів
