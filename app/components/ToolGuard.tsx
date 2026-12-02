'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Container, CircularProgress, Typography } from '@mui/material';
import { hasToolAccess, ToolKey, ToolsPermissions } from '@/app/lib/tools-permissions';

interface VerifyResponse {
  user?: {
    permissions?: ToolsPermissions;
  };
}

interface ToolGuardProps {
  tool: ToolKey;
  children: React.ReactNode;
}

/**
 * Клієнтський захист сторінки інструмента:
 * перевіряє tools + toolsAccess через /api/users/verify.
 */
export default function ToolGuard({ tool, children }: ToolGuardProps) {
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'allowed' | 'denied'>('loading');

  useEffect(() => {
    const redirectToLogin = () => {
      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      router.push(`/login?returnUrl=${returnUrl}`);
    };

    const checkPermission = async () => {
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
        if (hasToolAccess(data.user?.permissions, tool)) {
          setStatus('allowed');
        } else {
          setStatus('denied');
        }
      } catch {
        redirectToLogin();
      }
    };

    checkPermission();
  }, [tool, router]);

  if (status === 'loading') {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 8, textAlign: 'center' }}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (status === 'denied') {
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

  return <>{children}</>;
}
