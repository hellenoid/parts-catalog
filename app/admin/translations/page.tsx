'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useNotificationContext } from '../../contexts/NotificationContext';
import {
  Box,
  Container,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  CircularProgress,
  Tooltip,
  Button,
  Stack
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon
} from '@mui/icons-material';
import { Buttons } from '../../components/buttons';
import VersionFooter from '../../components/VersionFooter';
import { hasToolAccess } from '../../lib/tools-permissions';

interface Translation {
  _id: string;
  ru: string;
  ua: string;
}

const PAGE_SIZE = 50;

const TranslationsPage = () => {
  const router = useRouter();
  const { showNotification } = useNotificationContext();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editingTranslation, setEditingTranslation] = useState<Translation | null>(null);
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [formData, setFormData] = useState({ ru: '', ua: '' });

  useEffect(() => {
    document.title = 'Переклади - Каталог AT';
  }, []);

  // Перевірка дозволів
  useEffect(() => {
    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          method: 'GET',
          credentials: 'include',
        });

        if (response.ok) {
          const data = await response.json();
          setUserPermissions(data.user.permissions);

          if (!hasToolAccess(data.user.permissions, 'translations')) {
            router.push('/login');
            return;
          }
        } else {
          router.push('/login');
          return;
        }
      } catch (error) {
        router.push('/login');
        return;
      } finally {
        setPermissionsLoading(false);
      }
    };

    fetchUserPermissions();
  }, [router]);

  const fetchTranslations = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        list: 'true',
        page: page.toString(),
        limit: PAGE_SIZE.toString()
      });
      if (search) params.set('search', search);

      const response = await fetch(`/api/translations?${params}`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      setTranslations(data.translations || []);
      setTotalCount(data.totalCount || 0);
      setHasMore(data.hasMore || false);
    } catch (error) {
      console.error('Error fetching translations:', error);
      showNotification('Помилка завантаження перекладів', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, showNotification]);

  useEffect(() => {
    if (!permissionsLoading && hasToolAccess(userPermissions, 'translations')) {
      fetchTranslations();
    }
  }, [permissionsLoading, userPermissions, fetchTranslations]);

  // Пошук з затримкою
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(0);
      setSearch(searchInput.trim());
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const handleOpen = (translation?: Translation) => {
    if (translation) {
      setEditingTranslation(translation);
      setFormData({ ru: translation.ru, ua: translation.ua });
    } else {
      setEditingTranslation(null);
      setFormData({ ru: '', ua: '' });
    }
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    setEditingTranslation(null);
    setFormData({ ru: '', ua: '' });
  };

  const handleSave = async () => {
    if (!formData.ru.trim() || !formData.ua.trim()) {
      showNotification('Заповніть обидва поля', 'error');
      return;
    }

    setSaving(true);
    try {
      const url = editingTranslation
        ? `/api/translations/${editingTranslation._id}`
        : '/api/translations';
      const method = editingTranslation ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ru: formData.ru.trim(), ua: formData.ua.trim() }),
        credentials: 'include',
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Помилка збереження');
      }

      showNotification(
        editingTranslation ? 'Переклад оновлено' : 'Переклад додано',
        'success'
      );
      handleClose();
      fetchTranslations();
    } catch (error: any) {
      showNotification(error.message || 'Помилка збереження перекладу', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = (id: string) => {
    setDeleteId(id);
    setDeleteDialog(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteId) return;

    setDeleting(deleteId);
    try {
      const response = await fetch(`/api/translations/${deleteId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Помилка видалення');
      }

      showNotification('Переклад видалено', 'success');
      setDeleteDialog(false);
      setDeleteId(null);
      fetchTranslations();
    } catch (error: any) {
      showNotification(error.message || 'Помилка видалення перекладу', 'error');
    } finally {
      setDeleting(null);
    }
  };

  if (permissionsLoading) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <Typography variant="h6">Перевірка дозволів...</Typography>
        </Box>
      </Container>
    );
  }

  if (!hasToolAccess(userPermissions, 'translations')) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <Typography variant="h6" color="error">
            У вас немає дозволу на доступ до цього розділу
          </Typography>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 3, flexWrap: 'wrap', gap: 2 }}>
          <Typography variant="h5">Переклади</Typography>
          <Stack direction="row" spacing={2} alignItems="center">
            <TextField
              size="small"
              placeholder="Пошук за текстом..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              InputProps={{
                startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
              }}
              sx={{ minWidth: 280 }}
            />
            <Buttons.Custom type="primary" text="Додати" onClick={() => handleOpen()} />
          </Stack>
        </Stack>

        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Російська (ru)</TableCell>
                <TableCell>Українська (ua)</TableCell>
                <TableCell align="center" sx={{ width: 120 }}>Дії</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={3} align="center" sx={{ py: 4 }}>
                    <CircularProgress size={28} />
                  </TableCell>
                </TableRow>
              ) : translations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} align="center" sx={{ py: 4 }}>
                    <Typography color="text.secondary">
                      {search ? 'Перекладів за запитом не знайдено' : 'Перекладів немає'}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                translations.map((t) => (
                  <TableRow key={t._id} hover>
                    <TableCell sx={{ maxWidth: 400, wordBreak: 'break-word' }}>{t.ru}</TableCell>
                    <TableCell sx={{ maxWidth: 400, wordBreak: 'break-word' }}>{t.ua}</TableCell>
                    <TableCell align="center">
                      <Tooltip title="Редагувати">
                        <IconButton size="small" onClick={() => handleOpen(t)}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Видалити">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => handleDeleteClick(t._id)}
                          disabled={deleting === t._id}
                        >
                          {deleting === t._id ? <CircularProgress size={18} /> : <DeleteIcon fontSize="small" />}
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary">
            Всього: {totalCount}
          </Typography>
          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              size="small"
              disabled={page === 0 || loading}
              onClick={() => setPage((p) => p - 1)}
            >
              Назад
            </Button>
            <Button
              variant="outlined"
              size="small"
              disabled={!hasMore || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Вперед
            </Button>
          </Stack>
        </Stack>
      </Box>

      {/* Діалог додавання/редагування */}
      <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
        <DialogTitle>
          {editingTranslation ? 'Редагувати переклад' : 'Додати переклад'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Російська (ru)"
              value={formData.ru}
              onChange={(e) => setFormData((prev) => ({ ...prev, ru: e.target.value }))}
              fullWidth
              multiline
              minRows={2}
              required
              autoFocus={!editingTranslation}
            />
            <TextField
              label="Українська (ua)"
              value={formData.ua}
              onChange={(e) => setFormData((prev) => ({ ...prev, ua: e.target.value }))}
              fullWidth
              multiline
              minRows={2}
              required
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Buttons.Custom type="secondary" text="Скасувати" onClick={handleClose} disabled={saving} />
          <Buttons.Save loading={saving} onClick={handleSave} />
        </DialogActions>
      </Dialog>

      {/* Діалог підтвердження видалення */}
      <Dialog open={deleteDialog} onClose={() => setDeleteDialog(false)}>
        <DialogTitle>Видалити переклад?</DialogTitle>
        <DialogContent>
          <Typography>
            Ви впевнені, що хочете видалити цей переклад? Цю дію не можна скасувати.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Buttons.Custom
            type="secondary"
            text="Скасувати"
            onClick={() => setDeleteDialog(false)}
            disabled={!!deleting}
          />
          <Buttons.Custom
            type="error"
            text={deleting ? 'Видалення...' : 'Видалити'}
            onClick={handleDeleteConfirm}
            disabled={!!deleting}
          />
        </DialogActions>
      </Dialog>

      <VersionFooter />
    </Container>
  );
};

export default TranslationsPage;
