'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  CircularProgress,
  Alert,
  Card,
  CardContent,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItem,
  ListItemText,
  Divider,
  Chip,
  IconButton,
  Tooltip,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HistoryIcon from '@mui/icons-material/History';
import RefreshIcon from '@mui/icons-material/Refresh';
import PhoneAndroidIcon from '@mui/icons-material/PhoneAndroid';
import ComputerIcon from '@mui/icons-material/Computer';
import TabletIcon from '@mui/icons-material/Tablet';
import CloseIcon from '@mui/icons-material/Close';
import SyncIcon from '@mui/icons-material/Sync';
import { formatDateTime } from '../lib/date-utils';

interface User {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  role: string;
  lastLoginAt: string;
  createdAt: string;
  active: boolean;
  isCurrentUser?: boolean;
}

interface UsersResponse {
  users: User[];
  total: number;
}

interface Activity {
  _id: string;
  path: string;
  method: string;
  query: any;
  timestamp: string;
  ip?: string;
  userAgent?: string;
}

interface ActivityResponse {
  activities: Activity[];
}

export default function ActiveUsersList() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/users/active', {
        method: 'GET',
        credentials: 'include',
      });

      if (response.ok) {
        const data: UsersResponse = await response.json();
        // Сортуємо: спочатку активні, потім неактивні
        const sortedUsers = data.users.sort((a, b) => {
          const aActive = a.active && (a.lastLoginAt || a.isCurrentUser);
          const bActive = b.active && (b.lastLoginAt || b.isCurrentUser);
          
          if (aActive && !bActive) return -1;
          if (!aActive && bActive) return 1;
          return 0;
        });
        setUsers(sortedUsers);
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Помилка завантаження користувачів');
      }
    } catch (err) {
      setError('Мережева помилка');
    } finally {
      setLoading(false);
    }
  };

  const fetchActivities = async (userId: string) => {
    setActivitiesLoading(true);
    setActivitiesError(null);

    try {
      const response = await fetch(`/api/users/activity?userId=${userId}`, {
        method: 'GET',
        credentials: 'include',
      });

      if (response.ok) {
        const data: ActivityResponse = await response.json();
        setActivities(data.activities);
      } else {
        const errorData = await response.json();
        setActivitiesError(errorData.error || 'Помилка завантаження активності');
      }
    } catch (err) {
      setActivitiesError('Мережева помилка при завантаженні активності');
    } finally {
      setActivitiesLoading(false);
    }
  };

  const handleUserClick = async (user: User) => {
    setSelectedUser(user);
    setDialogOpen(true);
    setActivities([]);
    await fetchActivities(user._id);
  };

  const handleRefresh = () => {
    if (selectedUser) {
      fetchActivities(selectedUser._id);
    }
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setSelectedUser(null);
    setActivities([]);
    setActivitiesError(null);
    setAutoRefresh(false);
  };

  // Автоматичне оновлення активності
  useEffect(() => {
    if (!dialogOpen || !selectedUser || !autoRefresh) return;

    const interval = setInterval(() => {
      if (selectedUser) {
        fetchActivities(selectedUser._id);
      }
    }, 5000); // Оновлюємо кожні 5 секунд

    return () => clearInterval(interval);
  }, [dialogOpen, selectedUser?._id, autoRefresh]);

  // Функція для парсингу userAgent та визначення пристрою
  const parseDeviceInfo = (userAgent?: string) => {
    if (!userAgent) return { type: 'unknown', icon: <ComputerIcon />, name: 'Невідомо' };

    const ua = userAgent.toLowerCase();
    
    // Визначаємо тип пристрою
    let deviceType: 'mobile' | 'tablet' | 'desktop' = 'desktop';
    let deviceIcon = <ComputerIcon />;
    let deviceName = 'Комп\'ютер';

    if (/mobile|android|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua)) {
      deviceType = 'mobile';
      deviceIcon = <PhoneAndroidIcon />;
      deviceName = 'Мобільний';
    } else if (/tablet|ipad|playbook|silk/i.test(ua)) {
      deviceType = 'tablet';
      deviceIcon = <TabletIcon />;
      deviceName = 'Планшет';
    }

    // Визначаємо браузер
    let browser = 'Невідомо';
    if (ua.includes('chrome') && !ua.includes('edg')) browser = 'Chrome';
    else if (ua.includes('firefox')) browser = 'Firefox';
    else if (ua.includes('safari') && !ua.includes('chrome')) browser = 'Safari';
    else if (ua.includes('edg')) browser = 'Edge';
    else if (ua.includes('opera') || ua.includes('opr')) browser = 'Opera';

    // Визначаємо ОС
    let os = 'Невідомо';
    if (ua.includes('windows')) os = 'Windows';
    else if (ua.includes('mac')) os = 'macOS';
    else if (ua.includes('linux')) os = 'Linux';
    else if (ua.includes('android')) os = 'Android';
    else if (ua.includes('ios') || ua.includes('iphone') || ua.includes('ipad')) os = 'iOS';

    return {
      type: deviceType,
      icon: deviceIcon,
      name: deviceName,
      browser,
      os,
      full: `${deviceName} • ${os} • ${browser}`
    };
  };

  const getMethodColor = (method: string) => {
    switch (method.toUpperCase()) {
      case 'GET':
        return 'success';
      case 'POST':
        return 'primary';
      case 'PUT':
        return 'warning';
      case 'DELETE':
        return 'error';
      default:
        return 'default';
    }
  };

  // Функція для перетворення шляху в читабельну назву
  const getPathName = (path: string) => {
    const pathMap: { [key: string]: string } = {
      '/donors': 'Донори',
      '/restored': 'На продаж',
      '/catalog': 'Запчастини',
      '/incoming': 'Надходження',
      '/shipments': 'Відправки',
      '/sales': 'Продажі',
      '/admin': 'Адмін-панель',
      '/profile': 'Профіль',
      '/user': 'Панель користувача',
      '/telegram': 'Telegram',
      '/settings': 'Налаштування',
      '/login': 'Вхід',
    };

    // Перевіряємо точний збіг
    if (pathMap[path]) {
      return pathMap[path];
    }

    // Перевіряємо префікси для вкладених маршрутів
    for (const [route, name] of Object.entries(pathMap)) {
      if (path.startsWith(route)) {
        return name;
      }
    }

    // Якщо не знайдено, повертаємо оригінальний шлях
    return path;
  };



  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {error}
      </Alert>
    );
  }

  return (
    <Box>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <Typography variant="h5">
              Активні: <span style={{ color: 'success.main' }}>{users.filter(user => user.active && (user.lastLoginAt || user.isCurrentUser)).length}</span> з <span style={{ color: 'primary.main' }}>{users.length}</span>
            </Typography>
          </Box>
        </CardContent>
      </Card>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Користувач</TableCell>
              <TableCell>Останній вхід</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {users.map((user) => (
              <TableRow 
                key={user._id}
                onClick={() => handleUserClick(user)}
                sx={{ 
                  backgroundColor: user.isCurrentUser ? 'action.hover' : 'inherit',
                  cursor: 'pointer',
                  '&:hover': {
                    backgroundColor: user.isCurrentUser ? 'action.selected' : 'action.hover'
                  }
                }}
              >
                <TableCell>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CheckCircleIcon 
                      sx={{ 
                        fontSize: 20, 
                        color: (user.active && (user.lastLoginAt || user.isCurrentUser)) ? 'success.main' : 'grey.400'
                      }} 
                    />
                    <Typography variant="body2" fontWeight={user.isCurrentUser ? 'bold' : 'normal'}>
                      {user.name}
                    </Typography>
                  </Box>
                </TableCell>
                <TableCell>
                  <Typography variant="body2">
                    {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 
                     user.isCurrentUser ? 'Зараз активний' : 'Ніколи не входив'}
                  </Typography>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {users.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Typography variant="body1" color="text.secondary">
            Немає активних користувачів
          </Typography>
        </Box>
      )}

      {/* Діалог з історією активності */}
      <Dialog 
        open={dialogOpen} 
        onClose={() => {}} // Не закриваємо при кліку поза діалогом
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            minHeight: '400px'
          }
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <HistoryIcon />
              <Typography variant="h6">
                Історія активності: {selectedUser?.name}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Tooltip title={autoRefresh ? 'Вимкнути автооновлення' : 'Увімкнути автооновлення'}>
                <IconButton
                  onClick={() => setAutoRefresh(!autoRefresh)}
                  color={autoRefresh ? 'primary' : 'default'}
                  size="small"
                  sx={{ position: 'relative' }}
                >
                  <SyncIcon sx={{ 
                    animation: autoRefresh ? 'spin 2s linear infinite' : 'none',
                    '@keyframes spin': {
                      '0%': { transform: 'rotate(360deg)' },
                      '100%': { transform: 'rotate(0deg)' }
                    }
                  }} />
                  {autoRefresh && (
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        bgcolor: 'success.main',
                        border: '1px solid white'
                      }}
                    />
                  )}
                </IconButton>
              </Tooltip>
              <Tooltip title="Оновити дані">
                <span>
                  <IconButton onClick={handleRefresh} disabled={activitiesLoading} color="primary" size="small">
                    <RefreshIcon />
                  </IconButton>
                </span>
              </Tooltip>
              <IconButton
                onClick={handleCloseDialog}
                size="small"
                sx={{ ml: 1 }}
              >
                <CloseIcon />
              </IconButton>
            </Box>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ height: '400px', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
          {activitiesLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1 }}>
              <CircularProgress />
            </Box>
          ) : activitiesError ? (
            <Alert severity="error" sx={{ mb: 2 }}>
              {activitiesError}
            </Alert>
          ) : activities.length === 0 ? (
            <Box sx={{ textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1 }}>
              <Typography variant="body1" color="text.secondary">
                Немає записів активності
              </Typography>
            </Box>
          ) : (
            <List sx={{ flex: 1, overflow: 'auto' }}>
              {activities.map((activity, index) => {
                const deviceInfo = activity.userAgent ? parseDeviceInfo(activity.userAgent) : null;
                return (
                  <React.Fragment key={activity._id || index}>
                    <ListItem alignItems="flex-start">
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <Chip 
                              label={activity.method} 
                              size="small" 
                              color={getMethodColor(activity.method) as any}
                            />
                            <Typography variant="body1" component="span" sx={{ fontWeight: 'medium' }}>
                              {getPathName(activity.path)}
                            </Typography>
                            <Typography variant="caption" component="span" color="text.secondary" sx={{ ml: 1 }}>
                              ({activity.path})
                            </Typography>
                          </Box>
                        }
                      secondary={
                        <Box component="span" sx={{ mt: 1, display: 'block' }}>
                          <Typography variant="body2" component="span" color="text.secondary" sx={{ display: 'block' }}>
                            {formatDateTime(activity.timestamp)}
                          </Typography>
                          {deviceInfo && (
                            <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                              {deviceInfo.icon}
                              <Typography variant="caption" component="span" color="text.secondary">
                                {deviceInfo.full}
                              </Typography>
                            </Box>
                          )}
                          {activity.ip && (
                            <Typography variant="caption" component="span" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                              IP: {activity.ip}
                            </Typography>
                          )}
                          {Object.keys(activity.query || {}).length > 0 && (
                            <Typography variant="caption" component="span" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                              Параметри: {JSON.stringify(activity.query)}
                            </Typography>
                          )}
                        </Box>
                      }
                      />
                    </ListItem>
                    {index < activities.length - 1 && <Divider component="li" />}
                  </React.Fragment>
                );
              })}
            </List>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
