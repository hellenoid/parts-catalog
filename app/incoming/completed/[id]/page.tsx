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
  Divider,
  IconButton,
  CircularProgress
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Publish as PublishIcon,
  CheckCircle as CheckCircleIcon,
  Inventory as InventoryIcon
} from '@mui/icons-material';
import { useAuth } from '../../../hooks/useAuth';
import { Incoming } from '../../../types';
import { useNotificationContext } from '../../../contexts/NotificationContext';

export default function ViewCompletedPage() {
  const { showNotification } = useNotificationContext();
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const incomingId = params.id as string;
  
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [loading, setLoading] = useState(true);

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

  // Завантаження виконаного надходження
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
          console.error('Помилка завантаження надходження:', response.statusText);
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

  const handlePublishToCatalog = () => {
    if (!incoming) return;

    // Тут буде логіка публікації до каталогу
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

  if (!isAuthenticated || !userPermissions?.incoming || !incoming) {
    return null;
  }

  const totalValue = incoming.parts.reduce((sum, part) => sum + (part.price || 0) * part.quantity, 0);
  const totalQuantity = incoming.parts.reduce((sum, part) => sum + part.quantity, 0);

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* Заголовок */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 4 }}>
        <IconButton onClick={() => router.push('/incoming/completed')}>
          <ArrowBackIcon />
        </IconButton>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h4" component="h1">
            {incoming.name}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
            <Chip 
              label={`Надходження №${incoming.number}`} 
              color="success" 
              variant="outlined"
            />
            <Chip 
              label="Виконано" 
              color="success" 
              size="small"
            />
            <Typography variant="body2" color="text.secondary">
              Завершено: {new Date(incoming.updatedAt).toLocaleDateString('uk-UA')}
            </Typography>
          </Box>
        </Box>
        <Button
          variant="contained"
          color="primary"
          startIcon={<PublishIcon />}
          onClick={handlePublishToCatalog}
          disabled={incoming.parts.length === 0}
        >
          Додати до каталогу
        </Button>
      </Box>

      {/* Коментар */}
      {incoming.comment && (
        <Alert severity="success" sx={{ mb: 3 }}>
          <Typography variant="body2">
            <strong>Коментар:</strong> {incoming.comment}
          </Typography>
        </Alert>
      )}

      {/* Статистика */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={3}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Запчастин
              </Typography>
              <Typography variant="h4" color="primary.main">
                {incoming.parts.length}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={3}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Загальна кількість
              </Typography>
              <Typography variant="h4" color="success.main">
                {totalQuantity}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={3}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Загальна вартість
              </Typography>
              <Typography variant="h4" color="warning.main">
                {totalValue} грн
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        
        <Grid item xs={12} sm={3}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Середня ціна
              </Typography>
              <Typography variant="h4" color="info.main">
                {incoming.parts.length > 0 ? Math.round(totalValue / totalQuantity) : 0} грн
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Список запчастин */}
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">
              Запчастини ({incoming.parts.length})
            </Typography>
            <Chip 
              icon={<CheckCircleIcon />}
              label="Готово до каталогу" 
              color="success" 
              variant="outlined"
            />
          </Box>

          {incoming.parts.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 4 }}>
              <InventoryIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
              <Typography variant="h6" gutterBottom>
                Немає запчастин
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Це надходження не містить запчастин
              </Typography>
            </Box>
          ) : (
            <List>
              {incoming.parts.map((part, index) => (
                <React.Fragment key={part.id}>
                  <ListItem>
                    <ListItemText
                      primary={
                        <Typography variant="subtitle1">
                          {part.name}
                        </Typography>
                      }
                      secondary={
                        <Box sx={{ mt: 1 }}>
                          {part.description && (
                            <Typography variant="body2" color="text.secondary">
                              {part.description}
                            </Typography>
                          )}
                          <Box sx={{ display: 'flex', gap: 2, mt: 1 }}>
                            <Typography variant="body2">
                              Кількість: {part.quantity}
                            </Typography>
                            {part.condition && (
                              <Typography variant="body2">
                                Стан: {part.condition === 'used' ? 'Б/В' : part.condition === 'new' ? 'Нова' : 'Не вказано'}
                              </Typography>
                            )}
                            {part.price && (
                              <Typography variant="body2">
                                Ціна: ${part.price}
                              </Typography>
                            )}
                            {part.price && (
                              <Typography variant="body2" color="primary.main" fontWeight="bold">
                                Сума: ${part.price * part.quantity}
                              </Typography>
                            )}
                          </Box>
                          {part.notes && (
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                              <strong>Примітки:</strong> {part.notes}
                            </Typography>
                          )}
                        </Box>
                      }
                    />
                  </ListItem>
                  {index < incoming.parts.length - 1 && <Divider />}
                </React.Fragment>
              ))}
            </List>
          )}
        </CardContent>
      </Card>

      {/* Інформаційне повідомлення */}
      <Alert severity="success" sx={{ mt: 3 }}>
        <Typography variant="body2">
          <strong>Надходження готове до каталогу!</strong><br />
          Всі запчастини перевірені та готові до додавання в основний каталог. 
          Натисніть кнопку "Додати до каталогу" для публікації.
        </Typography>
      </Alert>
    </Container>
  );
}
