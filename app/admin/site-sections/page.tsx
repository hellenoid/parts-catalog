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
  Delete as DeleteIcon,
  Edit as EditIcon,
  MoreVert as MoreVertIcon,
  FileDownload as FileDownloadIcon,
  FileUpload as FileUploadIcon,
  Refresh as RefreshIcon,
  Search as SearchIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
  DeleteSweep as DeleteSweepIcon,
  AutoAwesome as AutoAwesome,
  Inventory as InventoryIcon,
  ListAlt as ListAltIcon,
  Folder as CategoryIcon,
  FolderOpen as GroupIcon,
  DirectionsCar as CarIcon,
  CalendarToday as CalendarIcon,
  Folder as FolderIcon
} from '@mui/icons-material';

interface SiteSection {
  _id: string;
  name: string;
  description?: string;
  isActive: boolean;
  sequenceNumber: number;
  cars?: string;
  createdAt: string;
  updatedAt: string;
}

const SiteSectionsPage = () => {
  const router = useRouter();
  const { showNotification } = useNotificationContext();
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [siteSections, setSiteSections] = useState<SiteSection[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, message: '' });
  const [importCancelled, setImportCancelled] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingSiteSection, setEditingSiteSection] = useState<SiteSection | null>(null);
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
          if (!hasToolAccess(data.user.permissions, 'siteSections')) {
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
    name: 300,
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
      localStorage.setItem('site-sections-column-widths', JSON.stringify(newWidths));
    }
  };

  // Функція скасування імпорту
  const handleCancelImport = () => {
    setImportCancelled(true);
    setImportProgress({ current: 0, total: 0, message: 'Скасування імпорту...' });
  };

  // Завантажуємо збережені ширини стовпців після гідратації
  useEffect(() => {
    const saved = localStorage.getItem('site-sections-column-widths');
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
    sequenceNumber: 0,
    cars: ''
  });

  const [siteSectionInput, setSiteSectionInput] = useState('');

  // Завантаження даних
  const fetchSiteSections = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      
      const response = await fetch(`/api/site-sections?${params}`);
      const data = await response.json();
      
      // Сортуємо за алфавітом
      const sortedSiteSections = (data.siteSections || []).sort((a: any, b: any) => 
        a.name.localeCompare(b.name, 'uk', { sensitivity: 'base' })
      );
      
      setSiteSections(sortedSiteSections);
    } catch (error) {
      console.error('Помилка завантаження:', error);
      setSnackbar({ open: true, message: 'Помилка завантаження даних', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSiteSections();
  }, [searchTerm]);

  // Робимо функції глобальними для доступу з хедера
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).handleExport = handleExport;
      (window as any).handleImportClick = () => {
        document.getElementById('import-file-site-sections')?.click();
      };
    }
    
    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).handleExport;
        delete (window as any).handleImportClick;
      }
    };
  }, []);

  // Обробка введення розділів сайту (за логікою brand-models)
  const handleSiteSectionInput = async () => {
    setSaving(true);
    try {
      if (!siteSectionInput.trim()) {
        setSnackbar({ open: true, message: 'Введіть розділи сайту для додавання', severity: 'error' });
        setSaving(false);
        return;
      }

      // Розділяємо введення по крапці з комою
      const entries = siteSectionInput.split(';').map(entry => entry.trim()).filter(entry => entry);
      
      if (entries.length === 0) {
        setSnackbar({ open: true, message: 'Не знайдено валідних розділів сайту', severity: 'error' });
        setSaving(false);
        return;
      }

      // Отримуємо існуючі назви для перевірки дублікатів
      const existingNames = new Set(siteSections.map(s => s.name.toLowerCase()));

      // Видаляємо дублікати в межах введення
      const uniqueEntries = [...new Set(entries)];

      // Сортуємо за алфавітом
      const sortedEntries = uniqueEntries.sort((a, b) => a.localeCompare(b, 'uk', { sensitivity: 'base' }));

      // Створюємо записи для збереження
      const recordsToSave: any[] = [];
      const skippedDuplicates: string[] = [];
      
      // Просто додаємо всі унікальні записи
      sortedEntries.forEach((entry, index) => {
        if (!existingNames.has(entry.toLowerCase())) {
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
        setSiteSectionInput('');
        setOpen(false);
        setSaving(false);
        return;
      }

      // Зберігаємо всі записи
      let successCount = 0;
      let errorCount = 0;

      for (const record of recordsToSave) {
        try {
          const response = await fetch('/api/site-sections', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record)
          });
          
          if (response.ok) {
            successCount++;
          } else {
            errorCount++;
          }
        } catch (error) {
          errorCount++;
        }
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
      
      setSiteSectionInput('');
      setOpen(false);
      fetchSiteSections();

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
      sequenceNumber: 0,
      cars: ''
    });
    setSiteSectionInput('');
    setEditingSiteSection(null);
  };

  // Відкриття діалогу редагування
  const handleEdit = (siteSection: SiteSection) => {
    setEditingSiteSection(siteSection);
    setFormData({
      name: siteSection.name,
      description: siteSection.description || '',
      isActive: siteSection.isActive,
      sequenceNumber: siteSection.sequenceNumber,
      cars: siteSection.cars || ''
    });
    setSiteSectionInput(siteSection.name);
    setOpen(true);
  };

  // Функція синхронізації з запчастинами
  const syncWithPartReferences = async (oldValue: string, newValue: string) => {
    try {
      const response = await fetch('/api/sync/part-references', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'siteSection',
          oldValue,
          newValue
        })
      });
      
      if (response.ok) {
        const result = await response.json();
        if (result.modifiedCount > 0) {
          setSnackbar({ 
            open: true, 
            message: `Розділ сайту оновлено. Синхронізовано ${result.modifiedCount} запчастин`, 
            severity: 'success' 
          });
        }
      }
    } catch (error) {
    }
  };

  // Автозаповнення всіх розділів
  const handleAutoFillAll = async () => {
    if (siteSections.length === 0) {
      setSnackbar({ 
        open: true, 
        message: 'Немає розділів для обробки', 
        severity: 'info' 
      });
      return;
    }

    setImporting(true);
    setImportProgress({ current: 0, total: siteSections.length, message: 'Автозаповнення...' });

    try {
      let successCount = 0;
      let errorCount = 0;

      for (let i = 0; i < siteSections.length; i++) {
        const section = siteSections[i];
        
        setImportProgress({ 
          current: i + 1, 
          total: siteSections.length, 
          message: `Обробка ${i + 1} з ${siteSections.length}: ${section.name}` 
        });

        try {
          // Отримуємо список автомобілів через API
          const carsResponse = await fetch(`/api/site-sections/${section._id}/cars`);
          if (carsResponse.ok) {
            const carsData = await carsResponse.json();
            
            // Зберігаємо оновлені дані
            const updateResponse = await fetch(`/api/site-sections/${section._id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...section,
                cars: carsData.cars
              })
            });

            if (updateResponse.ok) {
              successCount++;
            } else {
              errorCount++;
            }
          } else {
            errorCount++;
          }
        } catch (error) {
          errorCount++;
        }

        // Невелика затримка для відображення прогресу
        await new Promise(resolve => setTimeout(resolve, 50));
      }

      setSnackbar({ 
        open: true, 
        message: `Автозаповнення завершено. Успішно: ${successCount}, помилок: ${errorCount}`, 
        severity: successCount > 0 ? 'success' : 'error' 
      });
      
      // Оновлюємо дані
      fetchSiteSections();
    } catch (error) {
      setSnackbar({ 
        open: true, 
        message: 'Помилка автозаповнення', 
        severity: 'error' 
      });
    } finally {
      setImporting(false);
      setImportProgress({ current: 0, total: 0, message: '' });
    }
  };

  // Збереження (для редагування)
  const handleSave = async () => {
    setSaving(true);
    try {
      // Зберігаємо старе значення для синхронізації
      const oldValue = editingSiteSection ? editingSiteSection.name : '';
      
      const response = await fetch(`/api/site-sections/${editingSiteSection!._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Помилка збереження');
      }
      
      const savedData = await response.json();
      
      // Якщо значення змінилося, синхронізуємо з запчастинами
      if (oldValue !== formData.name) {
        await syncWithPartReferences(oldValue, formData.name);
      }
      
      // Оновлюємо записи в стані
      setSiteSections(prevSections => 
        prevSections.map(section => 
          section._id === savedData._id ? savedData : section
        )
      );
      
      setSnackbar({ open: true, message: 'Розділ сайту оновлено', severity: 'success' });
      setOpen(false);
      fetchSiteSections(); // Оновлюємо всю таблицю
    } catch (error) {
      console.error('Помилка збереження:', error);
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
      const response = await fetch(`/api/site-sections/${deleteId}`, { method: 'DELETE' });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Помилка видалення');
      }
      
      setSnackbar({ open: true, message: 'Розділ сайту видалено', severity: 'success' });
      setDeleteDialog(false);
      setDeleteId(null);
      fetchSiteSections();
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
      ['Розділ сайту', 'Автомобілі'],
      ...siteSections.map(s => [s.name, s.cars || ''])
    ].map(row => row.join(',')).join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `site-sections-${new Date().toISOString().split('T')[0]}.csv`);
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
        
        
        // Підтримуємо як старий формат (тільки "Розділ сайту"), так і новий (з "Автомобілі")
        if (headers[0] !== 'Розділ сайту') {
          throw new Error(`Невірний формат файлу. Очікується колонка "Розділ сайту", отримано: "${headers[0]}"`);
        }

        setImportProgress({ current: 0, total: lines.length - 1, message: 'Обробка даних...' });

        const importedSiteSections = [];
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
              importedSiteSections.push({
                name: values[0],
                description: '',
                isActive: true,
                cars: values[1] || ''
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

        if (importedSiteSections.length === 0) {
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
        
        const response = await fetch('/api/site-sections/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ siteSections: importedSiteSections })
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
            message: `Імпортовано ${importedSiteSections.length} розділів сайту`,
            severity: 'success'
          });
          fetchSiteSections();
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
    if (siteSections.length === 0) {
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
        const response = await fetch('/api/admin/cleanup-site-sections', { method: 'POST' });
        const data = await response.json();
        
        if (response.ok) {
          setSnackbar({ 
            open: true, 
            message: `База очищена. Експортовано ${data.exportedCount || siteSections.length} розділів сайту`, 
            severity: 'success' 
          });
          fetchSiteSections();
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
  if (!hasToolAccess(userPermissions, 'siteSections')) {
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
                    backgroundColor: 'primary.main',
                    color: 'white',
                    '&:hover': {
                      boxShadow: 2,
                      transform: 'translateY(-1px)',
                      backgroundColor: 'primary.dark'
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
                    <FolderIcon sx={{ fontSize: 20, color: 'white', mb: 0.25 }} />
                    <Typography variant="caption" align="center" fontWeight="medium" sx={{ fontSize: '0.7rem', lineHeight: 1.2, color: 'white' }}>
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
              label="Пошук розділів сайту"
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
                   <TableRow>
                     <TableCell sx={{ backgroundColor: 'background.paper' }}>Розділ сайту</TableCell>
                     <TableCell sx={{ backgroundColor: 'background.paper' }}>Автомобілі</TableCell>
                     <TableCell sx={{ backgroundColor: 'background.paper' }} align="right">Дії</TableCell>
                   </TableRow>
               </TableHead>
               <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={3} align="center">
                      <CircularProgress size={24} />
                    </TableCell>
                  </TableRow>
                ) : siteSections.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} align="center">
                      Немає даних
                    </TableCell>
                  </TableRow>
                ) : (
                  siteSections.map((siteSection, index) => (
                    <TableRow key={`${siteSection._id}-${index}`}>
                      <TableCell>
                        <Tooltip title={siteSection.name} placement="top" arrow enterDelay={300}>
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {siteSection.name}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <Tooltip 
                          title={siteSection.cars || '-'} 
                          placement="top" 
                          arrow
                          enterDelay={300}
                        >
                          <Typography 
                            variant="body2"
                            sx={{ 
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block'
                            }}
                          >
                            {siteSection.cars || '-'}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell align="right">
                        <IconButton onClick={() => handleEdit(siteSection)} size="small">
                          <EditIcon />
                        </IconButton>
                        <IconButton onClick={() => handleDelete(siteSection._id)} size="small" color="error">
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
              {editingSiteSection ? 'Редагувати розділ сайту' : 'Додати розділ сайту'}
            </DialogTitle>
            <DialogContent>
              {!editingSiteSection ? (
                // Новий режим - одне поле для введення кількох розділів сайту
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Розділи сайту"
                      multiline
                      rows={4}
                      value={siteSectionInput}
                      onChange={(e) => setSiteSectionInput(e.target.value)}
                      placeholder="Введіть розділи сайту через крапку з комою:&#10;Двигун; Трансмісія; Гальма&#10;Підвіска; Електрика; Кузов"
                      helperText="Розділяйте розділи сайту крапкою з комою. Система автоматично відсортує за алфавітом."
                    />
                  </Grid>
                </Grid>
              ) : (
                // Режим редагування - просте поле
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Розділ сайту"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                      <TextField
                        fullWidth
                        label="Автомобілі"
                        value={formData.cars}
                        onChange={(e) => setFormData({ ...formData, cars: e.target.value })}
                        placeholder="Наприклад: Audi A3 2014; Audi A3 2015; Audi A3 2016"
                        helperText="Введіть через крапку з комою або використайте автоматичне заповнення"
                        multiline
                        rows={3}
                      />
                      <Button
                        variant="outlined"
                        onClick={async () => {
                          if (!editingSiteSection?._id) return;
                          try {
                            const response = await fetch(`/api/site-sections/${editingSiteSection._id}/cars`);
                            if (response.ok) {
                              const data = await response.json();
                              setFormData({ ...formData, cars: data.cars });
                              setSnackbar({
                                open: true,
                                message: data.autoGenerated 
                                  ? `Автоматично заповнено ${data.count || 0} автомобілів`
                                  : 'Список завантажено',
                                severity: 'success'
                              });
                            }
                          } catch (error) {
                            setSnackbar({
                              open: true,
                              message: 'Помилка завантаження автомобілів',
                              severity: 'error'
                            });
                          }
                        }}
                        sx={{ whiteSpace: 'nowrap' }}
                      >
                        Автозаповнення
                      </Button>
                    </Box>
                  </Grid>
                </Grid>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setOpen(false)} startIcon={<CancelIcon />}>
                Скасувати
              </Button>
              {!editingSiteSection ? (
                <Button 
                  onClick={handleSiteSectionInput} 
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
            id="import-file-sections"
          />

          {/* Меню з трьома крапками */}
          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={() => setMenuAnchor(null)}
          >
            <MenuItem onClick={() => { 
              handleAutoFillAll(); 
              setMenuAnchor(null); 
            }}>
              <AutoAwesome sx={{ mr: 1 }} />
              Автозаповнити всі розділи
            </MenuItem>
            <MenuItem onClick={() => { handleExport(); setMenuAnchor(null); }}>
              <FileDownloadIcon sx={{ mr: 1 }} />
              Завантажити CSV
            </MenuItem>
            <MenuItem onClick={() => { 
              setMenuAnchor(null);
              document.getElementById('import-file-sections')?.click();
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
              <DialogTitle>Імпорт розділів сайту</DialogTitle>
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
            <DialogTitle>Видалення розділу сайту</DialogTitle>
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
                Ви впевнені, що хочете очистити всю базу даних? Це видалить всі розділи сайту. 
                Перед очищенням буде виконано автоматичний експорт даних. Цю дію неможливо скасувати.
              </Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setCleanupDialog(false)} startIcon={<CancelIcon />}>
                Скасувати
              </Button>
              <Button onClick={confirmCleanup} color="error" startIcon={<DeleteIcon />}>
                Очистити всі розділи сайту
              </Button>
            </DialogActions>
          </Dialog>
        </Box>
      </Container>
    </>
  );
};

export default SiteSectionsPage;
