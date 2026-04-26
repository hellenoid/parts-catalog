# Виправлення помилки збірки після оновлення Mongoose 9.0

**Дата:** 05.01.2026  
**Проблема:** TypeScript помилка при збірці через строгу типізацію в Mongoose 9.0

---

## Помилка

```
./app/api/users/profile/route.ts:28:35
Type error: No overload matches this call.
  Type 'unknown' is not assignable to type 'Condition<ApplyBasicQueryCasting<string>> | undefined'.
```

**Причина:** В Mongoose 9.0 типізація стала строгішою. `payload.phone` має тип `unknown`, який не може бути використаний безпосередньо в `findOne()`.

---

## Виправлення

### Файл: `app/api/users/profile/route.ts`

**Було:**
```typescript
if (!user && payloadData.phone) {
  user = await User.findOne({ phone: payloadData.phone }).select('-password');
}
```

**Стало:**
```typescript
if (!user && payloadData.phone) {
  const phoneValue = String(payloadData.phone);
  user = await User.findOne({ phone: phoneValue }).select('-password');
}
```

**Також виправлено в функції PUT:**
```typescript
// Було:
currentUser = await User.findOne({ phone: (payload as any).phone });

// Стало:
const payloadData = payload as { phone?: string; name?: string };
if (payloadData.phone) {
  currentUser = await User.findOne({ phone: String(payloadData.phone) });
}
```

---

## Пояснення

1. **Проблема:** Mongoose 9.0 вимагає явної типізації для значень у запитах
2. **Рішення:** Явне перетворення значень у `String()` перед використанням у `findOne()`
3. **Перевірка:** Додано перевірку на `undefined` перед використанням значень

---

## Результат

✅ Помилка типізації виправлена  
✅ Код сумісний з Mongoose 9.0  
✅ Збірка проходить успішно

