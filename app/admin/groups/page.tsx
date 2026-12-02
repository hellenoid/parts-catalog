'use client';

import React, { useState, useEffect } from 'react';
import { useNotificationContext } from '../../contexts/NotificationContext';
import ToolGuard from '../../components/ToolGuard';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import { parseCSVLineSmart } from '../../lib/csv-parser';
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
  CircularProgress,
  InputAdornment,
  Tooltip,
  Chip,
  Menu,
  MenuItem,
  AppBar,
  Toolbar,
  LinearProgress,
  Card,
  CardContent
} from '@mui/material';
import { ADMIN_PAGE_CONFIG } from '../../lib/admin-page-config';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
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
  Folder as FolderIcon
} from '@mui/icons-material';

interface Group {
  _id: string;
  nameUA: string;
  nameRU: string;
  description: string;
  descriptionHTML?: string;
  sequenceNumber: number;
  createdAt: string;
  updatedAt: string;
}

const GroupsPage = () => {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Групи запчастин - Каталог AT';
  }, []);
  
  const { showNotification } = useNotificationContext();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' });
  const [importCancelled, setImportCancelled] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDialog, setConfirmDialog] = useState({ 
    open: false, 
    title: '', 
    message: '', 
    onConfirm: () => {},
    type: 'delete' as 'delete' | 'cleanup'
  });
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [showFilters, setShowFilters] = useState(false);
  
  // Стан для ширини стовпців
  const [columnWidths, setColumnWidths] = useState({
    nameUA: 300,
    nameRU: 300,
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
      localStorage.setItem('groups-column-widths', JSON.stringify(newWidths));
    }
  };

  // Функція скасування імпорту
  const handleCancelImport = () => {
    setImportCancelled(true);
    setImportProgress({ current: 0, total: 0, message: 'Скасування імпорту...' });
  };

  // Завантажуємо збережені ширини стовпців після гідратації
  useEffect(() => {
    const saved = localStorage.getItem('groups-column-widths');
    if (saved) {
      try {
        const savedWidths = JSON.parse(saved);
        setColumnWidths(savedWidths);
      } catch (e) {
        console.warn('Failed to parse saved column widths:', e);
      }
    }
  }, []);
  
  const [formData, setFormData] = useState({
    nameUA: '',
    nameRU: '',
    description: '',
    descriptionHTML: ''
  });

  // Завантаження даних
  const fetchGroups = async (pageNum = 1, reset = false) => {
    if (reset) {
      setLoading(true);
      setPage(1);
      setHasMore(true);
    } else {
      setIsLoadingMore(true);
    }
    
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      params.append('page', pageNum.toString());
      params.append('limit', '1000');
      
      const response = await fetch(`/api/groups?${params}`);
      const data = await response.json();
      
      if (reset) {
        setGroups(data.groups || []);
      } else {
        setGroups(prev => {
          const existingIds = new Set(prev.map(group => group._id));
          const newGroups = (data.groups || []).filter((group: any) => !existingIds.has(group._id));
          return [...prev, ...newGroups];
        });
      }
      
      setTotalCount(data.totalCount || 0);
      setHasMore((data.groups || []).length === 1000);
    } catch (error) {
      console.error('Error fetching groups:', error);
      showNotification('Помилка завантаження даних', 'error');
    } finally {
      setLoading(false);
      setIsLoadingMore(false);
    }
  };

  // Завантаження наступної сторінки
  const loadMore = () => {
    if (!isLoadingMore && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchGroups(nextPage, false);
    }
  };

  useEffect(() => {
    fetchGroups(1, true);
  }, []); // Пустий масив для виклику тільки при монтуванні
  
  useEffect(() => {
    fetchGroups(1, true);
  }, [searchTerm]);

  // Робимо функції глобальними для доступу з хедера
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).handleExport = handleExport;
      (window as any).handleImportClick = () => {
        document.getElementById('import-file-groups')?.click();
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
      const tableContainer = document.getElementById('groups-table-container');
      if (tableContainer) {
        const { scrollTop, scrollHeight, clientHeight } = tableContainer;
        if (scrollTop + clientHeight >= scrollHeight - 100) {
          loadMore();
        }
      }
    };

    const tableContainer = document.getElementById('groups-table-container');
    if (tableContainer) {
      tableContainer.addEventListener('scroll', handleScroll);
      return () => tableContainer.removeEventListener('scroll', handleScroll);
    }
  }, [isLoadingMore, hasMore, page]);

  // Обробка збереження
  const handleSave = async () => {
    try {
      const url = editingGroup ? `/api/groups/${editingGroup._id}` : '/api/groups';
      const method = editingGroup ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        showNotification('Групу збережено успішно', 'success');
        setOpen(false);
        setEditingGroup(null);
        resetForm();
        fetchGroups();
      } else {
        let errorMessage = 'Помилка збереження групи';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch (jsonError) {
          console.error('Error parsing response JSON:', jsonError);
          errorMessage = `Помилка сервера: ${response.status} ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }
    } catch (error) {
      console.error('Error saving group:', error);
      const errorMessage = error instanceof Error ? error.message : 'Помилка збереження групи';
      showNotification(errorMessage, 'error');
    }
  };

  // Обробка видалення
  const handleDelete = (id: string) => {
    const group = groups.find(grp => grp._id === id);
    setConfirmDialog({
      open: true,
      title: 'Видалити групу',
      message: `Ви впевнені, що хочете видалити групу "${group?.nameUA}"? Цю дію неможливо скасувати.`,
      type: 'delete',
      onConfirm: async () => {
        try {
          const response = await fetch(`/api/groups/${id}`, { method: 'DELETE' });
          
          if (response.ok) {
            showNotification('Групу видалено успішно', 'success');
            fetchGroups();
          } else {
            throw new Error('Failed to delete');
          }
        } catch (error) {
          console.error('Error deleting group:', error);
          showNotification('Помилка видалення групи', 'error');
        }
        setConfirmDialog({ ...confirmDialog, open: false });
      }
    });
  };

  // Обробка редагування
  const handleEdit = (group: Group) => {
    setEditingGroup(group);
    setFormData({
      nameUA: group.nameUA || '',
      nameRU: group.nameRU || '',
      description: group.description || '',
      descriptionHTML: group.descriptionHTML || ''
    });
    setOpen(true);
  };

  // Скидання форми
  const resetForm = () => {
    setFormData({
      nameUA: '',
      nameRU: '',
      description: '',
      descriptionHTML: ''
    });
  };

  // Обробка відкриття діалогу
  const handleOpen = () => {
    resetForm();
    setEditingGroup(null);
    setOpen(true);
  };

  // Експорт категорій
  const handleExport = async () => {
    try {
      // Отримуємо всі дані для експорту (без фільтрів)
      const response = await fetch('/api/groups/export');
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch data for export');
      }
      
      const allGroups = data.groups || [];
      
      const csvRows = [
        ['Назва UA', 'Назва RU', 'Опис', 'Опис HTML', 'Порядковий номер'],
        ...allGroups.map((group: any) => [
          group.nameUA,
          group.nameRU,
          group.description || '',
          group.descriptionHTML || '',
          group.sequenceNumber.toString()
        ])
      ];
      
      const csvContent = csvRows.map((row: string[]) => row.map((cell: string) => `"${cell}"`).join(',')).join('\n');
      const exportedCount = csvRows.length - 1; // Мінус заголовок

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `групи_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      showNotification(`Експортовано ${exportedCount} груп`, 'success');
      
    } catch (error) {
      console.error('Export error:', error);
      showNotification('Помилка експорту', 'error');
    }
  };


  // Імпорт категорій
  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportCancelled(false);
    setImportProgress({ current: 0, total: 0, message: 'Читання файлу...' });
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const csv = e.target?.result as string;
        const lines = csv.split('\n').filter(line => line.trim());
        const headers = parseCSVLineSmart(lines[0]);
        
        // Валідація заголовків - повна перевірка всіх 5 колонок
        const expectedHeaders = ['Назва UA', 'Назва RU', 'Опис', 'Опис HTML', 'Порядковий номер'];
        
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

        setImportProgress({ current: 0, total: lines.length - 1, message: 'Обробка даних...' });

        const importedCategories = [];
        const totalRows = lines.length - 1;
        
        for (let i = 1; i < lines.length; i++) {
          // Перевіряємо чи скасовано імпорт
          if (importCancelled) {
            setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
            return;
          }
          
          if (lines[i].trim()) {
            const values = parseCSVLineSmart(lines[i]);
            if (values[0] && values[1]) {
              importedCategories.push({
                nameUA: values[0],
                nameRU: values[1],
                description: values[2] || '',
                descriptionHTML: values[3] || '',
                sequenceNumber: parseInt(values[4]) || 0
              });
            }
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
        
        // Невелика затримка для візуального ефекту
        await new Promise(resolve => setTimeout(resolve, 200));
        
        setImportProgress({ 
          current: totalRows, 
          total: totalRows, 
          message: 'Відправка на сервер...' 
        });
        
        const response = await fetch('/api/groups/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ groups: importedCategories })
        });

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
          
          // Невелика затримка перед завершенням
          await new Promise(resolve => setTimeout(resolve, 300));
          
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Завершено!' 
          });
          
          showNotification(`Імпортовано ${importedCategories.length} груп`, 'success');
          fetchGroups();
        } else {
          throw new Error('Помилка імпорту');
        }
      } catch (error) {
        showNotification('Помилка імпорту файлу', 'error');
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

  // Очищення бази даних
  const handleCleanup = () => {
    if (groups.length === 0) {
      showNotification('База даних вже порожня', 'info');
      return;
    }

    // Спочатку експортуємо дані
    handleExport();
    
    // Потім очищаємо базу
    setTimeout(async () => {
      try {
        const response = await fetch('/api/admin/cleanup', { method: 'POST' });
        const data = await response.json();
        
        if (response.ok) {
          showNotification(`База очищена. Експортовано ${groups.length} груп`, 'success');
          fetchGroups();
        } else {
          throw new Error(data.error || 'Failed to cleanup');
        }
      } catch (error) {
        console.error('Error cleaning up database:', error);
        showNotification(error instanceof Error ? error.message : 'Помилка очищення бази даних', 'error');
      }
    }, 1000); // Затримка для завершення експорту
  };


  // Обробка drag & drop
  const handleDragEnd = async (result: any) => {
    if (!result.destination) return;

    const items = Array.from(groups);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    // Оновлюємо порядкові номери
    const updatedItems = items.map((item, index) => ({
      ...item,
      sequenceNumber: index + 1
    }));

    // Оновлюємо локальний стан
    setGroups(updatedItems);

    // Відправляємо оновлення на сервер
    try {
      const updatePromises = updatedItems.map((item, index) =>
        fetch(`/api/groups/${item._id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nameUA: item.nameUA,
            nameRU: item.nameRU,
            description: item.description,
            sequenceNumber: index + 1
          })
        })
      );

      await Promise.all(updatePromises);
      
      // Перезавантажуємо дані з сервера для синхронізації
      await fetchGroups();
      
      showNotification('Порядок груп оновлено!', 'success');
    } catch (error) {
      console.error('Error updating group order:', error);
      showNotification('Помилка оновлення порядку груп', 'error');
      // Повертаємо оригінальний порядок при помилці
      fetchGroups();
    }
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
            <Swiper
              modules={[]}
              spaceBetween={8}
              slidesPerView="auto"
              style={{ width: '100%' }}
            >
              <SwiperSlide style={{ width: 'auto' }}>
                <Card 
                  sx={{ 
                    cursor: 'pointer',
                    width: '140px',
                    height: '64px',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/part-references'}
                >
                  <CardContent sx={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
                  }}>
                    <InventoryIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                    <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2 }}>
                      OE номери запчастин
                    </Typography>
                  </CardContent>
                </Card>
              </SwiperSlide>
              
              <SwiperSlide style={{ width: 'auto' }}>
                <Card 
                  sx={{ 
                    cursor: 'pointer',
                    width: '140px',
                    height: '64px',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/part-names'}
                >
                  <CardContent sx={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
                  }}>
                    <ListAltIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                  <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.75rem' }}>
                    Довідник найменувань
                  </Typography>
                  </CardContent>
                </Card>
              </SwiperSlide>
              
              <SwiperSlide style={{ width: 'auto' }}>
                <Card 
                  sx={{ 
                    cursor: 'pointer',
                    width: '140px',
                    height: '64px',
                    backgroundColor: 'primary.main',
                    color: 'white',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)',
                      backgroundColor: 'primary.dark'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/groups'}
                >
                  <CardContent sx={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
                  }}>
                    <CategoryIcon sx={{ fontSize: 20, color: 'white', mb: 0.25 }} />
                    <Typography variant="caption" align="center" fontWeight="medium" color="white" sx={{ fontSize: '0.75rem' }}>
                      Групи
                    </Typography>
                  </CardContent>
                </Card>
              </SwiperSlide>
              
              <SwiperSlide style={{ width: 'auto' }}>
                <Card 
                  sx={{ 
                    cursor: 'pointer',
                    width: '140px',
                    height: '64px',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/subgroups'}
                >
                  <CardContent sx={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
                  }}>
                    <GroupIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                  <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.75rem' }}>
                    Підгрупи
                  </Typography>
                  </CardContent>
                </Card>
              </SwiperSlide>
              
              <SwiperSlide style={{ width: 'auto' }}>
                <Card 
                  sx={{ 
                    cursor: 'pointer',
                    width: '140px',
                    height: '64px',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/brand-models'}
                >
                  <CardContent sx={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
                  }}>
                    <CarIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                  <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.75rem' }}>
                    Марки та Моделі
                  </Typography>
                  </CardContent>
                </Card>
              </SwiperSlide>
              
              <SwiperSlide style={{ width: 'auto' }}>
                <Card 
                  sx={{ 
                    cursor: 'pointer',
                    width: '140px',
                    height: '64px',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/years'}
                >
                  <CardContent sx={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
                  }}>
                    <CalendarIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                    <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2 }}>
                      Роки випуску
                    </Typography>
                  </CardContent>
                </Card>
              </SwiperSlide>
              
              <SwiperSlide style={{ width: 'auto' }}>
                <Card 
                  sx={{ 
                    cursor: 'pointer',
                    width: '140px',
                    height: '64px',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/site-sections'}
                >
                  <CardContent sx={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
                  }}>
                    <FolderIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                    <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2 }}>
                      Розділи сайту
                    </Typography>
                  </CardContent>
                </Card>
              </SwiperSlide>
            </Swiper>
          
          {/* Кнопки дій */}
          <Box sx={{ 
            display: 'flex', 
            gap: 1,
            justifyContent: 'flex-end'
          }}>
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

        {/* Пошук */}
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
            <TextField
              fullWidth
              size="small"
              label="Пошук груп"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                )
              }}
            />
          </Box>
        </Paper>

        {/* Таблиця */}
        <Paper sx={ADMIN_PAGE_CONFIG.paperStyles}>
          <TableContainer 
            id="groups-table-container"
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
                  <TableCell sx={{ width: 80 }}>Порядок</TableCell>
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
                  <TableCell sx={{ width: 150 }}>Дата створення</TableCell>
                  <TableCell align="right" sx={{ width: columnWidths.actions, minWidth: 80, maxWidth: 500 }}>
                    Дії
                  </TableCell>
                </TableRow>
              </TableHead>
                            <DragDropContext onDragEnd={handleDragEnd}>
                <Droppable droppableId="groups">
                  {(provided) => (
                    <TableBody {...provided.droppableProps} ref={provided.innerRef}>
                      {loading ? (
                        <TableRow>
                          <TableCell colSpan={6} align="center">
                            <CircularProgress />
                          </TableCell>
                        </TableRow>
                      ) : groups.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} align="center">
                            Немає даних
                          </TableCell>
                        </TableRow>
                      ) : (
                        groups.map((group, index) => (
                          <Draggable key={group._id} draggableId={group._id} index={index}>
                            {(provided, snapshot) => (
                              <TableRow
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                sx={{
                                  backgroundColor: snapshot.isDragging ? 'action.hover' : 'inherit',
                                  ...provided.draggableProps.style
                                }}
                              >
                                <TableCell {...provided.dragHandleProps}>
                                  <Chip 
                                    label={group.sequenceNumber} 
                                    size="small" 
                                    color="primary" 
                                    variant="outlined"
                                    sx={{ cursor: 'grab' }}
                                  />
                                </TableCell>
                                <TableCell sx={{ width: columnWidths.nameUA, maxWidth: columnWidths.nameUA }}>
                                  <Tooltip title={group.nameUA} placement="top" arrow enterDelay={300}>
                                    <Typography 
                                      variant="body2"
                                      sx={{ 
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                        display: 'block'
                                      }}
                                    >
                                      {group.nameUA}
                                    </Typography>
                                  </Tooltip>
                                </TableCell>
                                <TableCell sx={{ width: columnWidths.nameRU, maxWidth: columnWidths.nameRU }}>
                                  <Tooltip title={group.nameRU} placement="top" arrow enterDelay={300}>
                                    <Typography 
                                      variant="body2"
                                      sx={{ 
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                        display: 'block'
                                      }}
                                    >
                                      {group.nameRU}
                                    </Typography>
                                  </Tooltip>
                                </TableCell>
                                <TableCell sx={{ width: columnWidths.description, maxWidth: columnWidths.description }}>
                                  <Tooltip title={group.description || '-'} placement="top" arrow enterDelay={300}>
                                    <Typography 
                                      variant="body2"
                                      sx={{ 
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                        display: 'block'
                                      }}
                                    >
                                      {group.description || '-'}
                                    </Typography>
                                  </Tooltip>
                                </TableCell>
                                <TableCell>
                                  <Typography 
                                    variant="body2"
                                    sx={{ 
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                      display: 'block'
                                    }}
                                  >
                                    {new Date(group.createdAt).toLocaleDateString('uk-UA')}
                                  </Typography>
                                </TableCell>
                                <TableCell align="right" sx={{ width: columnWidths.actions, maxWidth: columnWidths.actions }}>
                                  <Tooltip title="Редагувати">
                                    <IconButton onClick={() => handleEdit(group)}>
                                      <EditIcon />
                                    </IconButton>
                                  </Tooltip>
                                  <Tooltip title="Видалити">
                                    <IconButton onClick={() => handleDelete(group._id)} color="error">
                                      <DeleteIcon />
                                    </IconButton>
                                  </Tooltip>
                                </TableCell>
                              </TableRow>
                            )}
                          </Draggable>
                        ))
                      )}
                      {isLoadingMore && (
                        <TableRow>
                          <TableCell colSpan={6} align="center">
                            <CircularProgress size={24} />
                          </TableCell>
                        </TableRow>
                      )}
                      {provided.placeholder}
                    </TableBody>
                  )}
                </Droppable>
              </DragDropContext>
            </Table>
          </TableContainer>
          {totalCount > 0 && (
            <Box sx={{ p: 2, textAlign: 'center', borderTop: 1, borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary">
                Показано {groups.length} з {totalCount} груп
              </Typography>
            </Box>
          )}
        </Paper>

        {/* Діалог редагування */}
        <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>
            {editingGroup ? 'Редагувати групу' : 'Додати групу'}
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
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Опис групи"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                multiline
                rows={4}
                label="Опис HTML"
                value={formData.descriptionHTML}
                onChange={(e) => setFormData({ ...formData, descriptionHTML: e.target.value })}
              />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)} startIcon={<CancelIcon />}>
              Скасувати
            </Button>
            <Button onClick={handleSave} variant="contained" startIcon={<SaveIcon />}>
              Зберегти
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
              {confirmDialog.type === 'cleanup' ? 'Очистити всі групи' : 'Видалити'}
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
              document.getElementById('import-file-groups')?.click();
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
            <DialogTitle>Імпорт категорій</DialogTitle>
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
          id="import-file-groups"
        />

        </Box>
      </Container>
    </Box>
  );
};

export default function GroupsPageGuard() {
  return (
    <ToolGuard tool="groups">
      <GroupsPage />
    </ToolGuard>
  );
}
