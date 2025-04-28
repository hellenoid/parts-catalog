# Каталог запчастин

Веб-додаток для управління каталогом запчастин з автоматичною синхронізацією з Google таблицею.

## Налаштування

1. Клонуйте репозиторій:
```bash
git clone https://github.com/your-username/catalog.git
cd catalog
```

2. Встановіть залежності:
```bash
npm install
```

3. Створіть файл `.env.local` з наступними змінними:
```
# MongoDB Atlas
DATABASE_URL="mongodb+srv://your-username:your-password@your-cluster.mongodb.net/catalog?retryWrites=true&w=majority"

# Google Sheets API
GOOGLE_SHEET_ID="your-spreadsheet-id"
GOOGLE_CLIENT_EMAIL="your-client-email"
GOOGLE_PRIVATE_KEY="your-private-key"

# API
NEXT_PUBLIC_API_URL="https://your-domain.com"
```

4. Налаштуйте Google Sheets API:
   - Створіть проект у Google Cloud Console
   - Увімкніть Google Sheets API
   - Створіть сервісний акаунт
   - Завантажте ключ сервісного акаунта
   - Надайте доступ до таблиці сервісному акаунту

5. Налаштуйте MongoDB Atlas:
   - Створіть кластер
   - Налаштуйте доступ
   - Отримайте URL підключення

6. Запустіть сервіс синхронізації:
```bash
npm run sync
```

## Розробка

```bash
# Запуск в режимі розробки
npm run dev

# Збірка для продакшена
npm run build

# Запуск продакшена
npm run start
```

## Синхронізація

Синхронізація з Google таблицею відбувається автоматично кожні 5 хвилин. Ви також можете запустити її вручну:

```bash
npm run sync
```

## Безпека

- Не зберігайте конфіденційні дані в репозиторії
- Використовуйте `.env.local` для локальних змінних середовища
- Налаштуйте правильні права доступу в MongoDB Atlas
- Обмежте доступ до Google таблиці

## Ліцензія

MIT 