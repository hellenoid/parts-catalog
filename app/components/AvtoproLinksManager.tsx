'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Link as MuiLink,
  Paper,
  Table,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography
} from '@mui/material';
import {
  Clear as ClearIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Search as SearchIcon
} from '@mui/icons-material';
import VirtualizedTable from './VirtualizedTable';
import { Buttons } from './buttons';
import ConfirmDialog from './ConfirmDialog';

interface AvtoproLink {
  _id: string;
  partNumber: string;
  name?: string;
  url: string;
}

interface AvtoproLinkForm {
  partNumber: string;
  name: string;
  url: string;
}

interface AvtoproLinksResponse {
  links: AvtoproLink[];
  totalCount: number;
  hasMore: boolean;
}

interface AvtoproLinkColumn {
  field: string;
  label: string;
  minWidth: number;
}

const PAGE_SIZE = 50;
const ITEM_HEIGHT = 52;
const TABLE_HEIGHT = 520;
const EMPTY_LOCAL_CHANGES: Record<string, Record<string, unknown>> = {};
const EMPTY_FORM: AvtoproLinkForm = {
  partNumber: '',
  name: '',
  url: ''
};

const COLUMN_WIDTHS: Record<string, number> = {
  partNumber: 180,
  name: 300,
  url: 420,
  actions: 96
};

const noop = () => {};
const noopAsync = async () => {};
const handleNumberClick = () => () => {};

function normalizeAvtoproUrl(value: string): string | null {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmedValue)
    ? trimmedValue
    : `https://${trimmedValue}`;

  try {
    const url = new URL(candidate);

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }

    const hostname = url.hostname.toLowerCase();
    if (hostname !== 'avtopro.ua' && !hostname.endsWith('.avtopro.ua')) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

