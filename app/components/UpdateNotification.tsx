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
    
    const handleSWUpdate = (event: Event) => {
      const registration = (event as CustomEvent).detail;
      if (registration && registration.waiting) {
        setUpdateAvailable(true);
      }
    };

    window.addEventListener('swUpdated', handleSWUpdate);

    return () => {
      window.removeEventListener('swUpdated', handleSWUpdate);
    };
  }, [mounted]);

  const handleReload = () => {
    // The new service worker is waiting, so we need to reload the page
    // to let it take control.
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
