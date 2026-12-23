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
  Tooltip,
  Tabs,
  Tab,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import CloseIcon from '@mui/icons-material/Close';
import DescriptionIcon from '@mui/icons-material/Description';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { 
  processSaleItems, 
  createEmptySalesData, 
  SalesData,
  SALES_REPORT_WEBSITE_ROW_KEY,
  accumulateWebsiteSplitRowFromItems,
  sumExtraAndPercentPartsFromItems,
} from '../../../lib/sales-calculations';
import GoogleSheetCalcModal from './GoogleSheetCalcModal';
import PaymentsReportView, { PaymentReportSale } from './PaymentsReportView';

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
  /** Розподіл у звіті: суми продажів — на «Сайт», екстра та заробіток — на відповідального */
  websiteSalesSplit?: boolean;
  saleDate: string;
  customerName?: string;
  customerPhone?: string;
  declaredValue?: number;
  usdRate?: number;
  paymentInfo?: PaymentReportSale['paymentInfo'];
}

interface User {
  _id: string;
  name: string;
}

interface ReportData extends SalesData {
  userId: string;
  userName: string;
  /** Сума відсотків (#1 + #2) з угод «Сайт» — входить до Заробітку, але не показується в колонках % */
  websiteSplitPercentSum: number;
  /** Не додавати ordersCount цього рядка до «Всього замовлень» у блоці загального підсумку */
  excludeFromFooterOrderCount?: boolean;
  /** Кількість замовлень, що враховується у загальному підсумку */
  ordersCountForFooter: number;
}

interface SalesReportModalProps {
  open: boolean;
  onClose: () => void;
}

function normalizeSaleResponsibleId(
  sale: Sale,
  noResponsibleKey: string
): string {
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
  return responsibleId;
}

