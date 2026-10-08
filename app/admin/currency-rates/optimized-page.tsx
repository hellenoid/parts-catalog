'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
  IconButton,
  Tooltip,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Card,
  CardContent,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
  CircularProgress,
  Chip,
  Pagination,
  Fab,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  CloudDownload as CloudDownloadIcon,
  Save as SaveIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';

interface CurrencyRate {
  _id: string;
  date: string;
  currency: 'USD' | 'EUR' | 'EUR/USD';
  buyRate: number;
  sellRate: number;
  createdAt: string;
  updatedAt: string;
}

interface FormData {
  date: string;
  currency: 'USD' | 'EUR' | 'EUR/USD';
  buyRate: string;
  sellRate: string;
}

// Константи для оптимізації
const PAGE_SIZE = 50;
const DEBOUNCE_DELAY = 300;

const OptimizedCurrencyRatesPage = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { showNotification } = useNotificationContext();
  
  // Стан для пагінації та даних
  const [currencyRates, setCurrencyRates] = useState<CurrencyRate[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  
  // Фільтри
  const [filters, setFilters] = useState({
    date: '',
    currency: '',
    search: ''
  });
  
  // Стан форми
  const [open, setOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<CurrencyRate | null>(null);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    date: new Date().toISOString().split('T')[0],
    currency: 'USD',
    buyRate: '',
    sellRate: ''
  });

  // Debounced search
  const searchTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);

  // Функція завантаження даних з пагінацією
  const fetchCurrencyRates = useCallback(async (currentPage = 1, reset = false) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('page', currentPage.toString());
      params.append('limit', PAGE_SIZE.toString());
      
      if (filters.date) {
        const date = new Date(filters.date);
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);
        params.append('dateFrom', startOfDay.toISOString());
        params.append('dateTo', endOfDay.toISOString());
      }
      
      if (filters.currency) {
        params.append('currency', filters.currency);
      }
      
      if (filters.search) {
        params.append('search', filters.search);
      }

      const response = await fetch(`/api/currency-rates?${params}`, {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      const rates = data.rates || [];
      
      if (reset) {
        setCurrencyRates(rates);
      } else {
        setCurrencyRates(prev => currentPage === 1 ? rates : [...prev, ...rates]);
      }
      
      setTotalCount(data.totalCount || 0);
    } catch (error) {
      console.error('Error fetching currency rates:', error);
      showNotification('Помилка завантаження даних', 'error');
    } finally {
      setLoading(false);
    }
  }, [filters, showNotification]);

  // Debounced search
  const handleSearchChange = useCallback((value: string) => {
    setFilters(prev => ({ ...prev, search: value }));
    
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    searchTimeoutRef.current = setTimeout(() => {
      setPage(1);
      fetchCurrencyRates(1, true);
    }, DEBOUNCE_DELAY);
  }, [fetchCurrencyRates]);

  // Початкове завантаження
  useEffect(() => {
    fetchCurrencyRates(1, true);
  }, [filters.date, filters.currency]); // eslint-disable-line react-hooks/exhaustive-deps

  // Обробники форми з оптимізацією
  const handleDateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, date: e.target.value }));
  }, []);

  const handleCurrencyChange = useCallback((e: any) => {
    setFormData(prev => ({ ...prev, currency: e.target.value }));
  }, []);

  const handleBuyRateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData(prev => ({ ...prev, buyRate: value }));
  }, []);

  const handleSellRateChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData(prev => ({ ...prev, sellRate: value }));
  }, []);

  // Оптимізовані функції CRUD
  const handleOpen = useCallback((rate?: CurrencyRate) => {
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
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    setEditingRate(null);
    setFormData({
      date: new Date().toISOString().split('T')[0],
      currency: 'USD',
      buyRate: '',
      sellRate: ''
    });
  }, []);

  const handleSave = useCallback(async () => {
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
        
        showNotification(errorMessage, 'error');
        return;
      }

      showNotification(
        editingRate ? 'Курс валют оновлено' : 'Курс валют створено',
        'success'
      );
      handleClose();
      fetchCurrencyRates(page, true); // Перезавантажити поточну сторінку
    } catch (error: any) {
      console.error('Error saving currency rate:', error);
      showNotification(`Помилка: ${error.message || 'Невідома помилка'}`, 'error');
    } finally {
      setSaving(false);
    }
  }, [formData, editingRate, page, showNotification, handleClose, fetchCurrencyRates]);

  const handleDelete = useCallback(async (id: string) => {
    try {
      const response = await fetch(`/api/currency-rates/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to delete currency rate');
      }

      showNotification('Курс валют видалено', 'success');
      fetchCurrencyRates(page, true); // Перезавантажити поточну сторінку
    } catch (error) {
      console.error('Error deleting currency rate:', error);
      showNotification('Помилка видалення', 'error');
    }
  }, [page, showNotification, fetchCurrencyRates]);

  // Мемоізовані функції форматування
  const formatDate = useCallback((dateString: string) => {
    return new Date(dateString).toLocaleDateString('uk-UA');
  }, []);

  const formatNumber = useCallback((num: number, currency: string) => {
    if (currency === 'EUR/USD') {
      return `$ ${num.toFixed(3)}`;
    }
    return `${num.toFixed(2)} грн`;
  }, []);

  // Обробка пагінації
  const handlePageChange = useCallback((event: React.ChangeEvent<unknown>, value: number) => {
    setPage(value);
    fetchCurrencyRates(value, value === 1);
  }, [fetchCurrencyRates]);

  // Мемоізований список курсів
  const ratesList = useMemo(() => {
    return currencyRates.map((rate) => ({
      ...rate,
      formattedDate: formatDate(rate.date),
      formattedBuyRate: formatNumber(rate.buyRate, rate.currency),
      formattedSellRate: formatNumber(rate.sellRate, rate.currency),
    }));
  }, [currencyRates, formatDate, formatNumber]);

  return (
    <Container maxWidth="xl" sx={{ px: isMobile ? 1 : 3 }}>
      <Box sx={{ py: isMobile ? 2 : 3 }}>
        {/* Заголовок та дії */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 2 }}>
          <Typography variant={isMobile ? 'h5' : 'h4'} component="h1" sx={{ fontWeight: 'bold' }}>
            Курси валют
          </Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Tooltip title="Оновити дані">
              <IconButton onClick={() => fetchCurrencyRates(page, true)} disabled={loading}>
                <RefreshIcon />
              </IconButton>
            </Tooltip>
            <Fab 
              color="primary" 
              size={isMobile ? 'small' : 'medium'}
              onClick={() => handleOpen()}
              sx={{ ml: 1 }}
            >
              <AddIcon />
            </Fab>
          </Box>
        </Box>

        {/* Фільтри */}
        <Card sx={{ mb: 3 }}>
          <CardContent sx={{ p: isMobile ? 2 : 3 }}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  label="Пошук"
                  placeholder="Введіть текст для пошуку..."
                  value={filters.search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  size={isMobile ? 'small' : 'medium'}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  label="Дата"
                  type="date"
                  value={filters.date}
                  onChange={(e) => setFilters(prev => ({ ...prev, date: e.target.value }))}
                  size={isMobile ? 'small' : 'medium'}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <FormControl fullWidth size={isMobile ? 'small' : 'medium'}>
                  <InputLabel>Валюта</InputLabel>
                  <Select
                    value={filters.currency}
                    label="Валюта"
                    onChange={(e) => setFilters(prev => ({ ...prev, currency: e.target.value }))}
                  >
                    <MenuItem value="">Всі</MenuItem>
                    <MenuItem value="USD">USD</MenuItem>
                    <MenuItem value="EUR">EUR</MenuItem>
                    <MenuItem value="EUR/USD">EUR/USD</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Button 
                  fullWidth
                  variant="outlined" 
                  onClick={() => {
                    setFilters({ date: '', currency: '', search: '' });
                    setPage(1);
                    fetchCurrencyRates(1, true);
                  }}
                  size={isMobile ? 'small' : 'medium'}
                >
                  Скинути фільтри
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Таблиця з курсами */}
        <Card>
          <CardContent sx={{ p: 0 }}>
            <TableContainer>
              <Table size={isMobile ? 'small' : 'medium'}>
                <TableHead>
                  <TableRow>
                    <TableCell>Дата</TableCell>
                    <TableCell>Валюта</TableCell>
                    <TableCell align="right">Курс купівлі</TableCell>
                    <TableCell align="right">Курс продажу</TableCell>
                    <TableCell align="center">Дії</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loading && currencyRates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                        <CircularProgress />
                      </TableCell>
                    </TableRow>
                  ) : ratesList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                        <Typography color="text.secondary">
                          Немає курсів валют
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    ratesList.map((rate) => (
                      <TableRow key={rate._id} hover>
                        <TableCell>{rate.formattedDate}</TableCell>
                        <TableCell>
                          <Chip 
                            label={rate.currency} 
                            size="small" 
                            color="primary" 
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell align="right">{rate.formattedBuyRate}</TableCell>
                        <TableCell align="right">{rate.formattedSellRate}</TableCell>
                        <TableCell align="center">
                          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                            <IconButton
                              size="small"
                              onClick={() => handleOpen(rate)}
                              color="primary"
                            >
                              <EditIcon />
                            </IconButton>
                            <IconButton
                              size="small"
                              onClick={() => handleDelete(rate._id)}
                              color="error"
                            >
                              <DeleteIcon />
                            </IconButton>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>

            {/* Пагінація */}
            {totalCount > PAGE_SIZE && (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 2, borderTop: 1, borderColor: 'divider' }}>
                <Pagination
                  count={Math.ceil(totalCount / PAGE_SIZE)}
                  page={page}
                  onChange={handlePageChange}
                  color="primary"
                  size={isMobile ? 'small' : 'medium'}
                  disabled={loading}
                />
              </Box>
            )}
          </CardContent>
        </Card>

        {/* Діалог створення/редагування */}
        <Dialog 
          open={open} 
          onClose={handleClose} 
          maxWidth="sm" 
          fullWidth
          fullScreen={isMobile}
        >
          <DialogTitle>
            {editingRate ? 'Редагувати курс валют' : 'Додати курс валют'}
          </DialogTitle>
          <DialogContent>
            <Box sx={{ pt: 2 }}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Дата"
                    type="date"
                    value={formData.date}
                    onChange={handleDateChange}
                    InputLabelProps={{ shrink: true }}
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
                    inputProps={{ 
                      step: '0.01', 
                      min: '0',
                      inputMode: 'decimal'
                    }}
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
                    inputProps={{ 
                      step: '0.01', 
                      min: '0',
                      inputMode: 'decimal'
                    }}
                    size={isMobile ? 'small' : 'medium'}
                    required
                  />
                </Grid>
              </Grid>
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={handleClose} disabled={saving}>
              Скасувати
            </Button>
            <Button
              onClick={handleSave}
              variant="contained"
              disabled={saving}
              startIcon={saving ? <CircularProgress size={20} /> : <SaveIcon />}
            >
              {saving ? 'Збереження...' : 'Зберегти'}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Container>
  );
};

export default OptimizedCurrencyRatesPage;
