'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  TextField,
  Typography,
  CircularProgress,
  Grid,
  Card,
  CardContent,
  IconButton,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useNotificationContext } from '../../contexts/NotificationContext';

interface ReportData {
  userId: string;
  userName: string;
  sum1: number;
  sum2: number;
  total: number;
  percent1Amount: number;
  percent2Amount: number;
  extra: number;
  zarobitok: number;
  ordersCount: number;
}

interface GoogleSheetCalcModalProps {
  open: boolean;
  onClose: () => void;
  reportData: ReportData[];
  selectedMonth: string;
  dateFrom: string;
  dateTo: string;
  useDateRange: boolean;
}

// Ключ для localStorage
const PERCENT_STORAGE_KEY = 'google_sheet_calc_percent';

export default function GoogleSheetCalcModal({
  open,
  onClose,
  reportData,
  selectedMonth,
  dateFrom,
  dateTo,
  useDateRange,
}: GoogleSheetCalcModalProps) {
  const { showNotification } = useNotificationContext();
  const [percent, setPercent] = useState<number>(0);
  const [loadingRate, setLoadingRate] = useState(false);
  const [usdRate, setUsdRate] = useState<number | null>(null);
  const [rateDate, setRateDate] = useState<string | null>(null);
  const [requestedDate, setRequestedDate] = useState<string | null>(null);
  const [calculations, setCalculations] = useState<{ [userId: string]: number }>({});

  // Завантаження збереженого відсотка
  useEffect(() => {
    if (open) {
      try {
        const saved = localStorage.getItem(PERCENT_STORAGE_KEY);
        if (saved) {
          setPercent(parseFloat(saved) || 0);
        }
      } catch (error) {
        console.error('Помилка при завантаженні відсотка:', error);
      }
    }
  }, [open]);

  // Отримання курсу на останню дату місяця
  useEffect(() => {
    const fetchUsdRate = async () => {
      if (!open) return;

      setLoadingRate(true);
      try {
        let targetDate: Date;

        if (useDateRange && dateTo) {
          targetDate = new Date(dateTo);
        } else if (useDateRange && dateFrom) {
          targetDate = new Date(dateFrom);
        } else {
          const [year, month] = selectedMonth.split('-').map(Number);
          targetDate = new Date(year, month, 0); // Останній день місяця
        }

        const requestedDateStr = targetDate.toISOString().split('T')[0];
        setRequestedDate(requestedDateStr);
        const response = await fetch(`/api/currency-rates/by-date?date=${requestedDateStr}`);

        if (response.ok) {
          const data = await response.json();
          if (data.rates && data.rates.USD) {
            setUsdRate(data.rates.USD);
            setRateDate(data.date);
          } else {
            showNotification('Курс USD не знайдено', 'warning');
          }
        } else {
          showNotification('Помилка при завантаженні курсу валют', 'error');
        }
      } catch (error) {
        console.error('Помилка при завантаженні курсу:', error);
        showNotification('Помилка при завантаженні курсу валют', 'error');
      } finally {
        setLoadingRate(false);
      }
    };

    fetchUsdRate();
  }, [open, selectedMonth, dateFrom, dateTo, useDateRange, showNotification]);

  // Розрахунок результатів
  useEffect(() => {
    if (usdRate && reportData.length > 0) {
      const results: { [userId: string]: number } = {};

      reportData.forEach((data) => {
        // Формула: Сума #1 * % * Курс продажу
        const result = data.sum1 * (percent / 100) * usdRate;
        // Округлення в більшу сторону до цілого числа
        results[data.userId] = Math.ceil(result);
      });

      setCalculations(results);
    }
  }, [usdRate, percent, reportData]);

  const handlePercentChange = (value: string) => {
    const numValue = parseFloat(value) || 0;
    setPercent(numValue);
    try {
      localStorage.setItem(PERCENT_STORAGE_KEY, String(numValue));
    } catch (error) {
      console.error('Помилка при збереженні відсотка:', error);
    }
  };

  const handleCopyToClipboard = (value: number, userName: string) => {
    navigator.clipboard.writeText(String(value)).then(() => {
      showNotification(`Скопійовано: ${value.toLocaleString('uk-UA')} грн (${userName})`, 'success');
    }).catch((error) => {
      console.error('Помилка при копіюванні:', error);
      showNotification('Помилка при копіюванні', 'error');
    });
  };

  const totalCalculation = useMemo(() => {
    return Object.values(calculations).reduce((sum, val) => sum + val, 0);
  }, [calculations]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: {
          m: 2,
          minWidth: 'md',
          height: 'calc(100vh - 100px)',
          maxHeight: 'calc(100vh - 100px)',
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid',
          borderColor: 'divider',
          pb: 2,
        }}
      >
        <Typography variant="h5" component="div" sx={{ fontWeight: 'bold' }}>
          Розрахунки для звіту
          {usdRate && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Курс USD: {usdRate} {rateDate && `(дата курсу: ${new Date(rateDate).toLocaleDateString('uk-UA')})`}
            </Typography>
          )}
        </Typography>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 3 }}>
        {loadingRate ? (
          <Box display="flex" justifyContent="center" alignItems="center" py={8}>
            <CircularProgress />
            <Typography sx={{ ml: 2 }}>Завантаження курсу валют...</Typography>
          </Box>
        ) : !usdRate ? (
          <Paper sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="body1" color="text.secondary">
              Не вдалося завантажити курс USD для розрахунків
            </Typography>
          </Paper>
        ) : (
          <>
            {rateDate && requestedDate && rateDate !== requestedDate && (
              <Box sx={{ mb: 2, p: 2, bgcolor: 'warning.50', border: '1px solid', borderColor: 'warning.main', borderRadius: 1 }}>
                <Typography variant="body2" color="warning.dark">
                  Курс взято з дати: {new Date(rateDate).toLocaleDateString('uk-UA')} (остання доступна дата, замість {new Date(requestedDate).toLocaleDateString('uk-UA')})
                </Typography>
              </Box>
            )}
            <Card sx={{ mb: 3, bgcolor: 'primary.50', border: '2px solid', borderColor: 'primary.main' }}>
              <CardContent sx={{ p: 2 }}>
                <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2, color: 'primary.main' }}>
                  Загальний підсумок розрахунків
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} md={4}>
                    <Box sx={{ textAlign: 'center' }}>
                      <Typography variant="body2" color="text.secondary">
                        Загальна сума (грн)
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'success.main' }}>
                        {totalCalculation.toLocaleString('uk-UA')} грн
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={4}>
                    <Box sx={{ textAlign: 'center' }}>
                      <Typography variant="body2" color="text.secondary">
                        Курс USD
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'info.main' }}>
                        {usdRate}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={4}>
                    <Box sx={{ textAlign: 'center' }}>
                      <Typography variant="body2" color="text.secondary">
                        Відсоток (%)
                      </Typography>
                      <TextField
                        size="small"
                        type="number"
                        value={percent}
                        onChange={(e) => handlePercentChange(e.target.value)}
                        inputProps={{ min: 0, max: 100, step: 0.1 }}
                        sx={{ width: '100px', mt: 0.5 }}
                      />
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
                      Сума #1 ($)
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      Проміжний результат ($)
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                      Результат (грн)
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {reportData.map((data) => {
                    const intermediateResult = data.sum1 * (percent / 100);
                    const finalResult = calculations[data.userId] || 0;

                    return (
                      <TableRow key={data.userId} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {data.userName}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">${data.sum1.toFixed(2)}</TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" color="text.secondary">
                            ${intermediateResult.toFixed(2)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Box
                            onClick={() => handleCopyToClipboard(finalResult, data.userName)}
                            sx={{
                              cursor: 'pointer',
                              '&:hover': {
                                bgcolor: 'action.hover',
                                borderRadius: 1,
                              },
                              p: 1,
                            }}
                          >
                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#1976d2' }}>
                              {finalResult.toLocaleString('uk-UA')} грн
                            </Typography>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow sx={{ backgroundColor: 'action.hover' }}>
                    <TableCell sx={{ fontWeight: 600, color: '#1976d2' }}>Всього</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                      ${reportData.reduce((sum, d) => sum + d.sum1, 0).toFixed(2)}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                      ${(reportData.reduce((sum, d) => sum + d.sum1, 0) * (percent / 100)).toFixed(2)}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, color: '#1976d2' }}>
                      <Box
                        onClick={() => handleCopyToClipboard(totalCalculation, 'Всього')}
                        sx={{
                          cursor: 'pointer',
                          '&:hover': {
                            bgcolor: 'action.hover',
                            borderRadius: 1,
                          },
                          p: 1,
                        }}
                      >
                        {totalCalculation.toLocaleString('uk-UA')} грн
                      </Box>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
