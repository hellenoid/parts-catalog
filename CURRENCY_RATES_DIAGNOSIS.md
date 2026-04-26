# Інструкції для діагностики проблеми з курсами валют

## Що перевірено

### ✅ API Endpoints працюють коректно
- **GET /api/currency-rates** - повертає список курсів
- **POST /api/currency-rates** - створює новий курс  
- **PUT /api/currency-rates/[id]** - оновлює існуючий курс
- **DELETE /api/currency-rates/[id]** - видаляє курс

### ✅ Backend логування додано
- POST endpoint: логування валідації, перевірки дублікатів, збереження
- PUT endpoint: логування оновлення даних, результатів

### ✅ Frontend логування додано  
- handleSave: логування форми, API викликів, відповідей
- Детальна діагностика кожного кроку

## Як діагностувати проблему

### Крок 1: Відкрийте консоль браузера
1. Перейдіть на сторінку `/admin/currency-rates`
2. Натисніть F12 → Console
3. Спробуйте створити або оновити курс валют

### Крок 2: Шукайте логи з іконками
- 🔍 - початок операції
- 📝 - дані форми
- ✅ - успішна валідація
- ❌ - помилка валідації
- 🌐 - API виклик
- 📤 - запит на сервер
- 📥 - відповідь від сервера
- ✅ - успішне завершення
- ❌ - помилка

### Крок 3: Перевірте мережу
1. В консолі перейдіть на вкладку Network
2. Спробуйте зберегти курс
3. Перевірте чи є запити до:
   - `/api/currency-rates` (POST)
   - `/api/currency-rates/[id]` (PUT)

### Можливі проблеми та рішення

#### Проблема: Валідація не проходить
**Лог:** `❌ Validation failed: missing fields`
**Рішення:** Перевірте чи всі поля заповнені в формі

#### Проблема: Дублікат курсу
**Лог:** `❌ Duplicate rate found`  
**Рішення:** Змініть дату або валюту

#### Проблема: Помилка мережі
**Лог:** `📥 Response status: 4xx/5xx`
**Рішення:** Перевірте підключення до сервера

#### Проблема: Помилка сервера
**Лог:** `Error creating currency rate:` в консолі сервера
**Рішення:** Перевірте логи терміналу де запущено `npm run dev`

## Наступні дії

1. **Спробуйте створити курс** і подивіться логи в консолі
2. **Сфотографуйте консоль** якщо є помилки
3. **Перевірте Network tab** для статусів HTTP
4. **Перевірте термінал сервера** для backend помилок

## Очікувані логи при успішному створенні

```
🔍 handleSave started
📝 Form data: {date: "2026-04-04", currency: "USD", buyRate: "42.5", sellRate: "43.2"}
✏️ Editing rate: null
✅ Validation passed
🌐 API call: {method: "POST", url: "/api/currency-rates"}
📤 Request body: {date: "2026-04-04", currency: "USD", buyRate: 42.5, sellRate: 43.2}
📥 Response status: 201
📥 Response ok: true
✅ Success response: {_id: "...", date: "...", currency: "USD", ...}
```

## Очікувані логи при успішному оновленні

```
🔍 handleSave started  
📝 Form data: {date: "2026-04-04", currency: "USD", buyRate: "42.8", sellRate: "43.5"}
✏️ Editing rate: {_id: "...", ...}
✅ Validation passed
🌐 API call: {method: "PUT", url: "/api/currency-rates/..."}
📤 Request body: {date: "2026-04-04", currency: "USD", buyRate: 42.8, sellRate: 43.5}
📥 Response status: 200
📥 Response ok: true
✅ Success response: {_id: "...", date: "...", currency: "USD", ...}
```
