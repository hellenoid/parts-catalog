'use client';
import { useEffect, useState } from 'react';
import { Box, Typography, AppBar, Toolbar, Container, Grid, Card, CardContent, Tabs, Tab, CircularProgress } from '@mui/material';
import { LogoutButton, Buttons } from '../components/buttons';
import PeopleIcon from '@mui/icons-material/People';
import SettingsIcon from '@mui/icons-material/Settings';
import DashboardIcon from '@mui/icons-material/Dashboard';
import PsychologyIcon from '@mui/icons-material/Psychology';
import SecurityIcon from '@mui/icons-material/Security';
import InventoryIcon from '@mui/icons-material/Inventory';
import ListAltIcon from '@mui/icons-material/ListAlt';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import UsersList from '../components/UsersList';
import ActiveUsersList from '../components/ActiveUsersList';
import VersionFooter from '../components/VersionFooter';
import ErrorBoundary from '../components/ErrorBoundary';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getUserRoles } from '@/lib/user-roles';

const ROLE_DISPLAY_NAMES: Record<string, string> = {
  superadmin: 'Супер-адміністратор',
  'super-admin': 'Супер-адміністратор',
  admin: 'Адміністратор',
  manager: 'Менеджер',
  owner: 'Власник'
};

function getRoleDisplayName(role: string): string {
  return ROLE_DISPLAY_NAMES[role] || role;
}

