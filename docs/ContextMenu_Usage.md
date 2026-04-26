# ContextMenu Component - Інструкція з використання

## Огляд

`ContextMenu` - це універсальний компонент випадаючого меню дій, який можна використовувати в будь-якій частині сайту. Компонент підтримує кастомізацію дій, іконок, стилів та станів завантаження.

## Важливі правила імпорту

### 🚨 **Правильні шляхи імпорту**

Шлях до `ContextMenu` залежить від розташування файлу:

```tsx
// app/admin/part-references/page.tsx → components/ui/ContextMenu
import ContextMenu from '../../../components/ui/ContextMenu';

// app/admin/part-names/page.tsx → components/ui/ContextMenu  
import ContextMenu from '../../../components/ui/ContextMenu';

// app/sales/page.tsx → components/ui/ContextMenu
import ContextMenu from '../../components/ui/ContextMenu';

// app/settings/payroll/page.tsx → components/ui/ContextMenu
import ContextMenu from '../../../components/ui/ContextMenu';

// app/catalog/page.tsx → components/ui/ContextMenu
import ContextMenu from '../../components/ui/ContextMenu';
```

**Правило:** Рахуйте кількість `../` від вашого файлу до `app/`, потім додайте `components/ui/ContextMenu`

### 🔄 **Міграція існуючих іконок**

Якщо у вас вже є іконки в таблиці, не видаляйте їх! Замініть на ContextMenu:

#### **До (існуючі іконки):**
```tsx
<TableCell align="right">
  <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
    <Tooltip title="Редагувати">
      <IconButton onClick={() => handleEdit(item)}>
        <EditIcon />
      </IconButton>
    </Tooltip>
    <Tooltip title="Видалити">
      <IconButton onClick={() => handleDelete(item._id)}>
        <DeleteIcon />
      </IconButton>
    </Tooltip>
  </Box>
</TableCell>
```

#### **Після (ContextMenu):**
```tsx
<TableCell align="right">
  <ContextMenu
    actions={[
      {
        id: 'edit',
        label: 'Редагувати',
        icon: <EditIcon />,
        onClick: () => handleEdit(item),
        color: 'info'
      },
      {
        id: 'delete',
        label: 'Видалити',
        icon: <DeleteIcon />,
        onClick: () => handleDelete(item._id),
        color: 'error',
        danger: true,
        divider: true
      }
    ]}
    menuId={`item-menu-${item._id}`}
    tooltip="Дії"
    buttonSize="small"
  />
</TableCell>
```

### ⚠️ **Поширені помилки**

1. **Неправильний шлях:** `import ContextMenu from '../components/ui/ContextMenu'`
   - **Виправлення:** Перевірте кількість `../`

2. **Забуті іконки:** Не імпортуйте іконки, які використовуєте в actions
   - **Виправлення:** Додайте `import { EditIcon, DeleteIcon } from '@mui/icons-material'`

3. **Видалення існуючого функціоналу:** Не видаляйте старі обробники
   - **Виправлення:** Використовуйте існуючі функції в `onClick`

## Базове використання

```tsx
// Правильний шлях імпорту залежить від розташування файлу
// Для app/admin/part-references/page.tsx:
import ContextMenu from '../../../components/ui/ContextMenu';

// Для app/sales/page.tsx:
import ContextMenu from '../../components/ui/ContextMenu';

// Для app/settings/payroll/page.tsx:
import ContextMenu from '../../../components/ui/ContextMenu';

import { VisibilityIcon, EditIcon, DeleteIcon } from '@mui/icons-material';

const actions = [
  {
    id: 'view',
    label: 'Переглянути',
    icon: <VisibilityIcon />,
    onClick: () => console.log('Перегляд'),
    color: 'primary'
  },
  {
    id: 'edit',
    label: 'Редагувати',
    icon: <EditIcon />,
    onClick: () => console.log('Редагування'),
    color: 'info'
  },
  {
    id: 'delete',
    label: 'Видалити',
    icon: <DeleteIcon />,
    onClick: () => console.log('Видалення'),
    color: 'error',
    danger: true,
    divider: true // Роздільник перед цим елементом
  }
];

<ContextMenu actions={actions} />
```

## API Документація

### Props

