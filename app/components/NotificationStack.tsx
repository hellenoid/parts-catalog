'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Box, Alert, Slide, LinearProgress } from '@mui/material';

export interface NotificationItem {
  id: string;
  message: string;
  severity: 'success' | 'error' | 'info' | 'warning';
  duration?: number;
}

interface NotificationStackProps {
  notifications: NotificationItem[];
  onRemove: (id: string) => void;
}

const NotificationStack: React.FC<NotificationStackProps> = ({ notifications, onRemove }) => {
  return (
    <Box
      sx={{
        position: 'fixed',
        top: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        maxWidth: '600px',
        width: 'calc(100% - 32px)',
        pointerEvents: 'none',
        '@media (max-width: 767px)': {
          left: 16,
          right: 16,
          transform: 'none',
          width: 'calc(100vw - 32px)' // На мобільних займає всю ширину мінус відступи
        }
      }}
    >
      {notifications.map((notification, index) => (
        <NotificationItem
          key={notification.id}
          notification={notification}
          index={index}
          onRemove={onRemove}
        />
      ))}
    </Box>
  );
};

interface NotificationItemProps {
  notification: NotificationItem;
  index: number;
  onRemove: (id: string) => void;
}

const NotificationItem: React.FC<NotificationItemProps> = ({ notification, index, onRemove }) => {
  const [progress, setProgress] = useState(100);
  const [isVisible, setIsVisible] = useState(true);
  
  // Динамічна тривалість на основі довжини повідомлення
  const calculateDuration = (message: string, customDuration?: number): number => {
    // Якщо передано customDuration, використовуємо його
    if (customDuration !== undefined) {
      return customDuration;
    }
    
    // Базовий час + 60 мс на кожен символ для пропорційності
    const baseTime = 1500;
    const charTime = 60;
    const minDuration = 2000;
    const maxDuration = 10000;
    
    const calculatedDuration = baseTime + (message.length * charTime);
    return Math.min(Math.max(calculatedDuration, minDuration), maxDuration);
  };
  
  const duration = calculateDuration(notification.message, notification.duration);

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress(prev => {
        const newProgress = prev - (100 / (duration / 100));
        if (newProgress <= 0) {
          setIsVisible(false);
          setTimeout(() => onRemove(notification.id), 300); // Затримка для анімації зникнення
          return 0;
        }
        return newProgress;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [duration, notification.id, onRemove]);

  const handleClose = () => {
    setIsVisible(false);
    setTimeout(() => onRemove(notification.id), 300);
  };

  return (
    <Slide
      direction="down"
      in={isVisible}
      timeout={300}
      style={{
        transform: `translateY(${index * 8}px)`,
        marginBottom: 8,
        pointerEvents: 'auto'
      }}
    >
      <Box sx={{ position: 'relative', overflow: 'hidden', borderRadius: 2 }}>
        <Alert
          severity={notification.severity}
          onClose={handleClose}
          sx={{
            width: '100%',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            borderRadius: 0,
            '& .MuiAlert-message': {
              width: '100%',
              wordWrap: 'break-word',
              overflowWrap: 'break-word',
              hyphens: 'auto', // Додаю автоматичні переноси
              lineHeight: 1.4,
              fontSize: '0.875rem'
            },
            '& .MuiAlert-action': {
              flexShrink: 0,
              marginLeft: 1
            },
            '& .MuiAlert-icon': {
              flexShrink: 0
            }
          }}
        >
          {notification.message}
        </Alert>
        <LinearProgress
          variant="determinate"
          value={progress}
          sx={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: 3,
            backgroundColor: 'transparent',
            '& .MuiLinearProgress-bar': {
              backgroundColor: notification.severity === 'error' ? '#f44336' :
                              notification.severity === 'warning' ? '#ff9800' :
                              notification.severity === 'success' ? '#4caf50' : '#2196f3'
            }
          }}
        />
      </Box>
    </Slide>
  );
};

export default NotificationStack;
