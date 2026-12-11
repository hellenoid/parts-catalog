'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
} from '@mui/material';
import { Clear as ClearIcon, Close as CloseIcon, Search as SearchIcon } from '@mui/icons-material';
import { useNotificationContext } from '../contexts/NotificationContext';
import CatalogDataTable, { type CatalogColumn } from './CatalogDataTable';
import type { Filters, Part } from '../catalog/page-client';

const REPORT_ITEMS_PER_PAGE = 50;

export interface ReportItemBase {
  _id: string;
  createdAt?: string;
  createdByName?: string;
}

interface ReportUserOption {
  userId: string;
  label: string;
  user?: ReportUserData;
}

export interface ReportUserData {
  userId: string;
  userName: string;
  count: number;
  enteredCount?: number;
  copyCount?: number;
}

interface ReportDialogProps<T extends ReportItemBase> {
  open: boolean;
  onClose: () => void;
  /** Шлях до report API, наприклад '/api/groups/report' */
  apiPath: string;
  /** Заголовок діалогу, наприклад 'Звіт по групах' */
  title: string;
  /** Підпис підсумку, наприклад 'Всього внесено груп' */
  summaryLabel: string;
  /** Додатковий вміст у блоці зведення (наприклад, розбивка за типами) */
  summaryExtra?: React.ReactNode;
  columns: CatalogColumn[];
  renderCell: (item: T | null, column: CatalogColumn) => React.ReactNode;
  searchPlaceholder?: string;
  height?: string;
  columnWidthsStorageKey?: string;
  /** Callback з сирою відповіддю API після кожного завантаження сторінки */
  onReportData?: (data: Record<string, any>) => void;
  /** Кастомний формат підпису опції фільтра «Хто вніс» */
  formatUserOptionLabel?: (user: ReportUserData) => string;
  /** Кастомний рендер опції фільтра «Хто вніс» (наприклад, із кольорами) */
  renderUserOption?: (user: ReportUserData) => React.ReactNode;
}

