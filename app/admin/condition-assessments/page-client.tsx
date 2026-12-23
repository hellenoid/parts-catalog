'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Menu,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  MoreVert as MoreVertIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { hasToolAccess } from '../../lib/tools-permissions';

interface ConditionAssessment {
  _id: string;
  nameUA: string;
  nameRU?: string;
  isActive: boolean;
  sequenceNumber: number;
  isAutoImported?: boolean;
}

interface UserPermissions {
  tools?: boolean;
  toolsAccess?: Record<string, boolean> | null;
}

interface VerifyResponse {
  user?: {
    permissions?: UserPermissions;
  };
}

const EMPTY_FORM = { nameUA: '', nameRU: '', isActive: true };

const compareAssessments = (a: ConditionAssessment, b: ConditionAssessment) =>
  a.sequenceNumber - b.sequenceNumber || a.nameUA.localeCompare(b.nameUA, 'uk');

const ConditionAssessmentsPage = () => {
  const router = useRouter();
  const { showNotification } = useNotificationContext();

  const [userPermissions, setUserPermissions] = useState<UserPermissions | null>(null);
  const [permissionsLoading, setPermissionsLoading] = useState(true);

  const [items, setItems] = useState<ConditionAssessment[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [rowMenu, setRowMenu] = useState<{ anchor: HTMLElement; item: ConditionAssessment } | null>(null);

  const [openDialog, setOpenDialog] = useState(false);
  const [editingItem, setEditingItem] = useState<ConditionAssessment | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ConditionAssessment | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const redirectToLogin = () => {
      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      router.push(`/login?returnUrl=${returnUrl}`);
    };

    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
        });

        if (!response.ok) {
          redirectToLogin();
          return;
        }

        const data = (await response.json()) as VerifyResponse;
        setUserPermissions(data.user?.permissions ?? null);
      } catch {
        redirectToLogin();
      } finally {
        setPermissionsLoading(false);
      }
    };

    fetchUserPermissions();
  }, [router]);

  const fetchItems = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      const response = await fetch(`/api/condition-assessments?${params.toString()}`);
      if (!response.ok) throw new Error('Failed to load');
      const data = await response.json();
      setItems(data.items || []);
    } catch (error) {
      console.error('Error loading condition assessments:', error);
      showNotification('Не вдалося завантажити оцінки стану', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [search, showNotification]);

  useEffect(() => {
    if (hasToolAccess(userPermissions, 'conditionAssessments')) {
      fetchItems();
    }
  }, [userPermissions, fetchItems]);

  const openCreateDialog = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setOpenDialog(true);
  };

  const openEditDialog = (item: ConditionAssessment) => {
    setEditingItem(item);
    setForm({
      nameUA: item.nameUA,
      nameRU: item.nameRU || '',
      isActive: item.isActive,
    });
    setOpenDialog(true);
  };

  const handleSave = async () => {
    const nameUA = form.nameUA.trim();
    if (!nameUA) {
      showNotification('Введіть назву українською', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        nameUA,
        nameRU: form.nameRU.trim(),
        isActive: form.isActive,
      };

      const response = editingItem
        ? await fetch(`/api/condition-assessments/${editingItem._id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetch('/api/condition-assessments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Помилка збереження');
      }

      const saved = (await response.json()) as ConditionAssessment;
      setItems((prev) => {
        if (editingItem) {
          return prev.map((item) => (item._id === editingItem._id ? { ...item, ...saved } : item));
        }
        return [...prev, saved].sort(compareAssessments);
      });
      // Якщо активний пошук — тихо синхронізуємо список із серверним фільтром
      if (search.trim()) fetchItems(true);

      showNotification(editingItem ? 'Оцінку оновлено' : 'Оцінку додано', 'success');
      setOpenDialog(false);
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Помилка збереження', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/condition-assessments/${deleteTarget._id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete');
      setItems((prev) => prev.filter((item) => item._id !== deleteTarget._id));
      if (search.trim()) fetchItems(true);
      showNotification('Оцінку видалено', 'success');
      setDeleteTarget(null);
    } catch (error) {
      console.error('Error deleting condition assessment:', error);
      showNotification('Не вдалося видалити оцінку', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (permissionsLoading) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 8, textAlign: 'center' }}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (!hasToolAccess(userPermissions, 'conditionAssessments')) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 8, textAlign: 'center' }}>
          <Typography variant="h6" color="error">
            У вас немає дозволу на доступ до цього розділу
          </Typography>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h5">Оцінки стану</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
          Додати оцінку
        </Button>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Довідник оцінок стану запчастин з перекладами українською та російською.
      </Typography>

      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="Пошук..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchItems()}
              InputProps={{
                startAdornment: <SearchIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />,
              }}
              sx={{ minWidth: 220 }}
            />
          </Box>

          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Назва (UA)</TableCell>
                  <TableCell>Назва (RU)</TableCell>
                  <TableCell align="right">Дії</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={3} align="center">
                      <CircularProgress size={24} />
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} align="center">
                      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                        Оцінок ще немає. Додайте першу.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => (
                    <TableRow key={item._id} hover>
                      <TableCell>{item.nameUA}</TableCell>
                      <TableCell>{item.nameRU || '—'}</TableCell>
                      <TableCell align="right">
                        <IconButton
                          size="small"
                          onClick={(e) => setRowMenu({ anchor: e.currentTarget, item })}
                        >
                          <MoreVertIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Діалог створення/редагування */}
      <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingItem ? 'Редагувати оцінку' : 'Додати оцінку'}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Назва українською"
            fullWidth
            required
            value={form.nameUA}
            onChange={(e) => setForm((prev) => ({ ...prev, nameUA: e.target.value }))}
            placeholder="Наприклад: Має дефекти"
            sx={{ mt: 1 }}
          />
          <TextField
            margin="dense"
            label="Назва російською (опціонально)"
            fullWidth
            value={form.nameRU}
            onChange={(e) => setForm((prev) => ({ ...prev, nameRU: e.target.value }))}
            placeholder="Наприклад: С дефектами"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenDialog(false)}>Скасувати</Button>
          <Button onClick={handleSave} variant="contained" disabled={saving}>
            {saving ? <CircularProgress size={20} /> : 'Зберегти'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог підтвердження видалення */}
      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Видалити оцінку?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Ви впевнені, що хочете видалити «{deleteTarget?.nameUA}»? Цю дію неможливо скасувати.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)}>Скасувати</Button>
          <Button onClick={handleDelete} color="error" variant="contained" disabled={deleting}>
            {deleting ? <CircularProgress size={20} /> : 'Видалити'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Меню дій для рядка */}
      <Menu
        anchorEl={rowMenu?.anchor ?? null}
        open={Boolean(rowMenu)}
        onClose={() => setRowMenu(null)}
      >
        <MenuItem
          onClick={() => {
            if (rowMenu) openEditDialog(rowMenu.item);
            setRowMenu(null);
          }}
        >
          <EditIcon fontSize="small" sx={{ mr: 1 }} />
          Редагувати
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (rowMenu) setDeleteTarget(rowMenu.item);
            setRowMenu(null);
          }}
        >
          <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
          Видалити
        </MenuItem>
      </Menu>
    </Container>
  );
};

export default ConditionAssessmentsPage;
