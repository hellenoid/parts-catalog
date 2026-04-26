'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { useImportContext } from '../../contexts/ImportContext';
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
  Tooltip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  useTheme,
  useMediaQuery,
  Stack,
  LinearProgress
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
  AccountBalance as AccountBalanceIcon,
  ExpandMore as ExpandMoreIcon,
  CloudDownload as CloudDownloadIcon,
  FileDownload as FileDownloadIcon,
  FileUpload as FileUploadIcon
} from '@mui/icons-material';
import Papa from 'papaparse';
import { Buttons } from '../../components/buttons';
import VersionFooter from '../../components/VersionFooter';

interface CurrencyRate {
  _id: string;
  date: string;
  currency: 'USD' | 'EUR' | 'EUR/USD';
  buyRate: number;
  sellRate: number;
  createdAt: string;
  updatedAt: string;
}

const CurrencyRatesPage = () => {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Курси валют - Каталог AT';
  }, []);
  
  const { showNotification } = useNotificationContext();
  const { startImport, stopImport, updateProgress, isImporting, importProgress: globalImportProgress } = useImportContext();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [currencyRates, setCurrencyRates] = useState<CurrencyRate[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<CurrencyRate | null>(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useState('');
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importingFromFile, setImportingFromFile] = useState(false);
  
  // Використовуємо глобальний прогрес, якщо він є, інакше локальний
  const importProgress = globalImportProgress || { current: 0, total: 0, message: '' };
  const isImportingFromFile = isImporting && globalImportProgress?.section === 'курсів валют';
  
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    currency: 'USD' as 'USD' | 'EUR' | 'EUR/USD',
    buyRate: '',
    sellRate: ''
  });

  // Завантаження даних
  const fetchCurrencyRates = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedDate) {
        const date = new Date(selectedDate);
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);
        params.append('dateFrom', startOfDay.toISOString());
        params.append('dateTo', endOfDay.toISOString());
      }
      if (selectedCurrency) params.append('currency', selectedCurrency);
      
      // Завантажуємо записи з розумним лімітом для продуктивності
      params.append('limit', '1000'); // Зменшено з 10000 для швидкості
      
      const response = await fetch(`/api/currency-rates?${params}`, {
        credentials: 'include',
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const text = await response.text();
      if (!text) {
        throw new Error('Empty response from server');
      }
      
      const data = JSON.parse(text);
      const rates = data.rates || [];
      setCurrencyRates(rates);
      
      // Діагностика для відлагодження
      if (rates.length > 0) {
        console.log('Завантажено курсів валют:', rates.length);
        // Видаляємо детальне логування для продуктивності
      }
    } catch (error) {
      console.error('Error fetching currency rates:', error);
      showNotification('Помилка завантаження даних', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrencyRates();
  }, [selectedDate, selectedCurrency]);

  // Скидання фільтрів
  const handleResetFilters = () => {
    setSelectedDate('');
    setSelectedCurrency('');
  };

  const handleDateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, date: e.target.value }));
  }, []);

  const handleCurrencyChange = useCallback((e: any) => {
    setFormData(prev => ({ ...prev, currency: e.target.value }));
  }, []);

  const handleBuyRateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, buyRate: e.target.value }));
  }, []);

  const handleSellRateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, sellRate: e.target.value }));
  }, []);

  const handleOpen = (rate?: CurrencyRate) => {
    if (rate) {
      setEditingRate(rate);
      setFormData({
        date: new Date(rate.date).toISOString().split('T')[0],
        currency: rate.currency,
        buyRate: rate.buyRate.toString(),
        sellRate: rate.sellRate.toString()
      });
    } else {
      setEditingRate(null);
      setFormData({
        date: new Date().toISOString().split('T')[0],
        currency: 'USD',
        buyRate: '',
        sellRate: ''
      });
    }
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    setEditingRate(null);
    setFormData({
      date: new Date().toISOString().split('T')[0],
      currency: 'USD',
      buyRate: '',
      sellRate: ''
    });
  };

  const handleSave = async () => {
    try {
      if (!formData.date || !formData.currency || !formData.buyRate || !formData.sellRate) {
        showNotification('Заповніть всі обов\'язкові поля', 'error');
        return;
      }

      const buyRate = parseFloat(formData.buyRate);
      const sellRate = parseFloat(formData.sellRate);

      if (isNaN(buyRate) || isNaN(sellRate) || buyRate < 0 || sellRate < 0) {
        showNotification('Курси валют повинні бути додатніми числами', 'error');
        return;
      }

      setSaving(true);
      
      const url = editingRate 
        ? `/api/currency-rates/${editingRate._id}`
        : '/api/currency-rates';
      
      const method = editingRate ? 'PUT' : 'POST';
      
      const requestBody = {
        date: formData.date,
        currency: formData.currency,
        buyRate: buyRate,
        sellRate: sellRate
      };
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        credentials: 'include',
      });

      if (!response.ok) {
        let errorMessage = 'Помилка збереження';
        try {
          const text = await response.text();
          if (text) {
            const errorData = JSON.parse(text);
            errorMessage = errorData.error || 'Помилка збереження';
          }
        } catch (e) {
          errorMessage = `Помилка збереження (${response.status})`;
        }
        
        if (errorMessage.includes('вже існує') || errorMessage.includes('already exists')) {
          showNotification(
            errorMessage + '. Ви можете відредагувати існуючий курс або вибрати іншу дату.',
            'warning'
          );
        } else {
          showNotification(errorMessage, 'error');
        }
        return;
      }

      // Успішна відповідь
      const responseData = await response.json();

      showNotification(
        editingRate ? 'Курс валют оновлено' : 'Курс валют створено',
        'success'
      );
      handleClose();
      fetchCurrencyRates();
    } catch (error: any) {
      console.error('Error saving currency rate:', error);
      showNotification(`Помилка: ${error.message || 'Невідома помилка'}`, 'error');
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
      const response = await fetch(`/api/currency-rates/${deleteId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        let errorMessage = 'Помилка видалення';
        try {
          const text = await response.text();
          if (text) {
            const errorData = JSON.parse(text);
            errorMessage = errorData.error || 'Помилка видалення';
          }
        } catch (e) {
          errorMessage = `Помилка видалення (${response.status})`;
        }
        throw new Error(errorMessage);
      }

      // Видаляємо запис зі стану без перезавантаження всіх даних
      setCurrencyRates(prevRates => prevRates.filter(rate => rate._id !== deleteId));
      
      showNotification('Курс валют видалено', 'success');
      setDeleteDialog(false);
      setDeleteId(null);
    } catch (error: any) {
      console.error('Error deleting currency rate:', error);
      showNotification(error.message || 'Помилка видалення курсу валют', 'error');
    } finally {
      setDeleting(null);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const response = await fetch('/api/currency-rates/import', {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) {
        let errorMessage = 'Помилка завантаження';
        try {
          const text = await response.text();
          if (text) {
            const errorData = JSON.parse(text);
            errorMessage = errorData.error || 'Помилка завантаження';
          }
        } catch (e) {
          errorMessage = `Помилка завантаження (${response.status})`;
        }
        throw new Error(errorMessage);
      }

      const text = await response.text();
      if (!text) {
        throw new Error('Empty response from server');
      }
      const data = JSON.parse(text);
      showNotification(data.message || 'Курси валют успішно завантажено', 'success');
      fetchCurrencyRates();
    } catch (error: any) {
      console.error('Error importing currency rates:', error);
      showNotification(error.message || 'Помилка завантаження курсів валют', 'error');
    } finally {
      setImporting(false);
    }
  };

  // Експорт курсів валют в CSV
  const handleExport = React.useCallback(async () => {
    setExporting(true);
    try {
      // Отримуємо всі курси валют для експорту з оптимізованим лімітом
      const response = await fetch('/api/currency-rates?limit=5000', {
        credentials: 'include',
      });
      
      if (!response.ok) {
        let errorMessage = 'Помилка отримання даних';
        try {
          const text = await response.text();
          if (text) {
            const errorData = JSON.parse(text);
            errorMessage = errorData.error || 'Помилка отримання даних';
          }
        } catch (e) {
          errorMessage = `Помилка отримання даних (${response.status})`;
        }
        throw new Error(errorMessage);
      }
      
      const text = await response.text();
      if (!text) {
        throw new Error('Empty response from server');
      }
      const data = JSON.parse(text);
      
      const allRates = data.rates || [];
      
      // Формуємо CSV
      const csvRows = [
        ['Дата', 'Валюта', 'Купівля', 'Продаж'],
        ...allRates.map((rate: CurrencyRate) => [
          formatDate(rate.date),
          rate.currency,
          rate.buyRate.toString(),
          rate.sellRate.toString()
        ])
      ];
      
      // Використовуємо PapaParse для правильного експорту CSV
      const csvContent = Papa.unparse(csvRows, {
        delimiter: ',',
        quoteChar: '"',
        escapeChar: '"'
      });
      
      const exportedCount = csvRows.length - 1; // Мінус заголовок
      
      // Додаємо BOM для правильної кодування UTF-8 в Excel
      const BOM = '\uFEFF';
      const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `currency_rates_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      showNotification(`Експортовано ${exportedCount} курсів валют`, 'success');
      
    } catch (error) {
      console.error('Export error:', error);
      showNotification('Помилка експорту', 'error');
    } finally {
      setExporting(false);
    }
  }, [showNotification]);

  // Імпорт курсів валют з CSV
  const handleImportFromFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    setImportingFromFile(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const csv = e.target?.result as string;
        
        // Видаляємо BOM якщо він є
        const cleanCsv = csv.charCodeAt(0) === 0xFEFF ? csv.slice(1) : csv;
        
        // Парсимо CSV
        const parseResult = Papa.parse(cleanCsv, {
          header: false,
          skipEmptyLines: true,
          delimiter: ',',
          quoteChar: '"',
          escapeChar: '"'
        });
        
        const lines = parseResult.data as string[][];
        
        if (lines.length < 2) {
          showNotification('Файл повинен містити заголовки та принаймні один рядок даних', 'error');
          setImportingFromFile(false);
          stopImport();
          event.target.value = '';
          return;
        }
        
        const headers = lines[0].map(h => h.trim().toLowerCase());
        const dateIndex = headers.findIndex(h => h.includes('дата') || h.includes('date'));
        const currencyIndex = headers.findIndex(h => h.includes('валюта') || h.includes('currency'));
        const buyIndex = headers.findIndex(h => h.includes('купівля') || h.includes('buy'));
        const sellIndex = headers.findIndex(h => h.includes('продаж') || h.includes('sell'));
        
        if (dateIndex === -1 || currencyIndex === -1 || buyIndex === -1 || sellIndex === -1) {
          const missingHeaders: string[] = [];
          if (dateIndex === -1) missingHeaders.push('Дата');
          if (currencyIndex === -1) missingHeaders.push('Валюта');
          if (buyIndex === -1) missingHeaders.push('Купівля');
          if (sellIndex === -1) missingHeaders.push('Продаж');
          
          showNotification(
            `Некоректні заголовки CSV. Відсутні колонки: ${missingHeaders.join(', ')}. Очікувані заголовки: Дата, Валюта, Купівля, Продаж`,
            'error'
          );
          setImportingFromFile(false);
          stopImport();
          event.target.value = '';
          return;
        }
        
        // Валідуємо та імпортуємо дані
        let imported = 0;
        let errors = 0;
        const totalLines = lines.length - 1; // Мінус заголовок
        
        updateProgress({ current: 0, total: totalLines, message: '', section: 'курсів валют' });
        
        for (let i = 1; i < lines.length; i++) {
          updateProgress({ 
            current: i - 1, 
            total: totalLines, 
            message: '',
            section: 'курсів валют'
          });
          const line = lines[i];
          if (line.length < Math.max(dateIndex, currencyIndex, buyIndex, sellIndex) + 1) {
            errors++;
            continue;
          }
          
          const dateStr = line[dateIndex]?.trim();
          const currency = line[currencyIndex]?.trim();
          const buyRate = parseFloat(line[buyIndex]?.trim() || '0');
          const sellRate = parseFloat(line[sellIndex]?.trim() || '0');
          
          if (!dateStr || !currency || isNaN(buyRate) || isNaN(sellRate)) {
            errors++;
            continue;
          }
          
          // Валідація валюти
          const validCurrencies = ['USD', 'EUR', 'EUR/USD'];
          if (!validCurrencies.includes(currency)) {
            errors++;
            continue;
          }
          
          // Парсимо дату
          let date: Date;
          if (dateStr.includes('.')) {
            // Формат DD.MM.YYYY
            const parts = dateStr.split('.');
            if (parts.length === 3) {
              const day = parseInt(parts[0], 10);
              const month = parseInt(parts[1], 10);
              const year = parseInt(parts[2], 10);
              
              // Перевірка валідності
              if (isNaN(day) || isNaN(month) || isNaN(year) || day < 1 || day > 31 || month < 1 || month > 12) {
                errors++;
                continue;
              }
              
              // Створюємо дату правильно: year, month (0-based), day
              date = new Date(year, month - 1, day);
            } else {
              errors++;
              continue;
            }
          } else if (dateStr.includes('-')) {
            // Формат YYYY-MM-DD або DD-MM-YYYY
            const parts = dateStr.split('-');
            if (parts.length === 3) {
              // Перевіряємо, чи перший елемент - рік (4 цифри)
              if (parts[0].length === 4) {
                // Формат YYYY-MM-DD
                date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
              } else {
                // Формат DD-MM-YYYY
                date = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
              }
            } else {
              errors++;
              continue;
            }
          } else {
            date = new Date(dateStr);
          }
          
          if (isNaN(date.getTime())) {
            errors++;
            continue;
          }
          
          date.setHours(0, 0, 0, 0);
          
          try {
            // Перевіряємо чи вже існує курс для цієї дати та валюти
            const startOfDay = new Date(date);
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(date);
            endOfDay.setHours(23, 59, 59, 999);
            
            const checkResponse = await fetch(`/api/currency-rates?currency=${currency}&dateFrom=${startOfDay.toISOString()}&dateTo=${endOfDay.toISOString()}`);
            
            let checkData: any = { rates: [] };
            if (checkResponse.ok) {
              try {
                const text = await checkResponse.text();
                if (text) {
                  checkData = JSON.parse(text);
                }
              } catch (e) {
                console.error('Error parsing check response:', e);
              }
            }
            
            const existing = checkData.rates?.find((r: CurrencyRate) => {
              const rDate = new Date(r.date);
              return rDate.toDateString() === date.toDateString() && r.currency === currency;
            });
            
            // Форматуємо дату для відправки (YYYY-MM-DD) без залежності від timezone
            const formattedDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            
            if (existing) {
              // Оновлюємо існуючий
              const updateResponse = await fetch(`/api/currency-rates/${existing._id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  date: formattedDate,
                  currency,
                  buyRate,
                  sellRate
                })
              });
              
              if (updateResponse.ok) {
                imported++;
              } else {
                errors++;
              }
            } else {
              // Створюємо новий
              const createResponse = await fetch('/api/currency-rates', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  date: formattedDate,
                  currency,
                  buyRate,
                  sellRate
                })
              });
              
              if (createResponse.ok) {
                imported++;
              } else {
                errors++;
              }
            }
          } catch (err) {
            errors++;
          }
        }
        
        updateProgress({ 
          current: totalLines, 
          total: totalLines, 
          message: '',
          section: 'курсів валют'
        });
        
        // Невелика затримка для відображення завершення
        await new Promise(resolve => setTimeout(resolve, 300));
        
        showNotification(
          `Імпортовано ${imported} курсів${errors > 0 ? `, помилок: ${errors}` : ''}`,
          errors > 0 ? 'warning' : 'success'
        );
        fetchCurrencyRates();
        stopImport();
        
      } catch (error: any) {
        console.error('Import error:', error);
        showNotification(error.message || 'Помилка імпорту', 'error');
        stopImport();
      } finally {
        setImportingFromFile(false);
        // Очищуємо input
        event.target.value = '';
      }
    };
    
    reader.readAsText(file);
  };

  const formatDate = (dateString: string) => {
    // Обробляємо дату без залежності від timezone
    // MongoDB повертає дату як ISO рядок (наприклад, "2025-12-27T00:00:00.000Z")
    // Потрібно витягнути тільки дату без часу та timezone
    let year: number, month: number, day: number;
    
    if (typeof dateString === 'string') {
      if (dateString.includes('T')) {
        // ISO формат: "2025-12-27T00:00:00.000Z" або "2025-12-27T00:00:00.000+02:00"
        const [datePart] = dateString.split('T');
        [year, month, day] = datePart.split('-').map(Number);
      } else if (dateString.includes('-')) {
        // Формат YYYY-MM-DD
        [year, month, day] = dateString.split('-').map(Number);
      } else {
        // Спробуємо парсити як Date і використати UTC методи
        const date = new Date(dateString);
        year = date.getUTCFullYear();
        month = date.getUTCMonth() + 1;
        day = date.getUTCDate();
      }
    } else {
      // Якщо це не рядок, спробуємо конвертувати в Date
      const date = new Date(dateString);
      year = date.getUTCFullYear();
      month = date.getUTCMonth() + 1;
      day = date.getUTCDate();
    }
    
    return `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`;
  };

  const formatNumber = (num: number, currency: string) => {
    if (currency === 'EUR/USD') {
      return `$ ${num.toFixed(3)}`;
    }
    return `${num.toFixed(2)} грн`;
  };

  // Групування курсів за роками та місяцями
  const groupedRates = useMemo(() => {
    const grouped: { [year: number]: { [month: number]: { [date: string]: CurrencyRate[] } } } = {};
    
    currencyRates.forEach(rate => {
      const date = new Date(rate.date);
      const year = date.getFullYear();
      const month = date.getMonth();
      const dateKey = formatDate(rate.date);
      
      if (!grouped[year]) {
        grouped[year] = {};
      }
      if (!grouped[year][month]) {
        grouped[year][month] = {};
      }
      
      if (!grouped[year][month][dateKey]) {
        grouped[year][month][dateKey] = [];
      }
      
      grouped[year][month][dateKey].push(rate);
    });
    
    return grouped;
  }, [currencyRates]);

  const monthNames = [
    'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
    'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
  ];

  const [expandedYears, setExpandedYears] = useState<Set<number>>(new Set());
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set());

  const toggleYear = useCallback((year: number) => {
    setExpandedYears(prev => {
      const newExpanded = new Set(prev);
      if (newExpanded.has(year)) {
        newExpanded.delete(year);
      } else {
        newExpanded.add(year);
      }
      return newExpanded;
    });
  }, []);

  const toggleMonth = useCallback((year: number, month: number) => {
    const key = `${year}-${month}`;
    setExpandedMonths(prev => {
      const newExpanded = new Set(prev);
      if (newExpanded.has(key)) {
        newExpanded.delete(key);
      } else {
        newExpanded.add(key);
      }
      return newExpanded;
    });
  }, []);

  // Автоматично розгортаємо поточний рік та місяць (тільки при першому завантаженні)
  useEffect(() => {
    if (currencyRates.length > 0) {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth();
      
      setExpandedYears(new Set([currentYear]));
      setExpandedMonths(new Set([`${currentYear}-${currentMonth}`]));
    }
  }, []); // Видаляємо залежність від currencyRates.length

  // Експортуємо функції для використання в Navigation меню
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).handleExport = handleExport;
    }
    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).handleExport;
      }
    };
  }, [handleExport]);

  return (
    <Container maxWidth="xl" sx={{ px: isMobile ? 1 : 3 }}>
      <Box sx={{ py: isMobile ? 2 : 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', mb: 3, gap: 1 }}>
          <Tooltip title={importing ? 'Завантаження...' : 'Завантажити курси з сайту'}>
            <span>
              <IconButton
                onClick={handleImport}
                disabled={importing}
                color="secondary"
                size={isMobile ? 'medium' : 'large'}
                sx={{
                  bgcolor: 'secondary.main',
                  color: 'secondary.contrastText',
                  '&:hover': {
                    bgcolor: 'secondary.dark',
                  },
                  '&.Mui-disabled': {
                    bgcolor: 'action.disabledBackground',
                  }
                }}
              >
                {importing ? <CircularProgress size={24} color="inherit" /> : <CloudDownloadIcon />}
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Додати новий курс валют">
            <IconButton
              onClick={() => handleOpen()}
              color="primary"
              size={isMobile ? 'medium' : 'large'}
              sx={{
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                '&:hover': {
                  bgcolor: 'primary.dark',
                }
              }}
            >
              <AddIcon />
            </IconButton>
          </Tooltip>
          
          {/* Прихований input для використання з меню Navigation */}
          <input
            type="file"
            accept=".csv"
            style={{ display: 'none' }}
            id="import-currency-rates-file-menu"
            onChange={handleImportFromFile}
            disabled={importingFromFile}
          />
        </Box>

        {/* Фільтри та пошук */}
        <Card sx={{ mb: 3 }}>
          <CardContent sx={{ p: isMobile ? 2 : 3 }}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={isMobile ? 12 : 5}>
                <TextField
                  fullWidth
                  label="Дата"
                  type="date"
                  variant="outlined"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  size={isMobile ? 'small' : 'medium'}
                  InputLabelProps={{
                    shrink: true,
                  }}
                  InputProps={{
                    endAdornment: selectedDate && (
                      <IconButton
                        size="small"
                        onClick={() => setSelectedDate('')}
                        sx={{ mr: -1 }}
                      >
                        <CancelIcon fontSize="small" />
                      </IconButton>
                    )
                  }}
                />
              </Grid>
              <Grid item xs={12} md={isMobile ? 12 : 5}>
                <FormControl fullWidth size={isMobile ? 'small' : 'medium'}>
                  <InputLabel>Валюта</InputLabel>
                  <Select
                    value={selectedCurrency}
                    label="Валюта"
                    onChange={(e) => setSelectedCurrency(e.target.value)}
                  >
                    <MenuItem value="">Всі валюти</MenuItem>
                    <MenuItem value="USD">USD</MenuItem>
                    <MenuItem value="EUR">EUR</MenuItem>
                    <MenuItem value="EUR/USD">EUR/USD</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={isMobile ? 12 : 2}>
                <Button
                  fullWidth
                  variant="outlined"
                  onClick={handleResetFilters}
                  size={isMobile ? 'small' : 'medium'}
                  startIcon={<CancelIcon />}
                  disabled={!selectedDate && !selectedCurrency}
                >
                  Скинути
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Групування за роками та місяцями */}
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
            <CircularProgress />
          </Box>
        ) : currencyRates.length === 0 ? (
          <Card>
            <CardContent>
              <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 3 }}>
                Немає курсів валют
              </Typography>
            </CardContent>
          </Card>
        ) : (() => {
          const groupedData = groupedRates;
          const years = Object.keys(groupedData).map(Number).sort((a, b) => b - a);
          
          if (years.length === 0) {
            return (
              <Card>
                <CardContent>
                  <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 3 }}>
                    Немає курсів валют для відображення
                  </Typography>
                </CardContent>
              </Card>
            );
          }
          
          return (
            <Box>
              {years.map(year => {
                  const yearData = groupedData[year];
                  const isYearExpanded = expandedYears.has(year);
                
                return (
                  <Accordion
                    key={year}
                    expanded={isYearExpanded}
                    onChange={() => toggleYear(year)}
                    sx={{ mb: 1 }}
                  >
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                      <Typography variant={isMobile ? 'subtitle1' : 'h6'} sx={{ fontWeight: 'bold' }}>
                        {year}
                      </Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Box>
                        {Object.keys(yearData)
                          .map(monthStr => Number(monthStr))
                          .sort((a, b) => b - a)
                          .map(month => {
                            const monthData = yearData[month];
                            const monthKey = `${year}-${month}`;
                            const isMonthExpanded = expandedMonths.has(monthKey);
                            
                            return (
                              <Accordion
                                key={monthKey}
                                expanded={isMonthExpanded}
                                onChange={() => toggleMonth(year, month)}
                                sx={{ mb: 1, ml: isMobile ? 0 : 2 }}
                              >
                                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                  <Typography variant={isMobile ? 'body1' : 'subtitle1'} sx={{ fontWeight: 500 }}>
                                    {monthNames[month] || `Місяць ${month + 1}`}
                                  </Typography>
                                </AccordionSummary>
                                <AccordionDetails>
                                  <Box>
                                    {Object.keys(monthData)
                                      .sort((a, b) => {
                                        // Парсимо дати для правильного сортування
                                        const parseDateKey = (dateStr: string) => {
                                          const [day, month, year] = dateStr.split('.').map(Number);
                                          return new Date(year, month - 1, day).getTime();
                                        };
                                        return parseDateKey(b) - parseDateKey(a); // Сортування від новіших до старіших
                                      })
                                      .map(dateKey => {
                                        const dateRates = monthData[dateKey];
                                        const sortedRates = dateRates.sort((a, b) => {
                                          const order = ['USD', 'EUR', 'EUR/USD'];
                                          return order.indexOf(a.currency) - order.indexOf(b.currency);
                                        });
                                        
                                        return (
                                          <Box key={dateKey} sx={{ mb: isMobile ? 2 : 3 }}>
                                            <Typography
                                              variant={isMobile ? 'subtitle2' : 'h6'}
                                              sx={{
                                                color: 'error.main',
                                                fontWeight: 'bold',
                                                mb: 1.5,
                                                fontSize: isMobile ? '0.95rem' : '1.1rem'
                                              }}
                                            >
                                              {dateKey}
                                            </Typography>
                                            {isMobile ? (
                                              // Мобільна версія - картки замість таблиці
                                              <Stack spacing={1}>
                                                {sortedRates.map((rate) => (
                                                  <Card key={rate._id} variant="outlined" sx={{ p: 1.5 }}>
                                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                                      <Chip
                                                        label={rate.currency}
                                                        color="primary"
                                                        size="small"
                                                      />
                                                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                                                        <IconButton
                                                          size="small"
                                                          onClick={() => handleOpen(rate)}
                                                          color="primary"
                                                          sx={{ p: 0.5 }}
                                                        >
                                                          <EditIcon fontSize="small" />
                                                        </IconButton>
                                                        <IconButton
                                                          size="small"
                                                          onClick={() => handleDeleteClick(rate._id)}
                                                          color="error"
                                                          disabled={deleting === rate._id}
                                                          sx={{ p: 0.5 }}
                                                        >
                                                          {deleting === rate._id ? (
                                                            <CircularProgress size={14} />
                                                          ) : (
                                                            <DeleteIcon fontSize="small" />
                                                          )}
                                                        </IconButton>
                                                      </Box>
                                                    </Box>
                                                    <Box sx={{ display: 'flex', gap: 2, mt: 1 }}>
                                                      <Box sx={{ flex: 1 }}>
                                                        <Typography variant="caption" color="text.secondary">
                                                          Купівля
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                                          {formatNumber(rate.buyRate, rate.currency)}
                                                        </Typography>
                                                      </Box>
                                                      <Box sx={{ flex: 1 }}>
                                                        <Typography variant="caption" color="text.secondary">
                                                          Продаж
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                                          {formatNumber(rate.sellRate, rate.currency)}
                                                        </Typography>
                                                      </Box>
                                                    </Box>
                                                  </Card>
                                                ))}
                                              </Stack>
                                            ) : (
                                              // Десктопна версія - таблиця
                                              <TableContainer component={Paper} variant="outlined">
                                                <Table size="small">
                                                  <TableHead>
                                                    <TableRow>
                                                      <TableCell>Валюта</TableCell>
                                                      <TableCell align="right">Купівля</TableCell>
                                                      <TableCell align="right">Продаж</TableCell>
                                                      <TableCell align="center" width="120">Дії</TableCell>
                                                    </TableRow>
                                                  </TableHead>
                                                  <TableBody>
                                                    {sortedRates.map((rate) => (
                                                      <TableRow key={rate._id} hover>
                                                        <TableCell>
                                                          <Chip
                                                            label={rate.currency}
                                                            color="primary"
                                                            size="small"
                                                          />
                                                        </TableCell>
                                                        <TableCell align="right">
                                                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                                            {formatNumber(rate.buyRate, rate.currency)}
                                                          </Typography>
                                                        </TableCell>
                                                        <TableCell align="right">
                                                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                                            {formatNumber(rate.sellRate, rate.currency)}
                                                          </Typography>
                                                        </TableCell>
                                                        <TableCell align="center">
                                                          <Tooltip title="Редагувати">
                                                            <IconButton
                                                              size="small"
                                                              onClick={() => handleOpen(rate)}
                                                              color="primary"
                                                            >
                                                              <EditIcon fontSize="small" />
                                                            </IconButton>
                                                          </Tooltip>
                                                          <Tooltip title="Видалити">
                                                            <span>
                                                              <IconButton
                                                                size="small"
                                                                onClick={() => handleDeleteClick(rate._id)}
                                                                color="error"
                                                                disabled={deleting === rate._id}
                                                              >
                                                                {deleting === rate._id ? (
                                                                  <CircularProgress size={16} />
                                                                ) : (
                                                                  <DeleteIcon fontSize="small" />
                                                                )}
                                                              </IconButton>
                                                            </span>
                                                          </Tooltip>
                                                        </TableCell>
                                                      </TableRow>
                                                    ))}
                                                  </TableBody>
                                                </Table>
                                              </TableContainer>
                                            )}
                                          </Box>
                                        );
                                      })}
                                  </Box>
                                </AccordionDetails>
                              </Accordion>
                            );
                          })}
                      </Box>
                    </AccordionDetails>
                  </Accordion>
                );
              })}
            </Box>
          );
        })()}

        {/* Діалог створення/редагування */}
        <Dialog 
          open={open} 
          onClose={handleClose} 
          maxWidth="sm" 
          fullWidth
          fullScreen={isMobile}
        >
          <DialogTitle sx={{ fontSize: isMobile ? '1.1rem' : '1.25rem' }}>
            {editingRate ? 'Редагувати курс валют' : 'Додати курс валют'}
          </DialogTitle>
          <DialogContent>
            <Box sx={{ pt: isMobile ? 1 : 2 }}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Дата"
                    type="date"
                    value={formData.date}
                    onChange={handleDateChange}
                    InputLabelProps={{
                      shrink: true,
                    }}
                    size={isMobile ? 'small' : 'medium'}
                    required
                  />
                </Grid>
                <Grid item xs={12}>
                  <FormControl fullWidth required size={isMobile ? 'small' : 'medium'}>
                    <InputLabel>Валюта</InputLabel>
                    <Select
                      value={formData.currency}
                      label="Валюта"
                      onChange={handleCurrencyChange}
                    >
                      <MenuItem value="USD">USD</MenuItem>
                      <MenuItem value="EUR">EUR</MenuItem>
                      <MenuItem value="EUR/USD">EUR/USD</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    label="Курс купівлі"
                    type="number"
                    value={formData.buyRate}
                    onChange={handleBuyRateChange}
                    inputProps={{ step: '0.0001', min: '0' }}
                    size={isMobile ? 'small' : 'medium'}
                    required
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    label="Курс продажу"
                    type="number"
                    value={formData.sellRate}
                    onChange={handleSellRateChange}
                    inputProps={{ step: '0.0001', min: '0' }}
                    size={isMobile ? 'small' : 'medium'}
                    required
                  />
                </Grid>
              </Grid>
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: isMobile ? 2 : 3, pb: isMobile ? 2 : 1 }}>
            <Button 
              onClick={handleClose} 
              startIcon={<CancelIcon />}
              size={isMobile ? 'medium' : 'large'}
              fullWidth={isMobile}
            >
              Скасувати
            </Button>
            <Button
              onClick={handleSave}
              variant="contained"
              startIcon={<SaveIcon />}
              disabled={saving}
              size={isMobile ? 'medium' : 'large'}
              fullWidth={isMobile}
            >
              {saving ? <CircularProgress size={20} /> : 'Зберегти'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог підтвердження видалення */}
        <Dialog 
          open={deleteDialog} 
          onClose={(event, reason) => {
            // Забороняємо закриття при кліку поза межами або натисканні Escape
            if (reason === 'backdropClick' || reason === 'escapeKeyDown') {
              return;
            }
            setDeleteDialog(false);
          }}
          fullScreen={isMobile}
        >
          <DialogTitle sx={{ fontSize: isMobile ? '1.1rem' : '1.25rem' }}>
            Підтвердження видалення
          </DialogTitle>
          <DialogContent>
            <Typography variant={isMobile ? 'body2' : 'body1'}>
              Ви впевнені, що хочете видалити цей курс валют?
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: isMobile ? 2 : 3, pb: isMobile ? 2 : 1 }}>
            <Button 
              onClick={() => setDeleteDialog(false)}
              size={isMobile ? 'medium' : 'large'}
              fullWidth={isMobile}
            >
              Скасувати
            </Button>
            <Button
              onClick={handleDeleteConfirm}
              color="error"
              variant="contained"
              disabled={!!deleting}
              size={isMobile ? 'medium' : 'large'}
              fullWidth={isMobile}
            >
              {deleting ? <CircularProgress size={20} /> : 'Видалити'}
            </Button>
          </DialogActions>
        </Dialog>

      </Box>
      <VersionFooter />
    </Container>
  );
};

export default CurrencyRatesPage;

