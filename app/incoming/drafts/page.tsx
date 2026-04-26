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
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Fab,
  CircularProgress
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Visibility as VisibilityIcon,
  Inventory as InventoryIcon
} from '@mui/icons-material';
import { useAuth } from '../../hooks/useAuth';
import { Incoming } from '../../types';
import CreateIncomingDialog from '../../components/CreateIncomingDialog';
import ConfirmDialog from '../../components/ConfirmDialog';
import AlertDialog from '../../components/AlertDialog';

export default function DraftsPage() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Чернетики надходжень - Каталог AT';
  }, []);
  
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [drafts, setDrafts] = useState<Incoming[]>([]);
  const [loading, setLoading] = useState(true);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  
  // Стани для діалогів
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
          
          // Перевіряємо права доступу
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

  // Завантаження чорновиків
  useEffect(() => {
    const loadDrafts = async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/incoming?status=draft', {
          method: 'GET',
          credentials: 'include',
        });
        
        if (response.ok) {
          const data = await response.json();
          setDrafts(data.data || []);
        } else {
        }
      } catch (error) {
      } finally {
        setLoading(false);
      }
    };

    if (userPermissions?.incoming) {
      loadDrafts();
    }
  }, [userPermissions]);

  const handleCreateIncoming = async (incomingData: { name: string; comment?: string }) => {
    try {
      const response = await fetch('/api/incoming', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(incomingData),
      });
      
      if (response.ok) {
        const data = await response.json();
        setDrafts([...drafts, data.data]);
        setCreateDialogOpen(false);
        // Перенаправляємо на сторінку редагування нового надходження
        router.push(`/incoming/drafts/${data.data.id}`);
      } else {
        const errorData = await response.json();
        setAlertDialog({
          open: true,
          title: 'Помилка',
          message: 'Помилка створення надходження: ' + errorData.error,
          type: 'error'
        });
      }
    } catch (error) {
      setAlertDialog({
        open: true,
        title: 'Помилка',
        message: 'Помилка створення надходження',
        type: 'error'
      });
    }
  };

  const handleEditIncoming = (incoming: Incoming) => {
    // Переходимо до сторінки редагування надходження
    router.push(`/incoming/drafts/${incoming.id}`);
  };

  const handleDeleteIncoming = async (incomingId: string) => {
    setConfirmDialog({
      open: true,
      title: 'Підтвердження видалення',
      message: 'Ви впевнені, що хочете видалити це надходження?',
      type: 'warning',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, loading: true }));
        await performDeleteIncoming(incomingId);
      }
    });
  };

  const performDeleteIncoming = async (incomingId: string) => {

    try {
      const response = await fetch(`/api/incoming/${incomingId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      
      if (response.ok) {
        setDrafts(drafts.filter(draft => draft.id !== incomingId));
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
          Чорновики надходжень
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Робочі надходження, які можна редагувати та доповнювати
        </Typography>
      </Box>

      {drafts.length === 0 ? (
        <Card>
          <CardContent sx={{ textAlign: 'center', py: 6 }}>
            <InventoryIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" gutterBottom>
              Немає чорновиків
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Створіть перше надходження, щоб почати роботу
            </Typography>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setCreateDialogOpen(true)}
            >
              Створити надходження
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <Grid container spacing={3}>
            {drafts.map((draft) => (
              <Grid item xs={12} md={6} lg={4} key={draft.id}>
                <Card sx={{ position: 'relative' }}>
                  <CardContent sx={{ pb: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                      <Typography variant="h6" component="h2" sx={{ pr: 1 }}>
                        {draft.name}
                      </Typography>
                      <Chip 
                        label={`№${draft.number}`} 
                        size="small" 
                        color="warning" 
                        variant="outlined"
                        sx={{ 
                          position: 'absolute',
                          top: 16,
                          right: 16,
                          zIndex: 1
                        }}
                      />
                    </Box>
                    
                    {draft.comment && (
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        {draft.comment}
                      </Typography>
                    )}
                    
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        Запчастин: {draft.parts.length}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(draft.createdAt).toLocaleDateString('uk-UA')}
                      </Typography>
                    </Box>
                    
                    <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<EditIcon />}
                        onClick={() => handleEditIncoming(draft)}
                        sx={{ flex: 1 }}
                      >
                        Редагувати
                      </Button>
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleDeleteIncoming(draft.id)}
                        sx={{ 
                          ml: 1,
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
        </>
      )}

      {/* Кнопка створення (FAB) */}
      <Fab
        color="primary"
        aria-label="add"
        sx={{
          position: 'fixed',
          bottom: 16,
          right: 16,
        }}
        onClick={() => setCreateDialogOpen(true)}
      >
        <AddIcon />
      </Fab>

      {/* Діалог створення надходження */}
      <CreateIncomingDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        onCreate={handleCreateIncoming}
        existingNames={drafts.map(draft => draft.name)}
      />

      {/* Діалог підтвердження */}
      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog(prev => ({ ...prev, open: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        type={confirmDialog.type}
        loading={confirmDialog.loading}
      />

      {/* Діалог повідомлень */}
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
