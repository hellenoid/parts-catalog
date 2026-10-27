# GitHub Actions XML Feeds Generation

## Огляд

Цей workflow генерує XML фіди для маркетплейсів без обмежень Vercel (60 секунд). Скрипт запускається безпосередньо в GitHub Actions з доступом до MongoDB та Vercel Blob Storage.

## Переваги

- **Без обмежень часу:** На відміну від Vercel Serverless Functions (60 секунд), GitHub Actions не має жорстких обмежень на виконання
- **Прямий доступ до MongoDB:** Генерація відбувається безпосередньо з базою даних
- **Автоматичне оновлення:** Запускається кожні 30 хвилин через cron
- **Ручний запуск:** Можна запустити вручну з параметрами через `workflow_dispatch`
- **Оптимізація пам'яті:** Використовує тимчасові файли та streaming для обробки великих файлів
- **Управління таймаутами:** Розширені таймаути для MongoDB (2 хв) та Blob Storage (10 хв)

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

### Генерація зупиняється на частині товарів (наприклад, 47000/51322)
Це може бути спричинено:
1. **Вичерпання пам'яті** - скрипт використовує 4GB heap size (налаштовано в workflow)
2. **Timeout MongoDB курсора** - налаштовано `noCursorTimeout: true` для запобігання закриттю курсора
3. **Timeout завантаження в Blob Storage** - налаштовано 10 хвилин timeout

Для діагностики перевірте логи в GitHub Actions:
- `[github-actions] Memory at X: YMB` - покаже споживання пам'яті
- `[xml-stream] Processed X/Y items, last 5000 took Zms` - покаже швидкість обробки

Якщо пам'ять вичерпується, можна збільшити `--max-old-space-size` в workflow (зараз 4096MB).

### Помилка "Blob Storage upload timeout (10 minutes)"
- Файл може бути надто великим для завантаження за 10 хвилин
- Збільште timeout в скрипті (зараз 600000ms = 10 хвилин)
- Перевірте швидкість інтернет-з'єднання GitHub Actions runner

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

## Налаштування продуктивності

### Node.js Heap Size
Зараз встановлено `--max-old-space-size=4096` (4GB). Якщо виникають помилки пам'яті, можна збільшити:

```yaml
- name: Generate XML feeds
  run: NODE_OPTIONS=--max-old-space-size=8192 npm run generate-xml-feeds
```

### MongoDB Timeouts
Зараз налаштовано:
- `serverSelectionTimeoutMS: 30000` (30 секунд)
- `socketTimeoutMS: 120000` (2 хвилини)
- `connectTimeoutMS: 30000` (30 секунд)
- `noCursorTimeout: true` (курсор не закривається)

Якщо виникають помилки з'єднання, можна збільшити таймаути в `scripts/generate-xml-feeds.ts`.

### Blob Storage Timeout
Зараз налаштовано 10 хвилин (600000ms). Якщо завантаження великих файлів не встигає, можна збільшити в `scripts/generate-xml-feeds.ts`:

```typescript
setTimeout(() => reject(new Error('Blob Storage upload timeout (15 minutes)')), 900000)
```

### Batch Size
Зараз встановлено `BATCH_SIZE = 1000` в `xml-stream-generator.ts`. Для більшої продуктивності можна збільшити, але це зменшить реактивність логування.
