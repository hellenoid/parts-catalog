# UI Components - Context Menu

Ця директорія містить універсальні компоненти меню дій, які можна використовувати в різних частинах сайту.

## Компоненти

### 1. ContextMenu (`ContextMenu.tsx`)
Базовий універсальний компонент для створення випадаючих меню дій.

**Використання:**
```tsx
import ContextMenu from '@/components/ui/ContextMenu';

const actions = [
  {
    id: 'view',
    label: 'Переглянути',
    icon: <VisibilityIcon />,
    onClick: () => console.log('Перегляд'),
    color: 'primary'
  }
];

<ContextMenu actions={actions} />
```

### 2. CatalogContextMenu (`CatalogContextMenu.tsx`)
Спеціалізований компонент для роботи з товарами в каталозі.

**Особливості:**
- Додавання в кошик
- Управління улюбленими
- Поділитися товаром
- Видалення товару

**Використання:**
```tsx
import CatalogContextMenu from '@/components/ui/CatalogContextMenu';

<CatalogContextMenu
  item={product}
  onView={handleView}
  onEdit={handleEdit}
  onDelete={handleDelete}
  onAddToCart={handleAddToCart}
  onToggleFavorite={handleToggleFavorite}
  onShare={handleShare}
  loading={loading}
/>
```

### 3. UserContextMenu (`UserContextMenu.tsx`)
Спеціалізований компонент для управління користувачами.

**Особливості:**
- Активація/деактивація користувача
- Скидання пароля
- Надсилання email
- Дзвінок користувачу

**Використання:**
```tsx
import UserContextMenu from '@/components/ui/UserContextMenu';

<UserContextMenu
  user={user}
  onView={handleView}
  onEdit={handleEdit}
  onDelete={handleDelete}
  onToggleStatus={handleToggleStatus}
  onResetPassword={handleResetPassword}
  onSendEmail={handleSendEmail}
  onCall={handleCall}
  loading={loading}
/>
```

## Спільні принципи

### 1. Консистентність API
Усі компоненти слідують однаковій структурі props:
- `item` - об'єкт, над яким виконується дія
- `onAction` - обробники дій
- `loading` - стани завантаження

### 2. Управління станами
Використовуйте об'єкт `loading` для відстеження станів завантаження:
```tsx
const [loading, setLoading] = useState({
  deleting: null,
  addingToCart: null,
  togglingFavorite: null
});
```

### 3. Унікальні ID
Кожне меню повинно мати унікальний `menuId`:
```tsx
menuId={`catalog-menu-${item._id}`}
```

### 4. Доступність
Усі компоненти підтримують ARIA атрибути та клавіатурну навігацію.

## Створення нових контекстних меню

При створенні нового спеціалізованого меню:

1. **Створіть новий файл** в цій директорії
2. **Наслідуйтеся від базового принципу:**
   - Імпортуйте `ContextMenu`
   - Визначте інтерфейс props
   - Створіть масив `actions`
   - Поверніть `<ContextMenu actions={actions} />`

3. **Дотримуйтесь конвенцій іменування:**
   - Файл: `EntityContextMenu.tsx`
   - Компонент: `EntityContextMenu`
   - Props: `EntityContextMenuProps`

4. **Додайте відповідні іконки та кольори**

### Приклад шаблону:
```tsx
'use client';

import React from 'react';
import ContextMenu from './ContextMenu';
import { IconName } from '@mui/icons-material';

interface EntityContextMenuProps {
  entity: EntityType;
  onAction: (entity: EntityType) => void;
  loading?: LoadingType;
}

const EntityContextMenu: React.FC<EntityContextMenuProps> = ({
  entity,
  onAction,
  loading = {}
}) => {
  const actions = [
    {
      id: 'action',
      label: 'Дія',
      icon: <IconName />,
      onClick: () => onAction(entity),
      color: 'primary' as const
    }
  ];

  return (
    <ContextMenu
      actions={actions}
      menuId={`entity-menu-${entity._id}`}
      tooltip="Дії з сутністю"
    />
  );
};

export default EntityContextMenu;
```

## Тестування

Кожен компонент повинен мати базові тести:
```tsx
import { render, screen, fireEvent } from '@testing-library/react';
import EntityContextMenu from './EntityContextMenu';

test('should render menu items', () => {
  const mockAction = jest.fn();
  const entity = { _id: '1', name: 'Test' };
  
  render(
    <EntityContextMenu 
      entity={entity} 
      onAction={mockAction} 
    />
  );
  
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByText('Дія')).toBeInTheDocument();
  
  fireEvent.click(screen.getByText('Дія'));
  expect(mockAction).toHaveBeenCalledWith(entity);
});
```

## Міграція існуючого коду

Для міграції існуючих меню:

1. **Визначте дії** в поточному меню
2. **Створіть масив actions** з відповідними властивостями
3. **Замініть старий код** на `<ContextMenu actions={actions} />`
4. **Протестуйте** функціональність

Дивіться детальну інструкцію в `docs/ContextMenu_Usage.md` для більшої інформації.
