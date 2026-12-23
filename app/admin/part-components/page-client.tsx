'use client';
import ToolsQuickNav from '../../components/ToolsQuickNav';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { parseCSVAlternative } from '../../lib/csv-parser';
import { filterOptionsByTokens } from '../../lib/search-utils';
import { usePersistedState } from '../../../hooks/usePersistedState';
import { useNotificationContext } from '../../contexts/NotificationContext';
import ToolGuard from '../../components/ToolGuard';
import ContextMenu from '../../../components/ui/ContextMenu';
import {
  Box,
  Container,
  Typography,
  Button,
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
  DialogContentText,
  DialogActions,
  IconButton,
  Snackbar,
  Alert,
  CircularProgress,
  InputAdornment,
  Tooltip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Autocomplete,
  Menu,
  AppBar,
  Toolbar,
  Card,
  CardContent,
  LinearProgress,
  Skeleton,
} from '@mui/material';
import { ADMIN_PAGE_CONFIG } from '../../lib/admin-page-config';
import {
  Add as AddIcon,
  Edit as EditIcon,
  ContentCopy as CopyIcon,
  Delete as DeleteIcon,
  Clear as ClearIcon,
  Search as SearchIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
  Refresh as RefreshIcon,
  DeleteSweep as DeleteSweepIcon,
  MoreVert as MoreVertIcon,
  FileDownload as FileDownloadIcon,
  FileUpload as FileUploadIcon,
  FilterList as FilterListIcon,
  Inventory as InventoryIcon,
  ListAlt as ListAltIcon,
  Folder as CategoryIcon,
  FolderOpen as GroupIcon,
  DirectionsCar as CarIcon,
  CalendarToday as CalendarIcon,
  Folder as FolderIcon,
  Close as CloseIcon
} from '@mui/icons-material';
import ReportDialog from '../../components/ReportDialog';
import type { CatalogColumn } from '../../components/CatalogDataTable';

interface PartComponent {
  _id: string;
  nameUA: string;
  nameRU: string;
  description: string;
  group: string;
  subgroup: string;
  groupId?: string;
  subgroupId?: string;
  createdBy?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

interface NameOption {
  _id: string;
  nameUA: string;
  nameRU: string;
  category?: string;
  groupId?: string;
}

// Функція для виправлення кодування тексту
  const fixEncoding = (text: string) => {
    if (!text) return text;
    
    // Спробуємо виправити поширені проблеми з кодуванням
    try {
      // Конвертуємо з можливих неправильних кодувань
      return text
        .replace(/Ã¯Ã¿Ã½/g, 'ї')
        .replace(/Ã¯Ã¿Â½/g, 'ї')
        .replace(/Ã¯Ã¿Â§/g, 'ї')
        .replace(/Ã¯Ã¿Â/g, 'ї')
        .replace(/Ã¯Ã¿/g, 'ї')
        .replace(/Ã¯/g, 'ї')
        .replace(/Ã¿/g, 'я')
        .replace(/Ã/g, 'І')
        .replace(/Â/g, 'і')
        .replace(/Ã/g, 'Г')
        .replace(/Â/g, 'в')
        .replace(/Ã/g, 'Д')
        .replace(/Â/g, 'д');
    } catch (error) {
      return text;
    }
  };

const PartComponentsPage = () => {

  const { showNotification } = useNotificationContext();

  // Стан та колонки для діалогу звіту (ReportDialog)
  const [reportDialog, setReportDialog] = useState(false);

  const reportColumns = useMemo<CatalogColumn[]>(() => [
    { field: 'createdAt', label: 'Дата', minWidth: 150 },
    { field: 'nameUA', label: 'Назва UA', minWidth: 200 },
    { field: 'nameRU', label: 'Назва RU', minWidth: 200 },
    { field: 'group', label: 'Група', minWidth: 150 },
    { field: 'subgroup', label: 'Підгрупа', minWidth: 150 },
    { field: 'createdByName', label: 'Хто вніс', minWidth: 120 },
  ], []);

  const renderReportCell = useCallback((
    item: PartComponent | null,
    column: CatalogColumn,
  ) => {
    if (!item) return <Skeleton animation="wave" />;
    switch (column.field) {
      case 'createdAt':
        return (
          <Typography variant="body2">
            {item.createdAt ? new Date(item.createdAt).toLocaleString('uk-UA') : '-'}
          </Typography>
        );
      case 'createdByName':
        return <Typography variant="body2">{item.createdByName || 'Невідомо'}</Typography>;
      case 'nameUA':
        return <Typography variant="body2">{item.nameUA || '-'}</Typography>;
      case 'nameRU':
        return <Typography variant="body2">{item.nameRU || '-'}</Typography>;
      case 'group':
        return <Typography variant="body2">{item.group || '-'}</Typography>;
      case 'subgroup':
        return <Typography variant="body2">{item.subgroup || '-'}</Typography>;
      default:
        return null;
    }
  }, []);


  const [components, setComponents] = useState<PartComponent[]>([]);
  const [groupOptions, setGroupOptions] = useState<NameOption[]>([]);
  const [subgroupsList, setSubgroupsList] = useState<NameOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' });
  const [importCancelled, setImportCancelled] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<PartComponent | null>(null);
  const [searchTerm, setSearchTerm] = usePersistedState('admin-filters:part-components:search', '');
  const [selectedGroup, setSelectedGroup] = usePersistedState('admin-filters:part-components:group', '');
  const [selectedSubgroup, setSelectedSubgroup] = usePersistedState('admin-filters:part-components:subgroup', '');
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' | 'info' });
  const [confirmDialog, setConfirmDialog] = useState({ 
    open: false, 
    title: '', 
    message: '', 
    onConfirm: () => {},
    type: 'delete' as 'delete' | 'cleanup'
  });
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [showFilters, setShowFilters] = usePersistedState('admin-filters:part-components:showFilters', false);
  
  // Стан для ширини стовпців
  const [columnWidths, setColumnWidths] = useState({
    nameUA: 300,
    nameRU: 300,
    group: 200,
    subgroup: 200,
    description: 200,
    actions: 120
  });
  
  // Функція для зміни ширини стовпців
  const handleColumnResize = (column: string, newWidth: number) => {
    const newWidths = {
      ...columnWidths,
      [column]: Math.max(80, Math.min(500, newWidth)) // Мінімум 80px, максимум 500px
    };
    
    setColumnWidths(newWidths);
    
    // Зберігаємо в localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('part-components-column-widths', JSON.stringify(newWidths));
    }
  };

