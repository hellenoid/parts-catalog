'use client';

import React, { useState } from 'react';
import {
  Menu,
  MenuItem,
  Divider,
  CircularProgress,
  Box,
  IconButton,
  Tooltip,
  SxProps,
  Theme
} from '@mui/material';
import {
  MoreVert as MoreVertIcon,
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  ContentCopy as CopyIcon,
  Delete as DeleteIcon
} from '@mui/icons-material';

// Типи для дій меню
export interface MenuAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  color?: 'primary' | 'secondary' | 'error' | 'warning' | 'info' | 'success';
  divider?: boolean; // Додати роздільник перед цим елементом
  danger?: boolean; // Для небезпечних дій (видалення)
}

export interface ContextMenuProps {
  // Основні props
  actions: MenuAction[];
  
  // Візуальні налаштування
  buttonSize?: 'small' | 'medium' | 'large';
  buttonColor?: 'inherit' | 'primary' | 'secondary' | 'default';
  tooltip?: string;
  
  // Стилі
  buttonSx?: SxProps<Theme>;
  menuSx?: SxProps<Theme>;
  
  // Стани завантаження
  loading?: boolean;
  disabled?: boolean;
  
  // Іконка кнопки (можна замінити на іншу)
  buttonIcon?: React.ReactNode;
  
  // ID для унікальності (якщо кілька меню на сторінці)
  menuId?: string;
}

const ContextMenu: React.FC<ContextMenuProps> = ({
  actions,
  buttonSize = 'small',
  buttonColor = 'inherit',
  tooltip = 'Дії',
  buttonSx = {},
  menuSx = {},
  loading = false,
  disabled = false,
  buttonIcon = <MoreVertIcon />,
  menuId = 'context-menu'
}) => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleActionClick = (action: MenuAction) => {
    if (!action.disabled && !action.loading) {
      action.onClick();
      // Закриваємо меню після виконання дії
      handleClose();
    }
  };

  // Функція для отримання кольору іконки
  const getIconColor = (action: MenuAction) => {
    if (action.loading) return 'inherit';
    if (action.danger) return 'error.main';
    if (action.color) return `${action.color}.main`;
    return 'text.primary';
  };

  return (
    <>
      <Tooltip title={tooltip}>
        <IconButton
          size={buttonSize}
          color={buttonColor}
          onClick={handleClick}
          disabled={disabled || loading}
          sx={buttonSx}
          aria-controls={open ? menuId : undefined}
          aria-haspopup="true"
          aria-expanded={open ? 'true' : undefined}
        >
          {loading ? (
            <CircularProgress size={16} />
          ) : (
            buttonIcon
          )}
        </IconButton>
      </Tooltip>

      <Menu
        id={menuId}
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        onClick={(e) => e.stopPropagation()}
        PaperProps={{
          sx: {
            minWidth: 180,
            maxWidth: 280,
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            ...menuSx
          }
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right'
        }}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right'
        }}
      >
        {actions.map((action, index) => {
          // Додаємо роздільник перед елементом, якщо потрібно
          if (action.divider && index > 0) {
            return (
              <Box key={`divider-${action.id}`}>
                <Divider sx={{ my: 0.5 }} />
                <MenuItem
                  onClick={() => handleActionClick(action)}
                  disabled={action.disabled || action.loading}
                  sx={{
                    opacity: action.loading ? 0.7 : 1,
                    '&.Mui-disabled': {
                      opacity: 0.5
                    },
                    color: action.danger ? 'error.main' : 'inherit'
                  }}
                >
                  {action.loading ? (
                    <CircularProgress size={16} sx={{ mr: 1 }} />
                  ) : (
                    action.icon && (
                      <Box sx={{ mr: 1, color: getIconColor(action) }}>
                        {action.icon}
                      </Box>
                    )
                  )}
                  {action.label}
                </MenuItem>
              </Box>
            );
          }

          return (
            <MenuItem
              key={action.id}
              onClick={() => handleActionClick(action)}
              disabled={action.disabled || action.loading}
              sx={{
                opacity: action.loading ? 0.7 : 1,
                '&.Mui-disabled': {
                  opacity: 0.5
                },
                color: action.danger ? 'error.main' : 'inherit'
              }}
            >
              {action.loading ? (
                <CircularProgress size={16} sx={{ mr: 1 }} />
              ) : (
                action.icon && (
                  <Box sx={{ mr: 1, color: getIconColor(action) }}>
                    {action.icon}
                  </Box>
                )
              )}
              {action.label}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
};

export default ContextMenu;
