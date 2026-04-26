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
  CircularProgress
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Visibility as VisibilityIcon,
  Publish as PublishIcon,
  Inventory as InventoryIcon
} from '@mui/icons-material';
import { useAuth } from '../../hooks/useAuth';
import { Incoming } from '../../types';
import { useNotificationContext } from '../../contexts/NotificationContext';

export default function CompletedPage() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Завершені надходження - Каталог AT';
  }, []);
  
  const { showNotification } = useNotificationContext();
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [completed, setCompleted] = useState<Incoming[]>([]);
  const [loading, setLoading] = useState(true);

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

  // Завантаження виконаних надходжень
  useEffect(() => {
    const loadCompleted = async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/incoming?status=completed', {
          method: 'GET',
          credentials: 'include',
        });
        
        if (response.ok) {
          const data = await response.json();
          setCompleted(data.data || []);
        } else {
        }
      } catch (error) {
      } finally {
        setLoading(false);
      }
    };

    if (userPermissions?.incoming) {
      loadCompleted();
    }
  }, [userPermissions]);

  const handleViewIncoming = (incoming: Incoming) => {
    // Переходимо до сторінки перегляду надходження
    router.push(`/incoming/completed/${incoming.id}`);
  };

  const handlePublishToCatalog = (incoming: Incoming) => {
    // Тут буде логіка публікації надходження до каталогу
    // Показуємо підтвердження
    showNotification(`Надходження "${incoming.name}" буде додано до каталогу. Ця функція буде реалізована пізніше.`, 'info');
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
          Виконані надходження
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Завершені надходження, готові до додавання в каталог
        </Typography>
      </Box>

      {completed.length === 0 ? (
        <Card>
          <CardContent sx={{ textAlign: 'center', py: 6 }}>
            <CheckCircleIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" gutterBottom>
              Немає виконаних надходжень
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Завершені надходження з'являться тут після завершення роботи з чорновиками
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
        <>
          <Grid container spacing={3}>
            {completed.map((incoming) => (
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
                        color="success" 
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

                    {/* Статистика запчастин */}
                    {incoming.parts.length > 0 && (
                      <Box sx={{ mb: 2 }}>
                        <Typography variant="caption" color="text.secondary" display="block">
                          Загальна вартість: {incoming.parts.reduce((sum, part) => sum + (part.price || 0) * part.quantity, 0)} грн
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          Загальна кількість: {incoming.parts.reduce((sum, part) => sum + part.quantity, 0)} шт
                        </Typography>
                      </Box>
                    )}
                    
                    <Box sx={{ display: 'flex', gap: 2, flexDirection: 'column' }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<VisibilityIcon />}
                        onClick={() => handleViewIncoming(incoming)}
                        fullWidth
                      >
                        Переглянути
                      </Button>
                      <Button
                        size="small"
                        variant="contained"
                        color="success"
                        startIcon={<PublishIcon />}
                        onClick={() => handlePublishToCatalog(incoming)}
                        disabled={incoming.parts.length === 0}
                        fullWidth
                      >
                        До каталогу
                      </Button>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </>
      )}

      {/* Інформаційне повідомлення */}
      <Alert severity="success" sx={{ mt: 3 }}>
        <Typography variant="body2">
          <strong>Виконані надходження:</strong><br />
          • Готові до додавання в основний каталог<br />
          • Містять повну інформацію про запчастини<br />
          • Можуть бути опубліковані одним кліком
        </Typography>
      </Alert>
    </Container>
  );
}
