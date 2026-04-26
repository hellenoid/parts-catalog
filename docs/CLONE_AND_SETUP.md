# 🔄 Покрокова інструкція: Видалення та клонування проекту

## ⚠️ ВАЖЛИВО: Перед початком

**URL вашого репозиторію:** `https://github.com/hellenoid/parts-catalog.git`

**Мета:** Видалити поточний проект (який не працює) і клонувати робочу версію з GitHub.

---

## 📋 КРОК 1: Збереження важливих даних

### 1.1. Збережіть файл `.env.local` (ОБОВ'ЯЗКОВО!)

```powershell
# Скопіюйте файл в безпечне місце (наприклад, на робочий стіл)
Copy-Item ".env.local" "$HOME\Desktop\env.local.backup"

# АБО просто скопіюйте вручну через Провідник Windows
# Цей файл НЕ в Git, тому його потрібно зберегти окремо!
```

**Вміст `.env.local` (запишіть або скопіюйте):**
```
MONGODB_URI=mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0
API_KEY=api_prod_7fa83b29e0d24c17a92e3c7f14c9b7aa
SYNC_URL=https://parts-catalog-dun.vercel.app/api/sync
GOOGLE_SHEET_ID=1FmhjBFFEqQXxGmhKQad4VA3LCuaNeZwpRCLQ87yMVYQ
NODE_OPTIONS=--openssl-legacy-provider
```

**⚠️ ВАЖЛИВО:** Цей файл буде втрачений при видаленні проекту! Обов'язково збережіть його!

---

## 🗑️ КРОК 2: Видалення поточного проекту

**Найпростіший спосіб - через Провідник Windows:**

1. **Зупиніть сервер розробки** (якщо запущений) - натисніть `Ctrl+C` в терміналі
2. **Відкрийте Провідник Windows**
3. **Перейдіть в папку:** `D:\WEB Projects`
4. **Знайдіть папку `Catalog_01`**
5. **Видаліть її** (натисніть `Delete` або `Shift+Delete` для остаточного видалення)

**АБО через PowerShell (якщо хочете):**

```powershell
# 1. Зупиніть сервер (Ctrl+C)

# 2. Перейдіть на один рівень вище
cd ..

# 3. Видаліть папку
Remove-Item -Path "Catalog_01" -Recurse -Force
```

**⚠️ УВАГА:** Це видалить весь проект! Переконайтеся, що ви зберегли `.env.local`!

---

## 📥 КРОК 3: Клонування робочої версії з GitHub

```powershell
# 1. Переконайтеся, що ви в правильній директорії
cd "D:\WEB Projects"

# 2. Клонуйте РОБОЧУ версію з GitHub (без ваших останніх змін)
git clone https://github.com/hellenoid/parts-catalog.git Catalog_01

# 3. Перейдіть в папку проекту
cd Catalog_01

# 4. Перевірте, що все клоновано
git status
git log --oneline -5  # Перевірте останні коміти
```

**Це завантажить робочу версію з GitHub, яка була там до ваших останніх змін.**

---

## 📦 КРОК 4: Встановлення залежностей

```powershell
# Встановіть всі пакети
npm install

# Перевірте версії
node --version   # Має бути 24.13.0
npm --version    # Має бути >= 10.0.0

# Перевірте, що всі пакети встановлені
npm list --depth=0
```

---

## ⚙️ КРОК 5: Створення `.env.local`

```powershell
# Створіть файл .env.local
New-Item -Path ".env.local" -ItemType File -Force

# Відкрийте файл для редагування
notepad .env.local
```

**Вставте наступний вміст (скопіюйте зі збереженого файлу):**

```env
MONGODB_URI=mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0
API_KEY=api_prod_7fa83b29e0d24c17a92e3c7f14c9b7aa
SYNC_URL=https://parts-catalog-dun.vercel.app/api/sync
GOOGLE_SHEET_ID=1FmhjBFFEqQXxGmhKQad4VA3LCuaNeZwpRCLQ87yMVYQ
NODE_OPTIONS=--openssl-legacy-provider
```

**Або використайте PowerShell для створення файлу:**

```powershell
@"
MONGODB_URI=mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0
API_KEY=api_prod_7fa83b29e0d24c17a92e3c7f14c9b7aa
SYNC_URL=https://parts-catalog-dun.vercel.app/api/sync
GOOGLE_SHEET_ID=1FmhjBFFEqQXxGmhKQad4VA3LCuaNeZwpRCLQ87yMVYQ
NODE_OPTIONS=--openssl-legacy-provider
"@ | Out-File -FilePath ".env.local" -Encoding utf8
```

**Перевірте, що файл створено:**
```powershell
Get-Content .env.local
```

---

## 🔧 КРОК 6: Генерація Prisma Client

```powershell
# Prisma автоматично генерується при npm install
# Але можна запустити вручну для перевірки:
npx prisma generate --schema=./prisma/schema.prisma
```

---

## 🚀 КРОК 7: Запуск проекту

```powershell
# Запустіть сервер розробки
npm run dev
```

**Очікуваний вивід:**
```
▲ Next.js 16.1.3 (Turbopack)
- Local:         http://localhost:3000
- Network:       http://192.168.0.157:3000
- Environments: .env.local

✓ Starting...
✓ Ready in XXXXms
```

---

## ✅ КРОК 8: Перевірка роботи

1. **Відкрийте браузер:** http://localhost:3000
2. **Перейдіть на сторінку логіну:** http://localhost:3000/login
3. **Спробуйте увійти** з вашими даними
4. **Перевірте консоль сервера** - мають бути логи підключення до MongoDB

---

## 🔍 Якщо виникають проблеми

### Проблема: Помилка підключення до MongoDB

1. **Перевірте `.env.local`:**
   ```powershell
   Get-Content .env.local
   # Переконайтеся, що MONGODB_URI встановлено правильно
   ```

2. **Перевірте MongoDB Atlas:**
   - Увійдіть: https://cloud.mongodb.com/
   - Перевірте Network Access - ваш IP має бути в списку
   - Перевірте, чи кластер активний

3. **Очистіть кеш Next.js:**
   ```powershell
   Remove-Item -Recurse -Force .next -ErrorAction SilentlyContinue
   npm run dev
   ```

### Проблема: Пакети не встановлюються

```powershell
# Очистіть кеш npm
npm cache clean --force

# Видаліть node_modules
Remove-Item -Recurse -Force node_modules

# Встановіть заново
npm install
```

---

## 📝 Швидкий чеклист

- [ ] **Збережено `.env.local`** в безпечне місце (на робочий стіл або інше місце)
- [ ] **Проект видалено** (`cd ..` → `Remove-Item -Recurse -Force Catalog_01`)
- [ ] **Проект клоновано** з GitHub (`git clone https://github.com/hellenoid/parts-catalog.git Catalog_01`)
- [ ] **Встановлено залежності** (`npm install`)
- [ ] **Створено `.env.local`** з правильними змінними (скопійовано зі збереженого файлу)
- [ ] **Prisma Client згенеровано** (`npx prisma generate` - автоматично при npm install)
- [ ] **Сервер запускається** (`npm run dev`)
- [ ] **Підключення до MongoDB працює** (перевірте логи в консолі сервера)
- [ ] **Логін працює** (спробуйте увійти)

---

## 🎯 Готово!

Після виконання всіх кроків ваш проект має працювати з чистим стартом. 

**Якщо проблема з підключенням до MongoDB залишається**, це може бути проблема з Node.js 24.13.0 та DNS. В такому випадку можна спробувати:
- Відкотитися на Node.js 20.x LTS
- Або використати стандартний connection string замість SRV