  // Функція скасування імпорту
  const handleCancelImport = () => {
    setImportCancelled(true);
    setImportProgress({ current: 0, total: 0, message: 'Скасування імпорту...' });
  };

  // Завантажуємо збережені ширини стовпців після гідратації
  useEffect(() => {
    const saved = localStorage.getItem('part-components-column-widths');
    if (saved) {
      try {
        const savedWidths = JSON.parse(saved);
        setColumnWidths(savedWidths);
      } catch (e) {
        // Silent fail for localStorage parsing errors
      }
    }
  }, []);
  
  const [formData, setFormData] = useState({
    nameUA: '',
    nameRU: '',
    description: '',
    group: '',
    subgroup: '',
    groupId: '',
    subgroupId: ''
  });

  // Чи були дані вже завантажені (для тихого оновлення без спінера)
  const dataLoadedRef = useRef(false);

  // Завантаження даних
  const fetchComponents = async (pageNum = 1, reset = false, silent = false) => {
    if (reset) {
      if (!silent) setLoading(true);
      setPage(1);
      setHasMore(true);
    } else {
      setIsLoadingMore(true);
    }
    
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      if (selectedGroup) params.append('group', selectedGroup);
      if (selectedSubgroup) params.append('subgroup', selectedSubgroup);
      params.append('page', pageNum.toString());
      params.append('limit', '1000');
      
      const response = await fetch(`/api/part-components?${params}`);
      const data = await response.json();
      
      if (reset) {
        setComponents(data.components || []);
      } else {
        setComponents(prev => {
          const existingIds = new Set(prev.map(component => component._id));
          const newComponents = (data.components || []).filter((component: any) => !existingIds.has(component._id));
          return [...prev, ...newComponents];
        });
      }
      
      setTotalCount(data.totalCount || 0);
      setHasMore((data.components || []).length === 1000);
      dataLoadedRef.current = true;
    } catch (error) {
      setSnackbar({ open: true, message: 'Помилка завантаження даних', severity: 'error' });
    } finally {
      setLoading(false);
      setIsLoadingMore(false);
    }
  };

  const fetchGroupOptions = async () => {
    try {
      const response = await fetch('/api/groups');
      const data = await response.json();
      const sortedGroups = ((data.groups || []) as NameOption[])
        .slice()
        .sort((a, b) =>
          fixEncoding(a.nameUA || '').localeCompare(fixEncoding(b.nameUA || ''), 'uk') ||
          fixEncoding(a.nameRU || '').localeCompare(fixEncoding(b.nameRU || ''), 'uk')
        );
      setGroupOptions(sortedGroups);
    } catch (error) {
    }
  };

  const fetchSubgroupOptions = async () => {
    try {
      const response = await fetch('/api/subgroups');
      const data = await response.json();
      const sortedSubgroups = ((data.subgroups || []) as NameOption[])
        .slice()
        .sort((a, b) =>
          fixEncoding(a.nameUA || '').localeCompare(fixEncoding(b.nameUA || ''), 'uk') ||
          fixEncoding(a.nameRU || '').localeCompare(fixEncoding(b.nameRU || ''), 'uk')
        );
      setSubgroupsList(sortedSubgroups);
    } catch (error) {
    }
  };

  // Завантаження наступної сторінки
  const loadMore = () => {
    if (!isLoadingMore && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchComponents(nextPage, false);
    }
  };

  useEffect(() => {
    fetchComponents(1, true);
    fetchGroupOptions();
    fetchSubgroupOptions();
  }, [searchTerm, selectedGroup, selectedSubgroup]);

  // Оновлення даних при поверненні на вкладку (наприклад, після перейменування групи/підгрупи в іншій вкладці)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Тихе оновлення: не показуємо спінер, якщо дані вже на екрані
        fetchComponents(1, true, dataLoadedRef.current);
        fetchGroupOptions();
        fetchSubgroupOptions();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [searchTerm, selectedGroup, selectedSubgroup]);

  // Робимо функції глобальними для доступу з хедера
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).handleExport = handleExport;
      (window as any).handleImportClick = () => {
        document.getElementById('import-file-part-components')?.click();
      };
    }
    
    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).handleExport;
        delete (window as any).handleImportClick;
      }
    };
  }, []);

  // Infinite scroll
  useEffect(() => {
    const handleScroll = () => {
      const tableContainer = document.getElementById('part-components-table-container');
      if (tableContainer) {
        const { scrollTop, scrollHeight, clientHeight } = tableContainer;
        if (scrollTop + clientHeight >= scrollHeight - 100) {
          loadMore();
        }
      }
    };

    const tableContainer = document.getElementById('part-components-table-container');
    if (tableContainer) {
      tableContainer.addEventListener('scroll', handleScroll);
      return () => tableContainer.removeEventListener('scroll', handleScroll);
    }
  }, [isLoadingMore, hasMore, page]);

  // Стан для попередження про незбережені зміни
  const [closeWarningOpen, setCloseWarningOpen] = useState(false);
  const formSnapshotRef = useRef<string | null>(null);

  const isFormDirty = () =>
    formSnapshotRef.current !== null &&
    formSnapshotRef.current !== JSON.stringify(formData);

  const closeEditDialog = () => {
    setOpen(false);
    setEditingGroup(null);
    resetForm();
    formSnapshotRef.current = null;
  };

  const handleRequestClose = () => {
    if (isFormDirty()) {
      setCloseWarningOpen(true);
      return;
    }
    closeEditDialog();
  };

  const handleConfirmCloseWithoutSave = () => {
    setCloseWarningOpen(false);
    closeEditDialog();
  };

  // Обробка збереження
  const handleSave = async () => {
    try {
      const url = editingGroup ? `/api/part-components/${editingGroup._id}` : '/api/part-components';
      const method = editingGroup ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        setSnackbar({ open: true, message: 'Запчастину збережено успішно', severity: 'success' });
        closeEditDialog();
        fetchComponents(1, true);
      } else {
        let errorMessage = 'Помилка збереження запчастини';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch (jsonError) {
          errorMessage = `Помилка сервера: ${response.status} ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Помилка збереження запчастини';
      setSnackbar({ open: true, message: errorMessage, severity: 'error' });
    }
  };

  // Обробка видалення
  const handleDelete = (id: string) => {
    const component = components.find(grp => grp._id === id);
    setConfirmDialog({
      open: true,
      title: 'Видалити запчастину',
      message: `Ви впевнені, що хочете видалити запчастину "${component?.nameUA}"? Цю дію неможливо скасувати.`,
      type: 'delete',
      onConfirm: async () => {
        try {
          const response = await fetch(`/api/part-components/${id}`, { method: 'DELETE' });
          const data = await response.json().catch(() => ({}));
          
          if (response.ok) {
            setSnackbar({ open: true, message: 'Запчастину видалено успішно', severity: 'success' });
            fetchComponents(1, true);
          } else {
            setSnackbar({ open: true, message: data.error || 'Помилка видалення запчастини', severity: 'error' });
          }
        } catch (error) {
          setSnackbar({ open: true, message: 'Помилка видалення запчастини', severity: 'error' });
        }
        setConfirmDialog({ ...confirmDialog, open: false });
      }
    });
  };

  // Обробка редагування
  const handleEdit = (component: PartComponent) => {
    setEditingGroup(component);
    const data = {
      nameUA: component.nameUA || '',
      nameRU: component.nameRU || '',
      description: component.description || '',
      group: component.group || '',
      subgroup: component.subgroup || '',
      groupId: component.groupId || '',
      subgroupId: component.subgroupId || ''
    };
    setFormData(data);
    formSnapshotRef.current = JSON.stringify(data);
    setOpen(true);
  };

  // Обробка копіювання - відкриває діалог створення з заповненими полями
  const handleCopy = (component: PartComponent) => {
    setEditingGroup(null);
    const data = {
      nameUA: component.nameUA || '',
      nameRU: component.nameRU || '',
      description: component.description || '',
      group: component.group || '',
      subgroup: component.subgroup || '',
      groupId: component.groupId || '',
      subgroupId: component.subgroupId || ''
    };
    setFormData(data);
    formSnapshotRef.current = JSON.stringify(data);
    setOpen(true);
  };

  // Скидання форми
  const resetForm = () => {
    const emptyForm = {
      nameUA: '',
      nameRU: '',
      description: '',
      group: '',
      subgroup: '',
      groupId: '',
      subgroupId: ''
    };
    setFormData(emptyForm);
    return emptyForm;
  };

  // Обробка відкриття діалогу
  const handleOpen = () => {
    const emptyForm = resetForm();
    formSnapshotRef.current = JSON.stringify(emptyForm);
    setEditingGroup(null);
    setOpen(true);
  };

  // Очищення всіх підгруп
  const handleCleanup = () => {
    if (components.length === 0) {
      setSnackbar({
        open: true,
        message: 'База даних вже порожня',
        severity: 'info'
      });
      return;
    }

    // Спочатку експортуємо дані
    handleExport();
    
    // Потім очищаємо базу
    setTimeout(async () => {
      try {
        const response = await fetch('/api/admin/cleanup-part-components', { method: 'POST' });
        const data = await response.json();
        
        if (response.ok) {
          const kept = data.keptCount || 0;
          setSnackbar({ 
            open: true, 
            message: `База очищена. Експортовано ${data.exportedCount || components.length} запчастин` +
              (kept > 0 ? `. Залишено ${kept} записів` : ''), 
            severity: 'success' 
          });
          fetchComponents(1, true);
        } else {
          setSnackbar({ 
            open: true, 
            message: data.error || 'Помилка при очищенні запчастин', 
            severity: 'error' 
          });
        }
      } catch (error) {
        setSnackbar({ 
          open: true, 
          message: 'Помилка при очищенні запчастин', 
          severity: 'error' 
        });
      }
    }, 1000); // Затримка для завершення експорту
  };

  // Експорт підгруп
  const handleExport = async () => {
    try {
      // Отримуємо всі дані для експорту (без фільтрів)
      const response = await fetch('/api/part-components/export');
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch data for export');
      }
      
      const allComponents = data.components || [];
      
      const csvRows = [
        ['Назва UA', 'Назва RU', 'Група', 'Підгрупа', 'Опис'],
        ...allComponents.map((component: any) => [
          component.nameUA,
          component.nameRU,
          component.group || '',
          component.subgroup || '',
          component.description || ''
        ])
      ];
      
      const csvContent = csvRows.map((row: string[]) => row.map((cell: string) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      const exportedCount = csvRows.length - 1; // Мінус заголовок

      // BOM для коректного відображення кирилиці в Excel
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `запчастини_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      setSnackbar({
        open: true,
        message: `Експортовано ${exportedCount} запчастин`,
        severity: 'success'
      });
      
    } catch (error) {
      console.error('Export error:', error);
      setSnackbar({
        open: true,
        message: 'Помилка експорту',
        severity: 'error'
      });
    }
  };


  // Імпорт запчастин
  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportCancelled(false);
    setImportProgress({ current: 0, total: 0, message: 'Читання файлу...' });
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        let csv = e.target?.result as string;
        // Видаляємо BOM, якщо він є
        if (csv.charCodeAt(0) === 0xFEFF) {
          csv = csv.slice(1);
        }
        // parseCSVAlternative підтримує багаторядкові комірки в лапках
        const rows = parseCSVAlternative(csv);
        const headers = rows[0] || [];
        
        // Валідація заголовків - повна перевірка всіх 5 колонок
        const expectedHeaders = ['Назва UA', 'Назва RU', 'Група', 'Підгрупа', 'Опис'];
        
        // Перевіряємо точну кількість колонок
        if (headers.length !== 5) {
          throw new Error(`Невірний формат файлу. Очікується 5 колонок, знайдено: ${headers.length}`);
        }
        
        // Перевіряємо всі колонки
        for (let i = 0; i < expectedHeaders.length; i++) {
          if (headers[i] !== expectedHeaders[i]) {
            throw new Error(`Невірний формат файлу. Очікується колонка "${expectedHeaders[i]}", знайдено: "${headers[i]}"`);
          }
        }

        setImportProgress({ current: 0, total: rows.length - 1, message: 'Обробка даних...' });

        const importedGroups = [];
        const totalRows = rows.length - 1;

        for (let i = 1; i < rows.length; i++) {
          // Перевіряємо чи скасовано імпорт
          if (importCancelled) {
            setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
            return;
          }

          const values = rows[i];
          if (values[0] && values[1] && values[3]) {
            importedGroups.push({
              nameUA: values[0],
              nameRU: values[1],
              group: values[2] || '',
              subgroup: values[3] || '',
              description: values[4] || ''
            });
          }
          
          // Оновлюємо прогрес для кожного рядка з невеликою затримкою для візуального ефекту
          const progress = i;
          const percentage = Math.round((progress / totalRows) * 100);
          
          setImportProgress({ 
            current: progress, 
            total: totalRows, 
            message: `Оброблено ${progress} з ${totalRows} рядків (${percentage}%)` 
          });
          
          // Невелика затримка для візуального ефекту (тільки для перших 50 рядків)
          if (i <= 50 && i % 5 === 0) {
            await new Promise(resolve => setTimeout(resolve, 50));
          }
        }

        // Відправляємо на сервер з покроковим прогресом
        setImportProgress({ 
          current: totalRows, 
          total: totalRows, 
          message: 'Підготовка до відправки...' 
        });
        
        // Перевіряємо чи скасовано імпорт перед відправкою
        if (importCancelled) {
          setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
          return;
        }
        
        
        setImportProgress({ 
          current: totalRows, 
          total: totalRows, 
          message: 'Відправка на сервер...' 
        });
        
        const response = await fetch('/api/part-components/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ components: importedGroups })
        });

        const responseData = await response.json();

        if (response.ok) {
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Завершення імпорту...' 
          });
          
          // Перевіряємо чи скасовано імпорт після успішної відповіді
          if (importCancelled) {
            setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
            return;
          }
          
          
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Завершено!' 
          });
          
          const message = `Імпортовано ${responseData.importedCount ?? 0} запчастин, пропущено ${responseData.skippedCount ?? 0}`;
          const errors = Array.isArray(responseData.errors) ? responseData.errors : [];
          if (errors.length > 0) {
            const shown = errors.slice(0, 3).map((e: any) => e.error || e.nameUA || String(e)).join(' | ');
            const rest = errors.length > 3 ? ` та ще ${errors.length - 3}` : '';
            setSnackbar({ open: true, message: `${message}. Помилки: ${shown}${rest}`, severity: 'error' });
          } else {
            setSnackbar({ open: true, message, severity: 'success' });
          }
          fetchComponents(1, true);
        } else {
          throw new Error('Помилка імпорту');
        }
      } catch (error) {
        setSnackbar({
          open: true,
          message: 'Помилка імпорту файлу',
          severity: 'error'
        });
      } finally {
        setImporting(false);
        setImportCancelled(false);
        setImportProgress({ current: 0, total: 0, message: '' });
        // Очищаємо input
        event.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <Box sx={ADMIN_PAGE_CONFIG.containerStyles}>
      <Container maxWidth="xl" sx={ADMIN_PAGE_CONFIG.contentStyles}>
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Box sx={{ 
          display: 'flex', 
          flexDirection: { xs: 'column', md: 'row' },
          justifyContent: 'space-between', 
          alignItems: { xs: 'stretch', md: 'center' }, 
          gap: 2,
          mb: 2 
        }}>
          {/* Навігація між сторінками */}
            <ToolsQuickNav />
          
          {/* Кнопки дій */}
          <Box sx={{ 
            display: 'flex', 
            gap: 1,
            justifyContent: 'flex-end'
          }}>
            <Tooltip title="Звіт">
              <IconButton
                sx={{
                  backgroundColor: 'info.main',
                  color: 'white',
                  '&:hover': {
                    backgroundColor: 'info.dark',
                    transform: 'scale(1.05)'
                  },
                  transition: 'all 0.2s ease-in-out',
                  width: 48,
                  height: 48
                }}
                onClick={() => setReportDialog(true)}
              >
                <ListAltIcon />
              </IconButton>
            </Tooltip>
            <IconButton
              sx={{ 
                backgroundColor: 'error.main',
                color: 'white',
                '&:hover': {
                  backgroundColor: 'error.dark',
                  transform: 'scale(1.05)'
                },
                transition: 'all 0.2s ease-in-out',
                width: 48,
                height: 48
              }}
              onClick={handleCleanup}
            >
              <DeleteSweepIcon />
            </IconButton>
            
            <IconButton
              sx={{ 
                backgroundColor: 'primary.main',
                color: 'white',
                '&:hover': {
                  backgroundColor: 'primary.dark',
                  transform: 'scale(1.05)'
                },
                transition: 'all 0.2s ease-in-out',
                width: 48,
                height: 48
              }}
              onClick={handleOpen}
            >
              <AddIcon />
            </IconButton>
          </Box>
        </Box>

        {/* Фільтри */}
        <Paper sx={{ mb: 1, p: 1 }}>
          {/* Кнопка розгортання фільтрів на мобільних */}
          <Box sx={{ 
            display: { xs: 'flex', md: 'none' }, 
            justifyContent: 'space-between', 
            alignItems: 'center', 
            mb: 2 
          }}>
            <Typography variant="h6">Фільтри</Typography>
            <Button
              variant="outlined"
              startIcon={<FilterListIcon />}
              onClick={() => setShowFilters(!showFilters)}
              sx={{
                fontWeight: 'medium',
                textTransform: 'none',
                fontSize: '0.875rem'
              }}
            >
              {showFilters ? 'Приховати' : 'Показати'}
            </Button>
          </Box>

          {/* Поля фільтрів */}
          <Box sx={{ 
            display: { xs: showFilters ? 'block' : 'none', md: 'block' }
          }}>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
              <TextField
                size="small"
                label="Пошук запчастин"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                  endAdornment: searchTerm ? (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => setSearchTerm('')} edge="end">
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null
                }}
                sx={{ flexGrow: 1 }}
              />
              <Autocomplete
                size="small"
                sx={{
                  minWidth: 200,
                  '& .MuiAutocomplete-clearIndicator': { visibility: 'visible' }
                }}
                options={Array.from(new Set(groupOptions.map(group => group.nameUA)))}
                value={selectedGroup || null}
                onChange={(_, newValue) => {
                  setSelectedGroup(newValue || '');
                  setSelectedSubgroup('');
                }}
                filterOptions={(options, { inputValue }) => filterOptionsByTokens(options, inputValue)}
                renderInput={(params) => <TextField {...params} label="Група" />}
                renderOption={(props, option) => (
                  <li {...props} key={option}>
                    {fixEncoding(option)}
                  </li>
                )}
              />
              <Autocomplete
                size="small"
                sx={{
                  minWidth: 200,
                  '& .MuiAutocomplete-clearIndicator': { visibility: 'visible' }
                }}
                options={Array.from(new Set(
                  subgroupsList
                    .filter(subgroup => !selectedGroup || subgroup.category === selectedGroup)
                    .map(subgroup => subgroup.nameUA)
                ))}
                value={selectedSubgroup || null}
                onChange={(_, newValue) => setSelectedSubgroup(newValue || '')}
                filterOptions={(options, { inputValue }) => filterOptionsByTokens(options, inputValue)}
                renderInput={(params) => <TextField {...params} label="Підгрупа" />}
                renderOption={(props, option) => (
                  <li {...props} key={option}>
                    {fixEncoding(option)}
                  </li>
                )}
              />
            </Box>
          </Box>
        </Paper>

        {/* Таблиця */}
        <Paper sx={ADMIN_PAGE_CONFIG.paperStyles}>
          <TableContainer 
            id="part-components-table-container"
            sx={{ 
              maxHeight: 'calc(100vh - 300px)',
              '&::-webkit-scrollbar': {
                width: '8px',
              },
              '&::-webkit-scrollbar-track': {
                background: '#f1f1f1',
              },
              '&::-webkit-scrollbar-thumb': {
                background: '#c1c1c1',
                borderRadius: '4px',
              },
              '&::-webkit-scrollbar-thumb:hover': {
                background: '#a8a8a8',
              }
            }}
          >
            <Table stickyHeader>
              <TableHead>
                <TableRow sx={{ 
                  '& .MuiTableCell-root': {
                    backgroundColor: 'background.paper',
                    borderBottom: '1px solid',
                    borderBottomColor: 'divider',
                    position: 'sticky',
                    top: 0,
                    zIndex: 1
                  }
                }}>
                  <TableCell sx={{ width: columnWidths.nameUA, minWidth: 80, maxWidth: 500 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Назва UA</span>
                      <Box
                        sx={{
                          width: '4px',
                          height: '20px',
                          backgroundColor: 'grey.300',
                          cursor: 'col-resize',
                          '&:hover': { backgroundColor: 'primary.main' }
                        }}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const startX = e.clientX;
                          const startWidth = columnWidths.nameUA;
                          
                          const handleMouseMove = (e: MouseEvent) => {
                            const newWidth = startWidth + (e.clientX - startX);
                            handleColumnResize('nameUA', newWidth);
                          };
                          
                          const handleMouseUp = () => {
                            document.removeEventListener('mousemove', handleMouseMove);
                            document.removeEventListener('mouseup', handleMouseUp);
                          };
                          
                          document.addEventListener('mousemove', handleMouseMove);
                          document.addEventListener('mouseup', handleMouseUp);
                        }}
                      />
                    </Box>
                  </TableCell>
                  <TableCell sx={{ width: columnWidths.nameRU, minWidth: 80, maxWidth: 500 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Назва RU</span>
                      <Box
                        sx={{
                          width: '4px',
                          height: '20px',
                          backgroundColor: 'grey.300',
                          cursor: 'col-resize',
                          '&:hover': { backgroundColor: 'primary.main' }
                        }}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const startX = e.clientX;
                          const startWidth = columnWidths.nameRU;
                          
                          const handleMouseMove = (e: MouseEvent) => {
                            const newWidth = startWidth + (e.clientX - startX);
                            handleColumnResize('nameRU', newWidth);
                          };
                          
                          const handleMouseUp = () => {
                            document.removeEventListener('mousemove', handleMouseMove);
                            document.removeEventListener('mouseup', handleMouseUp);
                          };
                          
                          document.addEventListener('mousemove', handleMouseMove);
                          document.addEventListener('mouseup', handleMouseUp);
                        }}
                      />
                    </Box>
                  </TableCell>
                  <TableCell sx={{ width: columnWidths.description, minWidth: 80, maxWidth: 500 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Опис</span>
                      <Box
                        sx={{
                          width: '4px',
                          height: '20px',
                          backgroundColor: 'grey.300',
                          cursor: 'col-resize',
                          '&:hover': { backgroundColor: 'primary.main' }
                        }}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const startX = e.clientX;
                          const startWidth = columnWidths.description;
                          
                          const handleMouseMove = (e: MouseEvent) => {
                            const newWidth = startWidth + (e.clientX - startX);
                            handleColumnResize('description', newWidth);
                          };
                          
                          const handleMouseUp = () => {
                            document.removeEventListener('mousemove', handleMouseMove);
                            document.removeEventListener('mouseup', handleMouseUp);
                          };
                          
                          document.addEventListener('mousemove', handleMouseMove);
                          document.addEventListener('mouseup', handleMouseUp);
                        }}
                      />
                    </Box>
                  </TableCell>
                  <TableCell sx={{ width: columnWidths.group, minWidth: 80, maxWidth: 500 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Група</span>
                      <Box
                        sx={{
                          width: '4px',
                          height: '20px',
                          backgroundColor: 'grey.300',
                          cursor: 'col-resize',
                          '&:hover': { backgroundColor: 'primary.main' }
                        }}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const startX = e.clientX;
                          const startWidth = columnWidths.group;
                          
                          const handleMouseMove = (e: MouseEvent) => {
                            const newWidth = startWidth + (e.clientX - startX);
                            handleColumnResize('group', newWidth);
                          };
                          
                          const handleMouseUp = () => {
                            document.removeEventListener('mousemove', handleMouseMove);
                            document.removeEventListener('mouseup', handleMouseUp);
                          };
                          
                          document.addEventListener('mousemove', handleMouseMove);
                          document.addEventListener('mouseup', handleMouseUp);
                        }}
                      />
                    </Box>
                  </TableCell>
                  <TableCell sx={{ width: columnWidths.subgroup, minWidth: 80, maxWidth: 500 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Підгрупа</span>
                      <Box
                        sx={{
                          width: '4px',
                          height: '20px',
                          backgroundColor: 'grey.300',
                          cursor: 'col-resize',
                          '&:hover': { backgroundColor: 'primary.main' }
                        }}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const startX = e.clientX;
                          const startWidth = columnWidths.subgroup;
                          
                          const handleMouseMove = (e: MouseEvent) => {
                            const newWidth = startWidth + (e.clientX - startX);
                            handleColumnResize('subgroup', newWidth);
                          };
                          
                          const handleMouseUp = () => {
                            document.removeEventListener('mousemove', handleMouseMove);
                            document.removeEventListener('mouseup', handleMouseUp);
                          };
                          
                          document.addEventListener('mousemove', handleMouseMove);
                          document.addEventListener('mouseup', handleMouseUp);
                        }}
                      />
                    </Box>
                  </TableCell>
                  <TableCell sx={{ width: 150 }}>Дата створення</TableCell>
                  <TableCell align="right" sx={{ width: columnWidths.actions, minWidth: 80, maxWidth: 500 }}>
                    Дії
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      <CircularProgress />
                    </TableCell>
                  </TableRow>
                ) : components.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      Немає даних
                    </TableCell>
                  </TableRow>
                ) : (
                  components.map((component, index) => (
                    <TableRow key={`${component._id}-${index}`}>
                      <TableCell sx={{ width: columnWidths.nameUA, minWidth: 150, maxWidth: 300 }}>
                        <Tooltip title={fixEncoding(component.nameUA) || '-'} placement="top" arrow enterDelay={300}>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {fixEncoding(component.nameUA) || '-'}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={{ width: columnWidths.nameRU, minWidth: 150, maxWidth: 300 }}>
                        <Tooltip title={fixEncoding(component.nameRU) || '-'} placement="top" arrow enterDelay={300}>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {fixEncoding(component.nameRU) || '-'}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={{ width: columnWidths.description, maxWidth: columnWidths.description }}>
                        <Tooltip title={fixEncoding(component.description) || '-'} placement="top" arrow enterDelay={300}>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {fixEncoding(component.description) || '-'}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={{ width: columnWidths.group, maxWidth: columnWidths.group }}>
                        <Tooltip title={fixEncoding(component.group) || '-'} placement="top" arrow enterDelay={300}>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {fixEncoding(component.group) || '-'}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={{ width: columnWidths.subgroup, maxWidth: columnWidths.subgroup }}>
                        <Tooltip title={fixEncoding(component.subgroup) || '-'} placement="top" arrow enterDelay={300}>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {fixEncoding(component.subgroup) || '-'}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={{ width: 150 }}>
                        <Typography 
                          variant="body2"
                          sx={{ 
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            display: 'block'
                          }}
                        >
                          {new Date(component.createdAt).toLocaleDateString('uk-UA')}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ width: columnWidths.actions, maxWidth: columnWidths.actions }}>
                        <ContextMenu
                          actions={[
                            {
                              id: 'edit',
                              label: 'Редагувати',
                              icon: <EditIcon />,
                              onClick: () => handleEdit(component),
                              color: 'info'
                            },
                            {
                              id: 'copy',
                              label: 'Копіювати',
                              icon: <CopyIcon />,
                              onClick: () => handleCopy(component),
                              color: 'success'
                            },
                            {
                              id: 'delete',
                              label: 'Видалити',
                              icon: <DeleteIcon />,
                              onClick: () => handleDelete(component._id),
                              color: 'error',
                              danger: true,
                              divider: true
                            }
                          ]}
                          menuId={`part-component-menu-${component._id}`}
                          tooltip="Дії із запчастиною"
                          buttonSize="small"
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
                {isLoadingMore && (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      <CircularProgress size={24} />
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          {totalCount > 0 && (
            <Box sx={{ p: 2, textAlign: 'center', borderTop: 1, borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary">
                Показано {components.length} з {totalCount} запчастин
              </Typography>
            </Box>
          )}
        </Paper>

        {/* Діалог редагування */}
        <Dialog
          open={open}
          onClose={(_, reason) => {
            if (reason === 'escapeKeyDown') {
              handleRequestClose();
            }
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {editingGroup ? 'Редагувати запчастину' : 'Додати запчастину'}
            <IconButton onClick={handleRequestClose} size="small" sx={{ color: 'text.secondary' }}>
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <Box sx={{ mt: 2 }}>
              <TextField
                fullWidth
                label="Назва UA"
                value={formData.nameUA}
                onChange={(e) => setFormData({ ...formData, nameUA: e.target.value })}
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                label="Назва RU"
                value={formData.nameRU}
                onChange={(e) => setFormData({ ...formData, nameRU: e.target.value })}
                sx={{ mb: 2 }}
              />
              <Autocomplete
                fullWidth
                options={groupOptions}
                getOptionLabel={(option: NameOption) => fixEncoding(option.nameUA) || ''}
                value={groupOptions.find(group => group._id === formData.groupId)
                  ?? groupOptions.find(group => group.nameUA === formData.group)
                  ?? null}
                onChange={(_, newValue: NameOption | null) => setFormData({
                  ...formData,
                  group: newValue?.nameUA || '',
                  groupId: newValue?._id || '',
                  subgroup: '',
                  subgroupId: ''
                })}
                filterOptions={(options: NameOption[], { inputValue }) => {
                  return filterOptionsByTokens(
                    options,
                    inputValue,
                    (option) => `${fixEncoding(option.nameUA)} ${fixEncoding(option.nameRU)}`
                  );
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Група" sx={{ mb: 2 }} />
                )}
                renderOption={(props, option: NameOption) => {
                  const { key, ...otherProps } = props;
                  return (
                    <li key={key} {...otherProps}>
                      <Box>
                        <Typography variant="body1">{fixEncoding(option.nameUA)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {fixEncoding(option.nameRU)}
                        </Typography>
                      </Box>
                    </li>
                  );
                }}
              />
              <Autocomplete
                fullWidth
                options={subgroupsList.filter(subgroup =>
                  formData.groupId
                    ? (subgroup.groupId ? subgroup.groupId === formData.groupId : subgroup.category === formData.group)
                    : (formData.group ? subgroup.category === formData.group : true)
                )}
                getOptionLabel={(option: NameOption) => fixEncoding(option.nameUA) || ''}
                value={subgroupsList.find(subgroup =>
                  subgroup._id === formData.subgroupId ||
                  (subgroup.nameUA === formData.subgroup && (!formData.group || subgroup.category === formData.group))
                ) || null}
                onChange={(_, newValue: NameOption | null) => setFormData({
                  ...formData,
                  subgroup: newValue?.nameUA || '',
                  subgroupId: newValue?._id || ''
                })}
                disabled={!formData.group}
                filterOptions={(options: NameOption[], { inputValue }) => {
                  return filterOptionsByTokens(
                    options,
                    inputValue,
                    (option) => `${fixEncoding(option.nameUA)} ${fixEncoding(option.nameRU)}`
                  );
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Підгрупа" sx={{ mb: 2 }} disabled={!formData.group} helperText={!formData.group ? 'Спочатку оберіть групу' : ''} />
                )}
                renderOption={(props, option: NameOption) => {
                  const { key, ...otherProps } = props;
                  return (
                    <li key={key} {...otherProps}>
                      <Box>
                        <Typography variant="body1">{fixEncoding(option.nameUA)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {fixEncoding(option.nameRU)}
                        </Typography>
                      </Box>
                    </li>
                  );
                }}
              />
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Опис"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleRequestClose} startIcon={<CancelIcon />}>
              Скасувати
            </Button>
            <Button onClick={handleSave} variant="contained" startIcon={<SaveIcon />}>
              Зберегти
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог попередження при закритті з незбереженими змінами */}
        <Dialog open={closeWarningOpen} onClose={() => setCloseWarningOpen(false)}>
          <DialogTitle>Є незбережені зміни</DialogTitle>
          <DialogContent>
            <DialogContentText>
              У вас є незбережені зміни. Ви впевнені, що хочете закрити вікно без збереження?
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCloseWarningOpen(false)} startIcon={<CancelIcon />}>
              Відмінити
            </Button>
            <Button
              onClick={handleConfirmCloseWithoutSave}
              variant="contained"
              color="error"
              startIcon={<CloseIcon />}
            >
              Закрити без збереження
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог підтвердження */}
        <Dialog 
          open={confirmDialog.open} 
          onClose={() => setConfirmDialog({ ...confirmDialog, open: false })}
          maxWidth="lg"
          fullWidth
        >
          <DialogTitle sx={{ 
            color: confirmDialog.type === 'cleanup' ? 'error.main' : 'warning.main',
            display: 'flex',
            alignItems: 'center',
            gap: 1
          }}>
            {confirmDialog.type === 'cleanup' ? '⚠️' : '🗑️'} {confirmDialog.title}
          </DialogTitle>
          <DialogContent>
            <Typography variant="body1" sx={{ mt: 1 }}>
              {confirmDialog.message}
            </Typography>
          </DialogContent>
          <DialogActions sx={{ p: 3, gap: 1 }}>
            <Button 
              onClick={() => setConfirmDialog({ ...confirmDialog, open: false })}
              variant="outlined"
            >
              Скасувати
            </Button>
            <Button 
              onClick={confirmDialog.onConfirm}
              variant="contained"
              color={confirmDialog.type === 'cleanup' ? 'error' : 'warning'}
              autoFocus
            >
              {confirmDialog.type === 'cleanup' ? 'Очистити всі запчастини' : 'Видалити'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Меню з трьома крапками */}
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
        >
          <MenuItem onClick={() => {
            handleExport();
            setMenuAnchor(null);
          }}>
            <FileDownloadIcon sx={{ mr: 1 }} />
            Завантажити CSV
          </MenuItem>
          <MenuItem 
            onClick={() => {
              setMenuAnchor(null);
              document.getElementById('import-file-part-components')?.click();
            }}
            disabled={importing}
          >
            {importing ? (
              <CircularProgress size={20} sx={{ mr: 1 }} />
            ) : (
              <FileUploadIcon sx={{ mr: 1 }} />
            )}
            {importing ? 'Імпорт...' : 'Оновити БД з файлу'}
          </MenuItem>
        </Menu>

        {/* Індикатор прогресу імпорту */}
        {importing && (
          <Dialog 
            open={importing} 
            maxWidth="sm" 
            fullWidth
            onClose={() => {
              setImporting(false);
              setImportProgress({ current: 0, total: 0, message: '' });
            }}
          >
            <DialogTitle>Імпорт запчастин</DialogTitle>
            <DialogContent>
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  {importProgress.message}
                </Typography>
                <LinearProgress 
                  variant={importProgress.total > 0 ? "determinate" : "indeterminate"}
                  value={importProgress.total > 0 ? (importProgress.current / importProgress.total) * 100 : 0}
                  sx={{ mb: 1 }}
                />
                {importProgress.total > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    {importProgress.current} з {importProgress.total} ({Math.round((importProgress.current / importProgress.total) * 100)}%)
                  </Typography>
                )}
              </Box>
            </DialogContent>
            <DialogActions>
              <Button 
                onClick={() => {
                  // Показуємо інформаційне повідомлення про імпорт у фоновому режимі
                  showNotification('Імпорт триває у фоновому режимі. Ви можете продовжити роботу.', 'info');
                  setImporting(false);
                  setImportProgress({ current: 0, total: 0, message: '' });
                  setImportCancelled(false);
                }} 
                variant="outlined"
                sx={{ mr: 1 }}
              >
                Закрити
              </Button>
              <Button 
                onClick={handleCancelImport} 
                color="error"
                disabled={importCancelled}
              >
                Скасувати імпорт
              </Button>
            </DialogActions>
          </Dialog>
        )}

        {/* Прихований input для імпорту */}
        <input
          type="file"
          accept=".csv"
          onChange={handleImport}
          style={{ display: 'none' }}
          id="import-file-part-components"
        />

        {/* Snackbar для повідомлень */}
        <Snackbar
          open={snackbar.open}
          autoHideDuration={6000}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
          sx={{ top: 16 }}
        >
          <Alert severity={snackbar.severity}>
            {snackbar.message}
          </Alert>
        </Snackbar>
        {/* Діалог звіту */}
        <ReportDialog
          open={reportDialog}
          onClose={() => setReportDialog(false)}
          apiPath="/api/part-components/report"
          title="Звіт по запчастинах"
          summaryLabel="Всього внесено запчастин"
          columns={reportColumns}
          renderCell={renderReportCell}
          searchPlaceholder="Пошук (назва)"
          columnWidthsStorageKey="partComponentsReportColumnWidths"
        />

        </Box>
      </Container>
    </Box>
  );
};

export default function PartComponentsPageGuard() {
  return (
    <ToolGuard tool="partComponents">
      <PartComponentsPage />
    </ToolGuard>
  );
}
