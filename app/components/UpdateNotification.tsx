'use client';

import React, { useState, useEffect } from 'react';
import { Box, Button, Snackbar, Alert } from '@mui/material';

const UpdateNotification = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    // Перевіряємо версію при завантаженні сторінки
    const checkVersion = async () => {
      try {
        const response = await fetch('/build-version.json');
        if (response.ok) {
          const data = await response.json();
          const storedBuildId = localStorage.getItem('app-build-id');

          // Якщо збережений buildId відрізняється від поточного - показуємо повідомлення
          if (storedBuildId && storedBuildId !== data.buildId) {
            console.log('🔄 New version detected:', {
              old: storedBuildId,
              new: data.buildId,
              version: data.version
            });
            setUpdateAvailable(true);
          }

          // Зберігаємо поточний buildId
          localStorage.setItem('app-build-id', data.buildId);
        }
      } catch (error) {
        console.error('Error checking build version:', error);
      }
    };

    checkVersion();
  }, [mounted]);

  const handleReload = () => {
    // Перезавантажуємо сторінку для отримання нової версії
    window.location.reload();
  };

  // Don't render until mounted to prevent hydration mismatch
  if (!mounted) {
    return null;
  }

  return (
    <Snackbar
      open={updateAvailable}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      sx={{
        top: 16,
      }}
    >
      <Alert
        severity="info"
        action={
          <Button color="inherit" size="small" onClick={handleReload}>
            Оновити
          </Button>
        }
      >
        Доступна нова версія. Оновіть сторінку, щоб застосувати зміни.
      </Alert>
    </Snackbar>
  );
};

export default UpdateNotification; 