| Prop | Тип | За замовчуванням | Опис |
|------|-----|------------------|------|
| `actions` | `MenuAction[]` | **Обов'язково** | Масив дій меню |
| `buttonSize` | `'small' \| 'medium' \| 'large'` | `'small'` | Розмір кнопки |
| `buttonColor` | `'inherit' \| 'primary' \| 'secondary' \| 'default'` | `'inherit'` | Колір кнопки |
| `tooltip` | `string` | `'Дії'` | Текст підказки для кнопки |
| `buttonSx` | `SxProps<Theme>` | `{}` | Додаткові стилі для кнопки |
| `menuSx` | `SxProps<Theme>` | `{}` | Додаткові стилі для меню |
| `loading` | `boolean` | `false` | Стан завантаження кнопки |
| `disabled` | `boolean` | `false` | Заблокувати кнопку |
| `buttonIcon` | `React.ReactNode` | `<MoreVertIcon />` | Кастомна іконка кнопки |
| `menuId` | `string` | `'context-menu'` | Унікальний ID меню |

### MenuAction Interface

```tsx
interface MenuAction {
  id: string;           // Унікальний ідентифікатор
  label: string;        // Текст пункту меню
  icon?: React.ReactNode; // Іконка (опціонально)
  onClick: () => void;  // Обробник кліку
  disabled?: boolean;   // Заблоковано?
  loading?: boolean;    // Завантаження?
  color?: 'primary' | 'secondary' | 'error' | 'warning' | 'info' | 'success'; // Колір іконки
  divider?: boolean;    // Додати роздільник перед елементом
  danger?: boolean;     // Небезпечна дія (червоний колір)
}
```

## Приклади використання

### 1. Базове меню для таблиці

```tsx
import ContextMenu from '@/components/ui/ContextMenu';
import { 
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  Delete as DeleteIcon 
} from '@mui/icons-material';

function TableRow({ item, onView, onEdit, onDelete }) {
  const actions = [
    {
      id: 'view',
      label: 'Переглянути',
      icon: <VisibilityIcon />,
      onClick: () => onView(item),
      color: 'primary'
    },
    {
      id: 'edit',
      label: 'Редагувати',
      icon: <EditIcon />,
      onClick: () => onEdit(item),
      color: 'info'
    },
    {
      id: 'delete',
      label: 'Видалити',
      icon: <DeleteIcon />,
      onClick: () => onDelete(item._id),
      color: 'error',
      danger: true,
      divider: true
    }
  ];

  return (
    <tr>
      <td>{item.name}</td>
      <td>
        <ContextMenu actions={actions} />
      </td>
    </tr>
  );
}
```

### 2. Меню з індикацією завантаження

```tsx
function DataTable({ items, deleting, copying }) {
  const actions = (item) => [
    {
      id: 'copy',
      label: copying === item._id ? 'Копіювання...' : 'Копіювати',
      icon: copying === item._id ? null : <ContentCopyIcon />,
      onClick: () => handleCopy(item),
      loading: copying === item._id,
      disabled: copying === item._id,
      color: 'success'
    },
    {
      id: 'delete',
      label: deleting === item._id ? 'Видалення...' : 'Видалити',
      icon: deleting === item._id ? null : <DeleteIcon />,
      onClick: () => handleDelete(item._id),
      loading: deleting === item._id,
      disabled: deleting === item._id,
      color: 'error',
      danger: true,
      divider: true
    }
  ];

  return (
    <table>
      {items.map(item => (
        <tr key={item._id}>
          <td>{item.name}</td>
          <td>
            <ContextMenu actions={actions(item)} />
          </td>
        </tr>
      ))}
    </table>
  );
}
```

### 3. Кастомне меню для адмін-панелі

```tsx
import { 
  Settings as SettingsIcon,
  Download as DownloadIcon,
  Upload as UploadIcon,
  Refresh as RefreshIcon 
} from '@mui/icons-material';

function AdminPanel() {
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  const actions = [
    {
      id: 'export',
      label: exporting ? 'Експорт...' : 'Експортувати дані',
      icon: exporting ? null : <DownloadIcon />,
      onClick: handleExport,
      loading: exporting,
      disabled: exporting,
      color: 'primary'
    },
    {
      id: 'import',
      label: importing ? 'Імпорт...' : 'Імпортувати дані',
      icon: importing ? null : <UploadIcon />,
      onClick: handleImport,
      loading: importing,
      disabled: importing,
      color: 'info'
    },
    {
      id: 'refresh',
      label: 'Оновити дані',
      icon: <RefreshIcon />,
      onClick: handleRefresh,
      color: 'success',
      divider: true
    },
    {
      id: 'settings',
      label: 'Налаштування',
      icon: <SettingsIcon />,
      onClick: openSettings,
      color: 'secondary'
    }
  ];

  return (
    <div>
      <h1>Адмін-панель</h1>
      <ContextMenu 
        actions={actions}
        tooltip="Дії з даними"
        buttonSize="medium"
        buttonColor="primary"
        buttonSx={{ ml: 2 }}
      />
    </div>
  );
}
```

