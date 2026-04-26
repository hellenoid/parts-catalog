'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  IconButton,
  Chip,
  Grid,
  CircularProgress,
  useTheme,
  useMediaQuery,
  InputProps,
  Tooltip
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import PaymentIcon from '@mui/icons-material/Payment';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import PeopleIcon from '@mui/icons-material/People';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import WarningIcon from '@mui/icons-material/Warning';
import { useRouter } from 'next/navigation';
import { formatDate } from '../../lib/date-utils';
import { fetchUsers, showNotification } from '../../lib/api';
import VersionFooter from '../../components/VersionFooter';
import UserSelectionDialog from '../../components/UserSelectionDialog';
import ContextMenu from '../../../components/ui/ContextMenu';

interface AdvertisingExpenseRecord {
  _id: string;
  amount: number;
  expenseDate: string;
  currency?: 'UAH' | 'USD';
  originalCurrency?: 'UAH' | 'USD';
  exchangeRate?: number;
  description?: string;
  period: {
    year: number;
    month: number;
  };
}

interface AdvertisingUser {
  userId: string;
  userName: string;
  spentAmount: number;
  expenses: AdvertisingExpenseRecord[];
  isActive: boolean;
}

interface AdvertisingExpenses {
  _id: string;
  year: number;
  month: number;
  users: AdvertisingUser[];
  totalSpent: number;
  createdAt: string;
  updatedAt: string;
}

const monthNames = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
];

