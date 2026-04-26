'use client';

import React from 'react';
import {
  Button,
  CircularProgress,
  Box,
  Fade,
  Slide,
} from '@mui/material';
import {
  Login as LoginIcon,
  Logout as LogoutIcon,
  Save as SaveIcon,
  Send as SendIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Download as DownloadIcon,
  Upload as UploadIcon,
  Search as SearchIcon,
  Refresh as RefreshIcon,
  Check as CheckIcon,
  Close as CloseIcon,
} from '@mui/icons-material';

// Типи кнопок
export type ButtonType = 
  | 'login'
  | 'logout' 
  | 'submit'
  | 'save'
  | 'add'
  | 'edit'
  | 'delete'
  | 'download'
  | 'upload'
  | 'search'
  | 'refresh'
  | 'confirm'
  | 'cancel'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'error';

// Розміри кнопок
export type ButtonSize = 'small' | 'medium' | 'large';

// Варіанти кнопок Material-UI
export type ButtonVariant = 'contained' | 'outlined' | 'text';

// Конфігурація кнопок
export interface ButtonConfig {
  type: ButtonType;
  icon?: React.ReactNode;
  loadingIcon?: React.ReactNode;
  text: string;
  loadingText?: string;
  variant?: ButtonVariant;
  color?: 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info';
  size?: ButtonSize;
  fullWidth?: boolean;
  disabled?: boolean;
  loading?: boolean;
  animation?: {
    hover?: {
      transform?: string;
      boxShadow?: number;
      backgroundColor?: string;
    };
    click?: {
      transform?: string;
      duration?: string;
    };
    entrance?: {
      type: 'fade' | 'slide';
      direction?: 'up' | 'down' | 'left' | 'right';
      timeout?: number;
    };
  };
  sx?: any;
}

