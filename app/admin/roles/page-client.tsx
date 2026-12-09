'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControlLabel,
  Switch,
  Chip,
  Alert,
  Divider,
  CircularProgress
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import SecurityIcon from '@mui/icons-material/Security';
import { TOOL_CATEGORIES, ALL_TOOL_KEYS, ToolKey } from '@/app/lib/tools-permissions';
import { syncShipmentsLegacyFlag } from '@/app/lib/shipments-permissions';

interface Role {
  _id: string;
  name: string;
  displayName: string;
  description: string;
  permissions: {
    catalog: boolean;
    catalogEdit: boolean;
    cars: boolean;
    carsDonors: boolean;
    carsRestored: boolean;
    createRestored: boolean;
    admin: boolean;
    users: boolean;
    reports: boolean;
    settings: boolean;
    tools: boolean;
    profile: boolean;
    manageRoles: boolean;
    telegram: boolean;
    incoming: boolean;
    incomingEdit: boolean;
    shipments: boolean;
    shipmentsView: boolean;
    shipmentsEdit: boolean;
    sales: boolean;
    salesView: boolean;
    salesEdit: boolean;
    toolsAccess?: Record<string, boolean> | null;
  };
  isSystem: boolean;
  createdAt: string;
}

interface FormData {
  name: string;
  displayName: string;
  description: string;
  permissions: {
    catalog: boolean;
    catalogEdit: boolean;
    cars: boolean;
    carsDonors: boolean;
    carsRestored: boolean;
    createRestored: boolean;
    admin: boolean;
    users: boolean;
    reports: boolean;
    settings: boolean;
    tools: boolean;
    profile: boolean;
    manageRoles: boolean;
    telegram: boolean;
    incoming: boolean;
    incomingEdit: boolean;
    shipments: boolean;
    shipmentsView: boolean;
    shipmentsEdit: boolean;
    sales: boolean;
    salesView: boolean;
    salesEdit: boolean;
    toolsAccess?: Record<string, boolean> | null;
  };
}

const defaultPermissions = {
  catalog: true,
  catalogEdit: false,
  cars: true,
  carsDonors: true,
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
};