function decodeJwt(token: string) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(function (c) {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        })
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
}

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`simple-tabpanel-${index}`}
      aria-labelledby={`simple-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function AdminPage() {

  const { showNotification } = useNotificationContext();
  const [user, setUser] = useState<{ email: string; name: string; roles: string[] } | null>(null);
  const [tabValue, setTabValue] = useState(0);
  const [isClient, setIsClient] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Встановлюємо клієнт і завантажуємо вкладку після монтування
  useEffect(() => {
    setIsClient(true);
    
    const saved = localStorage.getItem('adminActiveTab');
    if (saved) {
      const savedTab = parseInt(saved, 10);
      if (savedTab >= 0 && savedTab <= 4) {
        setTabValue(savedTab);
      }
    }
    
    setIsHydrated(true);
  }, []);

  // Зберігаємо вкладку тільки на клієнті і при зміні користувачем
  useEffect(() => {
    if (isClient && isHydrated) {
      localStorage.setItem('adminActiveTab', tabValue.toString());
    }
  }, [tabValue, isClient, isHydrated]);

  useEffect(() => {
    const token = document.cookie.split('; ').find(row => row.startsWith('token='))?.split('=')[1];
    if (token) {
      const decoded: any = decodeJwt(token);
      setUser({
        ...decoded,
        roles: getUserRoles(decoded.roles ?? decoded.role)
      });
    }
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      const response = await fetch('/api/users/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (response.ok) {
        // Очищаємо sessionStorage перед виходом
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('loginReturnUrl');
        }
        // Додаємо невелику затримку для кращого UX
        setTimeout(() => {
          window.location.href = '/login';
        }, 500);
      } else {
        // Якщо API не працює, видаляємо cookie вручну
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('loginReturnUrl');
        }
        document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;';
        setTimeout(() => {
          window.location.href = '/login';
        }, 500);
      }
    } catch (error) {
      // Якщо є помилка, видаляємо cookie вручну
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('loginReturnUrl');
      }
      document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;';
      setTimeout(() => {
        window.location.href = '/login';
      }, 500);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    animateTransition(() => setTabValue(newValue));
  };

  // Картковска анімація перелистування
  const animateTransition = (callback: () => void, direction?: 'left' | 'right') => {
    setIsTransitioning(true);
    setSwipeDirection(direction || null);
    
    // Простий ефект перевороту: заворачиваем як картку
    setTimeout(() => {
      callback();
      
      // Повертаємо в нормальний стан
      setTimeout(() => {
        setIsTransitioning(false);
        setSwipeDirection(null);
      }, 100);
    }, 150);
  };

  // Функції для обробки свайпів
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > 50;
    const isRightSwipe = distance < -50;

    if (isLeftSwipe && tabValue < 4) {
      // Свайп вліво - наступна вкладка
      animateTransition(() => setTabValue(prev => prev + 1), 'left');
    }
    if (isRightSwipe && tabValue > 0) {
      // Свайп вправо - попередня вкладка
      animateTransition(() => setTabValue(prev => prev - 1), 'right');
    }
  };

  const navigateToParseCases = () => {
    window.location.href = '/admin/parse-cases';
  };

  const navigateToRoles = () => {
    window.location.href = '/admin/roles';
  };

  const handleResetUsers = async () => {
    if (!confirm('Ви впевнені, що хочете видалити всіх користувачів? Це створить нових користувачів з правильними permissions.')) {
      return;
    }

    try {
      const response = await fetch('/api/users/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        const message = `Користувачі скинуті успішно! Нові дані для входу: Супер-адміністратор - Телефон: ${data.created.superadmin.phone}, Пароль: ${data.created.superadmin.password}; Тестовий користувач - Телефон: ${data.created.testUser.phone}, Пароль: ${data.created.testUser.password}`;
        showNotification(message, 'success', 10000);
        
        // Перенаправляємо на сторінку входу
        setTimeout(() => {
          window.location.href = '/login';
        }, 2000);
      } else {
        const errorData = await response.json();
        showNotification('Помилка: ' + errorData.error, 'error');
      }
    } catch (error) {
      showNotification('Мережева помилка', 'error');
    }
  };


  return (
    <ErrorBoundary>
      <Box sx={{ flexGrow: 1 }}>
      <AppBar position="static">
        <Toolbar sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {/* Назва пункту меню */}
          <Typography variant="h6" component="div">
            {['Панель керування', 'Користувачі', 'Всі користувачі', 'Кейси розпізнавання', 'Інструменти'][tabValue]}
          </Typography>
          
          {/* Права частина з користувачем та виходом */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {user && (
            <Typography variant="body2" sx={{ mr: 2 }}>
              {user.name} ({user.roles.map(getRoleDisplayName).join(', ')})
            </Typography>
          )}
          <LogoutButton 
            loading={isLoggingOut}
            onClick={handleLogout}
            disabled={isLoggingOut}
            variant="header"
          />
          </Box>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ mt: 2 }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          {/* Індикатор свайпу над табами */}
          <Box sx={{ 
            display: 'flex', 
            justifyContent: 'center', 
            py: 0.5, 
            gap: 1
          }}>
            {[0, 1, 2, 3, 4].map((index) => (
              <Box
                key={index}
                sx={{
                  width: tabValue === index ? 8 : 6,
                  height: tabValue === index ? 8 : 6,
                  borderRadius: '50%',
                  bgcolor: tabValue === index ? 'primary.main' : 'grey.300',
                  transition: 'all 0.3s ease',
                  transform: tabValue === index ? 'scale(1.1)' : 'scale(1)'
                }}
              />
            ))}
          </Box>
          
          <Tabs 
            value={tabValue} 
            onChange={handleTabChange} 
            aria-label="admin tabs"
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            sx={{
              '& .MuiTab-root': {
                minWidth: '48px',
                padding: '8px 12px',
                margin: '0 4px'
              }
            }}
          >
            <Tab icon={<DashboardIcon />} title="Панель керування" />
            <Tab icon={<PeopleIcon />} title="Користувачі" />
            <Tab icon={<CheckCircleIcon />} title="Всі користувачі" />
            <Tab icon={<PsychologyIcon />} title="Кейси розпізнавання" />
            <Tab icon={<SettingsIcon />} title="Інструменти" />
          </Tabs>
        </Box>

        {/* Заглушка під час гідратації */}
        {!isHydrated ? (
          <Box sx={{ 
            height: '400px', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            backgroundColor: 'background.paper',
            borderRadius: 3,
            border: '1px solid rgba(0, 0, 0, 0.08)'
          }}>
            <CircularProgress size={32} />
          </Box>
        ) : (
          /* Основна картка */
          <Box
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            sx={{ 
              userSelect: 'none',
              position: 'relative',
              width: '100%',
              minHeight: '400px',
              backgroundColor: 'background.paper',
              borderRadius: 3,
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
              transform: isTransitioning 
                ? `rotate3d(${swipeDirection === 'left' ? '0, 1, 0' : '0, -1, 0'}, 15deg) scale(0.98)` 
                : 'rotate3d(0, 0, 0, 0deg) scale(1)',
              transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              border: '1px solid rgba(0, 0, 0, 0.08)',
              overflow: 'hidden',
              perspective: '1000px'
            }}
          >
        {isHydrated && <TabPanel value={tabValue} index={0}>
          <Typography variant="h4" gutterBottom>
            Панель керування
          </Typography>
          
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <InventoryIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">Групи запчастин</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Керування групами та підгрупами запчастин
                  </Typography>
                  <Buttons.Custom
                    type="primary"
                    text="Переглянути групи"
                    onClick={() => window.location.href = '/admin/part-names'}
                    size="small"
                  />
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <PeopleIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">Користувачі</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Керування користувачами системи
                  </Typography>
                  <Buttons.Custom
                    type="primary"
                    text="Переглянути користувачів"
                    onClick={() => setTabValue(1)}
                    size="small"
                  />
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <PsychologyIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">Кейси розпізнавання</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    База кейсів для навчання парсера
                  </Typography>
                  <Buttons.Custom
                    type="primary"
                    text="Переглянути кейси"
                    onClick={navigateToParseCases}
                    size="small"
                  />
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <CheckCircleIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">Всі користувачі</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Список всіх користувачів системи
                  </Typography>
                  <Buttons.Custom
                    type="primary"
                    text="Переглянути всіх"
                    onClick={() => setTabValue(2)}
                    size="small"
                  />
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <SettingsIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">Налаштування</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Налаштування системи
                  </Typography>
                  <Buttons.Custom
                    type="primary"
                    text="Відкрити інструменти"
                    onClick={() => setTabValue(4)}
                    size="small"
                  />
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>}

        {isHydrated && <TabPanel value={tabValue} index={1}>
          <UsersList />
          
          {/* Додаткові функції для користувачів */}
          <Box sx={{ mt: 4 }}>
            <Typography variant="h5" gutterBottom>
              Додаткові функції
          </Typography>
          
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <SecurityIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">Управління ролями</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Керування ролями користувачів та їх дозволами
                  </Typography>
                  <Buttons.Custom
                    type="primary"
                    text="Перейти до ролей"
                    onClick={navigateToRoles}
                    size="small"
                    icon={<SecurityIcon />}
                  />
                </CardContent>
              </Card>
            </Grid>
            
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <PeopleIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">Скидання користувачів</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Видалити всіх користувачів та створити нових з правильними permissions
                  </Typography>
                  <Buttons.Custom
                    type="error"
                    text="Скинути користувачів"
                    onClick={handleResetUsers}
                    size="small"
                    icon={<PeopleIcon />}
                  />
                </CardContent>
              </Card>
            </Grid>
          </Grid>
          </Box>
        </TabPanel>}

        {isHydrated && <TabPanel value={tabValue} index={2}>
          <ActiveUsersList />
        </TabPanel>}

        {isHydrated && <TabPanel value={tabValue} index={3}>
          <Typography variant="h4" gutterBottom>
            Кейси розпізнавання
          </Typography>
          <Typography variant="body1" sx={{ mb: 3 }}>
            База кейсів для навчання парсера тексту з Telegram-повідомлень.
          </Typography>
          <Buttons.Custom
            type="primary"
            text="Перейти до кейсів розпізнавання"
            onClick={navigateToParseCases}
            size="large"
            icon={<PsychologyIcon />}
          />
        </TabPanel>}

        {isHydrated && <TabPanel value={tabValue} index={4}>
          <Typography variant="h4" gutterBottom>
            Інструменти
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Управління довідниками та налаштування системи
          </Typography>
          
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <SettingsIcon sx={{ mr: 1, color: 'primary.main' }} />
                    <Typography variant="h6">Налаштування</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Налаштування системи та довідники
                  </Typography>
                  <Buttons.Custom
                    type="primary"
                    text="Відкрити налаштування"
                    onClick={() => window.location.href = '/settings'}
                    size="small"
                  />
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>}
          </Box>
        )}

      </Container>
      <VersionFooter />
      </Box>
    </ErrorBoundary>
  );
} 
