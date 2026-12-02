'use client';

import React, { useState, useEffect } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import { useRouter } from 'next/navigation';
import { parseCSVLineSmart } from '../../lib/csv-parser';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { hasToolAccess } from '../../lib/tools-permissions';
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
  Grid,
  Chip,
  IconButton,
  Snackbar,
  Alert,
  AppBar,
  Toolbar,
  Menu,
  MenuItem,
  Tabs,
  Tab,
  CircularProgress,
  Card,
  CardContent,
  LinearProgress,
  Tooltip
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
  MoreVert as MoreVertIcon,
  FileDownload as FileDownloadIcon,
  FileUpload as FileUploadIcon,
  FilterList as FilterListIcon,
  Refresh as RefreshIcon,
  DeleteSweep as DeleteSweepIcon,
  Inventory as InventoryIcon,
  ListAlt as ListAltIcon,
  Folder as CategoryIcon,
  FolderOpen as GroupIcon,
  DirectionsCar as CarIcon,
  CalendarToday as CalendarIcon,
  Folder as FolderIcon
} from '@mui/icons-material';

interface BrandModel {
  _id: string;
  name: string;
  type: 'brand' | 'model';
  parentId?: string;
  description?: string;
  isActive: boolean;
  sequenceNumber: number;
  createdAt: string;
  updatedAt: string;
}

