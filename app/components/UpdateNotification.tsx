'use client';

import React, { useState, useEffect } from 'react';
import { Box, Button, Snackbar, Alert } from '@mui/material';

const UpdateNotification = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const handleSWUpdate = (event: Event) => {
      console.log('Service Worker updated.');
      const registration = (event as CustomEvent).detail;
      if (registration && registration.waiting) {
        setUpdateAvailable(true);
      }
    };

    window.addEventListener('swUpdated', handleSWUpdate);

    return () => {
      window.removeEventListener('swUpdated', handleSWUpdate);
    };
  }, []);

  const handleReload = () => {
    // The new service worker is waiting, so we need to reload the page
    // to let it take control.
    window.location.reload();
  };

  return (
    <Snackbar
      open={updateAvailable}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      sx={{
        // Adding a margin to avoid overlapping with other elements
        // if you have a bottom navigation bar.
        bottom: { xs: 90, sm: 24 },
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