export default function RolesPage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openDialog, setOpenDialog] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [formData, setFormData] = useState<FormData>({
    name: '',
    displayName: '',
    description: '',
    permissions: { ...defaultPermissions }
  });

  useEffect(() => {
    fetchRoles();
  }, []);

  const fetchRoles = async () => {
    try {
      const response = await fetch('/api/roles');
      if (response.ok) {
        const data = await response.json();
        setRoles(data);
      } else {
        setError('Помилка завантаження ролей');
      }
    } catch (error) {
      setError('Мережева помилка');
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setEditingRole(null);
    setFormData({
      name: '',
      displayName: '',
      description: '',
      permissions: { ...defaultPermissions }
    });
    setOpenDialog(true);
  };

  const handleEdit = (role: Role) => {
    setEditingRole(role);
    setFormData({
      name: role.name,
      displayName: role.displayName,
      description: role.description,
      permissions: {
        ...defaultPermissions,
        ...role.permissions,
        // Зберігаємо сумісність зі старими ролями, де cars може бути замість carsDonors/carsRestored
        carsDonors: role.permissions.carsDonors ?? role.permissions.cars ?? defaultPermissions.carsDonors,
        carsRestored: role.permissions.carsRestored ?? role.permissions.cars ?? defaultPermissions.carsRestored
      }
    });
    setOpenDialog(true);
  };

  const handleDelete = async (roleId: string) => {
    if (!confirm('Ви впевнені, що хочете видалити цю роль?')) return;

    try {
      const response = await fetch(`/api/roles/${roleId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        fetchRoles();
      } else {
        const data = await response.json();
        setError(data.error || 'Помилка видалення ролі');
      }
    } catch (error) {
      setError('Мережева помилка');
    }
  };

  const handleSave = async () => {
    try {
      const url = editingRole ? `/api/roles/${editingRole._id}` : '/api/roles';
      const method = editingRole ? 'PUT' : 'POST';
      const payload = {
        ...formData,
        permissions: syncShipmentsLegacyFlag({ ...formData.permissions })
      };

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        setOpenDialog(false);
        fetchRoles();
      } else {
        const data = await response.json();
        setError(data.error || 'Помилка збереження ролі');
      }
    } catch (error) {
      setError('Мережева помилка');
    }
  };

  const handlePermissionChange = (permission: Exclude<keyof typeof defaultPermissions, 'toolsAccess'>) => {
    setFormData(prev => {
      const nextPermissions = {
        ...prev.permissions,
        [permission]: !prev.permissions[permission]
      };

      // View/Edit відправок взаємовиключні, legacy shipments тримаємо в синхроні
      if (permission === 'shipmentsView' && nextPermissions.shipmentsView) {
        nextPermissions.shipmentsEdit = false;
      }
      if (permission === 'shipmentsEdit' && nextPermissions.shipmentsEdit) {
        nextPermissions.shipmentsView = false;
      }

      return {
        ...prev,
        permissions: syncShipmentsLegacyFlag(nextPermissions)
      };
    });
  };

  const isToolChecked = (toolKey: ToolKey): boolean => {
    const permissions = formData.permissions;
    if (!permissions.tools) return false;
    if (permissions.toolsAccess === null || permissions.toolsAccess === undefined) return true;
    return permissions.toolsAccess[toolKey] === true;
  };

  const handleToolToggle = (toolKey: ToolKey, checked: boolean) => {
    const permissions = formData.permissions;
    const currentAccess = permissions.toolsAccess ?? {};
    const nextAccess: Record<string, boolean> = {};
    ALL_TOOL_KEYS.forEach((key) => {
      nextAccess[key] = currentAccess[key] !== undefined ? currentAccess[key] === true : true;
    });
    nextAccess[toolKey] = checked;

    const allUnchecked = ALL_TOOL_KEYS.every((key) => nextAccess[key] !== true);
    const anyChecked = ALL_TOOL_KEYS.some((key) => nextAccess[key] === true);

    setFormData(prev => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        toolsAccess: nextAccess,
        tools: anyChecked ? true : prev.permissions.tools
      }
    }));
  };

  if (loading) {
    return (
      <Box sx={{ p: 3, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress size={32} />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <SecurityIcon sx={{ mr: 2, fontSize: 32 }} />
        <Typography variant="h4" component="h1">
          Управління ролями
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <Box sx={{ mb: 2 }}>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleAdd}
        >
          Додати роль
        </Button>
      </Box>

      <Paper>
        <List>
          {roles.map((role, index) => (
            <React.Fragment key={role._id}>
              <ListItem>
                <ListItemText
                  primary={
                    <Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                        <Typography variant="h6">{role.displayName}</Typography>
                        {role.isSystem && (
                          <Chip label="Системна" color="primary" size="small" />
                        )}
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        {role.description || 'Опис відсутній'}
                      </Typography>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                        {Object.entries(role.permissions).map(([key, value]) => (
                          value === true && (
                            <Chip
                              key={key}
                              label={key}
                              size="small"
                              variant="outlined"
                              color="default"
                            />
                          )
                        ))}
                      </Box>
                    </Box>
                  }
                />
                <ListItemSecondaryAction>
                  <IconButton
                    onClick={() => handleEdit(role)}
                    disabled={role.isSystem}
                    size="small"
                  >
                    <EditIcon />
                  </IconButton>
                  <IconButton
                    onClick={() => handleDelete(role._id)}
                    disabled={role.isSystem}
                    size="small"
                    color="error"
                  >
                    <DeleteIcon />
                  </IconButton>
                </ListItemSecondaryAction>
              </ListItem>
              {index < roles.length - 1 && <Divider />}
            </React.Fragment>
          ))}
        </List>
      </Paper>

      <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="lg" fullWidth>
        <DialogTitle>
          {editingRole ? 'Редагувати роль' : 'Додати роль'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }}>
            <TextField
              fullWidth
              label="Назва ролі (англійською)"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              margin="normal"
              disabled={editingRole?.isSystem}
            />
            <TextField
              fullWidth
              label="Відображувана назва"
              value={formData.displayName}
              onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
              margin="normal"
            />
            <TextField
              fullWidth
              label="Опис"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              margin="normal"
              multiline
              rows={3}
            />
            
            <Typography variant="h6" sx={{ mt: 3, mb: 2 }}>
              Дозволи
            </Typography>
            
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 2 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.catalog}
                    onChange={() => handlePermissionChange('catalog')}
                  />
                }
                label="Перегляд каталогу"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.catalogEdit || false}
                    onChange={() => handlePermissionChange('catalogEdit')}
                  />
                }
                label="Редагувати каталог"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.carsDonors ?? false}
                    onChange={() => handlePermissionChange('carsDonors')}
                  />
                }
                label="Донори"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.carsRestored ?? false}
                    onChange={() => handlePermissionChange('carsRestored')}
                  />
                }
                label="На продаж"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.createRestored || false}
                    onChange={() => handlePermissionChange('createRestored')}
                  />
                }
                label="Додавання авто"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.admin}
                    onChange={() => handlePermissionChange('admin')}
                  />
                }
                label="Адмін-панель"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.users}
                    onChange={() => handlePermissionChange('users')}
                  />
                }
                label="Управління користувачами"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.reports}
                    onChange={() => handlePermissionChange('reports')}
                  />
                }
                label="Звіти"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.settings}
                    onChange={() => handlePermissionChange('settings')}
                  />
                }
                label="Налаштування"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.profile}
                    onChange={() => handlePermissionChange('profile')}
                  />
                }
                label="Профіль користувача"
              />
              <Box sx={{ gridColumn: '1 / -1' }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.permissions.tools || false}
                      onChange={() => handlePermissionChange('tools')}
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
                        <Box sx={{ mt: 1 }}>
                          <Button
                            size="small"
                            variant="text"
                            onClick={() => setFormData(prev => ({
                              ...prev,
                              permissions: { ...prev.permissions, tools: true, toolsAccess: null }
                            }))}
                          >
                            Усі інструменти
                          </Button>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                )}
              </Box>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.manageRoles}
                    onChange={() => handlePermissionChange('manageRoles')}
                  />
                }
                label="Управління ролями"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.telegram || false}
                    onChange={() => handlePermissionChange('telegram')}
                  />
                }
                label="Telegram"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.incoming || false}
                    onChange={() => handlePermissionChange('incoming')}
                  />
                }
                label="Перегляд надходжень"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.incomingEdit || false}
                    onChange={() => handlePermissionChange('incomingEdit')}
                  />
                }
                label="Редагування надходжень"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.shipmentsView || false}
                    onChange={() => handlePermissionChange('shipmentsView')}
                  />
                }
                label="Перегляд відправок"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.shipmentsEdit || false}
                    onChange={() => handlePermissionChange('shipmentsEdit')}
                  />
                }
                label="Редагування відправок"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.salesView || false}
                    onChange={() => handlePermissionChange('salesView')}
                  />
                }
                label="Перегляд продажів"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.salesEdit || false}
                    onChange={() => handlePermissionChange('salesEdit')}
                  />
                }
                label="Редагування продажів"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.permissions.sales || false}
                    onChange={() => handlePermissionChange('sales')}
                  />
                }
                label="Повний доступ до продажів"
              />
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenDialog(false)}>Скасувати</Button>
          <Button onClick={handleSave} variant="contained">
            Зберегти
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
