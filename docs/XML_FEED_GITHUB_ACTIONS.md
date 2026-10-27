# XML Feeds Generation via GitHub Actions

## Опис

GitHub Actions workflow для автоматичної генерації XML фідів щогодини.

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

## Перевірка

Перегляньте логи в GitHub Actions → XML Feeds Generation → останній запуск

Логи також будуть доступні в Vercel Dashboard → Functions → xml-feed-generator
