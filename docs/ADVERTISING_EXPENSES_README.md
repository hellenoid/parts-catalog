# Витрати на рекламу

Новий розділ у системі для обліку витрат на рекламні кампанії та маркетинг.

## Розташування

- **Сторінка**: `/settings/advertising-expenses`
- **Меню**: Інструменти → Облік → Витрати на рекламу

## Функціонал

### Основні можливості

1. **Управління категоріями**
   - Створення категорій рекламних витрат
   - Налаштування бюджетів для кожної категорії
   - Відстеження метрик (кліки, покази, конверсії, ROI)

2. **Облік витрат**
   - Додавання витрат у різних валютах (UAH, USD)
   - Автоматична конвертація валют за курсом
   - Відстеження дат витрат

3. **Аналітика**
   - Загальний бюджет по всіх категоріях
   - Витрачені кошти
   - Залишки бюджетів
   - Візуальні індикатори перевищення бюджету

### Структура даних

#### AdvertisingCategory (Категорія)
```typescript
interface AdvertisingCategory {
  _id: string;
  name: string;
  description?: string;
  isActive: boolean;
  defaultBudgetLimit: number;
  defaultBudgetCurrency: 'UAH' | 'USD';
  trackingMetrics: {
    clicks: boolean;
    impressions: boolean;
    conversions: boolean;
    roi: boolean;
  };
}
```

#### AdvertisingExpenses (Витрати за період)
```typescript
interface AdvertisingExpenses {
  _id: string;
  year: number;
  month: number;
  categories: AdvertisingCategoryExpenses[];
  totalBudget: number;
  totalSpent: number;
  totalBalance: number;
}
```

#### AdvertisingCategoryExpenses (Витрати по категорії)
```typescript
interface AdvertisingCategoryExpenses {
  categoryId: string;
  categoryName: string;
  budgetLimit: number;
  spentAmount: number;
  balance: number;
  expenses: AdvertisingExpenseRecord[];
}
```

## API Ендпоінти

### Категорії
- `GET /api/advertising-categories` - отримати всі категорії
- `POST /api/advertising-categories` - створити нову категорію
- `PUT /api/advertising-categories` - оновити категорію
- `DELETE /api/advertising-categories` - видалити категорію

### Витрати
- `GET /api/advertising-expenses` - отримати витрати (з фільтрами по року/місяцю)
- `POST /api/advertising-expenses` - створити/оновити витрати
- `PUT /api/advertising-expenses` - оновити існуючі витрати
- `DELETE /api/advertising-expenses` - видалити витрати

### Ініціалізація
- `GET /api/advertising-categories/initialize` - перевірити статус ініціалізації
- `POST /api/advertising-categories/initialize` - створити базові категорії

## Базові категорії

Система автоматично створює наступні категорії при ініціалізації:

1. **Google Ads** - Реклама в Google Search та Display мережі
2. **Facebook/Instagram Ads** - Реклама в соціальних мережах Meta
3. **OLX Реклама** - Просування оголошень на OLX
4. **YouTube Реклама** - Відеореклама на YouTube
5. **Контекстна реклама** - Інші платформи контекстної реклами
6. **SEO та контент** - Пошукова оптимізація та створення контенту
7. **Інші маркетингові витрати** - Різні маркетингові послуги

## Валюти та курси обміну

- Підтримуються UAH та USD
- Автоматичне отримання курсів обміну з API курсів валют
- Можливість ручного введення курсу при відсутності даних
- Конвертація всіх витрат в UAH для уніфікованої аналітики

## Інтеграція з існуючою системою

- Використовує ту саму архітектуру, що і зарплатна відомість
- Інтегровано з системою прав доступу
- Використовує існуючі компоненти UI
- Підтримує ті ж самі патерни роботи з даними

## Перевірка роботи

Для перевірки коректності роботи можна виконати:

```bash
node check-advertising-expenses.js
```

Скрипт перевіряє:
- Наявність необхідних колекцій в базі даних
- Коректність даних в категоріях та витратах
- Наявність усіх файлів системи
- Завантаження моделей даних

## Майбутні покращення

1. **Графіки та візуалізація** - Додавання графіків витрат за часом
2. **Експорт даних** - Експорт звітів в Excel/PDF
3. **Інтеграції** - Автоматичне отримання даних з рекламних платформ
4. **Бюджетування** - Планування бюджетів на майбутні періоди
5. **ROI аналітика** - Розрахунок повернення інвестицій

## Технічні деталі

- **Фреймворк**: Next.js з TypeScript
- **База даних**: MongoDB з Mongoose
- **UI**: Material-UI (MUI)
- **Архітектура**: CRUD операції з REST API
- **Безпека**: JWT токени для автентифікації
