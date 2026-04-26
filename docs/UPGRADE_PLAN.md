# План оновлення пакетів проекту Catalog_01

**Дата створення:** 2025-01-27  
**Поточна версія проекту:** 2.09.114  
**Node.js:** >=24.0.0  
**npm:** >=10.0.0

---

## 📊 Загальна статистика

- **Всього застарілих пакетів:** 16
- **Критичні оновлення (Major):** 12
- **Minor оновлення:** 1
- **Особливі випадки:** 1

---

## ⚠️ КРИТИЧНІ ЗАСТЕРЕЖЕННЯ

### ⛔ НЕ ОНОВЛЮВАТИ ОДРАЗУ:
1. **React 18 → 19** - Breaking changes, потребує повної перевірки всіх компонентів
2. **Material-UI 5 → 7** - Major breaking changes, зміни API
3. **Prisma 5 → 7** - Потребує міграції схеми та перевірки сумісності

### ✅ БЕЗПЕЧНІ ДЛЯ ОНОВЛЕННЯ:
- googleapis (minor)
- @types/node (можна оновити, але перевірити сумісність з Next.js)

---

## 📋 ЕТАП 1: Підготовка (ОБОВ'ЯЗКОВО)

### 1.1 Створення резервної копії
```bash
# Створити гілку для оновлення
git checkout -b upgrade/dependencies

# Створити backup package.json
cp package.json package.json.backup
cp package-lock.json package-lock.json.backup
```

### 1.2 Перевірка поточного стану
```bash
# Запустити тести (якщо є)
npm test

# Перевірити збірку
npm run build

# Перевірити lint
npm run lint
```

### 1.3 Документація поточних версій
- Зафіксувати поточні версії всіх критичних пакетів
- Створити чеклист перевірок після кожного етапу

---

## 📋 ЕТАП 2: Безпечні оновлення (Низький ризик)

### 2.1 Minor оновлення
**Пакети:**
- `googleapis`: `169.0.0` → `170.1.0`

**Дії:**
```bash
npm install googleapis@latest
```

**Перевірки після:**
- [ ] Перевірити роботу Google Sheets синхронізації
- [ ] Перевірити API запити до Google
- [ ] Запустити тести (якщо є)

---

## 📋 ЕТАП 3: Оновлення TypeScript типів (Середній ризик)

### 3.1 @types пакети
**Пакети:**
- `@types/node`: `24.10.9` → `25.0.9` ⚠️
- `@types/react`: `18.3.27` → `19.2.8` ⚠️ (НЕ оновлювати, поки React не оновлено)
- `@types/react-dom`: `18.3.7` → `19.2.3` ⚠️ (НЕ оновлювати, поки React не оновлено)

**Рекомендація:**
- Оновити `@types/node` можна, але перевірити сумісність з Next.js 16
- `@types/react` та `@types/react-dom` оновлювати ТІЛЬКИ разом з React 19

**Дії:**
```bash
# Тільки @types/node
npm install --save-dev @types/node@latest
```

**Перевірки після:**
- [ ] Перевірити збірку TypeScript
- [ ] Перевірити всі типи Node.js API
- [ ] Перевірити сумісність з Next.js

---

## 📋 ЕТАП 4: Оновлення утиліт та допоміжних пакетів (Середній ризик)

### 4.1 CSV та парсери
**Пакети:**
- `csv-parse`: `5.6.0` → `6.1.0` ⚠️ Major

**Дії:**
```bash
npm install csv-parse@latest
```

**Перевірки після:**
- [ ] Перевірити імпорт CSV файлів
- [ ] Перевірити парсинг даних
- [ ] Перевірити скрипти синхронізації

### 4.2 Cron та планувальники
**Пакети:**
- `node-cron`: `3.0.3` → `4.2.1` ⚠️ Major

**Дії:**
```bash
npm install node-cron@latest
```

**Перевірки після:**
- [ ] Перевірити всі cron jobs
- [ ] Перевірити GitHub Actions workflows (якщо використовують node-cron)
- [ ] Перевірити автоматичні синхронізації

### 4.3 Fetch та HTTP
**Пакети:**
- `node-fetch`: `2.7.0` → `3.3.2` ⚠️ Major (ESM only!)

**⚠️ КРИТИЧНО:** node-fetch v3 - це ESM модуль. Перевірити чи проект підтримує ESM.

**Дії:**
```bash
# Перевірити спочатку чи використовується node-fetch
grep -r "node-fetch" app/ scripts/ --include="*.ts" --include="*.tsx" --include="*.js"
```

**Якщо використовується:**
- Перевірити чи можна замінити на нативний `fetch` (Node.js 18+)
- Або залишити v2, якщо проект CommonJS

### 4.4 Інші утиліти
**Пакети:**
- `brace-expansion`: `2.0.2` → `4.0.1` ⚠️ Major
- `react-datepicker`: `8.10.0` → `9.1.0` ⚠️ Major
- `react-window`: `1.8.11` → `2.2.5` ⚠️ Major

**Дії:**
```bash
npm install brace-expansion@latest react-datepicker@latest react-window@latest
```

