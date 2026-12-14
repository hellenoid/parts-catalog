'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { useImportContext } from '../../contexts/ImportContext';
import Papa from 'papaparse';
import { parseCSVLineSmart, parseCSVLineSmartWithMerge, parseCSVAlternative } from '../../lib/csv-parser';
import { filterOptionsByTokens } from '../../lib/search-utils';
import { usePersistedState } from '../../../hooks/usePersistedState';
import { hasToolAccess } from '../../lib/tools-permissions';
import ToolsQuickNav from '../../components/ToolsQuickNav';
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
  DialogActions,
  IconButton,
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Card,
  CardContent,
  CircularProgress,
  InputAdornment,
  Skeleton,
  Tooltip,
  Menu,
  AppBar,
  Toolbar,
  Autocomplete,
  LinearProgress
} from '@mui/material';
import { ADMIN_PAGE_CONFIG } from '../../lib/admin-page-config';
import ConfirmDialog from '../../components/ConfirmDialog';
import ContextMenu from '../../../components/ui/ContextMenu';
import ReportDialog from '../../components/ReportDialog';
import type { CatalogColumn } from '../../components/CatalogDataTable';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Clear as ClearIcon,
  Search as SearchIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
  Refresh as RefreshIcon,
  DeleteSweep as DeleteSweepIcon,
  MoreVert as MoreVertIcon,
  FilterList as FilterListIcon,
  FileDownload as FileDownloadIcon,
  FileUpload as FileUploadIcon,
  Inventory as InventoryIcon,
  ListAlt as ListAltIcon,
  Folder as CategoryIcon,
  FolderOpen as GroupIcon,
  DirectionsCar as CarIcon,
  CalendarToday as CalendarIcon,
  Folder as FolderIcon,
  Close as CloseIcon,
  ContentCopy as CopyIcon
} from '@mui/icons-material';

interface PartNameDirectory {
  _id: string;
  nameUA: string;
  alternativeNameUA: string;
  nameRU: string;
  alternativeNameRU: string;
  category: string;
  group: string;
  component: string;
  mountingSide: string;
  createdAt: string;
  updatedAt: string;
}

interface PartNameReportItem {
  _id: string;
  nameUA?: string;
  nameRU?: string;
  category?: string;
  group?: string;
  component?: string;
  createdAt: string;
  createdBy?: string;
  createdByName?: string;
}

// Мемоізований компонент для рядка таблиці
const PartNameRow = memo(({ 
  name, 
  index, 
  columnWidths, 
  deleting, 
  handleEditItem, 
  handleDeleteItem,
  handleCopyItem 
}: {
  name: PartNameDirectory;
  index: number;
  columnWidths: any;
  deleting: string | null;
  handleEditItem: (name: PartNameDirectory) => void;
  handleDeleteItem: (id: string) => void;
  handleCopyItem: (name: PartNameDirectory) => void;
}) => {
  // Мемоізуємо дані для рядка
  const rowData = useMemo(() => ({
    id: `${name._id}-${index}`,
    nameUA: name.nameUA,
    nameRU: name.nameRU || '-',
    group: name.group || '-',
    category: name.category || '-',
    component: name.component || '-',
    mountingSide: name.mountingSide || '-'
  }), [name._id, index, name.nameUA, name.nameRU, name.group, name.category, name.component, name.mountingSide]);

  return (
    <TableRow 
      key={rowData.id}
      hover
      sx={{ 
        height: '48px',
        '& .MuiTableCell-root': {
          padding: '8px 16px',
          verticalAlign: 'middle'
        }
      }}
    >
      <TableCell sx={{ width: columnWidths.nameUA, maxWidth: columnWidths.nameUA }}>
        <Tooltip title={rowData.nameUA} placement="top" arrow enterDelay={300}>
          <Typography 
            variant="body2" 
            sx={{ 
              fontWeight: 500,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'block'
            }}
          >
            {rowData.nameUA}
          </Typography>
        </Tooltip>
      </TableCell>
      <TableCell sx={{ width: columnWidths.nameRU, maxWidth: columnWidths.nameRU }}>
        <Tooltip title={rowData.nameRU} placement="top" arrow enterDelay={300}>
          <Typography 
            variant="body2"
            sx={{ 
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'block'
            }}
          >
            {rowData.nameRU}
          </Typography>
        </Tooltip>
      </TableCell>
      <TableCell sx={{ width: columnWidths.category, maxWidth: columnWidths.category }}>
        <Tooltip title={rowData.group} placement="top" arrow enterDelay={300}>
          <Typography 
            variant="body2"
            sx={{ 
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'block'
            }}
          >
            {rowData.group}
          </Typography>
        </Tooltip>
      </TableCell>
      <TableCell sx={{ width: columnWidths.group, maxWidth: columnWidths.group }}>
        <Tooltip title={rowData.category} placement="top" arrow enterDelay={300}>
          <Typography 
            variant="body2"
            sx={{ 
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'block'
            }}
          >
            {rowData.category}
          </Typography>
        </Tooltip>
      </TableCell>
      <TableCell sx={{ width: columnWidths.component, maxWidth: columnWidths.component }}>
        <Tooltip title={rowData.component} placement="top" arrow enterDelay={300}>
          <Typography 
            variant="body2"
            sx={{ 
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'block'
            }}
          >
            {rowData.component}
          </Typography>
        </Tooltip>
      </TableCell>
      <TableCell sx={{ width: columnWidths.mountingSide, maxWidth: columnWidths.mountingSide }}>
        <Tooltip title={rowData.mountingSide} placement="top" arrow enterDelay={300}>
          <Typography 
            variant="body2"
            sx={{ 
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'block'
            }}
          >
            {rowData.mountingSide}
          </Typography>
        </Tooltip>
      </TableCell>
      <TableCell align="right" sx={{ width: columnWidths.actions, maxWidth: columnWidths.actions }}>
        <ContextMenu
          actions={[
            {
              id: 'edit',
              label: 'Редагувати',
              icon: <EditIcon />,
              onClick: () => handleEditItem(name),
              color: 'info'
            },
            {
              id: 'copy',
              label: 'Копіювати',
              icon: <CopyIcon />,
              onClick: () => handleCopyItem(name),
              color: 'success'
            },
            {
              id: 'delete',
              label: deleting === name._id ? 'Видалення...' : 'Видалити',
              icon: deleting === name._id ? null : <DeleteIcon />,
              onClick: () => handleDeleteItem(name._id),
              loading: deleting === name._id,
              disabled: deleting === name._id,
              color: 'error',
              danger: true,
              divider: true
            }
          ]}
          menuId={`part-name-menu-${name._id}`}
          tooltip="Дії з назвою"
          buttonSize="small"
        />
      </TableCell>
    </TableRow>
  );
});

PartNameRow.displayName = 'PartNameRow';

