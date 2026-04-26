# Автоматичне завантаження курсів валют

Цей endpoint забезпечує автоматичне завантаження курсів валют з сайту rulya-bank.com.ua.

## Як це працює

1. **Автоматичне завантаження**: Endpoint `/api/currency-rates/auto-import` викликається планувальником (cron) двічі на день
2. **Парсинг даних**: Використовує xPath для отримання курсів валют та дати з сайту
3. **Збереження**: Курси зберігаються в базу даних з датою, отриманою з сайту

## Налаштування

### GitHub Actions (рекомендовано)

Автоматичне завантаження налаштоване через GitHub Actions workflow:
- Викликається тричі на день о 9:00, 15:00 та 20:00 (`0 9,15,20 * * *`)
- Endpoint: `/api/currency-rates/auto-import`
- Файл: `.github/workflows/currency-rates-sync.yml`

**Налаштування:**
1. Додайте в GitHub Secrets:
   - `VERCEL_URL` - URL вашого Vercel проекту (наприклад, `https://catalog-autotrail.vercel.app`)
   - `CRON_SECRET` - секретний ключ для авторизації (той самий, що в Vercel Environment Variables)

### Vercel Cron Jobs (альтернатива)

Якщо використовуєте Vercel Pro план, можна налаштувати через `vercel.json`:
- Викликається тричі на день о 9:00, 15:00 та 20:00 (`0 9,15,20 * * *`)
- Endpoint: `/api/currency-rates/auto-import`

**Примітка**: Безкоштовний план Vercel обмежений щоденними cron jobs (один раз на день).

### Інші платформи

Якщо ви використовуєте іншу платформу (наприклад, власний сервер), налаштуйте cron job:

```bash
# Тричі на день о 9:00, 15:00 та 20:00
0 9,15,20 * * * curl -X GET "https://your-domain.com/api/currency-rates/auto-import" -H "Authorization: Bearer YOUR_CRON_SECRET"
```

## Змінні середовища

Переконайтеся, що встановлено:
- `CRON_SECRET` - секретний ключ для авторизації (той самий, що в GitHub Secrets)

## Ручний запуск

Можна також запустити вручну через GitHub Actions:
1. Перейдіть до вкладки "Actions" в репозиторії
2. Виберіть workflow "Currency Rates Auto Import"
3. Натисніть "Run workflow"

Або викликайте endpoint напряму:
```bash
curl -X GET "https://your-domain.com/api/currency-rates/auto-import" \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