const AvtoproLinksManager: React.FC = () => {
  const [links, setLinks] = useState<(AvtoproLink | null)[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [initialLoading, setInitialLoading] = useState(true);
  const [tableError, setTableError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<AvtoproLink | null>(null);
  const [form, setForm] = useState<AvtoproLinkForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [viewingLink, setViewingLink] = useState<AvtoproLink | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AvtoproLink | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadedPagesRef = useRef<Set<number>>(new Set());
  const loadingPagesRef = useRef<Map<number, number>>(new Map());
  const requestIdRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm.trim());
    }, 400);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchLinksPage = useCallback(async (page: number, search: string, requestId: number) => {
    if (loadingPagesRef.current.get(page) === requestId) {
      return;
    }

    loadingPagesRef.current.set(page, requestId);

    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(PAGE_SIZE));
      if (search) {
        params.set('search', search);
      }

      const response = await fetch(`/api/avtopro-links?${params.toString()}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to load avtopro links');
      }

      const data = (await response.json()) as AvtoproLinksResponse;

      if (requestId !== requestIdRef.current) {
        return;
      }

      setTableError(null);
      setTotalCount(data.totalCount);
      setLinks((previousLinks) => {
        const nextLinks = new Array<AvtoproLink | null>(data.totalCount).fill(null);

        loadedPagesRef.current.forEach((loadedPage) => {
          const startIndex = loadedPage * PAGE_SIZE;
          const endIndex = Math.min(startIndex + PAGE_SIZE, data.totalCount);

          for (let index = startIndex; index < endIndex; index++) {
            nextLinks[index] = previousLinks[index] ?? null;
          }
        });

        data.links.forEach((link, index) => {
          const itemIndex = page * PAGE_SIZE + index;
          if (itemIndex < nextLinks.length) {
            nextLinks[itemIndex] = link;
          }
        });

        return nextLinks;
      });
      loadedPagesRef.current.add(page);
    } catch (error) {
      console.error('Error loading avtopro links:', error);
      if (requestId === requestIdRef.current) {
        setTableError('Не вдалося завантажити посилання avtopro.ua');
      }
    } finally {
      if (loadingPagesRef.current.get(page) === requestId) {
        loadingPagesRef.current.delete(page);
      }
    }
  }, []);

  const loadFirstPage = useCallback(() => {
    const requestId = ++requestIdRef.current;
    loadedPagesRef.current.clear();
    loadingPagesRef.current.clear();
    setLinks([]);
    setTotalCount(0);
    setTableError(null);
    setInitialLoading(true);

    void fetchLinksPage(0, debouncedSearchTerm, requestId).finally(() => {
      if (requestId === requestIdRef.current) {
        setInitialLoading(false);
      }
    });
  }, [debouncedSearchTerm, fetchLinksPage]);

  useEffect(() => {
    loadFirstPage();
  }, [loadFirstPage]);

  const loadLinksRange = useCallback((startIndex: number, stopIndex: number) => {
    const startPage = Math.floor(startIndex / PAGE_SIZE);
    const stopPage = Math.floor(stopIndex / PAGE_SIZE);
    const maxPage = totalCount > 0
      ? Math.floor((totalCount - 1) / PAGE_SIZE)
      : stopPage;

    for (let page = Math.max(0, startPage - 1); page <= Math.min(stopPage + 1, maxPage); page++) {
      if (!loadedPagesRef.current.has(page)) {
        void fetchLinksPage(page, debouncedSearchTerm, requestIdRef.current);
      }
    }
  }, [debouncedSearchTerm, fetchLinksPage, totalCount]);

  const columns = useMemo<AvtoproLinkColumn[]>(() => [
    { field: 'partNumber', label: 'Номер на запчастині', minWidth: 160 },
    { field: 'name', label: 'Назва', minWidth: 240 },
    { field: 'url', label: 'Посилання', minWidth: 320 },
    { field: 'actions', label: 'Дії', minWidth: 88 }
  ], []);

  const openCreateDialog = useCallback(() => {
    setEditingLink(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setDialogOpen(true);
  }, []);

  const openEditDialog = useCallback((link: AvtoproLink) => {
    setEditingLink(link);
    setForm({
      partNumber: link.partNumber,
      name: link.name || '',
      url: link.url
    });
    setFormError(null);
    setDialogOpen(true);
  }, []);

  const closeDialog = useCallback(() => {
    setDialogOpen(false);
    setEditingLink(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setSaving(false);
  }, []);

  const closeViewDialog = useCallback(() => {
    setViewingLink(null);
  }, []);

  const handleSave = useCallback(async () => {
    const partNumber = form.partNumber.trim();
    const name = form.name.trim();
    const normalizedUrl = normalizeAvtoproUrl(form.url);

    if (!partNumber || !normalizedUrl) {
      setFormError('Заповніть номер на запчастині та вкажіть коректне посилання на avtopro.ua');
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const response = await fetch(
        editingLink ? `/api/avtopro-links/${editingLink._id}` : '/api/avtopro-links',
        {
          method: editingLink ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            partNumber,
            name,
            url: normalizedUrl
          })
        }
      );
      const data = await response.json().catch(() => ({})) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error || 'Не вдалося зберегти посилання');
      }

      closeDialog();
      loadFirstPage();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Не вдалося зберегти посилання');
    } finally {
      setSaving(false);
    }
  }, [closeDialog, editingLink, form.name, form.partNumber, form.url, loadFirstPage]);

  const handleDeleteClick = useCallback((link: AvtoproLink) => {
    setDeleteTarget(link);
    setDeleteError(null);
  }, []);

  const closeDeleteDialog = useCallback(() => {
    setDeleteTarget(null);
    setDeleteError(null);
    setDeleting(false);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(`/api/avtopro-links/${deleteTarget._id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const data = await response.json().catch(() => ({})) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error || 'Не вдалося видалити посилання');
      }

      closeDeleteDialog();
      loadFirstPage();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Не вдалося видалити посилання');
    } finally {
      setDeleting(false);
    }
  }, [closeDeleteDialog, deleteTarget, loadFirstPage]);

  const renderCell = useCallback((link: AvtoproLink | null, column: AvtoproLinkColumn) => {
    if (!link) {
      return null;
    }

    if (column.field === 'partNumber') {
      return (
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {link.partNumber}
        </Typography>
      );
    }

    if (column.field === 'name') {
      return (
        <Typography variant="body2" color={link.name ? 'text.primary' : 'text.secondary'}>
          {link.name || '—'}
        </Typography>
      );
    }

    if (column.field === 'url') {
      return (
        <MuiLink
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
          sx={{
            display: 'block',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {link.url}
        </MuiLink>
      );
    }

    if (column.field === 'actions') {
      return (
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
          onClick={(event) => event.stopPropagation()}
        >
          <IconButton size="small" onClick={() => openEditDialog(link)} aria-label="Редагувати посилання">
            <EditIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" color="error" onClick={() => handleDeleteClick(link)} aria-label="Видалити посилання">
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      );
    }

    return null;
  }, [handleDeleteClick, openEditDialog]);

  return (
    <Paper sx={{ p: { xs: 2, md: 3 }, mt: 3 }}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          alignItems: { xs: 'stretch', md: 'center' },
          justifyContent: 'space-between',
          gap: 2,
          mb: 2
        }}
      >
        <Box>
          <Typography variant="h6">Посилання на avtopro.ua</Typography>
          <Typography variant="body2" color="text.secondary">
            Додайте номер запчастини та посилання для кожного номера окремо
          </Typography>
        </Box>
        <Buttons.Add text="Додати посилання" onClick={openCreateDialog} />
      </Box>

      <TextField
        fullWidth
        label="Пошук"
        value={searchTerm}
        onChange={(event) => setSearchTerm(event.target.value)}
        placeholder="Номер, назва або посилання"
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
          endAdornment: searchTerm ? (
            <InputAdornment position="end">
              <IconButton size="small" onClick={() => setSearchTerm('')} aria-label="Очистити пошук">
                <ClearIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : null
        }}
        sx={{ mb: 2 }}
      />

      {tableError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setTableError(null)}>
          {tableError}
        </Alert>
      )}

      {initialLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <TableContainer
            sx={{
              maxHeight: TABLE_HEIGHT,
              overflow: 'auto',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1
            }}
          >
            <Table size="small" stickyHeader sx={{ tableLayout: 'fixed', width: '100%' }}>
              <colgroup>
                <col style={{ width: COLUMN_WIDTHS.partNumber }} />
                <col style={{ width: COLUMN_WIDTHS.name }} />
                <col style={{ width: COLUMN_WIDTHS.url }} />
                <col style={{ width: COLUMN_WIDTHS.actions }} />
              </colgroup>
              <TableHead>
                <TableRow>
                  {columns.map((column) => (
                    <TableCell key={column.field}>{column.label}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <VirtualizedTable
                items={links}
                totalCount={totalCount}
                itemHeight={ITEM_HEIGHT}
                containerHeight={TABLE_HEIGHT}
                columns={columns}
                isSimpleView={true}
                isEditMode={false}
                isLoading={false}
                localChanges={EMPTY_LOCAL_CHANGES}
                activeCell={null}
                activeCellValue=""
                setActiveCell={noop}
                setActiveCellValue={noop}
                setLocalChanges={noop}
                savePartField={noopAsync}
                handleRowClick={(link) => {
                  if (link?._id) {
                    setViewingLink(link);
                  }
                }}
                handleNumberClick={handleNumberClick}
                columnWidths={COLUMN_WIDTHS}
                renderCell={renderCell}
                onLoadRange={loadLinksRange}
                itemsPerPage={PAGE_SIZE}
              />
            </Table>
          </TableContainer>

          {!tableError && totalCount === 0 && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Посилання avtopro.ua ще не додані
            </Alert>
          )}
        </>
      )}

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingLink ? 'Редагувати посилання avtopro.ua' : 'Додати посилання avtopro.ua'}
        </DialogTitle>
        <DialogContent>
          {formError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {formError}
            </Alert>
          )}
          <TextField
            fullWidth
            margin="dense"
            label="Номер на запчастині"
            value={form.partNumber}
            onChange={(event) => setForm((previousForm) => ({ ...previousForm, partNumber: event.target.value }))}
            autoFocus
          />
          <TextField
            fullWidth
            margin="dense"
            label="Назва"
            value={form.name}
            onChange={(event) => setForm((previousForm) => ({ ...previousForm, name: event.target.value }))}
            helperText="Необов'язково. Якщо порожньо — буде взято назву зі сторінки за посиланням"
          />
          <TextField
            fullWidth
            margin="dense"
            label="Посилання"
            value={form.url}
            onChange={(event) => setForm((previousForm) => ({ ...previousForm, url: event.target.value }))}
            helperText="Наприклад: https://avtopro.ua/..."
          />
        </DialogContent>
        <DialogActions>
          <Buttons.Cancel onClick={closeDialog} disabled={saving} />
          <Buttons.Save
            text={editingLink ? 'Зберегти' : 'Додати'}
            loadingText={editingLink ? 'Збереження...' : 'Додавання...'}
            loading={saving}
            onClick={handleSave}
          />
        </DialogActions>
      </Dialog>

      <Dialog open={viewingLink !== null} onClose={closeViewDialog} maxWidth="sm" fullWidth>
        <DialogTitle>Дані посилання avtopro.ua</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box>
              <Typography variant="subtitle2" color="text.secondary">
                Номер на запчастині
              </Typography>
              <Typography variant="body1">
                {viewingLink?.partNumber || '—'}
              </Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2" color="text.secondary">
                Назва
              </Typography>
              <Typography variant="body1">
                {viewingLink?.name || '—'}
              </Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2" color="text.secondary">
                Посилання
              </Typography>
              {viewingLink?.url ? (
                <MuiLink href={viewingLink.url} target="_blank" rel="noopener noreferrer">
                  {viewingLink.url}
                </MuiLink>
              ) : (
                <Typography variant="body1">—</Typography>
              )}
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Buttons.Custom type="primary" text="Закрити" onClick={closeViewDialog} />
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={closeDeleteDialog}
        onCancel={closeDeleteDialog}
        onConfirm={confirmDelete}
        title="Видалити посилання"
        message={(
          <>
            Видалити посилання для запчастини <strong>{deleteTarget?.partNumber}</strong>?
            {deleteError && (
              <Alert severity="error" sx={{ mt: 1 }}>
                {deleteError}
              </Alert>
            )}
          </>
        )}
        confirmText="Видалити"
        type="error"
        loading={deleting}
      />
    </Paper>
  );
};

export default AvtoproLinksManager;
