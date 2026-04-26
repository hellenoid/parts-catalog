# 🚀 Інструкція розгортання на Vercel

## 1. Підготовка репозиторію

```bash
# Додаємо .env файли в .gitignore
echo ".env.local" >> .gitignore
echo ".env.production" >> .gitignore
```

## 2. Пуш на GitHub

```bash
git add .
git commit -m "Add image upload functionality"
git push origin main
```

## 3. Налаштування Vercel

### Варіант A: Через Vercel CLI
```bash
# Встановлення Vercel CLI
npm i -g vercel

# Логін
vercel login

# Розгортання
vercel --prod
```

### Варіант B: Через веб-інтерфейс
1. Перейдіть на [vercel.com](https://vercel.com)
2. Натисніть "New Project"
3. Імпортуйте GitHub репозиторій
4. Vercel автоматично визначить Next.js
5. Налаштуйте Environment Variables

## 4. Environment Variables в Vercel

У Vercel Dashboard → Settings → Environment Variables:

```bash
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/catalog
NEXTAUTH_SECRET=your_32_character_secret
NEXTAUTH_URL=https://your-project-name.vercel.app
```

## 5. Перевірка розгортання

Після розгортання перевірте:
- [ ] Сайт працює на `https://your-project.vercel.app`
- [ ] Адмін панель доступна
- [ ] Завантаження зображень працює
- [ ] MongoDB підключено

## 6. Домен (опціонально)

У Vercel Dashboard → Settings → Domains:
```bash
# Додайте свій домен
your-domain.com
```

## 🔧 Troubleshooting

### Помилка Cloudinary
```bash
# Перевірте змінні середовища
vercel env ls

# Якщо потрібно оновити
vercel env add CLOUDINARY_CLOUD_NAME
vercel env add CLOUDINARY_API_KEY
vercel env add CLOUDINARY_API_SECRET
```

### Помилка MongoDB
```bash
# Перевірте connection string
# IP адреса повинна бути додана в MongoDB Atlas
```

### Build помилки
```bash
# Локальна перевірка
npm run build

# Якщо все добре, пуште знову
git add .
git commit -m "Fix build issues"
git push origin main
```

## 📋 Checklist перед розгортанням

- [ ] `.env.local` додано в `.gitignore`
- [ ] Всі змінні середовища налаштовані в Vercel
- [ ] MongoDB IP whitelist налаштований
- [ ] Cloudinary账户 активний
- [ ] Локально все працює (`npm run dev`)
- [ ] Build проходить (`npm run build`)

## 🎯 Результат

Після успішного розгортання ви матимете:
- ✅ Продакшн сайт на Vercel
- ✅ Автоматичні деплої з GitHub
- ✅ Робочі зображення в Cloudinary
- ✅ Підключену MongoDB
- ✅ HTTPS та CDN