function getSaleLineItems(sale: Sale): NonNullable<Sale['saleItems']> | NonNullable<Sale['manualItems']> {
  if (sale.saleItems && sale.saleItems.length > 0) {
    return sale.saleItems;
  }
  if (sale.manualItems && sale.manualItems.length > 0) {
    return sale.manualItems;
  }
  return [];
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
  const [googleCalcOpen, setGoogleCalcOpen] = useState<boolean>(false);
  const [reportTab, setReportTab] = useState<'sales' | 'payments'>('sales');

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    if (open) {
      loadSales();
    }
  }, [open, selectedMonth, dateFrom, dateTo, useDateRange]);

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

      if (useDateRange && dateFrom) {
        startDate = new Date(dateFrom);
        startDate.setHours(0, 0, 0, 0);
        endDate = dateTo ? new Date(dateTo) : new Date();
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

  const filteredSalesForReport = useMemo(() => {
    const noResponsibleKey = '__no_responsible__';
    if (responsibleFilter === 'all') {
      return sales;
    }
    if (responsibleFilter === '__no_responsible__') {
      return sales.filter(
        (sale) => normalizeSaleResponsibleId(sale, noResponsibleKey) === noResponsibleKey
      );
    }
    const target = responsibleFilter.trim();
    return sales.filter(
      (sale) => normalizeSaleResponsibleId(sale, noResponsibleKey).trim() === target
    );
  }, [sales, responsibleFilter]);

  const reportData = useMemo(() => {
    const groupedByUser = new Map<string, ReportData>();
    const noResponsibleKey = '__no_responsible__';
    // Якщо в списку активних користувачів вже є реальний "Сайт",
    // то рядок з відмітки "Сайт" не створюємо окремо (щоб не дублювати).
    const realWebsiteUser = users.find(
      (u) => (u.name || '').trim().toLowerCase() === 'сайт'
    );
    const websiteReceiverUserId = realWebsiteUser?._id || SALES_REPORT_WEBSITE_ROW_KEY;

    const makeBaseRow = (
      userId: string,
      userName: string,
      opts?: { excludeFromFooterOrderCount?: boolean }
    ): ReportData => ({
      userId,
      userName,
      ...createEmptySalesData(),
      websiteSplitPercentSum: 0,
      excludeFromFooterOrderCount: opts?.excludeFromFooterOrderCount,
      ordersCountForFooter: 0,
    });

    users.forEach((user) => {
      groupedByUser.set(user._id, makeBaseRow(user._id, user.name));
    });

    if (!groupedByUser.has(noResponsibleKey)) {
      groupedByUser.set(noResponsibleKey, makeBaseRow(noResponsibleKey, 'Не обрано'));
    }

    // Синтетичний рядок для відмітки "Сайт" створюємо тільки коли реального користувача немає.
    if (!realWebsiteUser) {
      groupedByUser.set(
        SALES_REPORT_WEBSITE_ROW_KEY,
        makeBaseRow(SALES_REPORT_WEBSITE_ROW_KEY, 'Сайт', { excludeFromFooterOrderCount: true })
      );
    }

    // Якщо ми злили "Сайт" (realWebsiteUser існує), треба виключити внесок % від відмітки з колонки "Заробіток".
    let excludedPercentFromMergedWebsiteReceiverZarobitok = 0;

    filteredSalesForReport.forEach((sale) => {
      let responsibleId: string = normalizeSaleResponsibleId(sale, noResponsibleKey);

      let userData = groupedByUser.get(responsibleId);
      if (!userData) {
        let userName = 'Невідомий';
        if (responsibleId !== noResponsibleKey) {
          const normalizedResponsibleId = responsibleId.trim();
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
        userData = makeBaseRow(responsibleId, userName);
        groupedByUser.set(responsibleId, userData);
      }

      const lineItems = getSaleLineItems(sale);

      if (sale.websiteSalesSplit) {
        const siteData = groupedByUser.get(websiteReceiverUserId)!;
        siteData.ordersCount += 1;
        accumulateWebsiteSplitRowFromItems(lineItems as any, siteData);
        siteData.total = siteData.sum1 + siteData.sum2;
        if (!realWebsiteUser) {
          // Синтетичний рядок "Сайт": заробіток має бути 0
          siteData.extra = 0;
          siteData.zarobitok = 0;
        }

        const { extraSum, percentSum } = sumExtraAndPercentPartsFromItems(lineItems as any);
        userData.extra += extraSum;
        userData.websiteSplitPercentSum += percentSum;
        userData.total = userData.sum1 + userData.sum2;
        userData.zarobitok =
          userData.percent1Amount +
          userData.percent2Amount +
          userData.extra +
          userData.websiteSplitPercentSum;

        // При злитті в реального користувача "Сайт" відмітка має впливати на Суму/%,
        // але не має впливати на колонку "Заробіток" (його вже рахуємо як для штатного відповідального).
        if (realWebsiteUser) {
          excludedPercentFromMergedWebsiteReceiverZarobitok += percentSum;
        }
        return;
      }

      userData.ordersCount += 1;
      userData.ordersCountForFooter += 1;
      if (sale.saleItems && sale.saleItems.length > 0) {
        processSaleItems(sale.saleItems as any, userData);
      } else if (sale.manualItems && sale.manualItems.length > 0) {
        processSaleItems(sale.manualItems as any, userData);
      }
      userData.total = userData.sum1 + userData.sum2;
      userData.zarobitok =
        userData.percent1Amount +
        userData.percent2Amount +
        userData.extra +
        userData.websiteSplitPercentSum;
    });

    if (realWebsiteUser && excludedPercentFromMergedWebsiteReceiverZarobitok > 0) {
      const receiverRow = groupedByUser.get(websiteReceiverUserId);
      if (receiverRow) {
        // Заробіток має рахуватись тільки з "штатних" замовлень відповідального.
        // Внесок % від відмітки "Сайт" (receiverRow.percent1Amount/percent2Amount з siteData)
        // віднімаємо назад.
        receiverRow.zarobitok = Math.max(
          0,
          receiverRow.percent1Amount +
            receiverRow.percent2Amount +
            receiverRow.extra +
            receiverRow.websiteSplitPercentSum -
            excludedPercentFromMergedWebsiteReceiverZarobitok
        );
      }
    }

    // Показуємо відповідальних з власними замовленнями АБО з нарахуванням
    // заробітку з угод «Сайт» (там ordersCount лишається 0 — лічильник у рядку «Сайт»).
    const filtered = Array.from(groupedByUser.values()).filter(
      (data) => data.ordersCount > 0 || data.zarobitok > 0
    );

    return filtered.sort((a, b) => {
      return a.userName.localeCompare(b.userName, 'uk');
    });
  }, [filteredSalesForReport, users]);

  const grandTotal = useMemo(() => {
    const acc = reportData.reduce(
      (a, data) => ({
        sum1: a.sum1 + data.sum1,
        sum2: a.sum2 + data.sum2,
        extra: a.extra + data.extra,
        total: a.total + data.total,
        percent1Amount: a.percent1Amount + data.percent1Amount,
        percent2Amount: a.percent2Amount + data.percent2Amount,
        zarobitok: a.zarobitok + data.zarobitok,
      }),
      { sum1: 0, sum2: 0, extra: 0, total: 0, percent1Amount: 0, percent2Amount: 0, zarobitok: 0 }
    );

    const ordersCount = reportData.reduce((n, data) => n + (data.ordersCountForFooter || 0), 0);

    return { ...acc, ordersCount };
  }, [reportData]);

  return (
    <>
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
          {reportTab === 'payments' ? 'Звіт по оплатах' : 'Звіт по продажах'}
          {(dateFrom || dateTo || selectedMonth) && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {useDateRange && dateFrom ? (
                <>
                  {new Date(dateFrom).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short', year: 'numeric' })}
                  {dateTo && ` - ${new Date(dateTo).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                  {!dateTo && ' - сьогодні'}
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
      <Box sx={{ px: 3, py: 2, bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), borderBottom: '1px solid', borderColor: 'divider' }}>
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
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, alignItems: 'center' }}>
              <Tooltip title="Оновити">
                <span>
                  <IconButton
                    color="primary"
                    onClick={loadSales}
                    disabled={loading}
                    sx={{ border: '1px solid', borderColor: 'primary.main' }}
                  >
                    <RefreshIcon />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="Розрахунки">
                <span>
                  <IconButton
                    color="primary"
                    onClick={() => setGoogleCalcOpen(true)}
                    disabled={loading || reportData.length === 0 || reportTab === 'payments'}
                    sx={{ border: '1px solid', borderColor: 'primary.main' }}
                  >
                    <DescriptionIcon />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
          </Grid>
        </Grid>
      </Box>
      
      <DialogContent sx={{ p: 3 }}>
        <Tabs
          value={reportTab}
          onChange={(_, value) => setReportTab(value)}
          sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label="Продажі" value="sales" />
          <Tab label="Оплати" value="payments" />
        </Tabs>
        {loading ? (
          <Box display="flex" justifyContent="center" alignItems="center" py={8}>
            <CircularProgress />
            <Typography sx={{ ml: 2 }}>Завантаження даних звіту...</Typography>
          </Box>
        ) : reportTab === 'payments' ? (
          <PaymentsReportView sales={filteredSalesForReport} />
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
                            Всього
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'warning.main' }}>
                            ${grandTotal.total.toFixed(2)}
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

    <GoogleSheetCalcModal
      open={googleCalcOpen}
      onClose={() => setGoogleCalcOpen(false)}
      reportData={reportData}
      selectedMonth={selectedMonth}
      dateFrom={dateFrom}
      dateTo={dateTo}
      useDateRange={useDateRange}
    />
  </>
  );
}