export default function AdvertisingExpensesPage() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Витрати на рекламу - Каталог AT';
  }, []);
  
  const router = useRouter();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [expenses, setExpenses] = useState<AdvertisingExpenses | null>(null);
  const [addUserDialogOpen, setAddUserDialogOpen] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [expenseUser, setExpenseUser] = useState<AdvertisingUser | null>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [expenseCurrency, setExpenseCurrency] = useState<'UAH' | 'USD'>('UAH');
  const [exchangeRate, setExchangeRate] = useState('');
  const [loadingRate, setLoadingRate] = useState(false);
  const [rateSource, setRateSource] = useState<'auto' | 'manual' | null>(null);
  const [exchangeRateDialog, setExchangeRateDialog] = useState<{
    open: boolean;
    date: string;
    dateFormatted: string;
    onConfirm: (rate: number) => void;
  }>({
    open: false,
    date: '',
    dateFormatted: '',
    onConfirm: () => {}
  });
  const [editingExpense, setEditingExpense] = useState<any>(null);
  const [editExpenseDialogOpen, setEditExpenseDialogOpen] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ userId: string; expenseId: string | null; type: 'user' | 'expense' } | null>(null);

  // Завантаження витрат за обраний період
  const fetchExpenses = useCallback(async () => {
    if (!selectedYear || !selectedMonth) return;
    
    setLoading(true);
    try {
      const response = await fetch(`/api/advertising-expenses?year=${selectedYear}&month=${selectedMonth}`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setExpenses(data);
      } else {
        console.error('Error fetching expenses:', response.status, response.statusText);
      }
    } catch (error) {
      console.error('Error fetching expenses:', error);
    } finally {
      setLoading(false);
    }
  }, [selectedYear, selectedMonth]);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  // Функції форматування валют
  const formatCurrency = (amount: number) => {
    // Якщо сума ціла, не показуємо копійки
    if (amount % 1 === 0) {
      return `${amount.toLocaleString('uk-UA')} грн`;
    }
    // Показуємо 2 знаки після коми для нецілих сум
    return new Intl.NumberFormat('uk-UA', {
      style: 'currency',
      currency: 'UAH',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const formatUSDAmount = (amount: number) => {
    // Якщо сума ціла, не показуємо центи
    if (amount % 1 === 0) {
      return `$${amount.toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
    }
    // Показуємо 2 знаки після коми для нецілих сум
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const formatExpenseAmount = (expense: any) => {
    const currency = expense.currency || 'UAH';
    if (currency === 'USD') {
      return formatUSDAmount(expense.amount);
    } else {
      return formatCurrency(expense.amount);
    }
  };

  // Перенесення користувачів з минулого місяця
  const handleCopyFromPreviousMonth = async () => {
    try {
      setSaving(true);
      
      // Отримуємо попередній місяць
      let previousMonth = selectedMonth - 1;
      let previousYear = selectedYear;
      if (previousMonth === 0) {
        previousMonth = 12;
        previousYear = selectedYear - 1;
      }

      // Отримуємо дані з попереднього місяця
      const prevResponse = await fetch(`/api/advertising-expenses?year=${previousYear}&month=${previousMonth}`, {
        credentials: 'include',
      });

      if (!prevResponse.ok) {
        showNotification('Не вдалося завантажити дані з попереднього місяця', 'error');
        return;
      }

      const prevData = await prevResponse.json();
      if (!prevData.users || prevData.users.length === 0) {
        showNotification('У попередньому місяці немає користувачів', 'info');
        return;
      }

      // Отримуємо поточний список користувачів
      const currentUserIds = (expenses?.users || []).map(u => u.userId);

      // Фільтруємо активних користувачів з попереднього місяця, яких ще немає в поточному
      const activeUsers = prevData.users.filter((u: any) => u.isActive);
      const usersToAdd = activeUsers
        .filter((u: any) => !currentUserIds.includes(u.userId))
        .map((user: any) => ({
          userId: user.userId,
          userName: user.userName,
          spentAmount: 0,
          expenses: [],
          isActive: true
        }));

      if (usersToAdd.length === 0) {
        showNotification('Всі активні користувачі з попереднього місяця вже додані', 'info');
        return;
      }

      // Додаємо користувачів до поточного місяця
      const currentUsers = expenses?.users || [];
      const updatedUsers = [...currentUsers, ...usersToAdd];

      const response = await fetch('/api/advertising-expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          users: updatedUsers
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setExpenses(data);
        showNotification(`Перенесено ${usersToAdd.length} користувачів з попереднього місяця`, 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка збереження', 'error');
      }
    } catch (error) {
      console.error('Error copying users from previous month:', error);
      showNotification('Помилка перенесення користувачів', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Додавання користувачів
  const handleUsersSelected = async (selectedUsers: any[]) => {
    if (selectedUsers.length === 0) {
      showNotification('Виберіть хоча б одного користувача', 'warning');
      return;
    }

    setSaving(true);
    try {
      const existingUserIds = expenses?.users.map(u => u.userId) || [];
      const newUsers = selectedUsers
        .filter(u => !existingUserIds.includes(u._id))
        .map(user => ({
          userId: user._id,
          userName: user.name,
          spentAmount: 0,
          expenses: [],
          isActive: true
        }));

      if (newUsers.length === 0) {
        showNotification('Всі обрані користувачі вже додані', 'info');
        return;
      }

      const currentUsers = expenses?.users || [];
      const updatedUsers = [...currentUsers, ...newUsers];

      const response = await fetch('/api/advertising-expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          users: updatedUsers
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setExpenses(data);
        showNotification(`Додано ${newUsers.length} користувачів`, 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка збереження', 'error');
      }
    } catch (error) {
      console.error('Error adding users:', error);
      showNotification('Помилка збереження', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Редагування витрати
  const handleEditExpense = (userId: string, expense: any) => {
    const expenseData = {
      userId,
      expenseId: expense._id,
      amount: expense.amount.toString(),
      date: new Date(expense.expenseDate).toISOString().split('T')[0],
      currency: expense.currency || 'UAH',
      originalCurrency: expense.originalCurrency,
      exchangeRate: expense.exchangeRate?.toString() || ''
    };
    
    setEditingExpense(expenseData);
    setEditExpenseDialogOpen(true);
  };

  // Оновлення витрати
  const handleUpdateExpense = async () => {
    if (!editingExpense) {
      showNotification('Дані для редагування відсутні', 'warning');
      return;
    }

    setSaving(true);
    try {
      const updatedUsers = expenses?.users.map(user => {
        if (user.userId === editingExpense.userId) {
          const updatedExpenses = user.expenses.map(expense => {
            if (expense._id === editingExpense.expenseId) {
              const amount = parseFloat(editingExpense.amount);
              const updatedExpense = {
                ...expense,
                amount,
                expenseDate: new Date(editingExpense.date).toISOString(),
                currency: editingExpense.currency,
                originalCurrency: editingExpense.originalCurrency,
                exchangeRate: editingExpense.currency === 'USD' && editingExpense.exchangeRate 
                  ? parseFloat(editingExpense.exchangeRate) 
                  : expense.exchangeRate
              };
              return updatedExpense;
            }
            return expense;
          });

          const spentAmount = updatedExpenses.reduce((sum, exp) => {
            if (exp.originalCurrency === 'USD') {
              const rate = exp.exchangeRate || 43.0;
              return sum + (exp.amount * rate);
            }
            return sum + exp.amount;
          }, 0);

          return {
            ...user,
            expenses: updatedExpenses,
            spentAmount
          };
        }
        return user;
      }) || [];

      const response = await fetch('/api/advertising-expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          users: updatedUsers
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setExpenses(data);
        setEditExpenseDialogOpen(false);
        setEditingExpense(null);
        showNotification('Витрату оновлено', 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка оновлення', 'error');
      }
    } catch (error) {
      console.error('Error updating expense:', error);
      showNotification('Помилка оновлення', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Обробник видалення витрати
  const handleDeleteExpense = (userId: string, expenseId: string) => {
    setDeleteTarget({ userId, expenseId, type: 'expense' });
    setConfirmDialogOpen(true);
  };

  // Підтвердження видалення
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    setSaving(true);
    try {
      let updatedUsers;
      
      if (deleteTarget.type === 'user') {
        // Видалення всього користувача
        updatedUsers = expenses?.users.filter(user => user.userId !== deleteTarget.userId) || [];
      } else {
        // Видалення тільки витрати
        updatedUsers = expenses?.users.map(user => {
          if (user.userId === deleteTarget.userId) {
            const updatedExpenses = user.expenses.filter(expense => expense._id !== deleteTarget.expenseId);
            const spentAmount = updatedExpenses.reduce((sum, exp) => {
              if (exp.originalCurrency === 'USD') {
                const rate = exp.exchangeRate || 43.0;
                return sum + (exp.amount * rate);
              }
              return sum + exp.amount;
            }, 0);

            return {
              ...user,
              expenses: updatedExpenses,
              spentAmount
            };
          }
          return user;
        }) || [];
      }

      const response = await fetch('/api/advertising-expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          users: updatedUsers
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setExpenses(data);
        setConfirmDialogOpen(false);
        setDeleteTarget(null);
        showNotification(deleteTarget.type === 'user' ? 'Користувача видалено' : 'Витрату видалено', 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка видалення', 'error');
      }
    } catch (error) {
      console.error('Error deleting:', error);
      showNotification('Помилка видалення', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Отримання курсу обміну
  const getExchangeRate = useCallback(async (date: string): Promise<number | null> => {
    try {
      const response = await fetch(`/api/currency-rates?date=${date}`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        const rate = data.rates?.USD;
        if (rate) {
          console.log(`Found USD rate for ${date}: ${rate}`);
          return rate;
        } else {
          console.log(`No USD rate found for ${date}, trying to find latest rate`);
          // Якщо курсу за обрану дату немає, спробуємо знайти останній доступний
          const latestResponse = await fetch('/api/currency-rates?currency=USD&limit=1', {
            credentials: 'include',
          });
          
          if (latestResponse.ok) {
            const latestData = await latestResponse.json();
            if (latestData.rates && latestData.rates.length > 0) {
              const latestRate = latestData.rates[0].sellRate;
              console.log(`Using latest USD rate: ${latestRate}`);
              return latestRate;
            }
          }
        }
      }
    } catch (error) {
      console.error('Error fetching exchange rate:', error);
    }
    
    return null;
  }, []);

  // Обробка зміни дати
  const handleDateChange = async (date: string) => {
    setExpenseDate(date);
    
    // Якщо валюта USD, автоматично отримуємо курс для нової дати
    if (expenseCurrency === 'USD') {
      setLoadingRate(true);
      try {
        const rate = await getExchangeRate(date);
        if (rate) {
          setExchangeRate(rate.toString());
          setRateSource('auto');
        } else {
          setExchangeRateDialog({
            open: true,
            date: date,
            dateFormatted: formatDate(new Date(date)),
            onConfirm: (rate: number) => {
              setExchangeRate(rate.toString());
              setRateSource('manual');
            }
          });
        }
      } finally {
        setLoadingRate(false);
      }
    }
  };

  // Обробка зміни дати в діалозі редагування
  const handleEditDateChange = async (date: string) => {
    setEditingExpense((prev: any) => ({ ...prev, date }));
    
    // Якщо валюта USD, автоматично отримуємо курс для нової дати
    if (editingExpense?.currency === 'USD') {
      const rate = await getExchangeRate(date);
      if (rate) {
        setEditingExpense((prev: any) => ({ ...prev, exchangeRate: rate.toString() }));
      } else {
        setExchangeRateDialog({
          open: true,
          date: date,
          dateFormatted: formatDate(new Date(date)),
          onConfirm: (rate: number) => {
            setEditingExpense((prev: any) => ({ ...prev, exchangeRate: rate.toString() }));
          }
        });
      }
    }
  };

  // Обробка зміни валюти в діалозі редагування
  const handleEditCurrencyChange = async (currency: 'UAH' | 'USD') => {
    setEditingExpense((prev: any) => ({ ...prev, currency }));
    
    if (currency === 'USD' && editingExpense?.date) {
      const rate = await getExchangeRate(editingExpense.date);
      if (rate) {
        setEditingExpense((prev: any) => ({ ...prev, exchangeRate: rate.toString() }));
      } else {
        setExchangeRateDialog({
          open: true,
          date: editingExpense.date,
          dateFormatted: formatDate(new Date(editingExpense.date)),
          onConfirm: (rate: number) => {
            setEditingExpense((prev: any) => ({ ...prev, exchangeRate: rate.toString() }));
          }
        });
      }
    } else {
      setEditingExpense((prev: any) => ({ ...prev, exchangeRate: '' }));
    }
  };

  // Обробка зміни валюти
  const handleCurrencyChange = async (currency: 'UAH' | 'USD') => {
    setExpenseCurrency(currency);
    
    if (currency === 'USD' && expenseDate) {
      setLoadingRate(true);
      try {
        const rate = await getExchangeRate(expenseDate);
        if (rate) {
          setExchangeRate(rate.toString());
          setRateSource('auto');
        } else {
          setExchangeRateDialog({
            open: true,
            date: expenseDate,
            dateFormatted: formatDate(new Date(expenseDate)),
            onConfirm: (rate: number) => {
              setExchangeRate(rate.toString());
              setRateSource('manual');
            }
          });
        }
      } finally {
        setLoadingRate(false);
      }
    } else {
      setExchangeRate('');
      setRateSource(null);
    }
  };

  // Додавання витрати
  const handleAddExpense = async () => {
    if (!expenseUser || !expenseAmount || !expenseDate) {
      showNotification('Заповніть всі обов\'язкові поля', 'warning');
      return;
    }

    const amount = parseFloat(expenseAmount);
    if (isNaN(amount) || amount <= 0) {
      showNotification('Введіть коректну суму', 'warning');
      return;
    }

    setSaving(true);
    try {
      const newExpense: AdvertisingExpenseRecord = {
        _id: Date.now().toString(),
        amount,
        expenseDate: new Date(expenseDate).toISOString(),
        currency: expenseCurrency,
        originalCurrency: expenseCurrency,
        description: `Витрата від ${new Date(expenseDate).toLocaleDateString('uk-UA')}`,
        period: {
          year: selectedYear,
          month: selectedMonth
        }
      };

      // Якщо валюта USD, додаємо курс обміну
      if (expenseCurrency === 'USD') {
        const rate = exchangeRate ? parseFloat(exchangeRate) : await getExchangeRate(expenseDate);
        console.log('Setting exchange rate for USD expense:', {
          expenseCurrency,
          exchangeRate,
          rate,
          expenseDate
        });
        if (rate) {
          newExpense.exchangeRate = rate;
        }
      }

      const updatedUsers = expenses?.users.map(user => {
        if (user.userId === expenseUser.userId) {
          const updatedExpenses = [...user.expenses, newExpense];
          const spentAmount = updatedExpenses.reduce((sum, exp) => {
            console.log('Processing expense:', {
              amount: exp.amount,
              originalCurrency: exp.originalCurrency,
              exchangeRate: exp.exchangeRate,
              currency: exp.currency
            });
            
            if (exp.originalCurrency === 'USD') {
              const rate = exp.exchangeRate || 43.0; // Використовуємо збережений курс або типовий
              const converted = exp.amount * rate;
              console.log(`Converting USD to UAH: ${exp.amount} × ${rate} = ${converted}`);
              return sum + converted;
            }
            console.log(`Adding UAH amount: ${exp.amount}`);
            return sum + exp.amount;
          }, 0);
          
          return {
            ...user,
            expenses: updatedExpenses,
            spentAmount
          };
        }
        return user;
      }) || [];

      const response = await fetch('/api/advertising-expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          users: updatedUsers
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setExpenses(data);
        setExpenseAmount('');
        setExpenseDate(new Date().toISOString().split('T')[0]);
        setExpenseCurrency('UAH');
        setExchangeRate('');
        setExpenseDialogOpen(false);
        setExpenseUser(null);
        showNotification('Витрату успішно додано', 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка збереження', 'error');
      }
    } catch (error) {
      console.error('Error adding expense:', error);
      showNotification('Помилка збереження', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <CircularProgress />
          <Typography variant="h6" sx={{ mt: 2 }}>
            Завантаження даних...
          </Typography>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 3 }}>
        {/* Панель інструментів - як у зарплатній відомості */}
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 3 }}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={6} md={2}>
              <FormControl fullWidth>
                <InputLabel>Рік</InputLabel>
                <Select
                  value={selectedYear}
                  label="Рік"
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                >
                  {[2023, 2024, 2025, 2026].map(year => (
                    <MenuItem key={year} value={year}>{year}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={6}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <IconButton
                  onClick={() => {
                    let newMonth = selectedMonth - 1;
                    let newYear = selectedYear;
                    if (newMonth === 0) {
                      newMonth = 12;
                      newYear = selectedYear - 1;
                    }
                    setSelectedMonth(newMonth);
                    setSelectedYear(newYear);
                  }}
                  color="primary"
                >
                  <ChevronLeftIcon />
                </IconButton>
                <FormControl fullWidth>
                  <InputLabel>Місяць</InputLabel>
                  <Select
                    value={selectedMonth}
                    label="Місяць"
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  >
                    {monthNames.map((name, index) => (
                      <MenuItem key={index + 1} value={index + 1}>{name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <IconButton
                  onClick={() => {
                    let newMonth = selectedMonth + 1;
                    let newYear = selectedYear;
                    if (newMonth > 12) {
                      newMonth = 1;
                      newYear = selectedYear + 1;
                    }
                    setSelectedMonth(newMonth);
                    setSelectedYear(newYear);
                  }}
                  color="primary"
                >
                  <ChevronRightIcon />
                </IconButton>
              </Box>
            </Grid>
            <Grid item xs={12} md={4}>
              <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
                <IconButton
                  color="primary"
                  onClick={handleCopyFromPreviousMonth}
                  disabled={saving}
                  title="Перенести користувачів з минулого місяця"
                >
                  <PeopleIcon />
                </IconButton>
                <IconButton
                  color="primary"
                  onClick={() => setAddUserDialogOpen(true)}
                  title="Додати користувачів"
                >
                  <PersonAddIcon />
                </IconButton>
              </Box>
            </Grid>
          </Grid>
        </Paper>

        {/* Таблиця витрат - як у зарплатній відомості */}
        <Paper>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Користувач</TableCell>
                  <TableCell align="right">Витрачено</TableCell>
                  <TableCell align="center">Дії</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {expenses?.users && expenses.users.length > 0 && expenses.users.map((user) => (
                  <React.Fragment key={user.userId}>
                    <TableRow hover>
                      <TableCell>
                        <Box>
                          <Typography variant="body2" fontWeight="bold">
                            {user.userName}
                          </Typography>
                          {!user.isActive && (
                            <Chip label="Прибрано" size="small" color="default" sx={{ mt: 0.5 }} />
                          )}
                        </Box>
                      </TableCell>
                      <TableCell align="right">
                        <Box>
                          <Typography variant="body2">{user.spentAmount.toFixed(2)} грн</Typography>
                          {user.expenses && user.expenses.length > 0 && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                              ({user.expenses.length} записів)
                            </Typography>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell align="center">
                        <ContextMenu
                          actions={[
                            {
                              id: 'add-expense',
                              label: 'Додати витрату',
                              icon: <PaymentIcon />,
                              onClick: () => {
                                setExpenseUser(user);
                                setExpenseDialogOpen(true);
                              },
                              color: 'success'
                            },
                            {
                              id: 'delete-user',
                              label: 'Видалити користувача',
                              icon: <DeleteIcon />,
                              onClick: () => {
                                setDeleteTarget({
                                  userId: user.userId,
                                  expenseId: null,
                                  type: 'user'
                                });
                                setConfirmDialogOpen(true);
                              },
                              color: 'error',
                              danger: true,
                              divider: true
                            }
                          ]}
                          menuId={`user-menu-${user.userId}`}
                          tooltip="Дії"
                          buttonSize="small"
                        />
                      </TableCell>
                    </TableRow>
                    
                    {/* Деталі витрат - як у зарплатній відомості */}
                    {user.expenses && user.expenses.length > 0 && (
                      <TableRow>
                        <TableCell colSpan={3} sx={{ py: 0, px: 4 }}>
                          <Box sx={{ py: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                              <Typography variant="subtitle2">
                                Витрати коштів:
                              </Typography>
                              {user.expenses.map((expense) => (
                                <Chip
                                  key={expense._id}
                                  label={`${formatExpenseAmount(expense)} - ${formatDate(expense.expenseDate)}`}
                                  size="small"
                                  deleteIcon={
                                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                      <Box
                                        sx={{
                                          width: 20,
                                          height: 20,
                                          borderRadius: '50%',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          mr: 0.5,
                                          cursor: 'pointer',
                                          '&:hover': { backgroundColor: 'primary.main' }
                                        }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleEditExpense(user.userId, expense);
                                        }}
                                      >
                                        <EditIcon 
                                          sx={{ 
                                            fontSize: 14, 
                                            color: 'text.secondary',
                                            '&:hover': { color: 'white' }
                                          }} 
                                        />
                                      </Box>
                                      <Box
                                        sx={{
                                          width: 20,
                                          height: 20,
                                          borderRadius: '50%',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          cursor: 'pointer',
                                          '&:hover': { backgroundColor: 'error.main' }
                                        }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteExpense(user.userId, expense._id);
                                        }}
                                      >
                                        <CloseIcon 
                                          sx={{ 
                                            fontSize: 14, 
                                            color: 'text.secondary',
                                            '&:hover': { color: 'white' }
                                          }} 
                                        />
                                      </Box>
                                    </Box>
                                  }
                                  onDelete={() => {}} // Порожня функція, оскільки deleteIcon обробляє все
                                  sx={{
                                    '& .MuiChip-label': {
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 0.5
                                    }
                                  }}
                                />
                              ))}
                            </Box>
                          </Box>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))}
                {(!expenses?.users || expenses.users.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                      <Typography color="text.secondary">
                        Немає користувачів. Додайте користувачів для початку роботи.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>

        {/* Глобальний діалог вибору користувачів */}
        <UserSelectionDialog
          open={addUserDialogOpen}
          onClose={() => setAddUserDialogOpen(false)}
          onUsersSelected={handleUsersSelected}
          title="Додати користувачів до рекламних витрат"
          excludeUserIds={expenses?.users.map(u => u.userId) || []}
          loading={saving}
          getOptionLabel={(user) => `${user.name} (${user.phone})`}
          searchFields={['name', 'phone', 'email']}
        />

        {/* Діалог додавання витрати */}
        <Dialog open={expenseDialogOpen} onClose={() => setExpenseDialogOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>Додати витрату</DialogTitle>
          <DialogContent>
            <TextField
              label="Сума"
              type="number"
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              fullWidth
              margin="normal"
              inputProps={{ min: 0, step: '0.01' }}
            />
            <FormControl fullWidth margin="normal">
              <InputLabel>Валюта</InputLabel>
              <Select
                value={expenseCurrency}
                label="Валюта"
                onChange={(e) => handleCurrencyChange(e.target.value as 'UAH' | 'USD')}
              >
                <MenuItem value="UAH">UAH</MenuItem>
                <MenuItem value="USD">USD</MenuItem>
              </Select>
            </FormControl>
            {expenseCurrency === 'USD' && (
              <TextField
                label="Курс обміну"
                type="number"
                value={exchangeRate}
                onChange={(e) => {
                  setExchangeRate(e.target.value);
                  setRateSource('manual'); // При ручному зміні встановлюємо джерело як manual
                }}
                fullWidth
                margin="normal"
                inputProps={{ min: 0, step: '0.01' }}
                helperText={
                  rateSource === 'auto' 
                    ? `Курс USD до UAH (автоматично з "Курси валют")`
                    : rateSource === 'manual'
                    ? `Курс USD до UAH (встановлено вручну)`
                    : 'Курс USD до UAH'
                }
                disabled={loadingRate}
                InputProps={{
                  endAdornment: loadingRate ? (
                    <CircularProgress size={20} />
                  ) : rateSource === 'auto' ? (
                    <Tooltip title="Курс отримано автоматично з системи курсів валют">
                      <Box sx={{ color: 'success.main', fontSize: '20px' }}>✓</Box>
                    </Tooltip>
                  ) : null
                }}
              />
            )}
            <TextField
              label="Дата"
              type="date"
              value={expenseDate}
              onChange={(e) => handleDateChange(e.target.value)}
              fullWidth
              margin="normal"
              inputProps={{ max: new Date().toISOString().split('T')[0] }}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setExpenseDialogOpen(false)}>Скасувати</Button>
            <Button 
              onClick={handleAddExpense}
              variant="contained"
              disabled={saving}
            >
              Додати
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог редагування витрати */}
        <Dialog open={editExpenseDialogOpen} onClose={() => setEditExpenseDialogOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>Редагувати витрату</DialogTitle>
          <DialogContent>
            <TextField
              label="Сума"
              type="number"
              value={editingExpense?.amount || ''}
              onChange={(e) => setEditingExpense({ ...editingExpense, amount: e.target.value })}
              fullWidth
              margin="normal"
              inputProps={{ min: 0, step: '0.01' }}
            />
            <FormControl fullWidth margin="normal">
              <InputLabel>Валюта</InputLabel>
              <Select
                value={editingExpense?.currency || 'UAH'}
                label="Валюта"
                onChange={(e) => handleEditCurrencyChange(e.target.value as 'UAH' | 'USD')}
              >
                <MenuItem value="UAH">UAH</MenuItem>
                <MenuItem value="USD">USD</MenuItem>
              </Select>
            </FormControl>
            {editingExpense?.currency === 'USD' && (
              <TextField
                label="Курс обміну"
                type="number"
                value={editingExpense?.exchangeRate || ''}
                onChange={(e) => setEditingExpense({ ...editingExpense, exchangeRate: e.target.value })}
                fullWidth
                margin="normal"
                inputProps={{ min: 0, step: '0.01' }}
                helperText="Курс USD до UAH"
              />
            )}
            <TextField
              label="Дата"
              type="date"
              value={editingExpense?.date || ''}
              onChange={(e) => handleEditDateChange(e.target.value)}
              fullWidth
              margin="normal"
              inputProps={{ max: new Date().toISOString().split('T')[0] }}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditExpenseDialogOpen(false)}>Скасувати</Button>
            <Button 
              onClick={handleUpdateExpense}
              variant="contained"
              disabled={saving}
            >
              Зберегти
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог підтвердження видалення */}
        <Dialog open={confirmDialogOpen} onClose={() => setConfirmDialogOpen(false)}>
          <DialogTitle sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between',
            pb: 1,
            pt: 3
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <WarningIcon sx={{ color: 'text.secondary', fontSize: 40 }} />
              <Typography variant="h6" component="div" color="text.primary">
                Підтвердження видалення
              </Typography>
            </Box>
            <IconButton
              onClick={() => setConfirmDialogOpen(false)}
              size="small"
              disabled={saving}
              sx={{
                color: 'text.secondary',
                '&:hover': {
                  backgroundColor: 'action.hover'
                }
              }}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          
          <DialogContent sx={{ pt: 1, pb: 2 }}>
            <Typography variant="body1" color="text.primary">
              {deleteTarget?.type === 'user' 
                ? 'Ви впевнені, що хочете видалити цього користувача та всі його витрати? Цю дію не можна буде скасувати.'
                : 'Ви впевнені, що хочете видалити цю витрату? Цю дію не можна буде скасувати.'
              }
            </Typography>
          </DialogContent>
          
          <DialogActions sx={{ px: 3, pb: 3, gap: 1 }}>
            <Button
              onClick={() => setConfirmDialogOpen(false)}
              variant="outlined"
              disabled={saving}
              sx={{
                textTransform: 'none',
                fontWeight: 500,
                minWidth: 100,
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
              onClick={handleConfirmDelete}
              variant="contained"
              color="warning"
              disabled={saving}
              sx={{
                textTransform: 'none',
                fontWeight: 500,
                minWidth: 100
              }}
            >
              {saving ? 'Обробка...' : (deleteTarget?.type === 'user' ? 'Видалити користувача' : 'Видалити')}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог введення курсу обміну */}
        <Dialog open={exchangeRateDialog.open} onClose={() => setExchangeRateDialog({ ...exchangeRateDialog, open: false })}>
          <DialogTitle>Введення курсу обміну</DialogTitle>
          <DialogContent>
            <Typography variant="body2" sx={{ mb: 2 }}>
              Курс обміну для {exchangeRateDialog.dateFormatted} не знайдено. Введіть курс вручну:
            </Typography>
            <TextField
              label="Курс USD до UAH"
              type="number"
              autoFocus
              fullWidth
              inputProps={{ min: 0, step: '0.01' }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const input = e.target as HTMLInputElement;
                  const rate = parseFloat(input.value);
                  if (!isNaN(rate) && rate > 0) {
                    exchangeRateDialog.onConfirm(rate);
                    setExchangeRateDialog({ ...exchangeRateDialog, open: false });
                  }
                }
              }}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setExchangeRateDialog({ ...exchangeRateDialog, open: false })}>
              Скасувати
            </Button>
          </DialogActions>
        </Dialog>

        <VersionFooter />
      </Box>
    </Container>
  );
}