const ReportDialog = <T extends ReportItemBase>({
  open,
  onClose,
  apiPath,
  title,
  summaryLabel,
  summaryExtra,
  columns,
  renderCell,
  searchPlaceholder = 'Пошук',
  height = '55vh',
  columnWidthsStorageKey = 'reportColumnWidths',
  onReportData,
  formatUserOptionLabel,
  renderUserOption,
}: ReportDialogProps<T>) => {
  const { showNotification } = useNotificationContext();

  const [items, setItems] = useState<(T | null)[]>([]);
  const [total, setTotal] = useState(0);
  const [summaryTotal, setSummaryTotal] = useState(0);
  const [byUser, setByUser] = useState<ReportUserData[]>([]);
  const [userFilter, setUserFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [searchApplied, setSearchApplied] = useState('');
  const [loading, setLoading] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const loadedPagesRef = useRef<Set<number>>(new Set());
  const seqRef = useRef(0);

  const emptyFilters = useMemo(() => ({}) as Filters, []);

  // Завантаження однієї сторінки та злиття у sparse-масив для віртуалізації
  const fetchPage = useCallback(async (page: number) => {
    const seq = seqRef.current;
    const params = new URLSearchParams({
      page: page.toString(),
      limit: REPORT_ITEMS_PER_PAGE.toString(),
    });
    if (userFilter) params.append('userId', userFilter);
    if (dateFrom) params.append('dateFrom', dateFrom);
    if (dateTo) params.append('dateTo', dateTo);
    if (searchApplied) params.append('search', searchApplied);

    const response = await fetch(`${apiPath}?${params}`, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();

    // Ігноруємо застарілу відповідь, якщо фільтри вже змінилися
    if (seq !== seqRef.current) return;

    setSummaryTotal(data.summaryTotal || 0);
    setByUser(data.byUser || []);
    onReportData?.(data);

    const pageItems = (data.items || []) as T[];
    const pageTotal: number = data.totalCount || 0;
    const startIndex = page * REPORT_ITEMS_PER_PAGE;

    setItems(prev => {
      const rows: (T | null)[] = new Array(pageTotal).fill(null);
      const copyLength = Math.min(prev.length, pageTotal);
      for (let i = 0; i < copyLength; i++) {
        rows[i] = prev[i];
      }
      pageItems.forEach((item, idx) => {
        const rowIndex = startIndex + idx;
        if (rowIndex < pageTotal) {
          rows[rowIndex] = item;
        }
      });
      return rows;
    });
    setTotal(pageTotal);
  }, [apiPath, userFilter, dateFrom, dateTo, searchApplied, onReportData]);

  // Скидання та завантаження першої сторінки при відкритті/зміні фільтрів
  const reset = useCallback(() => {
    seqRef.current += 1;
    loadedPagesRef.current.clear();
    setItems([]);
    setTotal(0);
    setSummaryTotal(0);
    setByUser([]);
    setLoading(true);
    loadedPagesRef.current.add(0);
    fetchPage(0)
      .catch((error) => {
        console.error('Error fetching report:', error);
        loadedPagesRef.current.delete(0);
        showNotification('Помилка завантаження звіту', 'error');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [fetchPage, showNotification]);

  // Довантаження сторінок при скролі віртуальної таблиці
  const handleVisibleRange = useCallback((startIndex: number, stopIndex: number) => {
    const startPage = Math.floor(startIndex / REPORT_ITEMS_PER_PAGE);
    const stopPage = Math.floor(stopIndex / REPORT_ITEMS_PER_PAGE);
    for (let p = Math.max(0, startPage - 1); p <= Math.min(stopPage + 1, Math.floor(total / REPORT_ITEMS_PER_PAGE)); p++) {
      if (!loadedPagesRef.current.has(p)) {
        loadedPagesRef.current.add(p);
        fetchPage(p).catch(() => {
          loadedPagesRef.current.delete(p);
        });
      }
    }
  }, [fetchPage, total]);

  // Debounce для текстового пошуку
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchApplied(search.trim());
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Завантажуємо звіт при відкритті діалогу та зміні фільтрів
  useEffect(() => {
    if (open) {
      reset();
    }
  }, [open, reset]);

  // Опції фільтра "Хто вніс" (userId '' → 'none' для записів без автора)
  const userOptions = useMemo<ReportUserOption[]>(() =>
    byUser.map(u => ({
      userId: u.userId || 'none',
      label: formatUserOptionLabel
        ? formatUserOptionLabel(u)
        : `${u.userName} (${u.count})`,
      user: u,
    })),
  [byUser, formatUserOptionLabel]);

  const adaptedRenderCell = useCallback(
    (part: Part | null, column: CatalogColumn, colIndex: number, index: number) =>
      renderCell(part as unknown as T | null, column),
    [renderCell],
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {title}
        <IconButton onClick={onClose} size="small" sx={{ color: 'text.secondary' }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        {/* Зведення */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
            {summaryLabel}: <strong>{summaryTotal}</strong>
            {summaryExtra}
          </Typography>
        </Box>

        {/* Фільтри звіту */}
        <Grid container spacing={2} sx={{ mb: 2 }} alignItems="center">
          <Grid item xs={12} md={2}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Дата від"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ '& input': { colorScheme: (theme) => (theme.palette.mode === 'dark' ? 'dark' : 'light') } }}
            />
          </Grid>
          <Grid item xs={12} md={2}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Дата до"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ '& input': { colorScheme: (theme) => (theme.palette.mode === 'dark' ? 'dark' : 'light') } }}
            />
          </Grid>
          <Grid item xs={12} md={3}>
            <Autocomplete
              size="small"
              options={userOptions}
              getOptionLabel={(option) => option.label}
              isOptionEqualToValue={(option, value) => option.userId === value.userId}
              value={userOptions.find(o => o.userId === userFilter) || null}
              onChange={(_, newValue) => setUserFilter(newValue?.userId || '')}
              renderOption={renderUserOption
                ? (props, option) => (
                    <li {...props} key={option.userId}>
                      {option.user ? renderUserOption(option.user) : option.label}
                    </li>
                  )
                : undefined}
              renderInput={(params) => <TextField {...params} label="Хто вніс" />}
            />
          </Grid>
          <Grid item xs={12} md={3}>
            <TextField
              fullWidth
              size="small"
              label={searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
                endAdornment: search ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setSearch('')}
                      edge="end"
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              }}
            />
          </Grid>
          <Grid item xs={12} md={2}>
            <Button
              variant="outlined"
              size="small"
              fullWidth
              onClick={() => {
                setUserFilter('');
                setDateFrom('');
                setDateTo('');
                setSearch('');
              }}
            >
              Скинути
            </Button>
          </Grid>
        </Grid>

        {/* Таблиця звіту (віртуалізація як у /catalog) */}
        <CatalogDataTable
          parts={items as unknown as Part[]}
          totalCount={total}
          isLoading={loading}
          page={0}
          columns={columns}
          isEditMode={false}
          filters={emptyFilters}
          activeFilter={null}
          setActiveFilter={() => {}}
          setActiveCell={() => {}}
          activeCell={null}
          renderFilterComponent={() => <></>}
          renderCell={adaptedRenderCell}
          handleRowClick={() => {}}
          onVisibleRangeChange={handleVisibleRange}
          scrollContainerRef={scrollRef}
          height={height}
          columnWidthsStorageKey={columnWidthsStorageKey}
          enableColumnResizing={false}
          showFilters={false}
        />
      </DialogContent>
    </Dialog>
  );
};

export default ReportDialog;
