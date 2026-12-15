'use client';
import { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Paper,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  useMediaQuery,
  FormControlLabel,
  Switch,
  Divider,
  CircularProgress,
  Radio,
  RadioGroup,
  FormControl,
  Select,
  MenuItem,
  Checkbox,
  InputLabel
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { Buttons } from './buttons';
import ConfirmDialog from './ConfirmDialog';
import InputAdornment from '@mui/material/InputAdornment';
import { UserPermissions } from '@/app/types';
import { TOOL_CATEGORIES, ALL_TOOL_KEYS, ToolKey } from '@/app/lib/tools-permissions';
import { syncShipmentsLegacyFlag } from '@/app/lib/shipments-permissions';
import { useNotificationContext } from '../contexts/NotificationContext';
import { formatDate } from '../lib/date-utils';
import { resolveUserRoles } from '@/lib/user-roles';

type UserRole = string;

interface Role {
  _id: string;
  name: string;
  displayName: string;
  description: string;
  permissions: any;
  isSystem: boolean;
}

interface User {
  _id: string;
  name: string;
  email: string;
  phone: string;
  roles: string[];
  role?: string;
  permissions: UserPermissions;
  active: boolean;
  createdAt: string;
}

export default function UsersList() {
  const { showNotification } = useNotificationContext();
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    type?: 'warning' | 'info' | 'error';
  }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'warning'
  });
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    roles: ['admin'] as string[],
    permissions: {
      catalog: true,
      catalogEdit: false,
      carsDonors: true,
      carsDonorsEdit: false,
      carsRestored: true,
      createRestored: false, // Дозвіл на створення карток автомобілів на продаж
      admin: false,
      users: false,
      reports: false,
      settings: false,
      tools: false,
      profile: true,
      manageRoles: false,
      telegram: false,
      incoming: false,
      incomingEdit: false,
      shipments: false,
      shipmentsView: false,
      shipmentsEdit: false,
      shipmentsViewScope: 'all',
      sales: false,
      salesView: false,
      salesEdit: false,
      toolsAccess: null as any
    }
  });

  const isMobile = useMediaQuery('(max-width:600px)');

  // Функція для автоматичного налаштування дозволів залежно від ролі
  const updatePermissionsByRole = (roleName: UserRole): any => {
    const defaultPermissions: any = {
      catalog: true,
      catalogEdit: false,
      carsDonors: true,
      carsDonorsEdit: false,
      carsRestored: true,
      createRestored: false,
      admin: false,
      users: false,
      reports: false,
      settings: false,
      tools: false,
      profile: true,
      manageRoles: false,
      telegram: false,
      incoming: false,
      incomingEdit: false,
      shipments: false,
      shipmentsView: false,
      shipmentsEdit: false,
      shipmentsViewScope: 'all',
      sales: false,
      salesView: false,
      salesEdit: false,
      toolsAccess: null
    };

    // Спочатку перевіряємо, чи є роль у списку завантажених ролей
    const role = roles.find(r => r.name === roleName);
    if (role && !role.isSystem) {
      // Якщо роль не системна, використовуємо дозволи з ролі
      return {
        ...defaultPermissions,
        catalog: role.permissions.catalog ?? defaultPermissions.catalog,
        catalogEdit: role.permissions.catalogEdit ?? defaultPermissions.catalogEdit,
        carsDonors: role.permissions.carsDonors ?? role.permissions.cars ?? defaultPermissions.carsDonors,
        carsDonorsEdit: role.permissions.carsDonorsEdit ?? defaultPermissions.carsDonorsEdit,
        carsRestored: role.permissions.carsRestored ?? role.permissions.cars ?? defaultPermissions.carsRestored,
        createRestored: role.permissions.createRestored ?? defaultPermissions.createRestored,
        admin: role.permissions.admin ?? defaultPermissions.admin,
        users: role.permissions.users ?? defaultPermissions.users,
        reports: role.permissions.reports ?? defaultPermissions.reports,
        settings: role.permissions.settings ?? defaultPermissions.settings,
        tools: role.permissions.tools ?? defaultPermissions.tools,
        toolsAccess: role.permissions.toolsAccess ?? defaultPermissions.toolsAccess,
        profile: role.permissions.profile ?? defaultPermissions.profile,
        manageRoles: role.permissions.manageRoles ?? defaultPermissions.manageRoles,
        telegram: role.permissions.telegram ?? defaultPermissions.telegram,
        incoming: role.permissions.incoming ?? defaultPermissions.incoming,
        incomingEdit: role.permissions.incomingEdit ?? defaultPermissions.incomingEdit,
        shipments: role.permissions.shipments ?? defaultPermissions.shipments,
        shipmentsView: role.permissions.shipmentsView ?? defaultPermissions.shipmentsView,
        shipmentsEdit: role.permissions.shipmentsEdit ?? defaultPermissions.shipmentsEdit,
        shipmentsViewScope: role.permissions.shipmentsViewScope ?? defaultPermissions.shipmentsViewScope,
        sales: role.permissions.sales ?? defaultPermissions.sales,
        salesView: role.permissions.salesView ?? defaultPermissions.salesView,
        salesEdit: role.permissions.salesEdit ?? defaultPermissions.salesEdit
      };
    }

    // Для системних ролей використовуємо стару логіку
    switch (roleName) {
      case 'superadmin':
      case 'super-admin':
        return {
          ...defaultPermissions,
          catalogEdit: true,
          carsDonorsEdit: true,
          createRestored: true,
          admin: true,
          users: true,
          reports: true,
          settings: true,
          tools: true,
          manageRoles: true,
          telegram: true,
          incoming: true,
          incomingEdit: true,
          shipments: true,
          shipmentsView: true,
          shipmentsEdit: true,
          shipmentsViewScope: 'all',
          sales: true,
          salesView: true,
          salesEdit: true
        };
      case 'admin':
        return {
          ...defaultPermissions,
          catalogEdit: true,
          carsDonorsEdit: true,
          createRestored: true,
          admin: true,
          users: true,
          reports: true,
          tools: true,
          telegram: true,
          incoming: true,
          incomingEdit: true,
          shipments: true,
          shipmentsView: true,
          shipmentsEdit: true,
          shipmentsViewScope: 'all',
          sales: true,
          salesView: true,
          salesEdit: true
        };
      case 'manager':
        return {
          ...defaultPermissions,
          reports: true
        };
      case 'owner':
        return {
          ...defaultPermissions,
          admin: true,
          reports: true,
          settings: true,
          incoming: true,
          incomingEdit: true,
          shipments: true,
          shipmentsView: true,
          shipmentsEdit: true,
          shipmentsViewScope: 'all',
          sales: true,
          salesView: true,
          salesEdit: true
        };
      default:
        return defaultPermissions;
    }
  };

  // Об'єднує пресети кількох ролей (для кнопки «Скинути до значень за замовчуванням»)
  const mergeRolePermissions = (roleNames: string[]): any => {
    const presets = roleNames.map((name) => updatePermissionsByRole(name));
    if (presets.length === 0) {
      return updatePermissionsByRole('');
    }

    const merged: any = { ...presets[0] };

    // Булеві дозволи — об'єднання (OR) по всіх ролях
    Object.keys(merged).forEach((key) => {
      if (typeof merged[key] === 'boolean') {
        merged[key] = presets.some((p) => p[key] === true);
      }
    });

    // toolsAccess: null у будь-якій ролі = доступ до всіх інструментів
    const accessList = presets.map((p) => p.toolsAccess);
    if (accessList.some((a) => a === null || a === undefined)) {
      merged.toolsAccess = null;
    } else {
      const mergedAccess: Record<string, boolean> = {};
      accessList.forEach((a) => {
        if (a && typeof a === 'object') {
          Object.entries(a).forEach(([k, v]) => {
            mergedAccess[k] = mergedAccess[k] === true || v === true;
          });
        }
      });
      merged.toolsAccess = Object.keys(mergedAccess).length > 0 ? mergedAccess : null;
    }

    merged.shipmentsViewScope = presets.some((p) => p.shipmentsViewScope === 'all') ? 'all' : 'own';

    return merged;
  };

  const getRoleDisplayName = (roleName: string): string => {
    const role = roles.find((r) => r.name === roleName);
    return role ? role.displayName : roleName;
  };

  const getRoleChipColor = (roleName: string): 'error' | 'primary' | 'secondary' | 'warning' | 'default' => {
    switch (roleName) {
      case 'superadmin':
      case 'super-admin':
        return 'error';
      case 'admin':
        return 'primary';
      case 'manager':
        return 'secondary';
      case 'owner':
        return 'warning';
      default:
        return 'default';
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchRoles();
    // Отримуємо ID поточного користувача
    fetch('/api/users/verify', {
      method: 'GET',
      credentials: 'include',
    })
      .then(res => res.json())
      .then(data => {
        if (data.user?.userId) {
          setCurrentUserId(data.user.userId);
        }
      })
      .catch(() => {
        // Ігноруємо помилки
      });
  }, []);

  const fetchRoles = async () => {
    try {
      const response = await fetch('/api/roles');
      if (response.ok) {
        const data = await response.json();
        setRoles(data);
      } else {
        console.error('Помилка завантаження ролей:', response.status);
      }
    } catch (error) {
      console.error('Помилка завантаження ролей:', error);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch('/api/users');
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users);
      } else {
      }
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (user: User) => {
    setEditingUser(user);
    setFormData({
      name: user.name || '',
      email: user.email ?? '',
      phone: user.phone || '',
      password: '',
      roles: resolveUserRoles(user),
      permissions: {
        catalog: user.permissions.catalog ?? true,
        catalogEdit: (user.permissions as any).catalogEdit ?? false as any,
        carsDonors: user.permissions.carsDonors ?? true,
        carsDonorsEdit: (user.permissions as any).carsDonorsEdit ?? false,
        carsRestored: user.permissions.carsRestored ?? true,
        createRestored: user.permissions.createRestored ?? false,
        admin: user.permissions.admin ?? false,
        users: user.permissions.users ?? false,
        reports: user.permissions.reports ?? false,
        settings: user.permissions.settings ?? false,
        tools: (user.permissions as any).tools ?? false,
        toolsAccess: (user.permissions as any).toolsAccess ?? null,
        profile: user.permissions.profile ?? true,
        manageRoles: user.permissions.manageRoles ?? false,
        telegram: user.permissions.telegram ?? false,
        incoming: (user.permissions as any).incoming ?? false,
        incomingEdit: (user.permissions as any).incomingEdit ?? false,
        shipments: (user.permissions as any).shipments ?? false,
        shipmentsView: (user.permissions as any).shipmentsView ?? false,
        shipmentsEdit: (user.permissions as any).shipmentsEdit ?? false,
        shipmentsViewScope: (user.permissions as any).shipmentsViewScope ?? 'all',
        sales: (user.permissions as any).sales ?? false,
        salesView: (user.permissions as any).salesView ?? false,
        salesEdit: (user.permissions as any).salesEdit ?? false
      } as any
    });
    setOpenDialog(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      
      const url = editingUser ? `/api/users/${editingUser._id}` : '/api/users';
      const method = editingUser ? 'PUT' : 'POST';
      const payload = {
        ...formData,
        permissions: syncShipmentsLegacyFlag({ ...formData.permissions })
      };
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      

      if (response.ok) {
        setOpenDialog(false);
        setEditingUser(null);
        setFormData({
          name: '',
          email: '',
          phone: '',
          password: '',
          roles: ['admin'],
          permissions: {
            catalog: true,
            catalogEdit: false,
            carsDonors: true,
            carsDonorsEdit: false,
            carsRestored: true,
            createRestored: false,
            admin: false,
            users: false,
            reports: false,
            settings: false,
            tools: false,
            profile: true,
            manageRoles: false,
            telegram: false,
            incoming: false,
            incomingEdit: false,
            shipments: false,
            shipmentsView: false,
            shipmentsEdit: false,
            shipmentsViewScope: 'all',
            sales: false,
            salesView: false,
            salesEdit: false,
            toolsAccess: null
          } as any
        });
        showNotification(
          editingUser ? 'Користувача успішно оновлено' : 'Користувача успішно створено',
          'success'
        );
        
        // Якщо оновлювали дозволи поточного користувача, показуємо інформаційне повідомлення
        if (editingUser && currentUserId && editingUser._id === currentUserId) {
          showNotification(
            'Дозволи змінено. Для застосування змін потрібно вийти і увійти знову.',
            'info',
            10000 // Показуємо 10 секунд
          );
        } else if (editingUser) {
          // Якщо оновлювали іншого користувача, також показуємо повідомлення
          showNotification(
            'Дозволи користувача оновлено. Користувачу потрібно вийти і увійти знову для застосування змін.',
            'info',
            8000
          );
        }
        
        fetchUsers();
      } else {
        const errorData = await response.json();
        showNotification('Помилка збереження: ' + errorData.error, 'error');
      }
    } catch (error) {
      showNotification('Мережева помилка при збереженні користувача', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (userId: string) => {
    setConfirmDialog({
      open: true,
      title: 'Видалити користувача',
      message: 'Ви впевнені, що хочете видалити цього користувача? Цю дію неможливо скасувати.',
      onConfirm: async () => {
        try {
          const response = await fetch(`/api/users/${userId}`, {
            method: 'DELETE',
          });

          if (response.ok) {
            showNotification('Користувача успішно видалено', 'success');
            fetchUsers();
          } else {
            const errorData = await response.json();
            showNotification('Помилка: ' + errorData.error, 'error');
          }
        } catch (error) {
          showNotification('Мережева помилка', 'error');
        }
      },
      type: 'error'
    });
  };

  const handleToggleActive = async (userId: string, currentActive: boolean) => {
    const action = currentActive ? 'деактивувати' : 'активувати';
    setConfirmDialog({
      open: true,
      title: `${action.charAt(0).toUpperCase() + action.slice(1)} користувача`,
      message: `Ви впевнені, що хочете ${action} цього користувача?`,
      onConfirm: async () => {
        try {
          const response = await fetch(`/api/users/${userId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ active: !currentActive }),
          });

          if (response.ok) {
            showNotification(
              `Користувача успішно ${currentActive ? 'деактивовано' : 'активовано'}`,
              'success'
            );
            fetchUsers();
          } else {
            const errorData = await response.json();
            showNotification('Помилка: ' + errorData.error, 'error');
          }
        } catch (error) {
          showNotification('Мережева помилка', 'error');
        }
      },
      type: currentActive ? 'warning' : 'info'
    });
  };

  // Допоміжні функції для вибору конкретних інструментів
  const isToolChecked = (toolKey: ToolKey): boolean => {
    const permissions: any = formData.permissions;
    if (!permissions?.tools) return false;
    // toolsAccess = null/undefined означає доступ до всіх інструментів
    if (permissions.toolsAccess === null || permissions.toolsAccess === undefined) return true;
    return permissions.toolsAccess[toolKey] === true;
  };

  const handleToolToggle = (toolKey: ToolKey, checked: boolean) => {
    const permissions: any = formData.permissions;
    // Матеріалізуємо повну мапу з поточного ефективного стану
    const currentAccess = permissions.toolsAccess ?? {};
    const nextAccess: Record<string, boolean> = {};
    ALL_TOOL_KEYS.forEach((key) => {
      nextAccess[key] = currentAccess[key] !== undefined ? currentAccess[key] === true : true;
    });
    nextAccess[toolKey] = checked;

    const allUnchecked = ALL_TOOL_KEYS.every((key) => nextAccess[key] !== true);
    const anyChecked = ALL_TOOL_KEYS.some((key) => nextAccess[key] === true);

    setFormData({
      ...formData,
      permissions: {
        ...permissions,
        toolsAccess: nextAccess,
        tools: anyChecked ? true : permissions.tools
      } as any
    });
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h5">Користувачі</Typography>
        <Buttons.Custom
          type="add"
          text=""
          onClick={() => {
            setEditingUser(null);
            setFormData({
              name: '',
              email: '',
              phone: '',
              password: '',
              roles: ['admin'],
              permissions: {
                catalog: true,
                catalogEdit: false,
                carsDonors: true,
                carsDonorsEdit: false,
                carsRestored: true,
                createRestored: false,
                admin: false,
                users: false,
                reports: false,
                settings: false,
                tools: false,
                profile: true,
                manageRoles: false,
                telegram: false,
                incoming: false,
                incomingEdit: false,
                shipments: false,
                shipmentsView: false,
                shipmentsEdit: false,
                sales: false,
                salesView: false,
                salesEdit: false,
                toolsAccess: null
              } as any
            });
            setOpenDialog(true);
          }}
          icon={<PersonAddIcon />}
          sx={{ 
            bgcolor: '#1976d2', 
            color: 'white',
            minWidth: 'auto',
            width: 48,
            height: 48,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 0,
            '& .MuiButton-startIcon': {
              margin: 0,
              marginRight: 0,
              marginLeft: 0
            },
            '& .MuiSvgIcon-root': {
              fontSize: 24,
              margin: 0
            },
            '&:hover': {
              bgcolor: '#1565c0',
              transform: 'scale(1.05)',
              transition: 'all 0.2s ease-in-out'
            }
          }}
        />
      </Box>
      {isMobile ? (
        <List>
          {users.map((user) => (
            <Paper key={user._id} sx={{ mb: 2, p: 2, width: '100%', maxWidth: 600, mx: 'auto' }}>
              <ListItem alignItems="flex-start" disableGutters>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="subtitle1" fontWeight={600}>{user.name}</Typography>
                  <Typography variant="body2" color="text.secondary">{user.phone}</Typography>
                  {user.email && (
                    <Typography variant="body2" color="text.secondary">{user.email}</Typography>
                  )}
                  <Typography variant="caption" color="text.secondary" sx={{ ml: 2 }}>
                    {formatDate(user.createdAt)}
                  </Typography>
                </Box>
                                 <Box sx={{ display: 'flex', gap: 1, flexDirection: 'column', alignItems: 'flex-end' }}>
                   <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                     {resolveUserRoles(user).map((roleName) => (
                       <Chip
                         key={roleName}
                         label={getRoleDisplayName(roleName)}
                         color={getRoleChipColor(roleName)}
                         size="small"
                       />
                     ))}
                     <Chip
                       label={user.active ? 'Активний' : 'Неактивний'}
                       color={user.active ? 'success' : 'default'}
                       size="small"
                     />
                   </Box>
                   <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
                     {user.permissions.catalog === true && <Chip label="Каталог" size="small" variant="outlined" />}
                     {user.permissions.carsDonors === true && <Chip label="Донори" size="small" variant="outlined" />}
                     {user.permissions.carsRestored === true && <Chip label="На продаж" size="small" variant="outlined" />}
                     {user.permissions.admin === true && <Chip label="Адмін" size="small" variant="outlined" />}
                     {user.permissions.users === true && <Chip label="Користувачі" size="small" variant="outlined" />}
                     {user.permissions.reports === true && <Chip label="Звіти" size="small" variant="outlined" />}
                     {(user.permissions as any).tools === true && <Chip label="Інструменти" size="small" variant="outlined" />}
                     {(user.permissions as any).incoming === true && <Chip label="Надходження" size="small" variant="outlined" />}
                     {((user.permissions as any).shipments || (user.permissions as any).shipmentsView || (user.permissions as any).shipmentsEdit) ? <Chip label="Відправки" size="small" variant="outlined" /> : null}
                     {(user.permissions as any).sales === true || (user.permissions as any).salesView === true || (user.permissions as any).salesEdit === true ? <Chip label="Продажі" size="small" variant="outlined" /> : null}
                   </Box>
                   <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5 }}>
                     <IconButton onClick={() => handleEdit(user)} size="small">
                       <EditIcon />
                     </IconButton>
                     <IconButton 
                       onClick={() => handleToggleActive(user._id, user.active)} 
                       size="small" 
                       color={user.active ? 'warning' : 'success'}
                       title={user.active ? 'Деактивувати' : 'Активувати'}
                     >
                       {user.active ? <BlockIcon /> : <CheckCircleIcon />}
                     </IconButton>
                     <IconButton onClick={() => handleDelete(user._id)} size="small" color="error">
                       <DeleteIcon />
                     </IconButton>
                   </Box>
                 </Box>
              </ListItem>
            </Paper>
          ))}
        </List>
      ) : (
        <Paper>
          <List>
            {users.map((user) => (
              <ListItem key={user._id} divider>
                <ListItemText
                  primary={
                    <Box>
                      <Typography variant="subtitle1" fontWeight={600}>{user.name}</Typography>
                       <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                         <Typography component="span" variant="body2" color="text.secondary">{user.phone}</Typography>
                         {user.email && (
                           <Typography component="span" variant="body2" color="text.secondary">• {user.email}</Typography>
                         )}
                         {resolveUserRoles(user).map((roleName) => (
                           <Chip
                             key={roleName}
                             label={getRoleDisplayName(roleName)}
                             color={getRoleChipColor(roleName)}
                             size="small"
                           />
                         ))}
                         <Chip
                           label={user.active ? 'Активний' : 'Неактивний'}
                           color={user.active ? 'success' : 'default'}
                           size="small"
                         />
                         <Typography component="span" variant="caption" color="text.secondary">
                           {formatDate(user.createdAt)}
                         </Typography>
                       </Box>
                       <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
                         {user.permissions.catalog === true && <Chip label="Каталог" size="small" variant="outlined" />}
                         {user.permissions.carsDonors === true && <Chip label="Донори" size="small" variant="outlined" />}
                         {user.permissions.carsRestored === true && <Chip label="На продаж" size="small" variant="outlined" />}
                         {user.permissions.admin === true && <Chip label="Адмін" size="small" variant="outlined" />}
                         {user.permissions.users === true && <Chip label="Користувачі" size="small" variant="outlined" />}
                         {user.permissions.reports === true && <Chip label="Звіти" size="small" variant="outlined" />}
                         {(user.permissions as any).tools === true && <Chip label="Інструменти" size="small" variant="outlined" />}
                         {(user.permissions as any).incoming === true && <Chip label="Надходження" size="small" variant="outlined" />}
                         {((user.permissions as any).shipments || (user.permissions as any).shipmentsView || (user.permissions as any).shipmentsEdit) ? <Chip label="Відправки" size="small" variant="outlined" /> : null}
                         {(user.permissions as any).sales === true || (user.permissions as any).salesView === true || (user.permissions as any).salesEdit === true ? <Chip label="Продажі" size="small" variant="outlined" /> : null}
                       </Box>
                    </Box>
                  }
                />
                <ListItemSecondaryAction>
                  <IconButton onClick={() => handleEdit(user)} size="small">
                    <EditIcon />
                  </IconButton>
                  <IconButton 
                    onClick={() => handleToggleActive(user._id, user.active)} 
                    size="small" 
                    color={user.active ? 'warning' : 'success'}
                    title={user.active ? 'Деактивувати' : 'Активувати'}
                  >
                    {user.active ? <BlockIcon /> : <CheckCircleIcon />}
                  </IconButton>
                  <IconButton onClick={() => handleDelete(user._id)} size="small" color="error">
                    <DeleteIcon />
                  </IconButton>
                </ListItemSecondaryAction>
              </ListItem>
            ))}
          </List>
        </Paper>
      )}
      <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="lg" fullWidth>
        <DialogTitle>
          {editingUser ? 'Редагувати користувача' : 'Додати користувача'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }}>
            <TextField
              fullWidth
              label="Ім'я"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              margin="normal"
            />
            <TextField
              fullWidth
              label="Email (необов'язково)"
              value={formData.email ?? ''}
              onChange={(e) => setFormData({ ...formData, email: e.target.value || '' })}
              margin="normal"
              type="text"
              inputProps={{
                pattern: formData.email ? '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$' : undefined
              }}
            />
            <TextField
              fullWidth
              label="Телефон"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              margin="normal"
              inputProps={{ maxLength: 10 }}
            />
            <TextField
              fullWidth
              label="Пароль"
              type={showPassword ? "text" : "password"}
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              margin="normal"
              helperText={editingUser ? 'Залиште порожнім, щоб не змінювати' : ''}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowPassword(!showPassword)}
                      edge="end"
                    >
                      {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <FormControl fullWidth margin="normal">
              <InputLabel>Ролі</InputLabel>
              <Select
                multiple
                value={formData.roles}
                onChange={(e) => {
                  const value = e.target.value;
                  setFormData({
                    ...formData,
                    roles: typeof value === 'string' ? value.split(',') : value
                  });
                }}
                label="Ролі"
                renderValue={(selected) => (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {(selected as string[]).map((roleName) => (
                      <Chip
                        key={roleName}
                        label={getRoleDisplayName(roleName)}
                        size="small"
                      />
                    ))}
                  </Box>
                )}
              >
                {roles.length === 0 ? (
                  <MenuItem disabled>Завантаження ролей...</MenuItem>
                ) : (
                  roles.map((role) => (
                    <MenuItem key={role._id} value={role.name}>
                      <Checkbox checked={formData.roles.includes(role.name)} />
                      <ListItemText primary={role.displayName} secondary={role.description} />
                    </MenuItem>
                  ))
                )}
              </Select>
            </FormControl>
            
            <Divider sx={{ my: 2 }} />
            <Typography variant="h6" sx={{ mb: 2 }}>Дозволи</Typography>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {/* Каталог запчастин */}
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
                  Каталог запчастин
                </Typography>
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.permissions.catalog ?? false}
                      onChange={(e) => setFormData({
                        ...formData,
                        permissions: { ...formData.permissions, catalog: e.target.checked }
                      })}
                    />
                  }
                  label="Перегляд каталогу"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={(formData.permissions as any).catalogEdit ?? false}
                      onChange={(e) => setFormData({
                        ...formData,
                        permissions: { ...formData.permissions, catalogEdit: e.target.checked } as any
                      })}
                    />
                  }
                  label="Редагувати каталог"
                />
              </Box>

              {/* Автомобілі */}
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
                  Автомобілі
                </Typography>
                <Box sx={{ pl: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.carsDonors ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, carsDonors: e.target.checked }
                        })}
                      />
                    }
                    label="Донори"
                  />
                  <Box sx={{ pl: 2 }}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={formData.permissions.carsDonorsEdit ?? false}
                          onChange={(e) => setFormData({
                            ...formData,
                            permissions: { ...formData.permissions, carsDonorsEdit: e.target.checked }
                          })}
                      />
                    }
                      label="Редагування донорів"
                    />
                  </Box>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.carsRestored ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, carsRestored: e.target.checked }
                        })}
                      />
                    }
                    label="На продаж"
                  />
                  <Box sx={{ pl: 2 }}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={formData.permissions.createRestored ?? false}
                          onChange={(e) => setFormData({
                            ...formData,
                            permissions: { ...formData.permissions, createRestored: e.target.checked }
                          })}
                        />
                      }
                      label="Додавання авто"
                    />
                  </Box>
                </Box>
              </Box>
              
              {/* Надходження */}
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
                  Надходження
                </Typography>
                <Box sx={{ pl: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.incoming ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, incoming: e.target.checked }
                        })}
                      />
                    }
                    label="Перегляд надходжень"
                  />
                  <Box sx={{ pl: 2 }}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={formData.permissions.incomingEdit ?? false}
                          onChange={(e) => setFormData({
                            ...formData,
                            permissions: { ...formData.permissions, incomingEdit: e.target.checked }
                          })}
                        />
                      }
                      label="Редагування надходжень"
                    />
                  </Box>
                </Box>
              </Box>
              
              {/* Відправки */}
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
                  Відправки
                </Typography>
                <Box sx={{ pl: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.shipmentsView ?? false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const nextView = checked;
                          const nextEdit = checked ? false : formData.permissions.shipmentsEdit;
                          setFormData({
                            ...formData,
                            permissions: syncShipmentsLegacyFlag({
                              ...formData.permissions,
                              shipmentsView: nextView,
                              shipmentsEdit: nextEdit
                            })
                          });
                        }}
                      />
                    }
                    label="Перегляд відправок"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.shipmentsEdit ?? false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const nextEdit = checked;
                          const nextView = checked ? false : formData.permissions.shipmentsView;
                          setFormData({
                            ...formData,
                            permissions: syncShipmentsLegacyFlag({
                              ...formData.permissions,
                              shipmentsEdit: nextEdit,
                              shipmentsView: nextView
                            })
                          });
                        }}
                      />
                    }
                    label="Редагування відправок"
                  />
                  {/* Область видимості відправлень */}
                  {(formData.permissions.shipmentsView || formData.permissions.shipmentsEdit) && (
                    <Box sx={{ pl: 2, mt: 1 }}>
                      <Typography variant="body2" sx={{ mb: 1, fontWeight: 'medium' }}>
                        Область видимості:
                      </Typography>
                      <FormControl component="fieldset">
                        <RadioGroup
                          value={formData.permissions.shipmentsViewScope || 'all'}
                          onChange={(e) => {
                            setFormData({
                              ...formData,
                              permissions: { 
                                ...formData.permissions, 
                                shipmentsViewScope: e.target.value
                              }
                            });
                          }}
                          sx={{ flexDirection: 'row' }}
                        >
                          <FormControlLabel 
                            value="own" 
                            control={<Radio size="small" />} 
                            label="Лише свої" 
                          />
                          <FormControlLabel 
                            value="all" 
                            control={<Radio size="small" />} 
                            label="Всі" 
                          />
                        </RadioGroup>
                      </FormControl>
                    </Box>
                  )}
                </Box>
              </Box>
              
              {/* Продажі */}
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
                  Продажі
                </Typography>
                <Box sx={{ pl: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.salesView ?? false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFormData({
                            ...formData,
                            permissions: { 
                              ...formData.permissions, 
                              salesView: checked,
                              salesEdit: checked ? false : formData.permissions.salesEdit // Вимкнути редагування, якщо включено перегляд
                            }
                          });
                        }}
                      />
                    }
                    label="Перегляд продажів"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.salesEdit ?? false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFormData({
                            ...formData,
                            permissions: { 
                              ...formData.permissions, 
                              salesEdit: checked,
                              salesView: checked ? false : formData.permissions.salesView // Вимкнути перегляд, якщо включено редагування
                            }
                          });
                        }}
                      />
                    }
                    label="Редагування продажів"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.sales ?? false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFormData({
                            ...formData,
                            permissions: { 
                              ...formData.permissions, 
                              sales: checked,
                              salesView: checked ? true : formData.permissions.salesView,
                              salesEdit: checked ? true : formData.permissions.salesEdit
                            }
                          });
                        }}
                      />
                    }
                    label="Повний доступ до продажів"
                  />
                </Box>
              </Box>
              
              {/* Системні дозволи */}
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
                  Системні дозволи
                </Typography>
                <Box sx={{ pl: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.admin ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, admin: e.target.checked }
                        })}
                      />
                    }
                    label="Адмін панель"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.users ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, users: e.target.checked }
                        })}
                      />
                    }
                    label="Управління користувачами"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.reports ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, reports: e.target.checked }
                        })}
                      />
                    }
                    label="Звіти"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.settings ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, settings: e.target.checked }
                        })}
                      />
                    }
                    label="Налаштування"
                  />
                  <Box>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={formData.permissions.tools ?? false}
                          onChange={(e) => setFormData({
                            ...formData,
                            permissions: {
                              ...formData.permissions,
                              tools: e.target.checked,
                              toolsAccess: e.target.checked ? formData.permissions.toolsAccess : null
                            }
                          })}
                        />
                      }
                      label="Інструменти"
                    />
                    {formData.permissions.tools && (
                      <Box sx={{ pl: 3, display: 'flex', flexDirection: 'column', gap: 1.5, mt: 1 }}>
                        {TOOL_CATEGORIES.map((category) => (
                          <Box key={category.key}>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                              {category.label}
                            </Typography>
                            {category.tools.map((tool) => (
                              <FormControlLabel
                                key={tool.key}
                                sx={{ display: 'block' }}
                                control={
                                  <Switch
                                    size="small"
                                    checked={isToolChecked(tool.key)}
                                    onChange={(e) => handleToolToggle(tool.key, e.target.checked)}
                                  />
                                }
                                label={tool.label}
                              />
                            ))}
                          </Box>
                        ))}
                        <Box sx={{ mt: 1 }}>
                          <Buttons.Custom
                            type="secondary"
                            text="Усі інструменти"
                            size="small"
                            onClick={() => setFormData({
                              ...formData,
                              permissions: { ...formData.permissions, tools: true, toolsAccess: null } as any
                            })}
                          />
                        </Box>
                      </Box>
                    )}
                  </Box>
                </Box>
              </Box>
              {/* Користувацькі дозволи */}
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>
                  Користувацькі дозволи
                </Typography>
                <Box sx={{ pl: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.profile ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, profile: e.target.checked }
                        })}
                      />
                    }
                    label="Профіль"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.manageRoles ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, manageRoles: e.target.checked }
                        })}
                      />
                    }
                    label="Управління ролями"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={formData.permissions.telegram ?? false}
                        onChange={(e) => setFormData({
                          ...formData,
                          permissions: { ...formData.permissions, telegram: e.target.checked }
                        })}
                      />
                    }
                    label="Telegram"
                  />
                </Box>
              </Box>
            </Box>
            
            <Box sx={{ mt: 2, display: 'flex', justifyContent: 'center' }}>
              <Buttons.Custom
                type="secondary"
                text="Скинути до значень за замовчуванням"
                size="small"
                onClick={() => setFormData({
                  ...formData,
                  permissions: mergeRolePermissions(formData.roles)
                })}
              />
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Buttons.Cancel 
            onClick={() => setOpenDialog(false)}
          />
          <Buttons.Save 
            onClick={handleSave}
            loading={saving}
            disabled={saving}
          />
        </DialogActions>
      </Dialog>
      
      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog({ ...confirmDialog, open: false })}
        onConfirm={() => {
          confirmDialog.onConfirm();
          setConfirmDialog({ ...confirmDialog, open: false });
        }}
        title={confirmDialog.title}
        message={confirmDialog.message}
        type={confirmDialog.type}
      />
    </Box>
  );
} 