const PartNamesPage = () => {
  const { showNotification } = useNotificationContext();
  const { startImport, stopImport, updateProgress } = useImportContext();
  const [partNames, setPartNames] = useState<PartNameDirectory[]>([]);
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  
  const [groupsList, setGroupsList] = useState<{_id: string, nameUA: string, nameRU: string}[]>([]);
  const [subgroupsList, setSubgroupsList] = useState<{_id: string, nameUA: string, nameRU: string, category?: string}[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' });
  const [importCancelled, setImportCancelled] = useState(false);
  const [showProgressBar, setShowProgressBar] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const importCancelledRef = useRef(false);

  // Helper функція для оновлення прогресу
  const updateProgressWithContext = (progress: { current: number; total: number; message: string }) => {
    setImportProgress(progress);
    updateProgress({ ...progress, section: 'довідника найменувань' });
  };
  const [totalCount, setTotalCount] = useState(0);
  const [showFilters, setShowFilters] = usePersistedState('admin-filters:part-names:showFilters', false);
  
  // Стан для ширини стовпців
  const [columnWidths, setColumnWidths] = useState({
    nameUA: 300,
    nameRU: 300,
    category: 150,
    group: 150,
    component: 150,
    mountingSide: 150,
    actions: 120
  });
  
  // Стан для нескінченного прокручування груп
  const [groupsPage, setGroupsPage] = useState(1);
  const [groupsHasMore, setGroupsHasMore] = useState(true);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [groupsTotalCount, setGroupsTotalCount] = useState(0);
  
  // Стан для нескінченного прокручування підгруп
  const [subgroupsPage, setSubgroupsPage] = useState(1);
  const [subgroupsHasMore, setSubgroupsHasMore] = useState(true);
  const [subgroupsLoading, setSubgroupsLoading] = useState(false);
  const [subgroupsTotalCount, setSubgroupsTotalCount] = useState(0);

  // Перевірка дозволів
  useEffect(() => {
    const checkPermissions = async () => {
      try {
        const response = await fetch('/api/users/profile');
        if (response.ok) {
          const data = await response.json();
          setUserPermissions(data.permissions);
        } else {
          window.location.href = '/login';
        }
      } catch (error) {
        window.location.href = '/login';
      } finally {
        setPermissionsLoading(false);
      }
    };

    checkPermissions();
  }, []);

  // Робимо функції глобальними для доступу з хедера
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).handleExport = handleExport;
      (window as any).handleImportClick = () => {
        document.getElementById('import-file-names')?.click();
      };
    }
    
    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).handleExport;
        delete (window as any).handleImportClick;
      }
    };
  }, []);

  const [open, setOpen] = useState(false);
  const [editingName, setEditingName] = useState<PartNameDirectory | null>(null);
  const [searchTerm, setSearchTerm] = usePersistedState('admin-filters:part-names:search', '');
  const [selectedCategory, setSelectedCategory] = usePersistedState('admin-filters:part-names:category', '');
  const [selectedGroup, setSelectedGroup] = usePersistedState('admin-filters:part-names:group', '');
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);

  // Стан для діалогу звіту по внесених найменуваннях
  const [reportDialog, setReportDialog] = useState(false);
  
  // Стан для діалогу підтвердження
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'warning' as 'warning' | 'info' | 'error',
    loading: false
  });
  
  // Стан для фільтрованих списків
  const [filteredGroups, setFilteredGroups] = useState<{_id: string, nameUA: string, nameRU: string, category?: string}[]>([]);
  const [filteredSubgroups, setFilteredSubgroups] = useState<{_id: string, nameUA: string, nameRU: string}[]>([]);
  const [componentsList, setComponentsList] = useState<{_id: string, nameUA: string, nameRU: string, group?: string, subgroup?: string}[]>([]);

  const [formData, setFormData] = useState({
    nameUA: '',
    alternativeNameUA: '',
    nameRU: '',
    alternativeNameRU: '',
    category: '',
    group: '',
    component: '',
    mountingSide: ''
  });

  // Мемоізовані пошукові функції
  const findGroupByName = useCallback((name: string) => 
    groupsList.find((g: any) => g.nameUA === name),
    [groupsList]
  );

  const findSubgroupByName = useCallback((name: string, group?: string) => 
    subgroupsList.find((g: any) => g.nameUA === name && (!group || g.category === group)),
    [subgroupsList]
  );

  // Мемоізовані відсортовані списки для resetForm
  const sortedSubgroupsForReset = useMemo(() => 
    [...subgroupsList].sort((a: any, b: any) => a.nameUA.localeCompare(b.nameUA, 'uk')),
    [subgroupsList]
  );

  // Скидання форми - оптимізовано
  const resetForm = useCallback(() => {
    setFormData({
      nameUA: '',
      alternativeNameUA: '',
      nameRU: '',
      alternativeNameRU: '',
      category: '',
      group: '',
      component: '',
      mountingSide: ''
    });

    // Використовуємо мемоізовані відсортовані дані
    setFilteredGroups(sortedSubgroupsForReset);
    setFilteredSubgroups(groupsList);
  }, [sortedSubgroupsForReset, groupsList]);

  // Завантажуємо збережені ширини стовпців після гідратації
  useEffect(() => {
    const saved = localStorage.getItem('part-names-column-widths');
    if (saved) {
      try {
        const savedWidths = JSON.parse(saved);
        setColumnWidths(savedWidths);
      } catch (e) {
        // Silent fail for localStorage parsing errors
      }
    }
  }, []);

  // Чи були дані вже завантажені (для тихого оновлення без спінера)
  const dataLoadedRef = useRef(false);

  // Оптимізоване завантаження даних з useCallback
  const fetchPartNames = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      if (selectedCategory) params.append('category', selectedCategory);
      if (selectedGroup) params.append('group', selectedGroup);
      
      const response = await fetch(`/api/part-names?${params}`);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('Response error:', errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      setPartNames(data.names || []);
      setTotalCount(data.totalCount || 0);
      dataLoadedRef.current = true;
    } catch (error) {
      console.error('Error fetching part names:', error);
      showNotification('Помилка завантаження даних', 'error');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, selectedCategory, selectedGroup]);

  const fetchGroups = async (pageNum = 1, reset = false) => {
    if (reset) {
      setGroupsLoading(true);
      setGroupsPage(1);
      setGroupsHasMore(true);
    }
    
    try {
      const params = new URLSearchParams();
      params.append('page', pageNum.toString());
      params.append('limit', '1000'); // Великий ліміт для модальних вікон
      
      const response = await fetch(`/api/groups?${params}`, { cache: 'no-store' });
      const data = await response.json();
      
      // Сортуємо за sequenceNumber
      const sortedGroups = (data.groups || []).sort((a: any, b: any) => a.sequenceNumber - b.sequenceNumber);
      
      if (reset) {
        setGroupsList(sortedGroups);
      } else {
        setGroupsList(prev => [...prev, ...sortedGroups]);
      }
      
      setGroupsTotalCount(data.totalCount || 0);
      setGroupsHasMore(data.groups && data.groups.length === 1000);
    } catch (error) {
    } finally {
      setGroupsLoading(false);
    }
  };


  const fetchSubgroups = async (pageNum = 1, reset = false, categoryFilter = '') => {
    if (reset) {
      setSubgroupsLoading(true);
      setSubgroupsPage(1);
      setSubgroupsHasMore(true);
    }
    
    try {
      const params = new URLSearchParams();
      params.append('page', pageNum.toString());
      params.append('limit', '1000'); // Великий ліміт для модальних вікон
      if (categoryFilter) {
        params.append('category', categoryFilter);
      }
      
      const response = await fetch(`/api/subgroups?${params}`, { cache: 'no-store' });
      const data = await response.json();
      
      // Сортуємо за назвою (оскільки немає sequenceNumber)
      const sortedSubgroups = (data.subgroups || []).sort((a: any, b: any) => a.nameUA.localeCompare(b.nameUA, 'uk'));
      
      if (reset) {
        setSubgroupsList(sortedSubgroups);
        setFilteredSubgroups(sortedSubgroups);
      } else {
        setSubgroupsList(prev => [...prev, ...sortedSubgroups]);
        setFilteredSubgroups(prev => [...prev, ...sortedSubgroups]);
      }
      
      setSubgroupsTotalCount(data.totalCount || 0);
      setSubgroupsHasMore(data.subgroups && data.subgroups.length === 1000);
    } catch (error) {
    } finally {
      setSubgroupsLoading(false);
    }
  };

  
  // Дебаунс для пошуку та фільтрів
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      fetchPartNames();
    }, 300); // 300ms дебаунс

    return () => clearTimeout(timeoutId);
  }, [fetchPartNames]);

  // Завантаження списку запчастин (третій рівень класифікації)
  const fetchComponents = async () => {
    try {
      const response = await fetch('/api/part-components', { cache: 'no-store' });
      const data = await response.json();
      if (response.ok) {
        setComponentsList((data.components || []).sort((a: any, b: any) => a.nameUA.localeCompare(b.nameUA, 'uk')));
      }
    } catch (error) {
      console.error('Error fetching components:', error);
    }
  };

  // Окремі ефекти для завантаження груп, підгруп та запчастин
  useEffect(() => {
    fetchGroups(1, true);
    fetchSubgroups(1, true);
    fetchComponents();
  }, []);

  // Оновлюємо списки груп та підгруп при поверненні фокусу на вкладку
  // (вони могли бути додані на /admin/groups чи /admin/subgroups в іншій вкладці)
  useEffect(() => {
    const refreshDirectories = () => {
      if (open) {
        fetchGroups(1, true);
        fetchSubgroups(1, true);
        fetchComponents();
        fetchPartNames(dataLoadedRef.current);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshDirectories();
      }
    };
    window.addEventListener('focus', refreshDirectories);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', refreshDirectories);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open, fetchPartNames]);

  // Оновлення таблиці та довідників при поверненні на вкладку
  // (назви груп/підгруп/запчастин могли бути змінені в іншій вкладці)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Тихе оновлення: не показуємо спінер, якщо дані вже на екрані
        fetchPartNames(dataLoadedRef.current);
        fetchGroups(1, true);
        fetchSubgroups(1, true);
        fetchComponents();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [fetchPartNames]);

  // Завантаження дозволів користувача
  useEffect(() => {
    const fetchPermissions = async () => {
      try {
        const response = await fetch('/api/users/profile');
        const data = await response.json();
        setUserPermissions(data.permissions);
      } catch (error) {
      } finally {
        setPermissionsLoading(false);
      }
    };
    
    fetchPermissions();
  }, []);

  // Початкове завантаження при монтуванні компонента
  useEffect(() => {
    fetchPartNames();
  }, [fetchPartNames]);

  // Ініціалізація фільтрованих списків після завантаження даних - оптимізовано
  useEffect(() => {
    if (groupsList.length > 0 && filteredSubgroups.length === 0) {
      // Групи вже відсортовані за sequenceNumber
      setFilteredSubgroups(groupsList);
    }
  }, [groupsList.length, filteredSubgroups.length]);

  useEffect(() => {
    if (subgroupsList.length > 0 && filteredGroups.length === 0) {
      // Сортуємо підгрупи за назвою
      const sortedSubgroups = [...subgroupsList].sort((a: any, b: any) => a.nameUA.localeCompare(b.nameUA, 'uk'));
      setFilteredGroups(sortedSubgroups);
    }
  }, [subgroupsList.length, filteredGroups.length]);

  // Обробка збереження - оптимізовано
  const handleSave = useCallback(async () => {
    try {
      // Валідація - спочатку має бути обрана група, потім підгрупа
      if (!formData.group) {
        showNotification('Спочатку оберіть групу', 'error');
        return;
      }
      
      if (formData.category) {
        // Знаходимо підгрупу в списку підгруп з урахуванням обраної групи
        const selectedSubgroup = findSubgroupByName(formData.category, formData.group);

        if (!selectedSubgroup) {
          showNotification('Обрана підгрупа не знайдена в базі даних', 'error');
          return;
        }
      }

      if (!formData.component) {
        showNotification('Оберіть запчастину', 'error');
        return;
      }
      
      const url = editingName ? `/api/part-names/${editingName._id}` : '/api/part-names';
      const method = editingName ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        const data = await response.json();
        let message = 'Дані збережено успішно';
        
        // Якщо є інформація про синхронізацію, додаємо до повідомлення
        if (data.syncResults && data.syncResults.length > 0) {
          const totalSynced = data.syncResults.reduce((sum: number, result: any) => sum + result.modifiedCount, 0);
          if (totalSynced > 0) {
            message += `. Оновлено ${totalSynced} записів в OE базі запчастин`;
          }
        }
        
        showNotification(message, 'success');
        setOpen(false);
        setEditingName(null);
        resetForm();
        fetchPartNames();
      } else {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || `HTTP ${response.status}`);
      }
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Помилка збереження', 'error');
    }
  }, [formData, editingName, findSubgroupByName, fetchPartNames, resetForm]);

  // Оптимізовані обробники зміни з useCallback
  const handleGroupChange = useCallback((newGroup: string) => {
    // При зміні групи завжди очищуємо підгрупу, оскільки спочатку обирається група, потім підгрупа
    setFormData(prev => ({
      ...prev,
      group: newGroup,
      category: '', // Завжди очищаємо підгрупу при зміні групи
      component: '' // І запчастину
    }));
    
    // Оновлюємо фільтровані підгрупи для відображення
    if (newGroup) {
      const filteredSubgroups = subgroupsList.filter((subgroup: any) => subgroup.category === newGroup);
      setFilteredGroups(filteredSubgroups);
    } else {
      // Якщо група не вибрана, показуємо всі підгрупи
      setFilteredGroups(subgroupsList);
    }
  }, [subgroupsList]);

  const handleCategoryChange = useCallback((newCategory: string) => {
    setFormData(prev => ({ ...prev, category: newCategory, component: '' }));
    // Групу не змінюємо, оскільки спочатку має бути обрана група, потім підгрупа
  }, []);

  const handleComponentChange = useCallback((newComponent: string) => {
    setFormData(prev => ({ ...prev, component: newComponent }));
  }, []);

  
  // Очищення з автоматичним експортом
  const handleCleanup = () => {
    if (partNames.length === 0) {
      showNotification('База даних вже порожня', 'info');
      return;
    }

    setConfirmDialog({
      open: true,
      title: 'Очищення бази даних',
      message: `Ви впевнені, що хочете очистити базу даних? Буде видалено ${partNames.length} найменувань, крім тих, що використовуються в номерах запчастин. Дані будуть автоматично експортовані перед видаленням.`,
      type: 'error',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, loading: true }));
        
        // Спочатку експортуємо дані
        handleExport();
        
        // Потім очищаємо базу
        setTimeout(async () => {
          try {
            const response = await fetch('/api/admin/cleanup-part-names', { method: 'POST' });
            const data = await response.json();
            
            if (response.ok) {
              const kept = data.keptCount || 0;
              showNotification(
                `База очищена. Експортовано ${data.exportedCount || partNames.length} найменувань` +
                (kept > 0 ? `. Залишено ${kept} найменувань, що використовуються в номерах` : ''),
                'success'
              );
              fetchPartNames();
              setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
            } else {
              showNotification(data.error || 'Помилка при очищенні бази', 'error');
              setConfirmDialog(prev => ({ ...prev, loading: false }));
            }
          } catch (error) {
            showNotification('Помилка при очищенні бази', 'error');
            setConfirmDialog(prev => ({ ...prev, loading: false }));
          }
        }, 1000); // Затримка для завершення експорту
      }
    });
  };

  // Експорт довідника найменувань
  const handleExport = async () => {
    try {
      // Отримуємо всі дані для експорту (без фільтрів)
      const response = await fetch('/api/part-names/export');
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch data for export');
      }
      
      const allPartNames = data.partNames || [];
      
       const csvRows = [
         ['Назва UA', 'Альтернативна назва UA', 'Назва RU', 'Альтернативна назва RU', 'Група', 'Підгрупа', 'Сторона монтажу', 'Запчастина'],
         ...allPartNames.map((name: any) => {
           
           // Визначаємо групу та підгрупу з урахуванням можливих помилок в базі
           let groupName = name.group || '';
           let categoryName = name.category || '';
           
           // Якщо group порожній, спробуємо взяти з category
           if (!groupName && categoryName) {
             groupName = categoryName;
             categoryName = '';
           }
           
           return [
        name.nameUA,
           name.alternativeNameUA || '',
        name.nameRU,
           name.alternativeNameRU || '',
        groupName || '',        // Група
           categoryName || '',     // Підгрупа
           name.mountingSide || '',
           name.component || ''    // Запчастина
           ];
         })
       ];
       
       // Використовуємо PapaParse для правильного експорту CSV
       const csvContent = Papa.unparse(csvRows, {
         delimiter: ',',
         quoteChar: '"',
         escapeChar: '"'
       });
      const exportedCount = csvRows.length - 1; // Мінус заголовок

    // BOM для коректного відображення кирилиці в Excel
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `reference_names_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
      showNotification(`Експортовано ${exportedCount} найменувань`, 'success');
      
    } catch (error) {
      console.error('Export error:', error);
      showNotification('Помилка експорту', 'error');
    }
  };

  // Імпорт довідника найменувань
  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    startImport('довідника найменувань'); // Оповіщаємо контекст про початок імпорту
    setImporting(true);
    setImportCancelled(false);
    importCancelledRef.current = false;
    setImportProgress({ current: 0, total: 0, message: 'Читання файлу...' });
    updateProgress({ current: 0, total: 0, message: 'Читання файлу...', section: 'довідника найменувань' });
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const csv = e.target?.result as string;
         
         // Спочатку спробуємо стандартний парсинг
         let parseResult = Papa.parse(csv, {
           header: false,
           skipEmptyLines: true,
           delimiter: ',',
           quoteChar: '"',
           escapeChar: '"'
         });
         
         // Якщо є помилки або кількість колонок не відповідає заголовку, спробуємо інший підхід
         let lines = parseResult.data as string[][];
         const headerColumnCount = (lines[0] || []).length;
         const expectedColumns = headerColumnCount >= 8 ? 8 : 7;

         if (parseResult.errors.length > 0 || lines.some(line => line.length !== expectedColumns)) {
           
           // Альтернативний підхід: парсимо рядок за рядком з більш розумною логікою
           const csvLines = csv.split('\n').filter(line => line.trim());
           lines = [];
           
          for (const line of csvLines) {
            const parsedLine = parseCSVLineSmartWithMerge(line, expectedColumns);
            if (parsedLine.length > 0) {
              lines.push(parsedLine);
            }
          }
          
         }
         
         if (lines.length === 0) {
           throw new Error('Файл порожній');
         }
         
         const headers = lines[0];
        
         // Валідація заголовків - повна перевірка колонок (7 обов'язкових + опційна «Запчастина»)
         const expectedHeaders = ['Назва UA', 'Альтернативна назва UA', 'Назва RU', 'Альтернативна назва RU', 'Група', 'Підгрупа', 'Сторона монтажу'];

         // Перевіряємо кількість колонок: 7 (старий формат) або 8 (з запчастиною)
         if (headers.length !== 7 && headers.length !== 8) {
           throw new Error(`Невірний формат файлу. Очікується 7 або 8 колонок, знайдено: ${headers.length}`);
         }

         // Перевіряємо обов'язкові колонки
         for (let i = 0; i < expectedHeaders.length; i++) {
           if (headers[i] !== expectedHeaders[i]) {
             throw new Error(`Невірний формат файлу. Очікується колонка "${expectedHeaders[i]}", знайдено: "${headers[i]}"`);
           }
         }

         // Якщо є 8-ма колонка, вона має бути «Запчастина»
         if (headers.length === 8 && headers[7] !== 'Запчастина') {
           throw new Error(`Невірний формат файлу. 8-ма колонка має називатися "Запчастина", знайдено: "${headers[7]}"`);
         }
         
         // Визначаємо фактичну кількість колонок
         const actualColumns = headers.length;
         
         setImportProgress({ current: 0, total: lines.length - 1, message: 'Обробка даних...' });
         updateProgress({ current: 0, total: lines.length - 1, message: 'Обробка даних...', section: 'довідника найменувань' });

        const importedNames = [];
         const totalRows = lines.length - 1;
         
        for (let i = 1; i < lines.length; i++) {
          // Перевіряємо чи скасовано імпорт
          if (importCancelledRef.current) {
            setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
            return;
          }
          
          const values = lines[i];
           
           if (values[0] && values[0].trim()) {
             // Безпечно отримуємо значення з масиву
             const getValue = (index: number) => values[index]?.trim() || '';
             
             // Створюємо об'єкт з урахуванням фактичної кількості колонок
             const nameData: any = {
               nameUA: getValue(0),
               alternativeNameUA: '',
               nameRU: '',
               alternativeNameRU: '',
               category: '',
               group: '',
               component: '',
               mountingSide: ''
             };
             
             // Заповнюємо поля залежно від кількості колонок
             // Порядок колонок: Назва UA, Альтернативна назва UA, Назва RU, Альтернативна назва RU, Група, Підгрупа, Сторона монтажу
             if (actualColumns >= 2) nameData.alternativeNameUA = getValue(1);
             if (actualColumns >= 3) nameData.nameRU = getValue(2);
             if (actualColumns >= 4) nameData.alternativeNameRU = getValue(3);
             if (actualColumns >= 5) nameData.group = getValue(4);        // Група → group
             if (actualColumns >= 6) nameData.category = getValue(5);   // Підгрупа → category
             if (actualColumns >= 7) nameData.mountingSide = getValue(6);
             if (actualColumns >= 8) nameData.component = getValue(7);
             
             importedNames.push(nameData);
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
        if (importCancelledRef.current) {
          setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
          return;
        }
        
        // Невелика затримка для візуального ефекту
        await new Promise(resolve => setTimeout(resolve, 200));
        
        setImportProgress({ 
          current: totalRows, 
          total: totalRows, 
          message: 'Відправка на сервер...' 
        });
        
        const response = await fetch('/api/part-names/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ partNames: importedNames })
        });

        if (response.ok) {
          const responseData = await response.json();
          
          // Перевіряємо чи скасовано імпорт після успішної відповіді
          if (importCancelledRef.current) {
            setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
            return;
          }
          
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Завершення імпорту...' 
          });
          
          // Невелика затримка перед завершенням
          await new Promise(resolve => setTimeout(resolve, 300));
          
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Завершено!' 
          });
          
          const message = `Оброблено ${responseData.total || 0} найменувань: імпортовано ${responseData.imported || 0}${responseData.updated ? `, оновлено ${responseData.updated}` : ''}${responseData.skipped ? `, пропущено ${responseData.skipped}` : ''}`;
          if (responseData.errors && responseData.errors.length > 0) {
            const shown = responseData.errors.slice(0, 3).join(' | ');
            const rest = responseData.errors.length > 3 ? ` та ще ${responseData.errors.length - 3}` : '';
            showNotification(`${message}. Помилки: ${shown}${rest}`, 'error');
          } else {
            showNotification(message, 'success');
          }
          fetchPartNames();
        } else {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Помилка імпорту');
        }
      } catch (error) {
        console.error('Import error:', error);
        showNotification(error instanceof Error ? error.message : 'Помилка імпорту файлу', 'error');
      } finally {
        stopImport(); // Оповіщаємо контекст про завершення імпорту
        setImporting(false);
        setImportCancelled(false);
        importCancelledRef.current = false;
        setImportProgress({ current: 0, total: 0, message: '' });
        setShowProgressBar(false); // Ховаємо індикатор прогресу після завершення імпорту
        // Очищаємо input
        event.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Оптимізовані фільтровані списки з useMemo
  const sortedGroupsForFilter = useMemo(() => 
    [...groupsList].sort((a: any, b: any) => a.sequenceNumber - b.sequenceNumber).map((g: any) => g.nameUA),
    [groupsList]
  );
  
  const sortedSubgroupsForFilter = useMemo(() =>
    [...new Set(
      subgroupsList
        .filter((c: any) => !selectedGroup || c.category === selectedGroup)
        .map((c: any) => c.nameUA)
    )].sort((a, b) => a.localeCompare(b, 'uk')),
    [subgroupsList, selectedGroup]
  );

  // Мемоізовані опції для Autocomplete
  const groupOptions = useMemo(() => {
    const options = [...new Set(groupsList.map((group: any) => group.nameUA))];
    return options;
  }, [groupsList]);

  const subgroupOptions = useMemo(() => {
    // Показуємо тільки підгрупи з обраної групи
    if (formData.group) {
      const filtered = subgroupsList.filter((subgroup: any) => subgroup.category === formData.group);
      return [...new Set(filtered.map((subgroup: any) => subgroup.nameUA))];
    }
    // Якщо група не обрана, підгрупи не доступні
    return [];
  }, [subgroupsList, formData.group]);

  const componentOptions = useMemo(() => {
    // Показуємо тільки запчастини з обраної підгрупи
    if (formData.category) {
      const filtered = componentsList.filter((component: any) =>
        component.subgroup === formData.category && (!formData.group || component.group === formData.group)
      );
      return [...new Set(filtered.map((component: any) => component.nameUA))];
    }
    // Якщо підгрупа не обрана, запчастини не доступні
    return [];
  }, [componentsList, formData.category]);

  
  // Оптимізовано обробники подій
  const handleFormInputChange = useCallback((field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  }, []);

  const handleGroupFilterChange = useCallback((event: any, newValue: string | null) => {
    setSelectedGroup(newValue || '');
    // Підгрупа скидається, бо список залежить від обраної групи
    setSelectedCategory('');
  }, []);

  const handleCategoryFilterChange = useCallback((event: any, newValue: string | null) => {
    setSelectedCategory(newValue || '');
  }, []);

  const handleMountingSideChange = useCallback((event: any, newValue: string[]) => {
    setFormData(prev => ({ ...prev, mountingSide: newValue.join('; ') }));
  }, []);

  const handleLoadMoreGroups = useCallback(() => {
    if (!groupsLoading && groupsHasMore) {
      const nextPage = groupsPage + 1;
      setGroupsPage(nextPage);
      fetchGroups(nextPage, false);
    }
  }, [groupsLoading, groupsHasMore, groupsPage]);

  const handleLoadMoreSubgroups = useCallback(() => {
    if (!subgroupsLoading && subgroupsHasMore) {
      const nextPage = subgroupsPage + 1;
      setSubgroupsPage(nextPage);
      fetchSubgroups(nextPage, false);
    }
  }, [subgroupsLoading, subgroupsHasMore, subgroupsPage]);

  // Оптимізовані обробники для зміни ширини стовпців
  const handleColumnResize = useCallback((column: string, newWidth: number) => {
    const newWidths = {
      ...columnWidths,
      [column]: Math.max(80, Math.min(500, newWidth)) // Мінімум 80px, максимум 500px
    };
    
    setColumnWidths(newWidths);
    
    // Зберігаємо в localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('part-names-column-widths', JSON.stringify(newWidths));
    }
  }, [columnWidths]);

  // Оптимізовані обробники для інших дій
  const handleToggleFilters = useCallback(() => {
    setShowFilters(prev => !prev);
  }, []);

  const handleCancelImport = useCallback(() => {
    setImportCancelled(true);
    importCancelledRef.current = true;
    setImportProgress({ current: 0, total: 0, message: 'Скасування імпорту...' });
  }, []);

  const handleOpenModal = useCallback(() => {
    resetForm();
    setEditingName(null);
    setOpen(true);
  }, []);

  const handleCloseModal = useCallback(() => {
    setOpen(false);
  }, []);

  // Оптимізовані обробники для кнопок
  const handleRefreshData = useCallback(() => {
    fetchPartNames();
  }, [fetchPartNames]);

  const handleMenuClick = useCallback((event: React.MouseEvent<HTMLElement>) => {
    setMenuAnchor(event.currentTarget);
  }, []);

  const handleMenuClose = useCallback(() => {
    setMenuAnchor(null);
  }, []);

  const handleExportClick = useCallback(() => {
    handleExport();
    handleMenuClose();
  }, [handleExport, handleMenuClose]);

  const handleImportClick = useCallback(() => {
    handleMenuClose();
    document.getElementById('import-file-names')?.click();
  }, [handleMenuClose]);

  // Оптимізовані обробники для таблиці
  const handleEditItem = useCallback((name: PartNameDirectory) => {
    setEditingName(name);

    // Спочатку встановлюємо групу
    const groupValue = name.group || '';
    setFormData({
      nameUA: name.nameUA || '',
      alternativeNameUA: name.alternativeNameUA || '',
      nameRU: name.nameRU || '',
      alternativeNameRU: name.alternativeNameRU || '',
      category: '', // Поки не встановлюємо підгрупу
      group: groupValue,
      component: name.component || '',
      mountingSide: name.mountingSide || ''
    });

    // Фільтруємо підгрупи для обраної групи
    if (groupValue) {
      const filteredSubgroups = subgroupsList.filter((subgroup: any) => subgroup.category === groupValue);
      setFilteredGroups(filteredSubgroups);

      // Перевіряємо, чи існує підгрупа в відфільтрованому списку
      const categoryValue = name.category || '';
      if (categoryValue) {
        const isValidSubgroup = filteredSubgroups.some((subgroup: any) => subgroup.nameUA === categoryValue);
        if (isValidSubgroup) {
          // Встановлюємо підгрупу з невеликою затримкою, щоб UI встиг оновитися
          setTimeout(() => {
            setFormData(prev => ({ ...prev, category: categoryValue }));
          }, 50);
        }
      }
    }

    setOpen(true);
  }, [subgroupsList]);

  const handleCopyItem = useCallback((name: PartNameDirectory) => {
    setEditingName(null); // null означає створення нового запису

    // Копіюємо всі поля крім _id
    const groupValue = name.group || '';
    setFormData({
      nameUA: name.nameUA || '',
      alternativeNameUA: name.alternativeNameUA || '',
      nameRU: name.nameRU || '',
      alternativeNameRU: name.alternativeNameRU || '',
      category: name.category || '',
      group: groupValue,
      component: name.component || '',
      mountingSide: name.mountingSide || ''
    });

    // Фільтруємо підгрупи для обраної групи
    if (groupValue) {
      const filteredSubgroups = subgroupsList.filter((subgroup: any) => subgroup.category === groupValue);
      setFilteredGroups(filteredSubgroups);
    }

    setOpen(true);
  }, [subgroupsList]);

  const handleDeleteItem = useCallback((id: string) => {
    setConfirmDialog({
      open: true,
      title: 'Підтвердження видалення',
      message: 'Ви впевнені, що хочете видалити цей запис? Цю дію неможливо скасувати.',
      type: 'warning',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, loading: true }));
        setDeleting(id);
        try {
          const response = await fetch(`/api/part-names/${id}`, { method: 'DELETE' });
          const data = await response.json().catch(() => ({}));
          
          if (response.ok) {
            showNotification('Запис видалено успішно', 'success');
            fetchPartNames();
            setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
          } else {
            showNotification(data.error || 'Помилка видалення', 'error');
            setConfirmDialog(prev => ({ ...prev, loading: false }));
          }
        } catch (error) {
          showNotification('Помилка видалення', 'error');
          setConfirmDialog(prev => ({ ...prev, loading: false }));
        } finally {
          setDeleting(null);
        }
      }
    });
  }, [fetchPartNames]);

  // Колонки та рендер комірок для діалогу звіту (ReportDialog)
  const reportColumns = useMemo<CatalogColumn[]>(() => [
    { field: 'createdAt', label: 'Дата', minWidth: 150 },
    { field: 'nameUA', label: 'Назва UA', minWidth: 200 },
    { field: 'nameRU', label: 'Назва RU', minWidth: 200 },
    { field: 'group', label: 'Група', minWidth: 150 },
    { field: 'component', label: 'Запчастина', minWidth: 150 },
    { field: 'createdByName', label: 'Хто вніс', minWidth: 120 },
  ], []);

  const renderReportCell = useCallback((
    item: PartNameReportItem | null,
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
      case 'nameUA':
        return <Typography variant="body2">{item.nameUA || '-'}</Typography>;
      case 'nameRU':
        return <Typography variant="body2">{item.nameRU || '-'}</Typography>;
      case 'group':
        return <Typography variant="body2">{item.group || '-'}</Typography>;
      case 'component':
        return <Typography variant="body2">{item.component || '-'}</Typography>;
      case 'createdByName':
        return <Typography variant="body2">{item.createdByName || 'Невідомо'}</Typography>;
      default:
        return null;
    }
  }, []);
  // Перевірка дозволів
  if (permissionsLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!hasToolAccess(userPermissions, 'partNames')) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Typography variant="h6" color="error">
          Доступ заборонено. Необхідний дозвіл "Інструменти".
        </Typography>
      </Box>
    );
  }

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
              <IconButton
                sx={{ 
                  backgroundColor: 'info.main',
                  color: 'white',
                  '&:hover': {
                    backgroundColor: 'info.dark'
                  },
                  transition: 'background-color 0.2s ease-in-out',
                  width: 48,
                  height: 48
                }}
                onClick={() => setReportDialog(true)}
                title="Звіт по внесених найменуваннях"
              >
                <ListAltIcon />
              </IconButton>

              <IconButton
                sx={{ 
                  backgroundColor: 'error.main',
                  color: 'white',
                  '&:hover': {
                    backgroundColor: 'error.dark'
                  },
                  transition: 'background-color 0.2s ease-in-out',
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
                    backgroundColor: 'primary.dark'
                  },
                  transition: 'background-color 0.2s ease-in-out',
                  width: 48,
                  height: 48
                }}
                onClick={handleOpenModal}
              >
                <AddIcon />
              </IconButton>
            </Box>
        </Box>

        {/* Фільтри */}
        <Card sx={{ mb: 1 }}>
          <CardContent>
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
                onClick={handleToggleFilters}
                sx={{
                  fontWeight: 500,
                  textTransform: 'none',
                  fontSize: '0.875rem',
                  borderColor: 'text.secondary',
                  color: 'text.primary',
                  '&:hover': {
                    borderColor: 'text.primary',
                    backgroundColor: 'action.hover'
                  }
                }}
              >
                {showFilters ? 'Приховати' : 'Показати'}
              </Button>
            </Box>

            {/* Поля фільтрів */}
            <Box sx={{ 
              display: { xs: showFilters ? 'block' : 'none', md: 'block' }
            }}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} sm={6} md={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Пошук"
                    value={searchTerm}
                    onChange={handleSearchChange}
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
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Autocomplete
                    fullWidth
                    size="small"
                    sx={{ '& .MuiAutocomplete-clearIndicator': { visibility: 'visible' } }}
                    options={['', ...sortedGroupsForFilter]}
                    value={selectedGroup || null}
                    onChange={handleGroupFilterChange}
                    filterOptions={(options, { inputValue }) => filterOptionsByTokens(options, inputValue)}
                    renderInput={(params) => (
                      <TextField 
                        {...params} 
                        label="Група"
                      />
                    )}
                    renderOption={(props, option, index) => (
                      <li {...props} key={`${option}-${index}`}>
                        {option || 'Всі групи'}
                      </li>
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Autocomplete
                    fullWidth
                    size="small"
                    sx={{ '& .MuiAutocomplete-clearIndicator': { visibility: 'visible' } }}
                    options={['', ...sortedSubgroupsForFilter]}
                    value={selectedCategory || null}
                    onChange={handleCategoryFilterChange}
                    filterOptions={(options, { inputValue }) => filterOptionsByTokens(options, inputValue)}
                    renderInput={(params) => (
                      <TextField 
                        {...params} 
                        label="Підгрупа"
                      />
                    )}
                    renderOption={(props, option, index) => (
                      <li {...props} key={`${option}-${index}`}>
                        {option || 'Всі підгрупи'}
                      </li>
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={2}>
                  <Button
                    fullWidth
                    size="small"
                    variant="outlined"
                    startIcon={<RefreshIcon />}
                    onClick={handleRefreshData}
                    disabled={loading}
                    sx={{
                      fontWeight: 500,
                      textTransform: 'none',
                      fontSize: '0.875rem',
                      borderColor: 'text.secondary',
                      color: 'text.primary',
                      '&:hover': {
                        borderColor: 'text.primary',
                        backgroundColor: 'action.hover'
                      }
                    }}
                  >
                    Оновити
                  </Button>
                </Grid>
              </Grid>
            </Box>
          </CardContent>
        </Card>

        {/* Звичайна таблиця з пагінацією */}
        <Paper sx={ADMIN_PAGE_CONFIG.paperStyles}>
          <TableContainer 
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
                  height: '48px',
                  '& .MuiTableCell-root': {
                    padding: '8px 16px',
                    fontWeight: 'bold',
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
                  <TableCell sx={{ width: columnWidths.category, minWidth: 80, maxWidth: 500 }}>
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
                          const startWidth = columnWidths.category;
                          
                          const handleMouseMove = (e: MouseEvent) => {
                            const newWidth = startWidth + (e.clientX - startX);
                            handleColumnResize('category', newWidth);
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
                  <TableCell sx={{ width: columnWidths.component, minWidth: 80, maxWidth: 500 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Запчастина</span>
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
                          const startWidth = columnWidths.component;

                          const handleMouseMove = (e: MouseEvent) => {
                            const newWidth = startWidth + (e.clientX - startX);
                            handleColumnResize('component', newWidth);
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
                  <TableCell sx={{ width: columnWidths.mountingSide, minWidth: 80, maxWidth: 500 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Сторона монтажу</span>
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
                          const startWidth = columnWidths.mountingSide;
                          
                          const handleMouseMove = (e: MouseEvent) => {
                            const newWidth = startWidth + (e.clientX - startX);
                            handleColumnResize('mountingSide', newWidth);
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
                ) : partNames.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                        <Typography variant="body2" color="text.secondary">
                        Немає даних для відображення
                        </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  partNames.map((name, index) => (
                    <PartNameRow
                      key={`${name._id}-${index}`}
                      name={name}
                      index={index}
                      columnWidths={columnWidths}
                      deleting={deleting}
                      handleEditItem={handleEditItem}
                      handleDeleteItem={handleDeleteItem}
                      handleCopyItem={handleCopyItem}
                    />
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
          {totalCount > 0 && (
            <Box sx={{ p: 2, textAlign: 'center', borderTop: 1, borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary">
                Показано {partNames.length} з {totalCount} найменувань
              </Typography>
            </Box>
          )}
        </Paper>

        {/* Діалог редагування */}
        <Dialog
          open={open}
          onClose={(event, reason) => {
            // Клік за межами вікна не закриває діалог
            if (reason === 'escapeKeyDown') {
              handleCloseModal();
            }
          }}
          maxWidth="lg"
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {editingName ? 'Редагувати найменування' : 'Додати найменування'}
            <IconButton onClick={handleCloseModal} size="small" sx={{ color: 'text.secondary' }}>
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Назва UA"
                  value={formData.nameUA}
                  onChange={(e) => handleFormInputChange('nameUA', e.target.value)}
                  required
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Альтернативна назва UA"
                  value={formData.alternativeNameUA}
                  onChange={(e) => handleFormInputChange('alternativeNameUA', e.target.value)}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Назва RU"
                  value={formData.nameRU}
                  onChange={(e) => handleFormInputChange('nameRU', e.target.value)}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Альтернативна назва RU"
                  value={formData.alternativeNameRU}
                  onChange={(e) => handleFormInputChange('alternativeNameRU', e.target.value)}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  fullWidth
                  options={groupOptions}
                  onOpen={() => fetchGroups(1, true)}
                  value={formData.group || null}
                  onChange={(event, newValue) => {
                    handleGroupChange(newValue || '');
                  }}
                  filterOptions={(options, { inputValue }) => filterOptionsByTokens(options, inputValue)}
                  ListboxProps={{
                    onScroll: (event) => {
                      const { target } = event;
                      const listboxNode = target as HTMLElement;
                      if (listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10) {
                        handleLoadMoreGroups();
                      }
                    }
                  }}
                  renderInput={(params) => (
                    <TextField 
                      {...params} 
                      label="Група" 
                      required 
                      InputProps={{
                        ...params.InputProps,
                        endAdornment: (
                          <>
                            {groupsLoading && <CircularProgress color="inherit" size={20} />}
                            {params.InputProps.endAdornment}
                          </>
                        )
                      }}
                    />
                  )}
                  renderOption={(props, option) => (
                    <li {...props} key={option}>
                      {option}
                    </li>
                  )}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  fullWidth
                  options={subgroupOptions}
                  onOpen={() => fetchSubgroups(1, true)}
                  value={formData.category || null}
                  onChange={(event, newValue) => {
                    handleCategoryChange(newValue || '');
                  }}
                  disabled={!formData.group}
                  filterOptions={(options, { inputValue }) => filterOptionsByTokens(options, inputValue)}
                  ListboxProps={{
                    onScroll: (event) => {
                      const { target } = event;
                      const listboxNode = target as HTMLElement;
                      if (listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10) {
                        handleLoadMoreSubgroups();
                      }
                    }
                  }}
                  renderInput={(params) => (
                    <TextField 
                      {...params} 
                      label="Підгрупа" 
                      required 
                      disabled={!formData.group}
                      helperText={!formData.group ? "Спочатку оберіть групу" : ""}
                      InputProps={{
                        ...params.InputProps,
                        endAdornment: (
                          <>
                            {subgroupsLoading && <CircularProgress color="inherit" size={20} />}
                            {params.InputProps.endAdornment}
                          </>
                        )
                      }}
                    />
                  )}
                  renderOption={(props, option) => (
                    <li {...props} key={option}>
                      {option}
                    </li>
                  )}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  fullWidth
                  options={componentOptions}
                  value={formData.component || null}
                  onChange={(event, newValue) => {
                    handleComponentChange(newValue || '');
                  }}
                  disabled={!formData.category}
                  filterOptions={(options, { inputValue }) => filterOptionsByTokens(options, inputValue)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Запчастина"
                      required
                      disabled={!formData.category}
                      helperText={!formData.category ? "Спочатку оберіть підгрупу" : ""}
                    />
                  )}
                  renderOption={(props, option) => (
                    <li {...props} key={option}>
                      {option}
                    </li>
                  )}
                />
              </Grid>
              <Grid item xs={12}>
                <Autocomplete
                  multiple
                  fullWidth
                  disableCloseOnSelect
                  options={[
                    'ліворуч спереду',
                    'праворуч спереду',
                    'ліворуч ззаду',
                    'праворуч ззаду',
                    'спереду',
                    'ззаду',
                    'ліворуч',
                    'праворуч',
                    'посередині',
                    'знизу',
                    'зверху',
                    'праворуч зверху',
                    'ліворуч зверху',
                    'праворуч знизу',
                    'ліворуч знизу'
                  ]}
                  value={formData.mountingSide ? formData.mountingSide.split('; ').filter(Boolean) : []}
                  onChange={handleMountingSideChange}
                  filterOptions={(options, { inputValue }) => filterOptionsByTokens(options, inputValue)}
                  renderInput={(params) => (
                    <TextField {...params} label="Сторона монтажу" />
                  )}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ gap: 1 }}>
            <Button 
              onClick={handleCloseModal} 
              variant="outlined"
              sx={{
                textTransform: 'none',
                fontWeight: 500,
                borderColor: 'text.secondary',
                color: 'text.primary',
                '&:hover': {
                  borderColor: 'text.primary',
                  backgroundColor: 'action.hover'
                }
              }}
            >
              Скасувати
            </Button>
            <Button 
              onClick={handleSave} 
              variant="contained" 
              color="primary"
              sx={{
                textTransform: 'none',
                fontWeight: 500
              }}
            >
              Зберегти
            </Button>
          </DialogActions>
        </Dialog>

        {/* Меню з трьома крапками */}
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={handleMenuClose}
        >
          <MenuItem onClick={handleExportClick}>
            <FileDownloadIcon sx={{ mr: 1 }} />
            Завантажити CSV
          </MenuItem>
          <MenuItem 
            onClick={handleImportClick}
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
              if (!importCancelled) {
                // Закриваємо діалог, але показуємо індикатор прогресу у статус-барі
                setImporting(false);
                setShowProgressBar(true);
              }
            }}
          >
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              Імпорт довідника найменувань
              <IconButton
                onClick={() => {
                  if (!importCancelled) {
                    setImporting(false);
                    setShowProgressBar(true);
                  }
                }}
                size="small"
                sx={{ color: 'text.secondary' }}
              >
                <CloseIcon />
              </IconButton>
            </DialogTitle>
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
                onClick={handleCancelImport} 
                color="error"
                disabled={importCancelled}
              >
                Скасувати
              </Button>
            </DialogActions>
          </Dialog>
        )}

        {/* Індикатор прогресу імпорту після закриття діалогу */}
        {showProgressBar && importProgress.total > 0 && !importCancelled && (
          <Box sx={{ 
            position: 'fixed', 
            top: 16, 
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            backgroundColor: 'rgba(255, 255, 255, 0.98)',
            backdropFilter: 'blur(8px)',
            p: 1.5,
            borderRadius: 2,
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: 300,
            maxWidth: 500
          }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 500 }}>
                Імпорт довідника найменувань...
              </Typography>
              <IconButton
                onClick={handleCancelImport}
                size="small"
                color="error"
                disabled={importCancelled}
                sx={{ ml: 'auto' }}
              >
                <CloseIcon />
              </IconButton>
            </Box>
            <LinearProgress 
              variant="determinate" 
              value={(importProgress.current / importProgress.total) * 100}
              sx={{ mb: 0.5, height: 6, borderRadius: 3 }}
            />
            <Typography variant="caption" sx={{ textAlign: 'center', color: 'text.secondary', display: 'block' }}>
              {importProgress.current} з {importProgress.total} ({Math.round((importProgress.current / importProgress.total) * 100)}%)
            </Typography>
          </Box>
        )}

        {/* Прихований input для імпорту */}
        <input
          type="file"
          accept=".csv"
          onChange={handleImport}
          style={{ display: 'none' }}
          id="import-file-names"
        />

        {/* Діалог звіту по внесених найменуваннях */}
        <ReportDialog
          open={reportDialog}
          onClose={() => setReportDialog(false)}
          apiPath="/api/part-names/report"
          title="Звіт по внесених найменуваннях"
          summaryLabel="Всього внесено найменувань"
          columns={reportColumns}
          renderCell={renderReportCell}
          searchPlaceholder="Пошук (назва)"
          columnWidthsStorageKey="partNamesReportColumnWidths"
        />
        {/* Діалог підтвердження */}
        <ConfirmDialog
          open={confirmDialog.open}
          onClose={() => setConfirmDialog(prev => ({ ...prev, open: false }))}
          onConfirm={confirmDialog.onConfirm}
          title={confirmDialog.title}
          message={confirmDialog.message}
          type={confirmDialog.type}
          loading={confirmDialog.loading}
        />
        </Box>
      </Container>
    </Box>
  );
};

export default PartNamesPage;
