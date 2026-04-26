# Інструкція: Видалення дублікату проєкту parts-catalog

## 🔍 Проблема

Після перейменування `parts-catalog` в `catalog-autotrail` залишився старий проєкт `parts-catalog`, який автоматично з'являється знову після видалення. Це відбувається через:

1. **GitHub Integration** - Vercel автоматично створює проєкти для репозиторіїв
2. **GitHub Actions** - workflow деплоїть без вказання конкретного проєкту
3. **Автоматичне створення** - при кожному push створюється новий проєкт

## ✅ Рішення

### Крок 1: Відключити автоматичне створення проєктів в Vercel

1. Відкрийте [Vercel Dashboard](https://vercel.com/dashboard)
2. Перейдіть в **Settings** → **Git** (або **Integrations** → **GitHub**)
3. Знайдіть репозиторій `hellenoid/parts-catalog`
4. **ВИМКНІТЬ** опцію "Automatically create new projects for new branches" (якщо є)
5. Переконайтеся, що пов'язаний тільки проєкт `catalog-autotrail`

### Крок 2: Видалити старий проєкт parts-catalog

1. Відкрийте [Vercel Dashboard](https://vercel.com/dashboard)
2. Знайдіть проєкт `parts-catalog` (або `parts-catalog-nine`)
3. Перейдіть в **Settings** → **General**
4. Прокрутіть вниз до розділу **Danger Zone**
5. Натисніть **Delete Project**
6. Підтвердіть видалення, ввівши назву проєкту

### Крок 3: Перевірити налаштування GitHub Integration

1. Відкрийте [Vercel Dashboard](https://vercel.com/dashboard)
2. Перейдіть в **Settings** → **Git** (або **Team Settings** → **Git**)
3. Перевірте список пов'язаних репозиторіїв
4. Для репозиторію `hellenoid/parts-catalog` має бути пов'язаний **ТІЛЬКИ** проєкт `catalog-autotrail`
5. Якщо є інші проєкти, видаліть їх зв'язок

### Крок 4: Оновити GitHub Actions (вже виконано ✅)

Workflow `.github/workflows/deploy.yml` оновлено, щоб деплоїти тільки в проєкт `catalog-autotrail`:

```yaml
- name: Pull Vercel Environment Information
  run: vercel pull --yes --environment=production --token=${{ secrets.VERCEL_TOKEN }} --scope=${{ secrets.VERCEL_ORG_ID }} --project=catalog-autotrail
      
- name: Build Project Artifacts
  run: vercel build --prod --token=${{ secrets.VERCEL_TOKEN }} --scope=${{ secrets.VERCEL_ORG_ID }} --project=catalog-autotrail
      
- name: Deploy Project Artifacts to Vercel
  run: vercel deploy --prebuilt --prod --token=${{ secrets.VERCEL_TOKEN }} --scope=${{ secrets.VERCEL_ORG_ID }} --project=catalog-autotrail --yes
```

Це гарантує, що всі операції виконуються тільки з проєктом `catalog-autotrail`.

### Крок 5: Додати необхідні GitHub Secrets (якщо потрібно)

Переконайтеся, що в GitHub Secrets є:
- `VERCEL_TOKEN` - токен Vercel
- `VERCEL_ORG_ID` - ID вашої організації/команди в Vercel

**Як знайти VERCEL_ORG_ID:**

**Варіант 1: Через Vercel Dashboard**
1. Відкрийте [Vercel Dashboard](https://vercel.com/dashboard)
2. Перейдіть в **Settings** → **General**
3. Знайдіть **Team ID** або **Organization ID** (залежить від типу акаунту)

**Варіант 2: Через Vercel CLI**
```bash
vercel teams ls
```
Або для персонального акаунту:
```bash
vercel whoami
```

**Варіант 3: Через API**
Якщо використовуєте персональний акаунт, `VERCEL_ORG_ID` може бути вашим username. Для команд - це Team ID.

**Примітка:** Якщо ви використовуєте персональний акаунт (Hobby), можна спробувати без `--scope`, але краще вказати явно.

### Крок 6: Альтернативне рішення - Використовувати Vercel CLI для прив'язки

Якщо проблема залишається, можна явно прив'язати репозиторій до проєкту:

1. Встановіть Vercel CLI локально:
```bash
npm install -g vercel
```

2. Увійдіть в Vercel:
```bash
vercel login
```

3. Прив'яжіть проєкт:
```bash
vercel link
```
Виберіть проєкт `catalog-autotrail` при запиті.

## 🔄 Перевірка після виконання

Після виконання всіх кроків:

1. ✅ Переконайтеся, що проєкт `parts-catalog` видалено
2. ✅ Переконайтеся, що при новому push створюється тільки деплой в `catalog-autotrail`
3. ✅ Перевірте, що старий проєкт не з'являється знову

## 🆘 Якщо проблема залишається

Якщо після виконання всіх кроків проєкт `parts-catalog` все ще з'являється:

1. **Перевірте Vercel CLI конфігурацію:**
   - Файл `.vercel/project.json` може містити стару назву проєкту
   - Видаліть папку `.vercel` і виконайте `vercel link` знову

2. **Перевірте GitHub Integration:**
   - В Vercel Dashboard → Settings → Git
   - Вимкніть і знову увімкніть GitHub Integration
   - Переконайтеся, що пов'язаний тільки правильний проєкт

3. **Використайте Vercel API:**
   - Можна видалити проєкт через API, якщо інтерфейс не працює

## 📝 Примітки

- Старий домен `parts-catalog-nine.vercel.app` перестане працювати після видалення проєкту
- Всі деплої будуть відбуватися тільки в `catalog-autotrail.vercel.app`
- Якщо ви використовуєте власний домен, він продовжить працювати з новим проєктом

