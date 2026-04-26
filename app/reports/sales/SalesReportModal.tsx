'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  TextField,
  CircularProgress,
  Grid,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Card,
  CardContent,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import CloseIcon from '@mui/icons-material/Close';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { 
  processSaleItems, 
  createEmptySalesData, 
  getEffectiveQuantity,
  SalesData 
} from '../../../lib/sales-calculations';

interface Sale {
  _id: string;
  saleNumber?: string;
  saleItems?: Array<{
    itemNumber: string;
    name: string;
    quantity: number;
    price?: number;
    price1?: number;
    price2?: number;
    priceExtra?: number;
    priceExtraPlus?: number;
    pricePercent?: number;
    returnedQuantity?: number;
  }>;
  manualItems?: Array<{
    itemNumber: string;
    name: string;
    quantity: number;
    price?: number;
    price1?: number;
    price2?: number;
    priceExtra?: number;
    priceExtraPlus?: number;
    pricePercent?: number;
  }>;
  responsibleUserId?: string | { _id: any; toString?: () => string };
  saleDate: string;
}

interface User {
  _id: string;
  name: string;
}

interface ReportData extends SalesData {
  userId: string;
  userName: string;
}

interface SalesReportModalProps {
  open: boolean;
  onClose: () => void;
}

export default function SalesReportModal({ open, onClose }: SalesReportModalProps) {
  const { showNotification } = useNotificationContext();

  const [sales, setSales] = useState<Sale[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [responsibleFilter, setResponsibleFilter] = useState<string>('all');
  const [useDateRange, setUseDateRange] = useState<boolean>(false);

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    if (open) {
      loadSales();
    }
  }, [open, selectedMonth, dateFrom, dateTo, useDateRange, responsibleFilter]);

  const loadUsers = async () => {
    try {
      const response = await fetch('/api/users/active', {
        method: 'GET',
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      }
    } catch (error) {
      console.error('Помилка при завантаженні користувачів:', error);
    }
  };

  const loadSales = async () => {
    setLoading(true);
    try {
      let startDate: Date;
      let endDate: Date;

      if (useDateRange && dateFrom && dateTo) {
        startDate = new Date(dateFrom);
        startDate.setHours(0, 0, 0, 0);
        endDate = new Date(dateTo);
        endDate.setHours(23, 59, 59, 999);
      } else {
        const [year, month] = selectedMonth.split('-').map(Number);
        startDate = new Date(year, month - 1, 1);
        endDate = new Date(year, month, 0, 23, 59, 59, 999);
      }

      // Завантажуємо дані з пагінацією для отримання всіх записів
      let allSales: any[] = [];
      let skip = 0;
      const pageSize = 1000;
      let hasMore = true;
      
      while (hasMore) {
        const response = await fetch(
          `/api/sales?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}&limit=${pageSize}&skip=${skip}`,
          {
            method: 'GET',
            credentials: 'include',
          }
        );
        
        if (!response.ok) {
          throw new Error('Помилка завантаження продажів');
        }
        
        const data = await response.json();
        const sales = data.sales || [];
        
        if (sales.length === 0) {
          hasMore = false;
        } else {
          allSales = allSales.concat(sales);
          skip += pageSize;
          
          // Якщо отримали менше записів, ніж розмір сторінки, це остання сторінка
          if (sales.length < pageSize) {
            hasMore = false;
          }
        }
      }
      
      setSales(allSales);
    } catch (error) {
      console.error('Помилка при завантаженні продажів:', error);
      showNotification('Помилка при завантаженні продажів', 'error');
    } finally {
      setLoading(false);
    }
  };

  const reportData = useMemo(() => {
    const groupedByUser = new Map<string, ReportData>();

    // Ініціалізуємо дані для всіх користувачів
    users.forEach((user) => {
      groupedByUser.set(user._id, {
        userId: user._id,
        userName: user.name,
        ...createEmptySalesData(),
      });
    });

    // Додаємо запис для замовлень без відповідального
    const noResponsibleKey = '__no_responsible__';
    if (!groupedByUser.has(noResponsibleKey)) {
      groupedByUser.set(noResponsibleKey, {
        userId: noResponsibleKey,
        userName: 'Не обрано',
        ...createEmptySalesData(),
      });
    }

    // Обробляємо продажі
    sales.forEach((sale) => {
      // Нормалізуємо responsibleUserId (ТОЧНО як у /api/payroll/earnings)
      let responsibleId: string = noResponsibleKey;
      if (sale.responsibleUserId) {
        if (typeof sale.responsibleUserId === 'object') {
          if (sale.responsibleUserId._id) {
            responsibleId = sale.responsibleUserId._id.toString();
          } else if (sale.responsibleUserId.toString) {
            responsibleId = sale.responsibleUserId.toString();
          }
        } else {
          responsibleId = String(sale.responsibleUserId);
        }
      }

      let userData = groupedByUser.get(responsibleId);
      if (!userData) {
        // Якщо користувача немає в списку, додаємо його
        let userName = 'Невідомий';
        if (responsibleId !== noResponsibleKey) {
          // Нормалізуємо responsibleId для порівняння
          const normalizedResponsibleId = responsibleId.trim();
          
          // Шукаємо користувача в списку активних
          const foundUser = users.find((u) => {
            if (!u._id) return false;
            const userIdStr = u._id.toString ? u._id.toString() : String(u._id);
            return userIdStr.trim() === normalizedResponsibleId;
          });
          
          if (foundUser && foundUser.name) {
            userName = foundUser.name;
          }
        } else {
          userName = 'Не обрано';
        }
        
        const newUserData: ReportData = {
          userId: responsibleId,
          userName,
          ...createEmptySalesData(),
        };
        groupedByUser.set(responsibleId, newUserData);
        userData = newUserData;
      }

      const data = groupedByUser.get(responsibleId)!;
      data.ordersCount += 1;

      // Обробляємо saleItems з використанням утиліт
      // ВАЖЛИВО: saleItems вже містить всі товари, включно з доданими вручну
      // manualItems - це тільки копія для сумісності, тому не обробляємо їх окремо
      if (sale.saleItems && Array.isArray(sale.saleItems)) {
        processSaleItems(sale.saleItems, data);
      }

      // Якщо saleItems немає або порожнє, використовуємо manualItems (для старих замовлень)
      // Але перевіряємо, щоб не рахувати двічі
      if ((!sale.saleItems || sale.saleItems.length === 0) && sale.manualItems && Array.isArray(sale.manualItems)) {
        processSaleItems(sale.manualItems, data);
      }

      // Всього = Сума #1 + Сума #2 (без Екстра)
      data.total = data.sum1 + data.sum2;
      
      // Заробіток = % #1 + % #2 + Екстра
      data.zarobitok = data.percent1Amount + data.percent2Amount + data.extra;
    });

    // Фільтруємо за відповідальним та тільки тих, хто має замовлення
    let filtered = Array.from(groupedByUser.values())
      .filter((data) => data.ordersCount > 0);

    // Застосовуємо фільтр за відповідальним
    if (responsibleFilter !== 'all') {
      if (responsibleFilter === '__no_responsible__') {
        filtered = filtered.filter((data) => data.userId === noResponsibleKey);
      } else {
        filtered = filtered.filter((data) => data.userId === responsibleFilter);
      }
    }

    return filtered.sort((a, b) => {
      // "Не обрано" завжди останнє
      if (a.userId === noResponsibleKey) return 1;
      if (b.userId === noResponsibleKey) return -1;
      // Інші сортуємо за алфавітом
      return a.userName.localeCompare(b.userName, 'uk');
    });
  }, [sales, users]);

  const grandTotal = useMemo(() => {
    return reportData.reduce(
      (acc, data) => ({
        ordersCount: acc.ordersCount + data.ordersCount,
        sum1: acc.sum1 + data.sum1,
        sum2: acc.sum2 + data.sum2,
        extra: acc.extra + data.extra,
        total: acc.total + data.total,
        percent1Amount: acc.percent1Amount + data.percent1Amount,
        percent2Amount: acc.percent2Amount + data.percent2Amount,
        zarobitok: acc.zarobitok + data.zarobitok,
      }),
      { ordersCount: 0, sum1: 0, sum2: 0, extra: 0, total: 0, percent1Amount: 0, percent2Amount: 0, zarobitok: 0 }
    );
  }, [reportData]);

  return (
    <Dialog 
      open={open} 
      onClose={(event, reason) => {
        // Закриваємо тільки через хрестик (reason = 'escapeKeyDown')
        if (reason === 'escapeKeyDown') {
          onClose();
        }
      }}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: {
          m: 2, // Невеликий відступ від країв екрану
          minWidth: 'md', // Мінімальна ширина для запобігання звуження
          height: 'calc(100vh - 100px)', // Прив'язка до висоти екрану з відступом
          maxHeight: 'calc(100vh - 100px)' // Обмеження максимальної висоти
        }
      }}
    >
      <DialogTitle sx={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        borderBottom: '1px solid',
        borderColor: 'divider',
        pb: 2
      }}>
        <Typography variant="h5" component="div" sx={{ fontWeight: 'bold' }}>
          Звіт по продажах
          {(dateFrom || dateTo || selectedMonth) && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {useDateRange && dateFrom && dateTo ? (
                <>
                  {new Date(dateFrom).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short', year: 'numeric' })} - {new Date(dateTo).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short', year: 'numeric' })}
                </>
              ) : (
                new Date(selectedMonth + '-01').toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' })
              )}
            </Typography>
          )}
        </Typography>
        <IconButton 
          onClick={onClose}
          size="small"
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      
      {/* Фільтри для звіту */}
      <Box sx={{ px: 3, py: 2, bgcolor: 'grey.50', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth>
              <InputLabel>Період</InputLabel>
              <Select
                value={useDateRange ? 'range' : 'month'}
                label="Період"
                onChange={(e) => {
                  setUseDateRange(e.target.value === 'range');
                  if (e.target.value === 'month') {
                    setDateFrom('');
                    setDateTo('');
                  }
                }}
              >
                <MenuItem value="month">Місяць</MenuItem>
                <MenuItem value="range">Період дат</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          {useDateRange ? (
            <>
              <Grid item xs={12} sm={6} md={2}>
                <TextField
                  fullWidth
                  label="Дата від"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  InputLabelProps={{
                    shrink: true,
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <TextField
                  fullWidth
                  label="Дата до"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  InputLabelProps={{
                    shrink: true,
                  }}
                  inputProps={{
                    min: dateFrom || undefined,
                  }}
                />
              </Grid>
            </>
          ) : (
            <Grid item xs={12} sm={6} md={2}>
              <TextField
                fullWidth
                label="Місяць"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                InputLabelProps={{
                  shrink: true,
                }}
              />
            </Grid>
          )}
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth>
              <InputLabel>Відповідальний</InputLabel>
              <Select
                value={responsibleFilter}
                label="Відповідальний"
                onChange={(e) => setResponsibleFilter(e.target.value)}
              >
                <MenuItem value="all">Всі</MenuItem>
                {[...users]
                  .sort((a, b) => a.name.localeCompare(b.name, 'uk'))
                  .map((user) => (
                    <MenuItem key={user._id} value={user._id}>
                      {user.name}
                    </MenuItem>
                  ))}
                <MenuItem value="__no_responsible__">Не обрано</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={loadSales}
                disabled={loading}
                sx={{ height: '56px' }}
              >
                Оновити
              </Button>
            </Box>
          </Grid>
        </Grid>
      </Box>
      
      <DialogContent sx={{ p: 3 }}>
        {loading ? (
          <Box display="flex" justifyContent="center" alignItems="center" py={8}>
            <CircularProgress />
            <Typography sx={{ ml: 2 }}>Завантаження даних звіту...</Typography>
          </Box>
        ) : (
          <>
            {reportData.length === 0 ? (
              <Paper sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body1" color="text.secondary">
                  Немає даних за вибраний період
                </Typography>
              </Paper>
            ) : (
              <>
                {/* Загальний підсумок */}
                <Card sx={{ mb: 3, bgcolor: 'primary.50', border: '2px solid', borderColor: 'primary.main' }}>
                  <CardContent sx={{ p: 2 }}>
                    <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2, color: 'primary.main' }}>
                      Загальний підсумок
                    </Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={3}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="body2" color="text.secondary">
                            Всього замовлень
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                            {grandTotal.ordersCount}
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="body2" color="text.secondary">
                            Сума #1
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'success.main' }}>
                            ${grandTotal.sum1.toFixed(2)}
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="body2" color="text.secondary">
                            Сума #2
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'info.main' }}>
                            ${grandTotal.sum2.toFixed(2)}
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="body2" color="text.secondary">
                            Заробіток
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'warning.main' }}>
                            ${grandTotal.zarobitok.toFixed(2)}
                          </Typography>
                        </Box>
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>

                <TableContainer component={Paper}>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 600 }}>Відповідальний</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          Замовлень
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          Сума #1 ($)
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          Сума #2 ($)
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          Всього ($)
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          % #1 ($)
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          % #2 ($)
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          Екстра ($)
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          Заробіток ($)
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {reportData.map((data) => (
                        <TableRow key={data.userId} hover>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                              {data.userName}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">{data.ordersCount}</TableCell>
                          <TableCell align="right">
                            ${data.sum1.toFixed(2)}
                          </TableCell>
                          <TableCell align="right">
                            ${data.sum2.toFixed(2)}
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2" sx={{ fontWeight: 600, color: 'rgba(210, 25, 25, 1)' }}>
                              ${data.total.toFixed(2)}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            ${data.percent1Amount.toFixed(2)}
                          </TableCell>
                          <TableCell align="right">
                            ${data.percent2Amount.toFixed(2)}
                          </TableCell>
                          <TableCell align="right">
                            ${data.extra.toFixed(2)}
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2" sx={{ fontWeight: 600, color: 'rgba(210, 25, 25, 1)' }}>
                              ${data.zarobitok.toFixed(2)}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ backgroundColor: 'action.hover' }}>
                        <TableCell sx={{ fontWeight: 600, color: '#1976d2' }}>Всього</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          {grandTotal.ordersCount}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          ${grandTotal.sum1.toFixed(2)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          ${grandTotal.sum2.toFixed(2)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          ${grandTotal.total.toFixed(2)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          ${grandTotal.percent1Amount.toFixed(2)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          ${grandTotal.percent2Amount.toFixed(2)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          ${grandTotal.extra.toFixed(2)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                          ${grandTotal.zarobitok.toFixed(2)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