// Стандартні конфігурації кнопок
export const BUTTON_CONFIGS: Record<ButtonType, Omit<ButtonConfig, 'text' | 'loadingText'>> = {
  login: {
    type: 'login',
    icon: <LoginIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'contained',
    color: 'primary',
    size: 'large',
    fullWidth: true,
    animation: {
      hover: {
        transform: 'translateY(-1px)',
        boxShadow: 3,
      },
      entrance: {
        type: 'fade',
        timeout: 1400,
      },
    },
    sx: {
      minHeight: 48,
      fontWeight: 600,
      fontSize: 16,
    },
  },
  logout: {
    type: 'logout',
    icon: <LogoutIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'text',
    color: 'error',
    animation: {
      hover: {
        transform: 'translateX(4px)',
        backgroundColor: 'error.light',
      },
    },
  },
  submit: {
    type: 'submit',
    icon: <SendIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'contained',
    color: 'primary',
    animation: {
      hover: {
        transform: 'translateY(-1px)',
        boxShadow: 2,
      },
    },
  },
  save: {
    type: 'save',
    icon: <SaveIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'contained',
    color: 'success',
    animation: {
      hover: {
        transform: 'scale(1.02)',
        boxShadow: 2,
      },
    },
  },
  add: {
    type: 'add',
    icon: <AddIcon />,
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
  edit: {
    type: 'edit',
    icon: <EditIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'outlined',
    color: 'primary',
    animation: {
      hover: {
        transform: 'translateY(-1px)',
        boxShadow: 1,
      },
    },
  },
  delete: {
    type: 'delete',
    icon: <DeleteIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'outlined',
    color: 'error',
    animation: {
      hover: {
        transform: 'scale(0.98)',
        backgroundColor: 'error.light',
      },
    },
  },
  download: {
    type: 'download',
    icon: <DownloadIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'outlined',
    color: 'primary',
    animation: {
      hover: {
        transform: 'translateY(-2px)',
        boxShadow: 2,
      },
    },
  },
  upload: {
    type: 'upload',
    icon: <UploadIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'contained',
    color: 'secondary',
    animation: {
      hover: {
        transform: 'translateY(-2px)',
        boxShadow: 2,
      },
    },
  },
  search: {
    type: 'search',
    icon: <SearchIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'outlined',
    color: 'primary',
    animation: {
      hover: {
        transform: 'scale(1.02)',
        boxShadow: 1,
      },
    },
  },
  refresh: {
    type: 'refresh',
    icon: <RefreshIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'text',
    color: 'primary',
    animation: {
      hover: {
        transform: 'rotate(180deg)',
      },
    },
  },
  confirm: {
    type: 'confirm',
    icon: <CheckIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'contained',
    color: 'success',
    animation: {
      hover: {
        transform: 'scale(1.02)',
        boxShadow: 2,
      },
    },
  },
  cancel: {
    type: 'cancel',
    icon: <CloseIcon />,
    loadingIcon: <CircularProgress size={20} color="inherit" />,
    variant: 'outlined',
    color: 'secondary',
    animation: {
      hover: {
        transform: 'scale(0.98)',
      },
    },
  },
  primary: {
    type: 'primary',
    variant: 'contained',
    color: 'primary',
    animation: {
      hover: {
        transform: 'translateY(-1px)',
        boxShadow: 2,
      },
    },
  },
  secondary: {
    type: 'secondary',
    variant: 'outlined',
    color: 'secondary',
    animation: {
      hover: {
        transform: 'translateY(-1px)',
        boxShadow: 1,
      },
    },
  },
  success: {
    type: 'success',
    variant: 'contained',
    color: 'success',
    animation: {
      hover: {
        transform: 'scale(1.02)',
        boxShadow: 2,
      },
    },
  },
  warning: {
    type: 'warning',
    variant: 'contained',
    color: 'warning',
    animation: {
      hover: {
        transform: 'scale(1.02)',
        boxShadow: 2,
      },
    },
  },
  error: {
    type: 'error',
    variant: 'contained',
    color: 'error',
    animation: {
      hover: {
        transform: 'scale(0.98)',
        boxShadow: 2,
      },
    },
  },
};

// Основний компонент кнопки
export interface AnimatedButtonProps extends Omit<ButtonConfig, 'type' | 'text'> {
  type: ButtonType;
  text?: string;
  onClick?: () => void;
  children?: React.ReactNode;
  className?: string;
  buttonType?: 'button' | 'submit' | 'reset';
}

export const AnimatedButton: React.FC<AnimatedButtonProps> = ({
  type,
  text,
  loadingText,
  onClick,
  children,
  className,
  buttonType,
  ...props
}) => {
  const config = BUTTON_CONFIGS[type];
  const mergedConfig = { ...config, ...props };
  
  const {
    icon,
    loadingIcon,
    variant = 'contained',
    color = 'primary',
    size = 'medium',
    fullWidth = false,
    disabled = false,
    loading = false,
    animation,
    sx = {},
  } = mergedConfig;

  const buttonContent = (
    <Button
      type={buttonType}
      variant={variant}
      color={color}
      size={size}
      fullWidth={fullWidth}
      disabled={disabled || loading}
      onClick={onClick}
      className={className}
      startIcon={
        loading ? loadingIcon : icon
      }
      sx={{
        transition: 'all 0.2s ease-in-out',
        '&:hover': animation?.hover ? {
          transform: animation.hover.transform,
          boxShadow: animation.hover.boxShadow,
          backgroundColor: animation.hover.backgroundColor,
        } : {},
        '&:active': animation?.click ? {
          transform: animation.click.transform,
          transition: `all ${animation.click.duration || '0.1s'} ease-in-out`,
        } : {},
        '&:disabled': {
          transform: 'none',
          opacity: 0.7,
        },
        ...sx,
      }}
    >
      {loading ? (loadingText || `${text}...`) : text}
      {children}
    </Button>
  );

  // Додаємо анімацію появи, якщо вказано
  if (animation?.entrance) {
    const { type: entranceType, direction = 'up', timeout = 600 } = animation.entrance;
    
    if (entranceType === 'fade') {
      return (
        <Fade in={true} timeout={timeout}>
          {buttonContent}
        </Fade>
      );
    }
    
    if (entranceType === 'slide') {
      return (
        <Slide direction={direction} in={true} timeout={timeout}>
          {buttonContent}
        </Slide>
      );
    }
  }

  return buttonContent;
};

// Хук для створення кнопок з унікальними тригерами
export const useButton = (type: ButtonType, customConfig?: Partial<ButtonConfig>) => {
  const config = BUTTON_CONFIGS[type];
  const mergedConfig = { ...config, ...customConfig };
  
  return {
    Button: (props: Omit<AnimatedButtonProps, 'type'>) => (
      <AnimatedButton {...mergedConfig} {...props} />
    ),
    config: mergedConfig,
  };
};

export default AnimatedButton;
