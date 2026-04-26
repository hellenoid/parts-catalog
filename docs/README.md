# 🎨 Система кнопок з анімаціями

Централізована система кнопок з унікальними тригерами та анімаціями для консистентного дизайну по всьому проекту.

## 🚀 Швидкий старт

```tsx
import { LoginButton, LogoutButton, SaveButton } from '../components/buttons';

// Використання готових кнопок
<LoginButton 
  loading={isLoading}
  onClick={handleLogin}
/>

<LogoutButton 
  loading={isLoggingOut}
  onClick={handleLogout}
  variant="header" // або "menu"
/>

<SaveButton 
  text="Зберегти зміни"
  loadingText="Збереження..."
  loading={isSaving}
  onClick={handleSave}
/>
```

## 📋 Доступні типи кнопок

### Основні кнопки
- `login` - Кнопка входу
- `logout` - Кнопка виходу
- `submit` - Кнопка відправки форми
- `save` - Кнопка збереження

### Кнопки дій
- `add` - Додавання
- `edit` - Редагування
- `delete` - Видалення
- `search` - Пошук
- `refresh` - Оновлення

### Кнопки файлів
- `download` - Завантаження
- `upload` - Завантаження файлу

### Кнопки підтвердження
- `confirm` - Підтвердження
- `cancel` - Скасування

### Універсальні кнопки
- `primary` - Основна кнопка
- `secondary` - Другорядна кнопка
- `success` - Успіх
- `warning` - Попередження
- `error` - Помилка

## 🎯 Готові компоненти

### LoginButton
```tsx
<LoginButton 
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
/>
```

### LogoutButton
```tsx
<LogoutButton 
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  variant="menu" | "header" // Стиль для меню або заголовка
/>
```

### SubmitButton
```tsx
<SubmitButton 
  text="Відправити" // За замовчуванням
  loadingText="Відправка..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  fullWidth={boolean}
/>
```

### SaveButton
```tsx
<SaveButton 
  text="Зберегти" // За замовчуванням
  loadingText="Збереження..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
/>
```

### AddButton
```tsx
<AddButton 
  text="Додати" // За замовчуванням
  loadingText="Додавання..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  size="small" | "medium" | "large"
/>
```

### EditButton
```tsx
<EditButton 
  text="Редагувати" // За замовчуванням
  loadingText="Завантаження..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  size="small" | "medium" | "large"
/>
```

### DeleteButton
```tsx
<DeleteButton 
  text="Видалити" // За замовчуванням
  loadingText="Видалення..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  size="small" | "medium" | "large"
/>
```

### DownloadButton
```tsx
<DownloadButton 
  text="Завантажити" // За замовчуванням
  loadingText="Завантаження..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  variant="contained" | "outlined" | "text"
/>
```

### UploadButton
```tsx
<UploadButton 
  text="Завантажити файл" // За замовчуванням
  loadingText="Завантаження..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  fullWidth={boolean}
/>
```

### SearchButton
```tsx
<SearchButton 
  text="Пошук" // За замовчуванням
  loadingText="Пошук..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  size="small" | "medium" | "large"
/>
```

### RefreshButton
```tsx
<RefreshButton 
  text="Оновити" // За замовчуванням
  loadingText="Оновлення..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  size="small" | "medium" | "large"
/>
```

### ConfirmButton
```tsx
<ConfirmButton 
  text="Підтвердити" // За замовчуванням
  loadingText="Підтвердження..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  fullWidth={boolean}
/>
```

### CancelButton
```tsx
<CancelButton 
  text="Скасувати" // За замовчуванням
  loadingText="Скасування..." // За замовчуванням
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  fullWidth={boolean}
/>
```

## 🎨 Кастомні кнопки

### CustomButton
```tsx
<CustomButton
  type="primary" | "secondary" | "success" | "warning" | "error" | "login" | "logout" | ...
  text="Текст кнопки"
  loadingText="Завантаження..." // Опціонально
  loading={boolean}
  onClick={() => void}
  disabled={boolean}
  // Всі інші пропси Material-UI Button
  variant="contained" | "outlined" | "text"
  color="primary" | "secondary" | "success" | "warning" | "error" | "info"
  size="small" | "medium" | "large"
  fullWidth={boolean}
  sx={{ /* кастомні стилі */ }}
/>
```