### 4. Меню з кастомною іконкою

```tsx
import { MoreHoriz as MoreHorizIcon } from '@mui/icons-material';

function CustomMenu() {
  const actions = [
    {
      id: 'action1',
      label: 'Дія 1',
      onClick: () => console.log('Дія 1')
    },
    {
      id: 'action2',
      label: 'Дія 2',
      onClick: () => console.log('Дія 2')
    }
  ];

  return (
    <ContextMenu 
      actions={actions}
      buttonIcon={<MoreHorizIcon />}
      tooltip="Більше опцій"
      menuSx={{ minWidth: 200 }}
    />
  );
}
```

## Поради та найкращі практики

### 1. Унікальні ID
Використовуйте унікальні `id` для кожної дії, особливо якщо у вас кілька меню на одній сторінці:

```tsx
const actions = [
  { id: 'user-view', label: 'Переглянути', ... },
  { id: 'user-edit', label: 'Редагувати', ... },
  { id: 'user-delete', label: 'Видалити', ... }
];
```

### 2. Обробка станів завантаження
Для асинхронних дій використовуйте стани завантаження:

```tsx
const [loading, setLoading] = useState<{ [key: string]: boolean }>({});

const actions = [
  {
    id: 'delete',
    label: loading['delete'] ? 'Видалення...' : 'Видалити',
    onClick: async () => {
      setLoading(prev => ({ ...prev, delete: true }));
      try {
        await deleteItem(item._id);
      } finally {
        setLoading(prev => ({ ...prev, delete: false }));
      }
    },
    loading: loading['delete'],
    disabled: loading['delete']
  }
];
```

### 3. Роздільники
Використовуйте `divider: true` для логічного групування дій та візуального відокремлення:

**Візуальне відокремлення:** Роздільник створює візуальну лінію між пунктами меню, що допомагає користувачам інтуїтивно групувати дії.

**Рекомендації:**
- Додавайте роздільник перед небезпечними діями (видалення, скидання)
- Використовуйте для логічного групування (основні дії | додаткові дії | небезпечні дії)
- Не використовуйте занадто багато роздільників - це може ускладнити інтерфейс

```tsx
const actions = [
  { id: 'view', label: 'Переглянути', ... },
  { id: 'edit', label: 'Редагувати', ... },
  { id: 'copy', label: 'Копіювати', ... },
  { id: 'delete', label: 'Видалити', divider: true, danger: true, ... }, // ← Роздільник + небезпечна дія
  { id: 'report', label: 'Звіт', ... }
];
```

**Приклад візуального результату:**
```
┌─────────────────┐
│ ✏️ Редагувати │
├─────────────────┤ ← Візуальна полоска
│ 🗑️ Видалити   │ ← Небезпечна дія (червоний колір)
└─────────────────┘
```

### 4. Небезпечні дії
Використовуйте `danger: true` для дій, що вимагають обережності (видалення, скидання тощо).

### 5. Доступність
Компонент автоматично додає ARIA атрибути для доступності:
- `aria-controls`
- `aria-haspopup="true"`
- `aria-expanded`

## UX Найкращі практики

### 1. Візуальна ієрархія дій
Розміщуйте дії в порядку пріоритетності та логічності:
1. **Основні дії** (перегляд, редагування)
2. **Додаткові дії** (копіювання, поділитися)
3. **Небезпечні дії** (видалення, скидання) - з роздільником

### 2. Іконки та кольори
Використовуйте консистентну кольорову схему:
- 🔵 **Primary** - основні дії (перегляд)
- 🔵 **Info** - зміна даних (редагування)
- 🟢 **Success** - позитивні дії (копіювання, створення)
- 🟡 **Warning** - обережливі дії (скидання)
- 🔴 **Error** - небезпечні дії (видалення)

### 3. Тексти пунктів
- Використовуйте дієслова (переглянути, редагувати, видалити)
- Будьте лаконічними - не більше 3 слів
- Додавайте індикацію стану (копіювання..., видалення...)

### 4. Доступність
Компонент автоматично підтримує:
- Клавіатурну навігацію (↑↓ для переміщення)
- Закриття меню при кліку поза меню
- ARIA атрибути для скрінрідерів
- Адаптивне позиціонування

### 5. Продуктивність
- Мінімізуйте кількість перерендерених елементів
- Використовуйте `menuId` для унікальності
- Уникайте зайвих перерендерів при зміні props

## Міграція з існуючого коду

### 🔄 **Крок 1: Перевірка існуючих іконок**

Перед міграцією перевірте, чи є у вас вже іконки в таблиці:

