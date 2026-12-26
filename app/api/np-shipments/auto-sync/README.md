# Автоматична синхронізація відправлень

Цей endpoint забезпечує автоматичну синхронізацію відправлень на сервері, навіть коли браузер не відкритий.

## Як це працює

1. **Серверна синхронізація**: Endpoint `/api/np-shipments/auto-sync` викликається планувальником (cron) кожні 15 хвилин
2. **Перевірка інтервалів**: Для кожного активного відправника перевіряється, чи пройшло достатньо часу з останньої синхронізації (відповідно до `syncIntervalMinutes`)
3. **Синхронізація**: Якщо потрібно, виконується синхронізація всіх ЕН відправника

## Налаштування

### GitHub Actions (рекомендовано)

Автоматична синхронізація налаштована через GitHub Actions workflow:
- Викликається кожні 15 хвилин (`*/15 * * * *`)
- Endpoint: `/api/np-shipments/auto-sync`
- Файл: `.github/workflows/np-shipments-sync.yml`

**Налаштування:**
1. Додайте в GitHub Secrets:
   - `VERCEL_URL` - URL вашого Vercel проекту (наприклад, `https://catalog-autotrail.vercel.app`)
   - `CRON_SECRET` - секретний ключ для авторизації (той самий, що в Vercel Environment Variables)

### Vercel Cron Jobs (альтернатива)

Якщо використовуєте Vercel Pro план, можна налаштувати через `vercel.json`:
- Викликається щодня опівночі (`0 0 * * *`) - безкоштовний план обмежений щоденними cron jobs
- Endpoint: `/api/np-shipments/auto-sync`

### Інші платформи

Якщо ви використовуєте іншу платформу (наприклад, власний сервер), налаштуйте cron job:

```bash
# Викликати кожні 15 хвилин
*/15 * * * * curl -X GET "https://your-domain.com/api/np-shipments/auto-sync" -H "Authorization: Bearer YOUR_CRON_SECRET"
```

### Змінні середовища

Додайте до `.env`:

```env
CRON_SECRET=your-secret-key-here
```

Цей секрет використовується для захисту endpoint від несанкціонованих викликів.

## Примітки

- Серверна синхронізація є єдиним автоматичним процесом: GitHub Actions викликає `/api/np-shipments/auto-sync`, а endpoint перевіряє `syncIntervalMinutes` для кожного відправника
- Під час повної синхронізації скануються активні, неархівні відправки; номери, які існують лише в архіві, не надсилаються до Nova Poshta API
- Відправники з `useAutoFetch=true` отримують нові відправки через `InternetDocument.getDocumentList`

