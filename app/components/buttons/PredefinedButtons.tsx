'use client';

import React, { useMemo } from 'react';
import { AnimatedButton, useButton, ButtonType } from './ButtonSystem';

// Готові кнопки для різних сценаріїв
export const LoginButton: React.FC<{
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}> = React.memo(({ loading = false, onClick, disabled = false }) => {
  const { Button } = useButton('login', {
    text: 'Увійти',
    loadingText: 'Вхід...',
    loading,
    disabled,
  });
  
  return <Button onClick={onClick} buttonType="submit" />;
}, (prevProps, nextProps) => {
  // Перерендеруємо тільки якщо змінилися loading або disabled
  return prevProps.loading === nextProps.loading && 
         prevProps.disabled === nextProps.disabled &&
         prevProps.onClick === nextProps.onClick;
});

export const LogoutButton: React.FC<{
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'menu' | 'header';
}> = ({ loading = false, onClick, disabled = false, variant = 'menu' }) => {
  const { Button } = useButton('logout', {
    text: 'Вихід',
    loadingText: 'Вихід...',
    loading,
    disabled,
    sx: variant === 'header' ? {
      color: 'inherit',
      '&:hover': {
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
      },
    } : {},
  });
  
  return <Button onClick={onClick} />;
};

export const SubmitButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  fullWidth?: boolean;
}> = ({ 
  text = 'Відправити', 
  loadingText = 'Відправка...', 
  loading = false, 
  onClick, 
  disabled = false,
  fullWidth = false 
}) => {
  const { Button } = useButton('submit', {
    text,
    loadingText,
    loading,
    disabled,
    fullWidth,
  });
  
  return <Button onClick={onClick} />;
};

export const SaveButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}> = ({ 
  text = 'Зберегти', 
  loadingText = 'Збереження...', 
  loading = false, 
  onClick, 
  disabled = false 
}) => {
  const { Button } = useButton('save', {
    text,
    loadingText,
    loading,
    disabled,
  });
  
  return <Button onClick={onClick} />;
};

export const AddButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  size?: 'small' | 'medium' | 'large';
}> = ({ 
  text = 'Додати', 
  loadingText = 'Додавання...', 
  loading = false, 
  onClick, 
  disabled = false,
  size = 'medium'
}) => {
  const { Button } = useButton('add', {
    text,
    loadingText,
    loading,
    disabled,
    size,
  });
  
  return <Button onClick={onClick} />;
};

export const EditButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  size?: 'small' | 'medium' | 'large';
}> = ({ 
  text = 'Редагувати', 
  loadingText = 'Завантаження...', 
  loading = false, 
  onClick, 
  disabled = false,
  size = 'small'
}) => {
  const { Button } = useButton('edit', {
    text,
    loadingText,
    loading,
    disabled,
    size,
  });
  
  return <Button onClick={onClick} />;
};

export const DeleteButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  size?: 'small' | 'medium' | 'large';
}> = ({ 
  text = 'Видалити', 
  loadingText = 'Видалення...', 
  loading = false, 
  onClick, 
  disabled = false,
  size = 'small'
}) => {
  const { Button } = useButton('delete', {
    text,
    loadingText,
    loading,
    disabled,
    size,
  });
  
  return <Button onClick={onClick} />;
};

export const DownloadButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'contained' | 'outlined' | 'text';
}> = ({ 
  text = 'Завантажити', 
  loadingText = 'Завантаження...', 
  loading = false, 
  onClick, 
  disabled = false,
  variant = 'outlined'
}) => {
  const { Button } = useButton('download', {
    text,
    loadingText,
    loading,
    disabled,
    variant,
  });
  
  return <Button onClick={onClick} />;
};

export const UploadButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  fullWidth?: boolean;
}> = ({ 
  text = 'Завантажити файл', 
  loadingText = 'Завантаження...', 
  loading = false, 
  onClick, 
  disabled = false,
  fullWidth = false
}) => {
  const { Button } = useButton('upload', {
    text,
    loadingText,
    loading,
    disabled,
    fullWidth,
  });
  
  return <Button onClick={onClick} />;
};

export const SearchButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  size?: 'small' | 'medium' | 'large';
}> = ({ 
  text = 'Пошук', 
  loadingText = 'Пошук...', 
  loading = false, 
  onClick, 
  disabled = false,
  size = 'medium'
}) => {
  const { Button } = useButton('search', {
    text,
    loadingText,
    loading,
    disabled,
    size,
  });
  
  return <Button onClick={onClick} />;
};

export const RefreshButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  size?: 'small' | 'medium' | 'large';
}> = ({ 
  text = 'Оновити', 
  loadingText = 'Оновлення...', 
  loading = false, 
  onClick, 
  disabled = false,
  size = 'small'
}) => {
  const { Button } = useButton('refresh', {
    text,
    loadingText,
    loading,
    disabled,
    size,
  });
  
  return <Button onClick={onClick} />;
};

export const ConfirmButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  fullWidth?: boolean;
}> = ({ 
  text = 'Підтвердити', 
  loadingText = 'Підтвердження...', 
  loading = false, 
  onClick, 
  disabled = false,
  fullWidth = false
}) => {
  const { Button } = useButton('confirm', {
    text,
    loadingText,
    loading,
    disabled,
    fullWidth,
  });
  
  return <Button onClick={onClick} />;
};

export const CancelButton: React.FC<{
  text?: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  fullWidth?: boolean;
}> = ({ 
  text = 'Скасувати', 
  loadingText = 'Скасування...', 
  loading = false, 
  onClick, 
  disabled = false,
  fullWidth = false
}) => {
  const { Button } = useButton('cancel', {
    text,
    loadingText,
    loading,
    disabled,
    fullWidth,
  });
  
  return <Button onClick={onClick} />;
};

// Універсальна кнопка для створення кастомних кнопок
export const CustomButton: React.FC<{
  type: ButtonType;
  text: string;
  loadingText?: string;
  loading?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  [key: string]: any;
}> = ({ type, text, loadingText, loading = false, onClick, disabled = false, ...props }) => {
  const { Button } = useButton(type, {
    text,
    loadingText,
    loading,
    disabled,
    ...props,
  });
  
  return <Button onClick={onClick} />;
};

// Експорт всіх кнопок для зручності
export const Buttons = {
  Login: LoginButton,
  Logout: LogoutButton,
  Submit: SubmitButton,
  Save: SaveButton,
  Add: AddButton,
  Edit: EditButton,
  Delete: DeleteButton,
  Download: DownloadButton,
  Upload: UploadButton,
  Search: SearchButton,
  Refresh: RefreshButton,
  Confirm: ConfirmButton,
  Cancel: CancelButton,
  Custom: CustomButton,
};
