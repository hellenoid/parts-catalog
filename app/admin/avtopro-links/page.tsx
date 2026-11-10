'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, CircularProgress, Container, Typography } from '@mui/material';
import AvtoproLinksManager from '../../components/AvtoproLinksManager';

interface UserPermissions {
  tools?: boolean;
}

interface VerifyResponse {
  user?: {
    permissions?: UserPermissions;
  };
}

const AvtoproLinksPage = () => {
  const router = useRouter();
  const [userPermissions, setUserPermissions] = useState<UserPermissions | null>(null);
  const [permissionsLoading, setPermissionsLoading] = useState(true);

  useEffect(() => {
    document.title = 'Посилання на avtopro.ua - Каталог AT';
  }, []);

  useEffect(() => {
    const redirectToLogin = () => {
      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      router.push(`/login?returnUrl=${returnUrl}`);
    };

    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include'
        });

        if (!response.ok) {
          redirectToLogin();
          return;
        }

        const data = (await response.json()) as VerifyResponse;
        setUserPermissions(data.user?.permissions ?? null);
      } catch (error) {
        redirectToLogin();
      } finally {
        setPermissionsLoading(false);
      }
    };

    fetchUserPermissions();
  }, [router]);

  if (permissionsLoading) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 8, textAlign: 'center' }}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (!userPermissions?.tools) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 8, textAlign: 'center' }}>
          <Typography variant="h6" color="error">
            У вас немає дозволу на доступ до цього розділу
          </Typography>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <AvtoproLinksManager />
    </Container>
  );
};

export default AvtoproLinksPage;
