'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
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

interface Year {
  _id: string;
  name: string;
  description?: string;
  isActive: boolean;
  sequenceNumber: number;
  createdAt: string;
  updatedAt: string;
}

const YearsPage = () => {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Роки випуску - Каталог AT';
  }, []);
  
  const router = useRouter();
  const { showNotification } = useNotificationContext();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [years, setYears] = useState<Year[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' });
  const [importCancelled, setImportCancelled] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingYear, setEditingYear] = useState<Year | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' | 'info' });
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [cleanupDialog, setCleanupDialog] = useState(false);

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
          if (!hasToolAccess(data.user.permissions, 'years')) {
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
  
  // Стан для ширини стовпців
  const [columnWidths, setColumnWidths] = useState({
    name: 200,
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
      localStorage.setItem('years-column-widths', JSON.stringify(newWidths));
    }
  };

  // Функція скасування імпорту
  const handleCancelImport = () => {
    setImportCancelled(true);
    setImportProgress({ current: 0, total: 0, message: 'Скасування імпорту...' });
  };

  // Завантажуємо збережені ширини стовпців після гідратації
  useEffect(() => {
    const saved = localStorage.getItem('years-column-widths');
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
    name: '',
    description: '',
    isActive: true,
    sequenceNumber: 0
  });

  const [yearInput, setYearInput] = useState('');

  // Завантаження даних
  const fetchYears = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      
      const response = await fetch(`/api/years?${params}`);
      const data = await response.json();
      
      // Сортуємо за алфавітом
      const sortedYears = (data.years || []).sort((a: any, b: any) => 
        a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' })
      );
      
      setYears(sortedYears);
    } catch (error) {
      setSnackbar({ open: true, message: 'Помилка завантаження даних', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchYears();
  }, [searchTerm]);

  // Робимо функції глобальними для доступу з хедера
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).handleExport = handleExport;
      (window as any).handleImportClick = () => {
        document.getElementById('import-file-years')?.click();
      };
    }
    
    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).handleExport;
        delete (window as any).handleImportClick;
      }
    };
  }, []);

  // Обробка введення років (точно як в brand-models)
  const handleYearInput = async () => {
    setSaving(true);
    try {
      // Розділяємо введений текст по крапці з комою
      const entries = yearInput.split(';').map(entry => entry.trim()).filter(Boolean);
      
      if (entries.length === 0) {
        setSnackbar({ open: true, message: 'Введіть хоча б один рік', severity: 'error' });
        setSaving(false);
        return;
      }

      // Отримуємо існуючі записи для перевірки дублікатів
      const existingRecords = await fetch('/api/years').then(res => res.json());
      const existingNames = new Set(existingRecords.years?.map((record: any) => record.name) || []);

      // Видаляємо дублікати в межах введення
      const uniqueEntries = [...new Set(entries)];

      // Валідація років (тільки 4 цифри)
      const validEntries: string[] = [];
      const invalidEntries: string[] = [];
      
      uniqueEntries.forEach(entry => {
        // Перевіряємо, чи це рік з 4 цифр
        const yearPattern = /^\d{4}$/;
        if (yearPattern.test(entry.trim())) {
          validEntries.push(entry.trim());
        } else {
          invalidEntries.push(entry.trim());
        }
      });

      // Якщо є невалідні записи, показуємо помилку
      if (invalidEntries.length > 0) {
        setSnackbar({ 
          open: true, 
          message: `Невалідні роки (мають бути 4 цифри): ${invalidEntries.join(', ')}`, 
          severity: 'error' 
        });
        return;
      }

      // Створюємо записи для збереження
      const recordsToSave: any[] = [];
      const skippedDuplicates: string[] = [];
      
      // Додаємо всі валідні унікальні записи
      validEntries.forEach((entry, index) => {
        if (!existingNames.has(entry)) {
          recordsToSave.push({
            name: entry,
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
        setYearInput('');
        setOpen(false);
        setSaving(false);
        return;
      }

      // Зберігаємо всі записи одним запитом (масове додавання)
      let successCount = 0;
      let errorCount = 0;
      
      try {
        const response = await fetch('/api/years', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(recordsToSave)
        });
        
        if (response.ok) {
          const result = await response.json();
          successCount = result.created || 0;
          errorCount = 0;
          
          // Додаємо пропущені дублікати до списку
          if (result.skippedYears && result.skippedYears.length > 0) {
            result.skippedYears.forEach((year: string) => {
              skippedDuplicates.push(`"${year}" вже існує`);
            });
          }
        } else {
          const errorData = await response.json();
          // Якщо помилка про те, що роки вже існують, це не критична помилка
          if (errorData.error && errorData.error.includes('already exist')) {
            successCount = 0;
            errorCount = recordsToSave.length;
            // Показуємо інформаційне повідомлення замість помилки
            setSnackbar({ 
              open: true, 
              message: 'Всі введені роки вже існують в базі даних', 
              severity: 'info' 
            });
            setYearInput('');
            setOpen(false);
            fetchYears();
            return;
          } else {
            throw new Error(errorData.error || 'Помилка збереження');
          }
        }
      } catch (error) {
        successCount = 0;
        errorCount = recordsToSave.length;
      }

      // Формуємо повідомлення
      let message = `Додано ${successCount} записів`;
      if (skippedDuplicates.length > 0) {
        message += `, пропущено ${skippedDuplicates.length} дублікатів`;
      }
      if (errorCount > 0) {
        message += `, помилок: ${errorCount}`;
      }

      setSnackbar({ 
        open: true, 
        message, 
        severity: successCount > 0 ? 'success' : 'error' 
      });
      
      setYearInput('');
      setOpen(false);
      fetchYears();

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
      description: '',
      isActive: true,
      sequenceNumber: 0
    });
    setYearInput('');
    setEditingYear(null);
  };

  // Відкриття діалогу редагування
  const handleEdit = (year: Year) => {
    setEditingYear(year);
    setFormData({
      name: year.name,
      description: year.description || '',
      isActive: year.isActive,
      sequenceNumber: year.sequenceNumber
    });
    setYearInput(year.name);
    setOpen(true);
  };

  // Функція синхронізації з запчастинами
  const syncWithPartReferences = async (oldValue: string, newValue: string) => {
    try {
      const response = await fetch('/api/sync/part-references', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'year',
          oldValue,
          newValue
        })
      });
      
      if (response.ok) {
        const result = await response.json();
        if (result.modifiedCount > 0) {
          setSnackbar({ 
            open: true, 
            message: `Рік оновлено. Синхронізовано ${result.modifiedCount} запчастин`, 
            severity: 'success' 
          });
        }
      }
    } catch (error) {
    }
  };

  // Збереження (для редагування)
  const handleSave = async () => {
    setSaving(true);
    try {
      // Зберігаємо старе значення для синхронізації
      const oldValue = editingYear ? editingYear.name : '';
      
      const response = await fetch(`/api/years/${editingYear!._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Помилка збереження');
      }
      
      // Якщо значення змінилося, синхронізуємо з запчастинами
      if (oldValue !== formData.name) {
        await syncWithPartReferences(oldValue, formData.name);
      }
      
      setSnackbar({ open: true, message: 'Рік оновлено', severity: 'success' });
      setOpen(false);
      fetchYears();
    } catch (error) {
      setSnackbar({ 
        open: true, 
        message: error instanceof Error ? error.message : 'Помилка збереження', 
        severity: 'error' 
      });
    } finally {
      setSaving(false);
    }
  };

  // Видалення
  const handleDelete = (id: string) => {
    setDeleteId(id);
    setDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    
    try {
      const response = await fetch(`/api/years/${deleteId}`, { method: 'DELETE' });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Помилка видалення');
      }
      
      setSnackbar({ open: true, message: 'Рік видалено', severity: 'success' });
      setDeleteDialog(false);
      setDeleteId(null);
      fetchYears();
    } catch (error) {
      setSnackbar({ 
        open: true, 
        message: error instanceof Error ? error.message : 'Помилка видалення', 
        severity: 'error' 
      });
    }
  };

  // Експорт
  const handleExport = () => {
    const csvContent = [
      ['Рік'],
      ...years.map(y => [y.name])
    ].map(row => row.join(',')).join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `years-${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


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
        
        
        if (headers[0] !== 'Рік') {
          throw new Error(`Невірний формат файлу. Очікується колонка "Рік", отримано: "${headers[0]}"`);
        }

        setImportProgress({ current: 0, total: lines.length - 1, message: 'Обробка даних...' });

        const importedYears = [];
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
              importedYears.push({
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

        if (importedYears.length === 0) {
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
        
        const response = await fetch('/api/years/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ years: importedYears })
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
            message: `Імпортовано ${importedYears.length} років`,
            severity: 'success'
          });
          fetchYears();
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
    if (years.length === 0) {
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
        const response = await fetch('/api/admin/cleanup-years', { method: 'POST' });
        const data = await response.json();
        
        if (response.ok) {
          setSnackbar({ 
            open: true, 
            message: `База очищена. Експортовано ${data.exportedCount || years.length} років`, 
            severity: 'success' 
          });
          fetchYears();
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
  if (!hasToolAccess(userPermissions, 'years')) {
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
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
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
                    justifyContent: 'center',
                    py: 0.5,
                    px: 1,
                    height: '100%'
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
                    <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2 }}>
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
                    backgroundColor: 'primary.main',
                    color: 'white',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)',
                      backgroundColor: 'primary.dark'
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
                    <CalendarIcon sx={{ fontSize: 20, color: 'white', mb: 0.25 }} />
                    <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2, color: 'white' }}>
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
            <TextField
              label="Пошук років"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
              }}
              sx={{ minWidth: 300 }}
            />
          </Box>

           {/* Таблиця */}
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
           >
             <Table stickyHeader>
               <TableHead>
                   <TableRow>
                     <TableCell sx={{ backgroundColor: 'background.paper' }}>Рік</TableCell>
                     <TableCell sx={{ backgroundColor: 'background.paper' }} align="right">Дії</TableCell>
                   </TableRow>
               </TableHead>
               <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={2} align="center">
                      <CircularProgress size={24} />
                    </TableCell>
                  </TableRow>
                ) : years.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} align="center">
                      Немає даних
                    </TableCell>
                  </TableRow>
                ) : (
                  years.map((year, index) => (
                    <TableRow key={`${year._id}-${index}`}>
                      <TableCell sx={{ width: columnWidths.name, maxWidth: columnWidths.name }}>
                        <Tooltip title={year.name} placement="top" arrow enterDelay={300}>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {year.name}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="right" sx={{ width: columnWidths.actions, maxWidth: columnWidths.actions }}>
                        <IconButton onClick={() => handleEdit(year)} size="small">
                          <EditIcon />
                        </IconButton>
                        <IconButton onClick={() => handleDelete(year._id)} size="small" color="error">
                          <DeleteIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {/* Діалог додавання/редагування */}
          <Dialog open={open} onClose={() => setOpen(false)} maxWidth="lg" fullWidth>
            <DialogTitle>
              {editingYear ? 'Редагувати рік' : 'Додати рік'}
            </DialogTitle>
            <DialogContent>
              {!editingYear ? (
                // Новий режим - одне поле для введення кількох років
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Роки"
                      multiline
                      rows={4}
                      value={yearInput}
                      onChange={(e) => setYearInput(e.target.value)}
                      placeholder="Введіть роки через крапку з комою:&#10;2020; 2021; 2022; 2023; 2024&#10;2015; 2016; 2017; 2018; 2019"
                      helperText="Розділяйте роки крапкою з комою. Кожен рік має містити рівно 4 цифри (наприклад: 2020, 2021). Система автоматично відсортує за алфавітом."
                    />
                  </Grid>
                </Grid>
              ) : (
                // Режим редагування - просте поле
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Рік"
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
              {!editingYear ? (
                <Button 
                  onClick={handleYearInput} 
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
            id="import-file-years"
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
              document.getElementById('import-file-years')?.click();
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
              <DialogTitle>Імпорт років</DialogTitle>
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
            <DialogTitle>Видалення року</DialogTitle>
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
                Ви впевнені, що хочете очистити всю базу даних? Це видалить всі роки. 
                Перед очищенням буде виконано автоматичний експорт даних. Цю дію неможливо скасувати.
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setCleanupDialog(false)} startIcon={<CancelIcon />}>
                Скасувати
              </Button>
              <Button onClick={confirmCleanup} color="error" startIcon={<DeleteIcon />}>
                Очистити всі роки
              </Button>
            </DialogActions>
          </Dialog>
        </Box>
      </Container>
    </>
  );
};

export default YearsPage;
