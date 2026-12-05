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
  Alert,
  IconButton,
  CircularProgress
} from '@mui/material';
import {
  Cancel as CancelIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Inventory as InventoryIcon,
  Restore as RestoreIcon
} from '@mui/icons-material';
import { useAuth } from '../../hooks/useAuth';
import { Incoming } from '../../types';
import ConfirmDialog from '../../components/ConfirmDialog';
import AlertDialog from '../../components/AlertDialog';

export default function CancelledPage() {
  useEffect(() => {
    document.title = 'Скасовані надходження - Каталог AT';
  }, []);

  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [cancelled, setCancelled] = useState<Incoming[]>([]);
  const [loading, setLoading] = useState(true);

  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'warning' as 'warning' | 'info' | 'error',
    loading: false
  });

  const [alertDialog, setAlertDialog] = useState({
    open: false,
    title: '',
    message: '',
    type: 'info' as 'info' | 'warning' | 'error' | 'success'
  });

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
    const loadCancelled = async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/incoming?status=cancelled', {
          method: 'GET',
          credentials: 'include',
        });

        if (response.ok) {
          const data = await response.json();
          setCancelled(data.data || []);
        }
      } catch (error) {
      } finally {
        setLoading(false);
      }
    };

    if (userPermissions?.incoming) {
      loadCancelled();
    }
  }, [userPermissions]);

  const updateStatus = async (incoming: Incoming, status: 'draft' | 'cancelled') => {
    try {
      const response = await fetch(`/api/incoming/${incoming.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });

      if (response.ok) {
        if (status === 'draft') {
          setCancelled(prev => prev.filter(item => item.id !== incoming.id));
          router.push('/incoming/drafts');
        }
      } else {
        const errorData = await response.json();
        setAlertDialog({
          open: true,
          title: 'Помилка',
          message: 'Помилка оновлення надходження: ' + errorData.error,
          type: 'error'
        });
      }
    } catch (error) {
      setAlertDialog({
        open: true,
        title: 'Помилка',
        message: 'Помилка оновлення надходження',
        type: 'error'
      });
    }
  };

  const handleRestore = (incoming: Incoming) => {
    updateStatus(incoming, 'draft');
  };

  const handleDelete = (incomingId: string) => {
    setConfirmDialog({
      open: true,
      title: 'Підтвердження видалення',
      message: 'Ви впевнені, що хочете видалити це надходження?',
      type: 'warning',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, loading: true }));
        await performDelete(incomingId);
      }
    });
  };

  const performDelete = async (incomingId: string) => {
    try {
      const response = await fetch(`/api/incoming/${incomingId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (response.ok) {
        setCancelled(prev => prev.filter(item => item.id !== incomingId));
      } else {
        const errorData = await response.json();
        setAlertDialog({
          open: true,
          title: 'Помилка',
          message: 'Помилка видалення надходження: ' + errorData.error,
          type: 'error'
        });
      }
    } catch (error) {
      setAlertDialog({
        open: true,
        title: 'Помилка',
        message: 'Помилка видалення надходження',
        type: 'error'
      });
    } finally {
      setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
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
          Скасовані надходження
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Скасовані надходження можна відновити в чернетки або видалити
        </Typography>
      </Box>

      {cancelled.length === 0 ? (
        <Card>
          <CardContent sx={{ textAlign: 'center', py: 6 }}>
            <CancelIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" gutterBottom>
              Немає скасованих надходжень
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Скасовані надходження з'являться тут
            </Typography>
            <Button
              variant="contained"
              startIcon={<InventoryIcon />}
              onClick={() => router.push('/incoming/drafts')}
            >
              Перейти до чорновиків
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={3}>
          {cancelled.map((incoming) => (
            <Grid item xs={12} md={6} lg={4} key={incoming.id}>
              <Card sx={{ position: 'relative' }}>
                <CardContent sx={{ pb: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                    <Typography variant="h6" component="h2" sx={{ pr: 1 }}>
                      {incoming.name}
                    </Typography>
                    <Chip
                      label={`№${incoming.number}`}
                      size="small"
                      color="error"
                      variant="outlined"
                      sx={{
                        position: 'absolute',
                        top: 16,
                        right: 16,
                        zIndex: 1
                      }}
                    />
                  </Box>

                  {incoming.comment && (
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      {incoming.comment}
                    </Typography>
                  )}

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                    <Typography variant="caption" color="text.secondary">
                      Запчастин: {incoming.parts.length}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(incoming.updatedAt).toLocaleDateString('uk-UA')}
                    </Typography>
                  </Box>

                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <Button
                      size="small"
                      variant="contained"
                      color="warning"
                      startIcon={<RestoreIcon />}
                      onClick={() => handleRestore(incoming)}
                      sx={{ flex: 1 }}
                    >
                      Відновити
                    </Button>
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => handleDelete(incoming.id)}
                      sx={{
                        '&:hover': {
                          backgroundColor: 'error.light',
                          color: 'white'
                        }
                      }}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog(prev => ({ ...prev, open: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        type={confirmDialog.type}
        loading={confirmDialog.loading}
      />

      <AlertDialog
        open={alertDialog.open}
        onClose={() => setAlertDialog(prev => ({ ...prev, open: false }))}
        title={alertDialog.title}
        message={alertDialog.message}
        type={alertDialog.type}
      />
    </Container>
  );
}
