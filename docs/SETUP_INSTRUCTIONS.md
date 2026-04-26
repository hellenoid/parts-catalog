# Інструкція з налаштування проекту на новому ПК

## Передумови

1. **Node.js 24.x LTS** - встановіть з [nodejs.org](https://nodejs.org/)
2. **Git** - встановіть з [git-scm.com](https://git-scm.com/)
3. **GitHub доступ** - доступ до репозиторію проекту

## Крок 1: Клонування проекту

```bash
# Клонуйте репозиторій
git clone <URL_вашого_репозиторію>
cd Catalog_01
```

## Крок 2: Встановлення залежностей

```bash
# Встановіть всі пакети
npm install
```

## Крок 3: Налаштування змінних середовища

### Варіант 1: Використання шаблону (рекомендовано)

```bash
# Скопіюйте шаблон
cp .env.example .env.local

# Відредагуйте .env.local та вставте свої значення
```

### Варіант 2: Створення вручну

Створіть файл `.env.local` в корені проекту з наступним вмістом:

```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/database?retryWrites=true&w=majority&appName=Cluster0
API_KEY=your_api_key_here
SYNC_URL=https://your-app.vercel.app/api/sync
GOOGLE_SHEET_ID=your_google_sheet_id
JWT_SECRET=your_jwt_secret_key_here
NODE_OPTIONS=--openssl-legacy-provider
```

**⚠️ ВАЖЛИВО:** 
- Не комітьте файл `.env.local` в Git (він вже в `.gitignore`)
- Замініть всі значення на реальні з вашого проекту
- `JWT_SECRET` має бути міцним випадковим рядком
- `MONGODB_URI` - ваш connection string з MongoDB Atlas

## Крок 4: Генерація Prisma Client

```bash
# Згенеруйте Prisma Client
npx prisma generate
```

## Крок 5: Запуск проекту

### Development режим:
```bash
npm run dev
```

Проект буде доступний за адресою: `http://localhost:3000`

### Production build:
```bash
npm run build
npm start
```

## Особливості для Node.js 24+

Проект автоматично обробляє проблеми з DNS SRV резолюцією в Node.js 24+:
- Автоматична конвертація `mongodb+srv://` в стандартний формат
- Fallback на відомі хости MongoDB Atlas
- Кешування конвертованого URI

## Перевірка підключення до БД

Якщо виникнуть проблеми з підключенням, запустіть тестовий скрипт:

```bash
npm run test-db
```

## Можливі проблеми та рішення

### Помилка "Database connection error"
1. Перевірте, чи файл `.env.local` існує в корені проекту
2. Перевірте, чи `MONGODB_URI` правильно записаний
3. Перезапустіть dev сервер після змін у `.env.local`

### Помилка з DNS резолюцією
- Проект автоматично використовує fallback хости
- Якщо проблема залишається, перевірте інтернет-з'єднання

### Помилка з Prisma
```bash
# Перегенеруйте Prisma Client
npx prisma generate
```

## Структура проекту

```
Catalog_01/
├── app/
│   ├── api/          # API routes
│   ├── lib/          # Утиліти (mongodb.ts)
│   └── ...
├── prisma/           # Prisma схема
├── scripts/          # Допоміжні скрипти
├── .env.local        # Змінні середовища (НЕ комітити!)
├── package.json      # Залежності проекту
└── next.config.js    # Конфігурація Next.js
```

## Додаткові команди

```bash
# Перевірка версій пакетів
npm run check-versions

# Тест підключення до MongoDB
npm run test-db

# Очистка кешу Next.js
rm -rf .next
# або на Windows:
Remove-Item -Recurse -Force .next
```

## Підтримка

Якщо виникнуть проблеми:
1. Перевірте версію Node.js: `node -v` (має бути 24.x)
2. Перевірте версію npm: `npm -v`
3. Перевірте логи в консолі сервера
4. Переконайтеся, що всі змінні середовища встановлені правильно
