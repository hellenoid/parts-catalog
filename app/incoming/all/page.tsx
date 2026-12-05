'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  Grid,
  Button,
  Chip,
  CircularProgress,
  ToggleButton,
  ToggleButtonGroup
} from '@mui/material';
import {
  Inventory as InventoryIcon,
  Edit as EditIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon
} from '@mui/icons-material';
import { useAuth } from '../../hooks/useAuth';
import { Incoming } from '../../types';

const STATUS_LABELS: Record<Incoming['status'], string> = {
  draft: 'Чернетка',
  completed: 'Виконано',
  cancelled: 'Скасовано'
};

const STATUS_COLORS: Record<Incoming['status'], 'warning' | 'success' | 'error'> = {
  draft: 'warning',
  completed: 'success',
  cancelled: 'error'
};

export default function AllIncomingPage() {
  useEffect(() => {
    document.title = 'Всі надходження - Каталог AT';
  }, []);

  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [incomings, setIncomings] = useState<Incoming[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | Incoming['status']>('all');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      router.push(`/login?returnUrl=${returnUrl}`);
      return;
    }

    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
        });

        if (response.ok) {
          const data = await response.json();
          setUserPermissions(data.user.permissions);

          if (!data.user.permissions?.incoming) {
            router.push('/catalog');
            return;
          }
        }
      } catch (error) {
      }
    };

    if (isAuthenticated) {
      fetchUserPermissions();
    }
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    const loadIncomings = async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/incoming', {
          method: 'GET',
          credentials: 'include',
        });

        if (response.ok) {
          const data = await response.json();
          setIncomings(data.data || []);
        }
      } catch (error) {
      } finally {
        setLoading(false);
      }
    };

    if (userPermissions?.incoming) {
      loadIncomings();
    }
  }, [userPermissions]);

  const filtered = statusFilter === 'all'
    ? incomings
    : incomings.filter(item => item.status === statusFilter);

  const handleOpen = (incoming: Incoming) => {
    if (incoming.status === 'completed') {
      router.push(`/incoming/completed/${incoming.id}`);
    } else {
      router.push(`/incoming/drafts/${incoming.id}`);
    }
  };

  if (isLoading || loading) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2, py: 4 }}>
          <CircularProgress size={24} />
          <Typography>Завантаження...</Typography>
        </Box>
      </Container>
    );
  }

  if (!isAuthenticated || !userPermissions?.incoming) {
    return null;
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" component="h1" gutterBottom>
          Всі надходження
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Повний список надходжень у всіх статусах
        </Typography>
      </Box>

      <ToggleButtonGroup
        value={statusFilter}
        exclusive
        onChange={(_, value) => value && setStatusFilter(value)}
        size="small"
        sx={{ mb: 3 }}
      >
        <ToggleButton value="all">Всі ({incomings.length})</ToggleButton>
        <ToggleButton value="draft">Чернетки</ToggleButton>
        <ToggleButton value="completed">Виконані</ToggleButton>
        <ToggleButton value="cancelled">Скасовані</ToggleButton>
      </ToggleButtonGroup>

      {filtered.length === 0 ? (
        <Card>
          <CardContent sx={{ textAlign: 'center', py: 6 }}>
            <InventoryIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" gutterBottom>
              Немає надходжень
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Створіть перше надходження, щоб почати роботу
            </Typography>
            <Button
              variant="contained"
              startIcon={<EditIcon />}
              onClick={() => router.push('/incoming/drafts')}
            >
              Перейти до чорновиків
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={3}>
          {filtered.map((incoming) => (
            <Grid item xs={12} md={6} lg={4} key={incoming.id}>
              <Card sx={{ position: 'relative', cursor: 'pointer' }} onClick={() => handleOpen(incoming)}>
                <CardContent sx={{ pb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                    <Typography variant="h6" component="h2" sx={{ pr: 1 }}>
                      {incoming.name}
                    </Typography>
                    <Chip
                      label={`№${incoming.number}`}
                      size="small"
                      color={STATUS_COLORS[incoming.status]}
                      variant="outlined"
                      sx={{
                        position: 'absolute',
                        top: 16,
                        right: 16,
                        zIndex: 1
                      }}
                    />
                  </Box>

                  <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                    <Chip
                      label={STATUS_LABELS[incoming.status]}
                      size="small"
                      color={STATUS_COLORS[incoming.status]}
                      variant="filled"
                    />
                  </Box>

                  {incoming.comment && (
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      {incoming.comment}
                    </Typography>
                  )}

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      Запчастин: {incoming.parts.length}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(incoming.updatedAt).toLocaleDateString('uk-UA')}
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
    </Container>
  );
}
