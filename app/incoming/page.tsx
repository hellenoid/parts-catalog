'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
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
  Paper,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  CircularProgress,
  Badge,
  useMediaQuery,
  Drawer,
  IconButton
} from '@mui/material';
import {
  Inventory as InventoryIcon,
  Edit as EditIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  AllInbox as AllInboxIcon,
  Menu as MenuIcon,
  Add as AddIcon
} from '@mui/icons-material';
import { useAuth } from '../hooks/useAuth';
import { Incoming } from '../types';
import ErrorBoundary from '../components/ErrorBoundary';

export default function IncomingPage() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Надходження - Каталог AT';
  }, []);
  
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [incomingStats, setIncomingStats] = useState({
    drafts: 0,
    completed: 0,
    total: 0
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width:768px)');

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

  // Завантаження реальної статистики
  useEffect(() => {
    const loadStats = async () => {
      try {
        // Завантажуємо чорновики
        const draftsResponse = await fetch('/api/incoming?status=draft', {
          method: 'GET',
          credentials: 'include',
        });
        
        // Завантажуємо виконані
        const completedResponse = await fetch('/api/incoming?status=completed', {
          method: 'GET',
          credentials: 'include',
        });
        
        let drafts = 0;
        let completed = 0;
        
        if (draftsResponse.ok) {
          const draftsData = await draftsResponse.json();
          drafts = draftsData.data?.length || 0;
        }
        
        if (completedResponse.ok) {
          const completedData = await completedResponse.json();
          completed = completedData.data?.length || 0;
        }
        
        setIncomingStats({
          drafts,
          completed,
          total: drafts + completed
        });
      } catch (error) {
        // Встановлюємо нульові значення при помилці
        setIncomingStats({
          drafts: 0,
          completed: 0,
          total: 0
        });
      }
    };

    if (userPermissions?.incoming) {
      loadStats();
    }
  }, [userPermissions]);

  const navigationItems = [
    { 
      text: 'Чорновики', 
      href: '/incoming/drafts', 
      icon: <EditIcon />, 
      badge: incomingStats.drafts > 0 ? incomingStats.drafts : undefined,
      badgeColor: 'warning' as const
    },
    { 
      text: 'Виконані', 
      href: '/incoming/completed', 
      icon: <CheckCircleIcon />,
      badge: incomingStats.completed > 0 ? incomingStats.completed : undefined,
      badgeColor: 'success' as const
    },
    { 
      text: 'Скасовані', 
      href: '/incoming/cancelled', 
      icon: <CancelIcon /> 
    },
    { 
      text: 'Всі надходження', 
      href: '/incoming/all', 
      icon: <AllInboxIcon />,
      badge: incomingStats.total > 0 ? incomingStats.total : undefined,
      badgeColor: 'primary' as const
    }
  ];

  const NavigationPanel = () => (
    <Paper sx={{ 
      width: isMobile ? '100%' : 280, 
      minWidth: isMobile ? 'auto' : 280, 
      bgcolor: 'action.disabledBackground', 
      borderRadius: 0,
      height: isMobile ? 'auto' : '100%'
    }}>
      <Box sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          Надходження
        </Typography>
        <List>
          {navigationItems.map((item) => (
            <ListItem key={item.text} disablePadding>
              <ListItemButton 
                selected={pathname === item.href}
                onClick={() => {
                  router.push(item.href);
                  if (isMobile) setMobileMenuOpen(false);
                }}
              >
                <ListItemIcon>
                  {item.badge && item.badge > 0 ? (
                    <Badge badgeContent={item.badge} color={item.badgeColor}>
                      {item.icon}
                    </Badge>
                  ) : (
                    item.icon
                  )}
                </ListItemIcon>
                <ListItemText primary={item.text} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      </Box>
    </Paper>
  );

  if (isLoading) {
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
    <ErrorBoundary>
    <>
      {isMobile ? (
        // Мобільна версія
        <Container maxWidth="lg" sx={{ mt: 2, mb: 4 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
            <Typography variant="h5" component="h1">
              Надходження
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button
                onClick={() => router.push('/incoming/drafts')}
                sx={{ 
                  bgcolor: 'primary.main', 
                  color: 'white',
                  borderRadius: '50%',
                  minWidth: '40px',
                  width: '40px',
                  height: '40px',
                  padding: 0,
                  '&:hover': {
                    bgcolor: 'primary.dark'
                  }
                }}
                size="small"
              >
                <AddIcon />
              </Button>
              <IconButton
                onClick={() => setMobileMenuOpen(true)}
                sx={{ bgcolor: 'grey.600', color: 'white' }}
              >
                <MenuIcon />
              </IconButton>
            </Box>
          </Box>

          {/* Статистика для мобільної версії */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={4}>
              <Card>
                <CardContent sx={{ textAlign: 'center', py: 2 }}>
                  <Typography variant="h6" color="warning.main">
                    {incomingStats.drafts}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Чорновики
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={4}>
              <Card>
                <CardContent sx={{ textAlign: 'center', py: 2 }}>
                  <Typography variant="h6" color="success.main">
                    {incomingStats.completed}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Виконані
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={4}>
              <Card>
                <CardContent sx={{ textAlign: 'center', py: 2 }}>
                  <Typography variant="h6" color="primary.main">
                    {incomingStats.total}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Всього
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Швидкі дії для мобільної версії */}
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Button
                variant="contained"
                color="warning"
                startIcon={<EditIcon />}
                onClick={() => router.push('/incoming/drafts')}
                fullWidth
                size="large"
              >
                Чорновики{incomingStats.drafts > 0 ? ` (${incomingStats.drafts})` : ''}
              </Button>
            </Grid>
            <Grid item xs={12}>
              <Button
                variant="contained"
                color="success"
                startIcon={<CheckCircleIcon />}
                onClick={() => router.push('/incoming/completed')}
                fullWidth
                size="large"
              >
                Виконані{incomingStats.completed > 0 ? ` (${incomingStats.completed})` : ''}
              </Button>
            </Grid>
          </Grid>

          {/* Мобільне меню */}
          <Drawer
            anchor="right"
            open={mobileMenuOpen}
            onClose={() => setMobileMenuOpen(false)}
          >
            <NavigationPanel />
          </Drawer>
        </Container>
      ) : (
        // Десктопна версія
        <Box sx={{ display: 'flex', height: 'calc(100vh - 64px)' }}>
          <NavigationPanel />
          <Box sx={{ flex: 1, p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
              <Typography variant="h4" component="h1">
                Надходження
              </Typography>
              <Button
                variant="contained"
                color="primary"
                startIcon={<InventoryIcon />}
                onClick={() => router.push('/incoming/drafts')}
              >
                Нове надходження
              </Button>
            </Box>

            {/* Статистика */}
            <Grid container spacing={3} sx={{ mb: 4 }}>
              <Grid item xs={12} sm={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <EditIcon color="warning" sx={{ mr: 1 }} />
                      <Typography variant="h6">Чорновики</Typography>
                    </Box>
                    <Typography variant="h4" color="warning.main">
                      {incomingStats.drafts}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Надходжень в роботі
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
              
              <Grid item xs={12} sm={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CheckCircleIcon color="success" sx={{ mr: 1 }} />
                      <Typography variant="h6">Виконані</Typography>
                    </Box>
                    <Typography variant="h4" color="success.main">
                      {incomingStats.completed}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Завершених надходжень
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
              
              <Grid item xs={12} sm={4}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <InventoryIcon color="primary" sx={{ mr: 1 }} />
                      <Typography variant="h6">Всього</Typography>
                    </Box>
                    <Typography variant="h4" color="primary.main">
                      {incomingStats.total}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Загальна кількість
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* Швидкі дії */}
            <Grid container spacing={3}>
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      Чорновики
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Робочі надходження, які можна редагувати
                    </Typography>
                    <Button
                      variant="contained"
                      color="warning"
                      startIcon={<EditIcon />}
                      onClick={() => router.push('/incoming/drafts')}
                      fullWidth
                    >
                      Перейти до чорновиків
                    </Button>
                  </CardContent>
                </Card>
              </Grid>
              
              <Grid item xs={12} md={6}>
                <Card>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      Виконані
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Завершені надходження, готові до каталогу
                    </Typography>
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={<CheckCircleIcon />}
                      onClick={() => router.push('/incoming/completed')}
                      fullWidth
                    >
                      Перейти до виконаних
                    </Button>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* Інформаційне повідомлення */}
            <Alert severity="info" sx={{ mt: 3 }}>
              <Typography variant="body2">
                <strong>Як працює система надходжень:</strong><br />
                1. Створіть чорновик надходження з назвою та коментарем<br />
                2. Додайте запчастини до надходження<br />
                3. Після завершення роботи переведіть надходження в статус "Виконано"<br />
                4. Виконані надходження можна додати до основного каталогу
              </Typography>
            </Alert>
          </Box>
        </Box>
      )}
    </>
    </ErrorBoundary>
  );
}