## 🔧 Використання через Buttons об'єкт

```tsx
import { Buttons } from '../components/buttons';

// Використання через об'єкт
<Buttons.Login loading={isLoading} onClick={handleLogin} />
<Buttons.Save loading={isSaving} onClick={handleSave} />
<Buttons.Delete size="small" loading={isDeleting} onClick={handleDelete} />
<Buttons.Custom type="primary" text="Кастомна" onClick={handleCustom} />
```

## 🎭 Анімації

Кожна кнопка має вбудовані анімації:

### Hover ефекти
- `translateY(-1px)` - Підйом вгору
- `translateX(4px)` - Переміщення вправо (для logout)
- `scale(1.02)` - Збільшення
- `rotate(180deg)` - Обертання (для refresh)
- `boxShadow` - Тінь

### Анімації появи
- `fade` - Плавна поява
- `slide` - Поява з боку (up, down, left, right)

### Клік анімації
- `scale(0.98)` - Стискання при натисканні

## 🎯 Приклади використання

### Форма входу
```tsx
import { LoginButton } from '../components/buttons';

const LoginForm = () => {
  const [loading, setLoading] = useState(false);
  
  const handleLogin = async () => {
    setLoading(true);
    try {
      await loginUser();
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <form>
      {/* поля форми */}
      <LoginButton 
        loading={loading}
        onClick={handleLogin}
        disabled={loading}
      />
    </form>
  );
};
```

### Меню навігації
```tsx
import { LogoutButton } from '../components/buttons';

const NavigationMenu = () => {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  
  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutUser();
    } finally {
      setIsLoggingOut(false);
    }
  };
  
  return (
    <List>
      {/* інші пункти меню */}
      <ListItem>
        <LogoutButton 
          loading={isLoggingOut}
          onClick={handleLogout}
          variant="menu"
        />
      </ListItem>
    </List>
  );
};
```

### Адмін-панель
```tsx
import { LogoutButton, SaveButton, DeleteButton } from '../components/buttons';

const AdminPanel = () => {
  return (
    <AppBar>
      <Toolbar>
        {/* інший контент */}
        <LogoutButton 
          loading={isLoggingOut}
          onClick={handleLogout}
          variant="header"
        />
      </Toolbar>
    </AppBar>
  );
};
```

## 🔄 Міграція з існуючих кнопок

### Було:
```tsx
<Button
  variant="contained"
  color="primary"
  disabled={loading}
  onClick={handleLogin}
  sx={{
    transition: 'all 0.2s ease-in-out',
    '&:hover': {
      transform: 'translateY(-1px)',
      boxShadow: 3,
    },
  }}
>
  {loading ? (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <CircularProgress size={20} color="inherit" />
      Вхід...
    </Box>
  ) : (
    'Увійти'
  )}
</Button>
```

### Стало:
```tsx
<LoginButton 
  loading={loading}
  onClick={handleLogin}
/>
```

## 🎨 Кастомізація

### Додавання нового типу кнопки
```tsx
// В ButtonSystem.tsx
export const BUTTON_CONFIGS: Record<ButtonType, Omit<ButtonConfig, 'text' | 'loadingText'>> = {
  // ... існуючі конфігурації
  
  myCustomType: {
    type: 'myCustomType',
    icon: <MyCustomIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'contained',
    color: 'primary',
    animation: {
      hover: {
        transform: 'scale(1.05)',
        boxShadow: 2,
      },
    },
  },
};
```

### Створення кастомного компонента
```tsx
export const MyCustomButton: React.FC<{
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}> = ({ loading = false, onClick, disabled = false }) => {
  const { Button } = useButton('myCustomType', {
    text: 'Моя кнопка',
    loadingText: 'Завантаження...',
    loading,
    disabled,
  });
  
  return <Button onClick={onClick} />;
};
```

## 📝 Примітки

- Всі кнопки автоматично блокуються під час завантаження
- Анімації оптимізовані для продуктивності
- Підтримка всіх пропсів Material-UI Button
- TypeScript підтримка з повною типізацією
- Консистентний дизайн по всьому проекту
- Легка кастомізація та розширення
