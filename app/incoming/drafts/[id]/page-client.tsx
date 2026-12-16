'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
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
  CircularProgress,
  Divider,
  Paper,
  TextField
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ArrowBack as ArrowBackIcon,
  CheckCircle as CheckCircleIcon,
  Inventory as InventoryIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
  Restore as RestoreIcon
} from '@mui/icons-material';
import { useAuth } from '../../../hooks/useAuth';
import { Incoming, IncomingPart } from '../../../types';
import AddPartDialog from '../../../components/AddPartDialog';
import ConfirmDialog from '../../../components/ConfirmDialog';
import AlertDialog from '../../../components/AlertDialog';

export default function EditDraftPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const incomingId = params.id as string;
  
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [loading, setLoading] = useState(true);
  const [addPartDialogOpen, setAddPartDialogOpen] = useState(false);
  const [editPartDialogOpen, setEditPartDialogOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<IncomingPart | null>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [isEditingComment, setIsEditingComment] = useState(false);
  const [editedComment, setEditedComment] = useState('');
  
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
      router.push('/login');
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
        console.error('Помилка отримання прав користувача:', error);
      }
    };

    if (isAuthenticated) {
      fetchUserPermissions();
    }
  }, [isAuthenticated, isLoading, router]);

  // Завантаження надходження
  useEffect(() => {
    const loadIncoming = async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/incoming/${incomingId}`, {
          method: 'GET',
          credentials: 'include',
        });
        
        if (response.ok) {
          const data = await response.json();
          setIncoming(data.data);
        } else {
          console.error('❌ Помилка завантаження надходження:', response.statusText);
        }
      } catch (error) {
        console.error('Помилка завантаження надходження:', error);
      } finally {
        setLoading(false);
      }
    };

    if (userPermissions?.incoming && incomingId) {
      loadIncoming();
    }
  }, [userPermissions, incomingId]);

  const handleEditName = () => {
    if (incoming) {
      setEditedName(incoming.name);
      setIsEditingName(true);
    }
  };

  const handleSaveName = async () => {
    if (!incoming || !editedName.trim()) return;

    try {
      const response = await fetch(`/api/incoming/${incoming.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          name: editedName.trim()
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setIncoming(data.data);
        setIsEditingName(false);
      } else {
        console.error('❌ Помилка оновлення назви:', response.statusText);
      }
    } catch (error) {
      console.error('Помилка оновлення назви:', error);
    }
  };

  const handleCancelEditName = () => {
    setIsEditingName(false);
    setEditedName('');
  };

  const handleEditComment = () => {
    if (incoming) {
      setEditedComment(incoming.comment || '');
      setIsEditingComment(true);
    }
  };

  const handleSaveComment = async () => {
    if (!incoming) return;

    try {
      const response = await fetch(`/api/incoming/${incoming.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          comment: editedComment.trim() || undefined
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setIncoming(data.data);
        setIsEditingComment(false);
      } else {
        console.error('❌ Помилка оновлення коментаря:', response.statusText);
      }
    } catch (error) {
      console.error('Помилка оновлення коментаря:', error);
    }
  };

  const handleCancelEditComment = () => {
    setIsEditingComment(false);
    setEditedComment('');
  };

  const handleAddPart = async (partData: Omit<IncomingPart, 'id' | 'createdAt'>) => {
    if (!incoming) return;

    try {
      const newPart: IncomingPart = {
        id: Date.now().toString(),
        ...partData,
        createdAt: new Date()
      };

      const updatedParts = [...incoming.parts, newPart];
      
      const response = await fetch(`/api/incoming/${incoming.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          parts: updatedParts
        }),
      });
      
      if (response.ok) {
        setIncoming({
          ...incoming,
          parts: updatedParts,
          updatedAt: new Date()
        });
        setAddPartDialogOpen(false);
      } else {
        const errorData = await response.json();
        console.error('Помилка додавання запчастини:', errorData.error);
        setAlertDialog({
          open: true,
          title: 'Помилка',
          message: 'Помилка додавання запчастини: ' + errorData.error,
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Помилка додавання запчастини:', error);
      setAlertDialog({
        open: true,
        title: 'Помилка',
        message: 'Помилка додавання запчастини',
        type: 'error'
      });
    }
  };

  const handleUpdatePart = async (partData: Omit<IncomingPart, 'id' | 'createdAt'>) => {
    if (!incoming || !editingPart) return;

    try {
      const updatedPart: IncomingPart = {
        ...editingPart,
        ...partData
      };

      const updatedParts = incoming.parts.map(part => 
        part.id === editingPart.id ? updatedPart : part
      );
      
      const response = await fetch(`/api/incoming/${incoming.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          parts: updatedParts
        }),
      });
      
      if (response.ok) {
        setIncoming({
          ...incoming,
          parts: updatedParts,
        });
        setEditPartDialogOpen(false);
        setEditingPart(null);
      } else {
        const errorData = await response.json();
        console.error('Помилка оновлення запчастини:', errorData.error);
        setAlertDialog({
          open: true,
          title: 'Помилка',
          message: 'Помилка оновлення запчастини: ' + errorData.error,
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Помилка оновлення запчастини:', error);
      setAlertDialog({
        open: true,
        title: 'Помилка',
        message: 'Помилка оновлення запчастини',
        type: 'error'
      });
    }
  };

  const handleEditPart = (part: IncomingPart) => {
    setEditingPart(part);
    setEditPartDialogOpen(true);
  };

  const handleDeletePart = async (partId: string) => {
    if (!incoming) return;

    setConfirmDialog({
      open: true,
      title: 'Підтвердження видалення',
      message: 'Ви впевнені, що хочете видалити цю запчастину?',
      type: 'warning',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, loading: true }));
        await performDeletePart(partId);
      }
    });
  };

  const performDeletePart = async (partId: string) => {
    if (!incoming) return;

    try {
      const updatedParts = incoming.parts.filter(part => part.id !== partId);
      
      const response = await fetch(`/api/incoming/${incoming.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          parts: updatedParts
        }),
      });
      
      if (response.ok) {
        setIncoming({
          ...incoming,
          parts: updatedParts,
          updatedAt: new Date()
        });
      } else {
        const errorData = await response.json();
        console.error('Помилка видалення запчастини:', errorData.error);
        setAlertDialog({
          open: true,
          title: 'Помилка',
          message: 'Помилка видалення запчастини: ' + errorData.error,
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Помилка видалення запчастини:', error);
      setAlertDialog({
        open: true,
        title: 'Помилка',
        message: 'Помилка видалення запчастини',
        type: 'error'
      });
    } finally {
      setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
    }
  };

  const handleCompleteIncoming = async () => {
    if (!incoming) return;

    setConfirmDialog({
      open: true,
      title: 'Проведення документу',
      message: 'Ви впевнені, що хочете провести цей документ? Після проведення надходження буде завершено та запчастини будуть додані до каталогу.',
      type: 'info',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, loading: true }));
        await performCompleteIncoming();
      }
    });
  };

  const performCompleteIncoming = async () => {
    if (!incoming) return;

    try {
      const response = await fetch(`/api/incoming/${incoming.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          status: 'completed'
        }),
      });
      
      if (response.ok) {
        setAlertDialog({
          open: true,
          title: 'Успіх',
          message: 'Надходження успішно завершено!',
          type: 'success'
        });
        setTimeout(() => {
          router.push('/incoming/completed');
        }, 1500);
      } else {
        const errorData = await response.json();
        console.error('Помилка завершення надходження:', errorData.error);
        setAlertDialog({
          open: true,
          title: 'Помилка',
          message: 'Помилка завершення надходження: ' + errorData.error,
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Помилка завершення надходження:', error);
      setAlertDialog({
        open: true,
        title: 'Помилка',
        message: 'Помилка завершення надходження',
        type: 'error'
      });
    } finally {
      setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
    }
  };

  const changeStatus = async (status: 'draft' | 'cancelled', redirectTo: string) => {
    if (!incoming) return;

    try {
      const response = await fetch(`/api/incoming/${incoming.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ status }),
      });

      if (response.ok) {
        const data = await response.json();
        setIncoming(data.data);
        router.push(redirectTo);
      } else {
        const errorData = await response.json();
        setAlertDialog({
          open: true,
          title: 'Помилка',
          message: 'Помилка оновлення статусу: ' + errorData.error,
          type: 'error'
        });
      }
    } catch (error) {
      setAlertDialog({
        open: true,
        title: 'Помилка',
        message: 'Помилка оновлення статусу',
        type: 'error'
      });
    } finally {
      setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
    }
  };

  const handleCancelIncoming = () => {
    setConfirmDialog({
      open: true,
      title: 'Скасування надходження',
      message: 'Ви впевнені, що хочете скасувати це надходження? Його можна буде відновити зі сторінки "Скасовані".',
      type: 'warning',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, loading: true }));
        await changeStatus('cancelled', '/incoming/cancelled');
      }
    });
  };

  const handleRestoreIncoming = () => {
    changeStatus('draft', '/incoming/drafts');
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

  if (!isAuthenticated || !userPermissions?.incoming || !incoming) {
    return null;
  }

  const totalValue = incoming.parts.reduce((sum, part) => sum + (part.price || 0) * part.quantity, 0);
  const totalQuantity = incoming.parts.reduce((sum, part) => sum + part.quantity, 0);

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* Заголовок */}
      <Box sx={{ mb: 3 }}>
        {/* Назва надходження з кнопкою проведення */}
        <Box sx={{ mb: 2 }}>
          {isEditingName ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <TextField
                value={editedName}
                onChange={(e) => setEditedName(e.target.value)}
                variant="outlined"
                size="small"
                sx={{ 
                  '& .MuiOutlinedInput-root': {
                    fontSize: '1.5rem',
                    fontWeight: 'bold'
                  }
                }}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleSaveName();
                  } else if (e.key === 'Escape') {
                    handleCancelEditName();
                  }
                }}
              />
              <IconButton 
                onClick={handleSaveName}
                color="primary"
                size="small"
              >
                <SaveIcon />
              </IconButton>
              <IconButton 
                onClick={handleCancelEditName}
                color="inherit"
                size="small"
              >
                <CancelIcon />
              </IconButton>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Typography variant="h5" component="h1" sx={{ fontWeight: 'bold' }}>
                  {incoming.name}
                </Typography>
                <IconButton 
                  onClick={handleEditName}
                  size="small"
                  sx={{ 
                    backgroundColor: 'action.hover',
                    '&:hover': {
                      backgroundColor: 'action.selected'
                    }
                  }}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
              </Box>
              
              <Box sx={{ display: 'flex', gap: 1 }}>
                {incoming.status === 'cancelled' && (
                  <IconButton
                    onClick={handleRestoreIncoming}
                    sx={{
                      backgroundColor: 'warning.main',
                      color: 'white',
                      '&:hover': {
                        backgroundColor: 'warning.dark',
                      },
                      width: 48,
                      height: 48,
                    }}
                    title="Відновити в чернетки"
                  >
                    <RestoreIcon />
                  </IconButton>
                )}
                {incoming.status !== 'completed' && incoming.status !== 'cancelled' && (
                  <IconButton
                    onClick={handleCancelIncoming}
                    sx={{
                      backgroundColor: 'error.main',
                      color: 'white',
                      '&:hover': {
                        backgroundColor: 'error.dark',
                      },
                      width: 48,
                      height: 48,
                    }}
                    title="Скасувати надходження"
                  >
                    <CancelIcon />
                  </IconButton>
                )}
                <IconButton
                  onClick={handleCompleteIncoming}
                  disabled={incoming.parts.length === 0 || incoming.status !== 'draft'}
                  sx={{
                    backgroundColor: 'success.main',
                    color: 'white',
                    '&:hover': {
                      backgroundColor: 'success.dark',
                    },
                    '&:disabled': {
                      backgroundColor: 'action.disabled',
                      color: 'action.disabled',
                    },
                    width: 48,
                    height: 48,
                  }}
                  title="Провести документ"
                >
                  <CheckCircleIcon />
                </IconButton>
              </Box>
            </Box>
          )}
        </Box>

        {/* Метадані */}
        <Box sx={{ mb: 2 }}>
          <Chip 
            label={`Надходження №${incoming.number}`} 
            color="warning" 
            variant="outlined"
            size="medium"
            sx={{ mb: 1 }}
          />
          <Typography variant="body2" color="text.secondary">
            Створено: {new Date(incoming.createdAt).toLocaleDateString('uk-UA')}
          </Typography>
        </Box>
      </Box>

      {/* Коментар */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="body1" gutterBottom sx={{ mb: 1, fontWeight: 'medium' }}>
          Коментар
        </Typography>
        {isEditingComment ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField
              value={editedComment}
              onChange={(e) => setEditedComment(e.target.value)}
              variant="outlined"
              multiline
              rows={2}
              placeholder="Додайте коментар до надходження"
              fullWidth
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  handleCancelEditComment();
                }
              }}
            />
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
              <Button
                onClick={handleCancelEditComment}
                startIcon={<CancelIcon />}
                variant="outlined"
                size="small"
              >
                Скасувати
              </Button>
              <Button
                variant="contained"
                onClick={handleSaveComment}
                startIcon={<SaveIcon />}
                size="small"
              >
                Зберегти
              </Button>
            </Box>
          </Box>
        ) : (
          <Box sx={{ 
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 2,
            p: 2,
            backgroundColor: 'background.paper',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            minHeight: 48
          }}>
            {incoming.comment ? (
              <Typography variant="body2" sx={{ flex: 1 }}>
                {incoming.comment}
              </Typography>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                Коментар не додано
              </Typography>
            )}
            <IconButton 
              onClick={handleEditComment}
              size="small"
              sx={{ 
                backgroundColor: 'action.hover',
                '&:hover': {
                  backgroundColor: 'action.selected'
                }
              }}
            >
              <EditIcon fontSize="small" />
            </IconButton>
          </Box>
        )}
      </Box>

      {/* Статистика */}
      <Box sx={{ mb: 3 }}>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Card sx={{ flex: 1 }}>
            <CardContent sx={{ textAlign: 'center', py: 1.5 }}>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Запчастин
              </Typography>
              <Typography variant="h5" color="primary.main" sx={{ fontWeight: 'bold' }}>
                {incoming.parts.length}
              </Typography>
            </CardContent>
          </Card>
          
          <Card sx={{ flex: 1 }}>
            <CardContent sx={{ textAlign: 'center', py: 1.5 }}>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Сума
              </Typography>
              <Typography variant="h5" color="success.main" sx={{ fontWeight: 'bold' }}>
                ${totalValue}
              </Typography>
            </CardContent>
          </Card>
        </Box>
      </Box>

      {/* Список запчастин */}
      <Box sx={{ mb: 3 }}>

        {incoming.parts.length === 0 ? (
          <Card>
            <CardContent sx={{ textAlign: 'center', py: 8 }}>
              <InventoryIcon sx={{ fontSize: 80, color: 'text.secondary', mb: 3 }} />
              <Typography variant="h5" gutterBottom>
                Немає запчастин
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
                Додайте першу запчастину до надходження
              </Typography>
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => setAddPartDialogOpen(true)}
                size="large"
              >
                Додати запчастину
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent sx={{ p: 0 }}>
              <List>
                {incoming.parts.map((part, index) => (
                  <React.Fragment key={part.id}>
                    <ListItem sx={{ py: 3, px: 3 }}>
                      <Box sx={{ flex: 1 }}>
                        {/* Назва та номер запчастини */}
                        <Box sx={{ mb: 1 }}>
                          <Typography variant="body1" component="div" sx={{ fontWeight: 'medium' }}>
                            {part.name}
                          </Typography>
                          <Typography variant="body2" color="primary.main" sx={{ fontWeight: 'bold' }}>
                            {part.partNumber}
                          </Typography>
                        </Box>
                        
                        {/* Основна інформація */}
                        <Box sx={{ mt: 1 }}>
                          <Typography variant="body2" color="text.secondary">
                            Кількість: {part.quantity} | Стан: {part.condition === 'used' ? 'Б/В' : part.condition === 'new' ? 'Нова' : 'Не вказано'}
                            {part.conditionAssessment ? ` | Оцінка: ${part.conditionAssessment}` : ''}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            Ціна: ${part.price || 0}
                          </Typography>
                          {part.donorNumber && (
                            <Typography variant="body2" color="text.secondary">
                              Донор: {part.donorNumber}
                            </Typography>
                          )}
                        </Box>
                      </Box>
                      
                      {/* Кнопки дій */}
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <IconButton
                          color="primary"
                          onClick={() => handleEditPart(part)}
                          title="Редагувати запчастину"
                        >
                          <EditIcon />
                        </IconButton>
                        <IconButton
                          color="error"
                          onClick={() => handleDeletePart(part.id)}
                          title="Видалити запчастину"
                        >
                          <DeleteIcon />
                        </IconButton>
                      </Box>
                    </ListItem>
                    {index < incoming.parts.length - 1 && <Divider />}
                  </React.Fragment>
                ))}
              </List>
              
              {/* Кнопка додавання ще однієї запчастини */}
              <Box sx={{ p: 3, textAlign: 'center', borderTop: '1px solid', borderColor: 'divider' }}>
                <Button
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={() => setAddPartDialogOpen(true)}
                  size="large"
                >
                  Додати ще запчастину
                </Button>
              </Box>
            </CardContent>
          </Card>
        )}
      </Box>


      {/* Діалог додавання запчастини */}
      <AddPartDialog
        open={addPartDialogOpen}
        onClose={() => setAddPartDialogOpen(false)}
        onAdd={handleAddPart}
      />

      {/* Діалог редагування запчастини */}
      <AddPartDialog
        open={editPartDialogOpen}
        onClose={() => {
          setEditPartDialogOpen(false);
          setEditingPart(null);
        }}
        onAdd={handleUpdatePart}
        initialData={editingPart}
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