const BrandModelsPage = () => {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Марки та моделі - Каталог AT';
  }, []);
  
  const router = useRouter();
  const { showNotification } = useNotificationContext();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [brandModels, setBrandModels] = useState<BrandModel[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' });
  const [importCancelled, setImportCancelled] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingBrandModel, setEditingBrandModel] = useState<BrandModel | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' | 'info' });
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [showFilters, setShowFilters] = useState(false);

  // Стан для ширини стовпців
  const [columnWidths, setColumnWidths] = useState({
    name: 400,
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
      localStorage.setItem('brand-models-column-widths', JSON.stringify(newWidths));
    }
  };

  // Завантажуємо збережені ширини стовпців після гідратації
  useEffect(() => {
    const saved = localStorage.getItem('brand-models-column-widths');
    if (saved) {
      try {
        const savedWidths = JSON.parse(saved);
        setColumnWidths(savedWidths);
      } catch (e) {
        console.warn('Failed to parse saved column widths:', e);
      }
    }
  }, []);

  // Функція скасування імпорту
  const handleCancelImport = () => {
    setImportCancelled(true);
    setImportProgress({ current: 0, total: 0, message: 'Скасування імпорту...' });
  };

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
          
          // Перевіряємо дозвіл на доступ до інструментів
          if (!hasToolAccess(data.user.permissions, 'brandModels')) {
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
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [cleanupDialog, setCleanupDialog] = useState(false);
  
  const [formData, setFormData] = useState({
    name: '',
    type: 'brand' as 'brand' | 'model',
    parentId: '',
    description: '',
    isActive: true,
    sequenceNumber: 0
  });

  const [brandModelInput, setBrandModelInput] = useState('');

  // Завантаження даних з пагінацією
  const fetchBrandModels = async (pageNum: number = 0, reset: boolean = true) => {
    if (reset) {
      setLoading(true);
      setPage(0);
    } else {
      setIsLoadingMore(true);
    }
    
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      params.append('page', pageNum.toString());
      params.append('limit', '1000');
      
      const response = await fetch(`/api/brand-models?${params}`);
      const data = await response.json();
      
      // Сортуємо за алфавітом (без роздільників)
      const sortedBrandModels = (data.brandModels || []).sort((a: any, b: any) => 
        a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' })
      );
      
      if (reset || pageNum === 0) {
        setBrandModels(sortedBrandModels);
      } else {
        setBrandModels(prev => {
          const existingIds = new Set(prev.map(bm => bm._id));
          const newBrandModels = sortedBrandModels.filter((bm: any) => !existingIds.has(bm._id));
          return [...prev, ...newBrandModels];
        });
      }
      
      setTotalCount(data.totalCount || 0);
      setHasMore(data.hasMore || false);
      setPage(pageNum);
    } catch (error) {
      setSnackbar({ open: true, message: 'Помилка завантаження даних', severity: 'error' });
    } finally {
      setLoading(false);
      setIsLoadingMore(false);
    }
  };

  // Завантаження наступної сторінки
  const loadMore = () => {
    if (!isLoadingMore && hasMore) {
      fetchBrandModels(page + 1, false);
    }
  };

  useEffect(() => {
    fetchBrandModels();
  }, [searchTerm]);

  // Робимо функції глобальними для доступу з хедера
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).handleExport = handleExport;
      (window as any).handleImportClick = () => {
        document.getElementById('import-file-brand-models')?.click();
      };
    }
    
    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).handleExport;
        delete (window as any).handleImportClick;
      }
    };
  }, []);

  // Infinite scroll для таблиці
  useEffect(() => {
    const handleScroll = () => {
      const tableContainer = document.querySelector('[data-table-container]');
      if (tableContainer) {
        const { scrollTop, scrollHeight, clientHeight } = tableContainer;
        if (scrollTop + clientHeight >= scrollHeight - 100 && hasMore && !isLoadingMore) {
          loadMore();
        }
      }
    };

    const tableContainer = document.querySelector('[data-table-container]');
    if (tableContainer) {
      tableContainer.addEventListener('scroll', handleScroll);
      return () => tableContainer.removeEventListener('scroll', handleScroll);
    }
  }, [hasMore, isLoadingMore, loadMore]);

  // Функція синхронізації з запчастинами
  const syncWithPartReferences = async (oldValue: string, newValue: string) => {
    try {
      const response = await fetch('/api/sync/part-references', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'brandModel',
          oldValue,
          newValue
        })
      });
      
      if (response.ok) {
        const result = await response.json();
        if (result.modifiedCount > 0) {
          setSnackbar({ 
            open: true, 
            message: `Марка та модель оновлена. Синхронізовано ${result.modifiedCount} запчастин`, 
            severity: 'success' 
          });
        }
      }
    } catch (error) {
    }
  };

  // Обробка збереження
  const handleSave = async () => {
    setSaving(true);
    try {
      const url = editingBrandModel ? `/api/brand-models/${editingBrandModel._id}` : '/api/brand-models';
      const method = editingBrandModel ? 'PUT' : 'POST';
      
      // Зберігаємо старе значення для синхронізації
      const oldValue = editingBrandModel ? editingBrandModel.name : '';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      
      if (response.ok) {
        // Якщо це редагування і значення змінилося, синхронізуємо з запчастинами
        if (editingBrandModel && oldValue !== formData.name) {
          await syncWithPartReferences(oldValue, formData.name);
        }
        
        setSnackbar({ 
          open: true, 
          message: editingBrandModel ? 'Марка та модель оновлена успішно' : 'Марка та модель додана успішно', 
          severity: 'success' 
        });
        setOpen(false);
        resetForm();
        fetchBrandModels();
      } else {
        const errorData = await response.json();
        setSnackbar({ open: true, message: errorData.error || 'Помилка збереження', severity: 'error' });
      }
    } catch (error) {
      setSnackbar({ open: true, message: 'Помилка збереження', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  // Обробка видалення
  const handleDelete = (id: string) => {
    setDeleteId(id);
    setDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    
    try {
      const response = await fetch(`/api/brand-models/${deleteId}`, { method: 'DELETE' });
      
      if (response.ok) {
        setSnackbar({ open: true, message: 'Марка та модель видалена успішно', severity: 'success' });
        fetchBrandModels();
      } else {
        setSnackbar({ open: true, message: 'Помилка видалення', severity: 'error' });
      }
    } catch (error) {
      setSnackbar({ open: true, message: 'Помилка видалення', severity: 'error' });
    } finally {
      setDeleteDialog(false);
      setDeleteId(null);
    }
  };

  // Обробка редагування
  const handleEdit = (brandModel: BrandModel) => {
    setEditingBrandModel(brandModel);
    setFormData({
      name: brandModel.name,
      type: brandModel.type,
      parentId: brandModel.parentId || '',
      description: brandModel.description || '',
      isActive: brandModel.isActive,
      sequenceNumber: brandModel.sequenceNumber
    });
    setOpen(true);
  };

  // Обробка введення марки та моделі
  const handleBrandModelInput = async () => {
    setSaving(true);
    if (!brandModelInput.trim()) {
      setSnackbar({ open: true, message: 'Введіть марки та моделі', severity: 'error' });
      return;
    }

    try {
      // Розділяємо введений текст по крапці з комою
      const entries = brandModelInput.split(';').map(entry => entry.trim()).filter(Boolean);
      
      if (entries.length === 0) {
        setSnackbar({ open: true, message: 'Введіть хоча б одну марку або модель', severity: 'error' });
        setSaving(false);
        return;
      }

      // Отримуємо існуючі записи для перевірки дублікатів
      const existingRecords = await fetch('/api/brand-models').then(res => res.json());
      const existingNames = new Set(existingRecords.brandModels?.map((record: any) => record.name) || []);

      // Видаляємо дублікати в межах введення
      const uniqueEntries = [...new Set(entries)];

      // Групуємо за першим словом (маркою) для створення роздільників
      const groupedEntries: { [key: string]: string[] } = {};
      
      uniqueEntries.forEach(entry => {
        const parts = entry.trim().split(' ');
        if (parts.length > 0) {
          const brand = parts[0];
          if (!groupedEntries[brand]) {
            groupedEntries[brand] = [];
          }
          groupedEntries[brand].push(entry.trim());
        }
      });

      // Сортуємо групи за алфавітом
      const sortedBrands = Object.keys(groupedEntries).sort();

      // Створюємо записи для збереження (без роздільників)
      const recordsToSave: any[] = [];
      const skippedDuplicates: string[] = [];
      
      // Просто додаємо всі унікальні записи
      uniqueEntries.forEach((entry, index) => {
        if (!existingNames.has(entry)) {
          recordsToSave.push({
            name: entry,
            type: 'model',
            description: '',
            isActive: true,
            sequenceNumber: index + 1
          });
        } else {
          skippedDuplicates.push(`"${entry}" вже існує`);
        }
      });

      if (recordsToSave.length === 0) {
        setSnackbar({ 
          open: true, 
          message: `Всі записи вже існують. Пропущено: ${skippedDuplicates.length} дублікатів`, 
          severity: 'info' 
        });
        setBrandModelInput('');
        setOpen(false);
        setSaving(false);
        return;
      }

      // Зберігаємо всі записи
      let successCount = 0;
      let errorCount = 0;
      const errorDetails: string[] = [];

      
      for (const record of recordsToSave) {
        try {
          const response = await fetch('/api/brand-models', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record)
          });
          
          if (response.ok) {
            successCount++;
          } else {
            errorCount++;
            const errorData = await response.json();
            const errorMsg = `${record.name}: ${errorData.error || 'Unknown error'}`;
            errorDetails.push(errorMsg);
          }
        } catch (error) {
          errorCount++;
          const errorMsg = `${record.name}: Network error`;
          errorDetails.push(errorMsg);
        }
      }
      

      // Формуємо повідомлення
      let message = `Додано ${successCount} записів`;
      if (skippedDuplicates.length > 0) {
        message += `, пропущено ${skippedDuplicates.length} дублікатів`;
      }
      if (errorCount > 0) {
        message += `, помилок: ${errorCount}`;
        // Додаємо деталі перших 5 помилок
        if (errorDetails.length > 0) {
          const firstErrors = errorDetails.slice(0, 5).join('; ');
          message += ` (${firstErrors}${errorDetails.length > 5 ? '...' : ''})`;
        }
      }

      setSnackbar({ 
        open: true, 
        message, 
        severity: successCount > 0 ? 'success' : 'error' 
      });
      
      setBrandModelInput('');
      setOpen(false);
      fetchBrandModels();

    } catch (error) {
      setSnackbar({ open: true, message: 'Помилка обробки даних', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  // Скидання форми
  const resetForm = () => {
    setFormData({
      name: '',
      type: 'brand',
      parentId: '',
      description: '',
      isActive: true,
      sequenceNumber: 0
    });
    setBrandModelInput('');
    setEditingBrandModel(null);
  };

  // Експорт
  const handleExport = () => {
    const csvContent = [
      ['Марка та модель'],
      ...brandModels.map(bm => [bm.name])
    ].map(row => row.join(',')).join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `brand-models-${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Імпорт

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
        
        // Видаляємо BOM якщо він є
        if (csv.charCodeAt(0) === 0xFEFF) {
          csv = csv.slice(1);
        }
        
        const lines = csv.split('\n').filter(line => line.trim());
        const headers = parseCSVLineSmart(lines[0]);
        
        
        if (headers[0] !== 'Марка та модель') {
          throw new Error(`Невірний формат файлу. Очікується колонка "Марка та модель", отримано: "${headers[0]}"`);
        }

        setImportProgress({ current: 0, total: lines.length - 1, message: 'Обробка даних...' });

        const importedBrandModels = [];
        const totalRows = lines.length - 1;
        
        for (let i = 1; i < lines.length; i++) {
          // Перевіряємо чи скасовано імпорт
          if (importCancelled) {
            setImportProgress({ current: 0, total: 0, message: 'Імпорт скасовано' });
            return;
          }
          
          if (lines[i].trim()) {
            const values = parseCSVLineSmart(lines[i]);
            if (values[0] && values[0] !== '') {
              importedBrandModels.push({
                name: values[0],
                description: '',
                isActive: true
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

        if (importedBrandModels.length === 0) {
          throw new Error('Файл не містить валідних даних');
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
        
        const response = await fetch('/api/brand-models/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brandModels: importedBrandModels })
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
          
          
          setImportProgress({ 
            current: totalRows, 
            total: totalRows, 
            message: 'Завершено!' 
          });
          
          setSnackbar({
            open: true,
            message: `Імпортовано ${importedBrandModels.length} марок/моделей`,
            severity: 'success'
          });
          fetchBrandModels();
        } else {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Помилка імпорту');
        }
      } catch (error) {
        setSnackbar({
          open: true,
          message: error instanceof Error ? error.message : 'Помилка імпорту',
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

  // Очищення
  const handleCleanup = () => {
    if (brandModels.length === 0) {
      setSnackbar({
        open: true,
        message: 'База даних вже порожня',
        severity: 'info'
      });
      return;
    }
    setCleanupDialog(true);
  };

  const confirmCleanup = async () => {
    // Спочатку експортуємо дані
    handleExport();
    
    // Потім очищаємо базу
    setTimeout(async () => {
      try {
        const response = await fetch('/api/admin/cleanup-brand-models', { method: 'POST' });
        const data = await response.json();
        
        if (response.ok) {
          setSnackbar({ 
            open: true, 
            message: `База очищена. Експортовано ${data.exportedCount || brandModels.length} марок та моделей`, 
            severity: 'success' 
          });
          fetchBrandModels();
        } else {
          setSnackbar({ 
            open: true, 
            message: data.error || 'Помилка при очищенні бази', 
            severity: 'error' 
          });
        }
      } catch (error) {
        setSnackbar({ 
          open: true, 
          message: 'Помилка при очищенні бази', 
          severity: 'error' 
        });
      }
    }, 1000);
    
    setCleanupDialog(false);
  };


  // Показуємо завантаження поки перевіряємо дозволи
  if (permissionsLoading) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <Typography variant="h6">Перевірка дозволів...</Typography>
        </Box>
      </Container>
    );
  }

  // Якщо немає дозволу, не показуємо контент
  if (!hasToolAccess(userPermissions, 'brandModels')) {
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
    <>

       <Container maxWidth="xl">

        <Box sx={{ py: 1 }}>
          {/* Навігація між сторінками */}
          <Box sx={{ 
            display: 'flex', 
            flexDirection: { xs: 'column', md: 'row' },
            justifyContent: 'space-between', 
            alignItems: { xs: 'stretch', md: 'center' }, 
            gap: 2,
            mb: 2 
          }}>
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
                  py: 1.5,
                  px: 1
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
                  py: 1.5,
                  px: 1
                }}>
                  <ListAltIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                  <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2 }}>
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
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/groups'}
                >
                <CardContent sx={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center', 
                  py: 1.5,
                  px: 1
                }}>
                  <CategoryIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                  <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2 }}>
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
                  py: 1.5,
                  px: 1
                }}>
                  <GroupIcon sx={{ fontSize: 20, color: 'primary.main', mb: 0.25 }} />
                  <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2 }}>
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
                    backgroundColor: 'primary.main',
                    color: 'white',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)',
                      backgroundColor: 'primary.dark'
                    },
                    transition: 'all 0.2s ease-in-out'
                  }}
                  onClick={() => window.location.href = '/admin/brand-models'}
                >
                <CardContent sx={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center', 
                  py: 1.5,
                  px: 1
                }}>
                  <CarIcon sx={{ fontSize: 20, color: 'white', mb: 0.25 }} />
                  <Typography variant="caption" align="center" fontWeight="medium" color="white" sx={{ fontSize: '0.75rem' }}>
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
                onClick={() => {
                  resetForm();
                  setOpen(true);
                }}
              >
                <AddIcon />
              </IconButton>
            </Box>
          </Box>

          {/* Пошук */}
          <Box sx={{ mb: 1 }}>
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
                size="small"
                label="Пошук марок/моделей"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{
                  startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
                }}
                sx={{ minWidth: 300 }}
              />
            </Box>
          </Box>

           {/* Таблиця */}
           <Box sx={{ mb: 2 }}>
             <Typography variant="body2" color="text.secondary">
               Всього записів: {totalCount} | Відображено: {brandModels.length}
             </Typography>
           </Box>
          <TableContainer 
            component={Paper} 
            sx={{ 
              maxHeight: 600,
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
            data-table-container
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
                     <TableCell>Марка та модель</TableCell>
                     <TableCell align="right">Дії</TableCell>
                   </TableRow>
               </TableHead>
               <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={2} align="center">
                      <CircularProgress size={24} />
                    </TableCell>
                  </TableRow>
                ) : brandModels.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} align="center">
                      Немає даних
                    </TableCell>
                  </TableRow>
                ) : (
                  brandModels.map((brandModel, index) => (
                    <TableRow key={`${brandModel._id}-${index}`}>
                      <TableCell sx={{ width: columnWidths.name, maxWidth: columnWidths.name }}>
                        <Tooltip title={brandModel.name} placement="top" arrow enterDelay={300}>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {brandModel.name}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="right" sx={{ width: columnWidths.actions, maxWidth: columnWidths.actions }}>
                        <IconButton onClick={() => handleEdit(brandModel)} size="small">
                          <EditIcon />
                        </IconButton>
                        <IconButton onClick={() => handleDelete(brandModel._id)} size="small" color="error">
                          <DeleteIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            
            {/* Індикація завантаження наступної сторінки */}
            {isLoadingMore && (
              <Box sx={{ 
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                backgroundColor: 'background.paper',
                borderTop: 1,
                borderColor: 'divider',
                py: 1,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 2
              }}>
                <CircularProgress size={20} />
              </Box>
            )}
          </TableContainer>

          {/* Діалог додавання/редагування */}
          <Dialog open={open} onClose={() => setOpen(false)} maxWidth="lg" fullWidth>
            <DialogTitle>
              {editingBrandModel ? 'Редагувати марку та модель' : 'Додати марку та модель'}
            </DialogTitle>
            <DialogContent>
              {!editingBrandModel ? (
                // Новий режим - одне поле для введення кількох марок/моделей
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Марки та моделі"
                      multiline
                      rows={4}
                      value={brandModelInput}
                      onChange={(e) => setBrandModelInput(e.target.value)}
                      placeholder="Введіть марки та моделі через крапку з комою:&#10;Audi A7; Audi RS7; Audi S7&#10;Volkswagen Beetle; Volkswagen Golf; Volkswagen Passat"
                      helperText="Розділяйте марки та моделі крапкою з комою, а система сама їх розділить і додасть тільки відсутні та відсортує за алфавітом."
                    />
                  </Grid>
                </Grid>
              ) : (
                // Режим редагування - просте поле
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Марка та модель"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </Grid>
                </Grid>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setOpen(false)} startIcon={<CancelIcon />}>
                Скасувати
              </Button>
              {!editingBrandModel ? (
                <Button 
                  onClick={handleBrandModelInput} 
                  variant="contained" 
                  startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <SaveIcon />}
                  disabled={saving}
                >
                  {saving ? 'Збереження...' : 'Зберегти'}
                </Button>
              ) : (
                <Button 
                  onClick={handleSave} 
                  variant="contained" 
                  startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <SaveIcon />}
                  disabled={saving}
                >
                  {saving ? 'Збереження...' : 'Зберегти'}
                </Button>
              )}
            </DialogActions>
          </Dialog>

          {/* Прихований input для імпорту */}
          <input
            type="file"
            accept=".csv"
            onChange={handleImport}
            style={{ display: 'none' }}
            id="import-file-brand-models"
          />

          {/* Меню з трьома крапками */}
          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={() => setMenuAnchor(null)}
          >
            <MenuItem onClick={() => { handleExport(); setMenuAnchor(null); }}>
              <FileDownloadIcon sx={{ mr: 1 }} />
              Завантажити CSV
            </MenuItem>
            <MenuItem onClick={() => { 
              setMenuAnchor(null);
              document.getElementById('import-file-brand-models')?.click();
            }}>
              <FileUploadIcon sx={{ mr: 1 }} />
              Оновити БД з файлу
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
              <DialogTitle>Імпорт марок та моделей</DialogTitle>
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

          {/* Снекбар */}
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

          {/* Діалог підтвердження видалення */}
          <Dialog open={deleteDialog} onClose={() => setDeleteDialog(false)}>
            <DialogTitle>Видалення марки/моделі</DialogTitle>
            <DialogContent>
              <Typography>
                Ви впевнені, що хочете видалити цей запис? Цю дію неможливо скасувати.
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDeleteDialog(false)} startIcon={<CancelIcon />}>
                Скасувати
              </Button>
              <Button onClick={confirmDelete} color="error" startIcon={<DeleteIcon />}>
                Видалити
              </Button>
            </DialogActions>
          </Dialog>

          {/* Діалог підтвердження очищення */}
          <Dialog open={cleanupDialog} onClose={() => setCleanupDialog(false)}>
            <DialogTitle>Очищення бази даних</DialogTitle>
            <DialogContent>
              <Typography>
                Ви впевнені, що хочете очистити всю базу даних? Це видалить всі марки та моделі. 
                Перед очищенням буде виконано автоматичний експорт даних. Цю дію неможливо скасувати.
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setCleanupDialog(false)} startIcon={<CancelIcon />}>
                Скасувати
              </Button>
              <Button onClick={confirmCleanup} color="error" startIcon={<DeleteIcon />}>
                Очистити всі марки та моделі
              </Button>
            </DialogActions>
          </Dialog>
        </Box>
      </Container>
    </>
  );
};

export default BrandModelsPage;
