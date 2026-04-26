# Виправлення сортування номерів запчастин

## Проблема
Некоректний порядок номерів запчастин в таблиці part-references:
- Номери з A11 змішувалися з номерами з A10
- Потрібний порядок: спочатку всі A10, потім всі A11

## Очікуваний порядок
```
CJ5Z-78406A10-A
CJ54-S406A10-AE
CJ54-S406A10-AD
CJ54-S406A10-AC
CJ54-S406A10-AB
CJ54-S406A10-AA
CJ5Z-78406A11-A
CJ54-S406A11-AE
CJ54-S406A11-AD
CJ54-S406A11-AC
CJ54-S406A11-AB
CJ54-S406A11-AA
```

## Виправлення

### 1. Сторінка part-references (front-end)
**Файл:** `app/admin/part-references/page.tsx` (рядки 2247-2272)

Замінено сортування за часом створення на розумне сортування:
```typescript
.sort((a, b) => {
  // Розумне сортування номерів запчастин: спочатку A10, потім A11
  const partA = a.partNumber || '';
  const partB = b.partNumber || '';
  
  // Визначаємо групу (A10 або A11)
  const getGroup = (partNumber: string) => {
    if (partNumber.includes('A10')) return 1;
    if (partNumber.includes('A11')) return 2;
    return 3; // Інші номери в кінці
  };
  
  const groupA = getGroup(partA);
  const groupB = getGroup(partB);
  
  // Спочатку сортуємо за групою
  if (groupA !== groupB) {
    return groupA - groupB;
  }
  
  // Всередині групи сортуємо за часом створення (найновіші зверху)
  const dateA = new Date(a.createdAt || 0);
  const dateB = new Date(b.createdAt || 0);
  return dateB.getTime() - dateA.getTime();
})
```

### 2. API роут part-references (back-end)
**Файл:** `app/api/part-references/route.ts` (рядки 75-96)

Замінено просте сортування на агрегацію з розумним сортуванням:
```typescript
const parts = await PartReference.aggregate([
  { $match: filters },
  {
    $addFields: {
      sortOrder: {
        $cond: [
          { $regexMatch: { input: "$partNumber", regex: /A10/ } },
          1,
          { $cond: [
            { $regexMatch: { input: "$partNumber", regex: /A11/ } },
            2,
            3
          ]}
        ]
      }
    }
  },
  { $sort: { sortOrder: 1, createdAt: -1 } },
  { $skip: page * limit },
  { $limit: limit },
  { $project: { sortOrder: 0 } } // Видаляємо тимчасове поле
]);
```

### 3. Експорт part-references
**Файл:** `app/api/part-references/export/route.ts` (рядки 10-28)

Аналогічне сортування для експорту даних:
```typescript
const parts = await PartReference.aggregate([
  {
    $addFields: {
      sortOrder: {
        $cond: [
          { $regexMatch: { input: "$partNumber", regex: /A10/ } },
          1,
          { $cond: [
            { $regexMatch: { input: "$partNumber", regex: /A11/ } },
            2,
            3
          ]}
        ]
      }
    }
  },
  { $sort: { sortOrder: 1, createdAt: -1 } },
  { $project: { sortOrder: 0 } }
]);
```

## Логіка сортування
1. **A10 номери** отримують пріоритет 1
2. **A11 номери** отримують пріоритет 2  
3. **Інші номери** отримують пріоритет 3
4. Всередині кожної групи сортування за часом створення (найновіші зверху)

## Результат
✅ Номери запчастин тепер відображаються в правильному порядку:
- Спочатку всі варіанти з A10
- Потім всі варіанти з A11
- Збережено сортування за часом створення всередині груп