```tsx
// Існуючий код з іконками (НЕ ВИДАЛЯЙТЕ!)
<TableCell align="right">
  <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
    <Tooltip title="Редагувати">
      <IconButton onClick={() => handleEdit(item)}>
        <EditIcon />
      </IconButton>
    </Tooltip>
    <Tooltip title="Видалити">
      <IconButton onClick={() => handleDelete(item._id)}>
        <DeleteIcon />
      </IconButton>
    </Tooltip>
  </Box>
</TableCell>
```

### 📦 **Крок 2: Додавання правильного імпорту**

Додайте імпорт ContextMenu з правильним шляхом:

```tsx
// Визначте правильний шлях для вашого файлу:
import ContextMenu from '../../../components/ui/ContextMenu'; // або '../../components/ui/ContextMenu'
```

### 🔄 **Крок 3: Створення масиву дій**

Використовуйте існуючі функції та іконки:

```tsx
const actions = [
  {
    id: 'edit',
    label: 'Редагувати',
    icon: <EditIcon />, // Існуюча іконка
    onClick: () => handleEdit(item), // Існуюча функція
    color: 'info'
  },
  {
    id: 'delete',
    label: 'Видалити',
    icon: <DeleteIcon />, // Існуюча іконка
    onClick: () => handleDelete(item._id), // Існуюча функція
    color: 'error',
    danger: true,
    divider: true
  }
];
```

### ✨ **Крок 4: Заміна іконок на ContextMenu**

Замініть старий блок іконок:

```tsx
// Замініть цей блок:
<TableCell align="right">
  <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
    {/* Старі іконки */}
  </Box>
</TableCell>

// На цей:
<TableCell align="right">
  <ContextMenu 
    actions={actions}
    menuId={`item-menu-${item._id}`}
    tooltip="Дії"
    buttonSize="small"
  />
</TableCell>
```

### 🧹 **Крок 5: Прибирання (опціонально)**

Після перевірки, що все працює, можна видалити:
- Старі імпорти іконок (якщо вони використовуються тільки тут)
- Стан `menuAnchor` (якщо він використовувався тільки для цього меню)
- Старі функції обробки меню

---

### 📋 **Чек-лист міграції**

- [ ] **Перевірено існуючі іконки**
- [ ] **Додано правильний імпорт ContextMenu**
- [ ] **Створено масив actions з існуючими функціями**
- [ ] **Замінено блок іконок на ContextMenu**
- [ ] **Перевірено функціональність**
- [ ] **Прибрано старий код (опціонально)**

---

### ⚡ **Шаблон для копіювання**

```tsx
// 1. Імпорт
import ContextMenu from '../../../components/ui/ContextMenu'; // перевірте шлях!

// 2. Actions (всередині компонента)
const actions = [
  {
    id: 'edit',
    label: 'Редагувати',
    icon: <EditIcon />,
    onClick: () => handleEdit(item),
    color: 'info'
  },
  {
    id: 'delete', 
    label: 'Видалити',
    icon: <DeleteIcon />,
    onClick: () => handleDelete(item._id),
    color: 'error',
    danger: true,
    divider: true
  }
];

// 3. JSX заміна
<ContextMenu 
  actions={actions}
  menuId={`item-menu-${item._id}`}
  tooltip="Дії"
  buttonSize="small"
/>
```

## Вирішення проблем

### Проблема: Меню не закривається після виконання дії
**Рішення:** Компонент автоматично закриває меню після виконання `onClick`. Якщо вам потрібно залишити меню відкритим, поверніть `false` з `onClick`:

```tsx
{
  id: 'special',
  label: 'Спеціальна дія',
  onClick: () => {
    doSomething();
    return false; // Меню залишиться відкритим
  }
}
```

### Проблема: Стилі не застосовуються
**Рішення:** Використовуйте `buttonSx` та `menuSx` для кастомізації:

```tsx
<ContextMenu 
  actions={actions}
  buttonSx={{ 
    backgroundColor: 'primary.main',
    color: 'white',
    '&:hover': {
      backgroundColor: 'primary.dark'
    }
  }}
  menuSx={{
    border: '2px solid primary.main',
    borderRadius: 2
  }}
/>
```

## Тестування

Компонент можна тестувати за допомогою React Testing Library:

```tsx
import { render, screen, fireEvent } from '@testing-library/react';
import ContextMenu from '@/components/ui/ContextMenu';

test('should render menu items', () => {
  const actions = [
    { id: 'test', label: 'Test Action', onClick: jest.fn() }
  ];

  render(<ContextMenu actions={actions} />);
  
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByText('Test Action')).toBeInTheDocument();
});
```

---

Ця інструкція допоможе вам ефективно використовувати `ContextMenu` компонент у всіх частинах вашого додатку!