**Перевірки після:**
- [ ] Перевірити всі компоненти з datepicker
- [ ] Перевірити віртуалізовані таблиці (react-window)
- [ ] Перевірити парсинг шляхів (brace-expansion)

---

## 📋 ЕТАП 5: Оновлення Prisma (ВИСОКИЙ РИЗИК)

### ⚠️ ВАЖЛИВО: Prisma 7 НЕ підтримує MongoDB!
**Оновлено до Prisma 6.19.2** (остання версія з підтримкою MongoDB)

### 5.1 Підготовка
**Пакети:**
- `prisma`: `5.22.0` → `6.19.2` ⚠️ Major (НЕ 7.2.0 - MongoDB не підтримується в v7!)
- `@prisma/client`: `5.22.0` → `6.19.2` ⚠️ Major

**Перед оновленням:**
1. Прочитати [Prisma 6 Migration Guide](https://www.prisma.io/docs/guides/upgrade-guides)
2. Прочитати [Prisma 7 Migration Guide](https://www.prisma.io/docs/guides/upgrade-guides)
3. Перевірити всі Prisma запити в проекті
4. Створити backup бази даних

### 5.2 Дії
```bash
# Оновити Prisma
npm install prisma@latest @prisma/client@latest

# Згенерувати новий клієнт
npx prisma generate

# Перевірити схему
npx prisma validate
```

### 5.3 Перевірки після
- [ ] Перевірити всі Prisma запити
- [ ] Перевірити міграції (якщо є)
- [ ] Перевірити підключення до MongoDB
- [ ] Перевірити всі API endpoints, що використовують Prisma
- [ ] Запустити тести бази даних

### 5.4 Відкат (якщо щось пішло не так)
```bash
# Відкатити версії
npm install prisma@5.22.0 @prisma/client@5.22.0
npx prisma generate
```

---

## 📋 ЕТАП 6: Оновлення Material-UI (ДУЖЕ ВИСОКИЙ РИЗИК)

### 6.1 Підготовка
**Пакети:**
- `@mui/material`: `5.18.0` → `7.3.7` ⚠️ Major (пропущено v6!)
- `@mui/icons-material`: `5.18.0` → `7.3.7` ⚠️ Major
- `@emotion/react`: `11.14.0` → (перевірити сумісність)
- `@emotion/styled`: `11.14.1` → (перевірити сумісність)

**⚠️ КРИТИЧНО:** Material-UI пропустив v6 і перейшов на v7. Це означає великі breaking changes.

**Перед оновленням:**
1. Прочитати [MUI v7 Migration Guide](https://mui.com/material-ui/migration/migration-v6/)
2. Перевірити всі MUI компоненти в проекті
3. Створити список всіх використаних компонентів

### 6.2 Аналіз використання MUI
**Знайдені компоненти в проекті:**
- Box, Container, TextField, Typography
- Card, CardContent, CardActions
- Dialog, DialogTitle, DialogContent, DialogActions
- Table, TableBody, TableCell, TableContainer, TableHead, TableRow
- Button, IconButton, Chip
- Autocomplete, Select, MenuItem, FormControl, InputLabel
- Grid, Paper, Divider, List, ListItem
- AppBar, Toolbar, SwipeableDrawer
- І багато інших...

### 6.3 Дії
```bash
# Оновити MUI
npm install @mui/material@latest @mui/icons-material@latest

# Оновити Emotion (якщо потрібно)
npm install @emotion/react@latest @emotion/styled@latest
```

### 6.4 Перевірки після
- [ ] Перевірити всі сторінки з MUI компонентами
- [ ] Перевірити стилізацію та теми
- [ ] Перевірити responsive дизайн
- [ ] Перевірити іконки
- [ ] Перевірити форми та валідацію
- [ ] Перевірити діалоги та модальні вікна
- [ ] Перевірити таблиці та списки

### 6.5 Відкат (якщо щось пішло не так)
```bash
npm install @mui/material@5.18.0 @mui/icons-material@5.18.0
```

---

## 📋 ЕТАП 7: Оновлення React (ДУЖЕ ВИСОКИЙ РИЗИК)

### 7.1 Підготовка
**Пакети:**
- `react`: `18.3.1` → `19.2.3` ⚠️ Major
- `react-dom`: `18.3.1` → `19.2.3` ⚠️ Major
- `@types/react`: `18.3.27` → `19.2.8` ⚠️ Major
- `@types/react-dom`: `18.3.7` → `19.2.3` ⚠️ Major

**⚠️ КРИТИЧНО:** React 19 має breaking changes!

**Перед оновленням:**
1. Прочитати [React 19 Upgrade Guide](https://react.dev/blog/2024/12/05/react-19)
2. Перевірити всі React хуки та компоненти
3. Перевірити сумісність з Next.js 16 (можливо потрібно оновити Next.js)

### 7.2 Перевірка сумісності з Next.js
**Поточна версія Next.js:** `16.1.3`

**Питання:**
- Чи підтримує Next.js 16 React 19?
- Можливо потрібно оновити Next.js до 15+ або 16+ (якщо є підтримка)

**Дії:**
```bash
# Перевірити сумісність
npm view next@latest peerDependencies
```

### 7.3 Аналіз використання React
**Знайдені React хуки:**
- useState, useEffect, useCallback, useMemo
- useRef, useLayoutEffect
- createPortal (react-dom)
- memo, Suspense

### 7.4 Дії
```bash
# Оновити React
npm install react@latest react-dom@latest

# Оновити типи
npm install --save-dev @types/react@latest @types/react-dom@latest
```

### 7.5 Перевірки після
- [ ] Перевірити всі компоненти
- [ ] Перевірити хуки та їх поведінку
- [ ] Перевірити портали (createPortal)
- [ ] Перевірити мемоізацію (memo)
- [ ] Перевірити Suspense та lazy loading
- [ ] Перевірити всі сторінки
- [ ] Перевірити контексти (NotificationContext, ImportContext)
- [ ] Перевірити кастомні хуки (useAuth, useDialogs, useNotifications)

### 7.6 Відкат (якщо щось пішло не так)
```bash
npm install react@18.3.1 react-dom@18.3.1
npm install --save-dev @types/react@18.3.27 @types/react-dom@18.3.7
```

---

## 📋 ЕТАП 8: Перевірка залежностей

### 8.1 Перевірка peer dependencies
```bash
npm ls --depth=0
```

### 8.2 Перевірка конфліктів
```bash
npm audit
npm audit fix
```

### 8.3 Очищення
```bash
rm -rf node_modules package-lock.json
npm install
```

---

## 📋 ЕТАП 9: Фінальна перевірка

### 9.1 Тестування
- [ ] Запустити dev сервер: `npm run dev`
- [ ] Перевірити всі основні сторінки
- [ ] Перевірити API endpoints
- [ ] Перевірити базу даних операції
- [ ] Перевірити збірку: `npm run build`
- [ ] Перевірити lint: `npm run lint`
- [ ] Перевірити production build: `npm start`

### 9.2 Документація
- [ ] Задокументувати всі зміни
- [ ] Оновити CHANGELOG (якщо є)
- [ ] Створити PR з описом змін

---

## 🎯 РЕКОМЕНДОВАНИЙ ПОРЯДОК ОНОВЛЕННЯ

### Варіант 1: Консервативний (РЕКОМЕНДОВАНО)
1. ✅ Етап 1: Підготовка
2. ✅ Етап 2: Безпечні оновлення (googleapis)
3. ⚠️ Етап 3: @types/node (з обережністю)
4. ⚠️ Етап 4: Утиліти (csv-parse, node-cron, react-datepicker, react-window)
5. ⏸️ **ПАУЗА - тестування**
6. ⚠️ Етап 5: Prisma (з обережністю)
7. ⏸️ **ПАУЗА - тестування**
8. ❌ **НЕ оновлювати React та MUI зараз** (занадто ризиковано)

### Варіант 2: Агресивний (НЕ РЕКОМЕНДОВАНО)
1-8. Всі етапи поспіль
9. Очікувати багато помилок та потребувати багато часу на виправлення

---

## 📝 ЧЕКЛИСТ ПЕРЕВІРОК ПІСЛЯ КОЖНОГО ЕТАПУ

- [ ] Проект збирається без помилок
- [ ] Dev сервер запускається
- [ ] Немає помилок в консолі браузера
- [ ] Немає помилок в консолі сервера
- [ ] Основні функції працюють
- [ ] Стилі відображаються правильно
- [ ] API endpoints працюють
- [ ] База даних працює
- [ ] Форми працюють
- [ ] Навігація працює

---

## 🔗 КОРИСНІ ПОСИЛАННЯ

- [React 19 Upgrade Guide](https://react.dev/blog/2024/12/05/react-19)
- [MUI v7 Migration Guide](https://mui.com/material-ui/migration/migration-v6/)
- [Prisma Upgrade Guides](https://www.prisma.io/docs/guides/upgrade-guides)
- [Next.js 16 Documentation](https://nextjs.org/docs)
- [npm outdated documentation](https://docs.npmjs.com/cli/v8/commands/npm-outdated)

---

## ⚠️ ВАЖЛИВІ ПРИМІТКИ

1. **@types/mongodb**: Поточна версія `4.0.7` новіша за latest `4.0.6` - це нормально, можна залишити як є.

2. **node-fetch v3**: Якщо проект CommonJS, залишити v2 або замінити на нативний fetch.

3. **React 19**: Може потребувати оновлення Next.js. Перевірити сумісність.

4. **Material-UI v7**: Великі breaking changes. Рекомендується оновлювати окремим етапом з повним тестуванням.

5. **Prisma v7**: Перевірити всі запити та міграції перед оновленням.

---

## 📞 ПІДТРИМКА

Якщо виникнуть проблеми під час оновлення:
1. Перевірити документацію оновлення конкретного пакету
2. Перевірити GitHub Issues пакету
3. Створити backup перед кожним етапом
4. Можливість відкатути зміни через git

---

**Успішного оновлення! 🚀**
