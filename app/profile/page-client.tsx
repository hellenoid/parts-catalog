'use client';

import React, { useState, useEffect, useRef } from 'react';
import { subscribePayrollUpdates } from '@/lib/payroll-events';
import dynamic from 'next/dynamic';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  Avatar,
  Chip,
  Divider,
  Alert,
  Skeleton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  TextField,
  FormControlLabel,
  Switch,
  Tabs,
  Tab,
  Container,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  useTheme
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import WorkIcon from '@mui/icons-material/Work';
import PaymentIcon from '@mui/icons-material/Payment';
import InfoIcon from '@mui/icons-material/Info';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import CloseIcon from '@mui/icons-material/Close';
import GavelIcon from '@mui/icons-material/Gavel';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import VersionFooter from '../components/VersionFooter';
import ErrorBoundary from '../components/ErrorBoundary';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import { formatDate } from '../lib/date-utils';
import { getUserRoles, isSuperadminRole, resolveUserRoles } from '@/lib/user-roles';
import { getDateColor, getDateText, calculateDays, MarkedDates } from '../../lib/calendar-utils';

interface User {
  _id: string;
  name: string;
  email: string;
  phone: string;
  roles: string[];
  role?: string;
  permissions: {
    catalog: boolean;
    cars: boolean;
    admin: boolean;
    users: boolean;
    reports: boolean;
    settings: boolean;
    profile: boolean;
    manageRoles: boolean;
    telegram: boolean;
  };
  active: boolean;
  createdAt: string;
}

export default function ProfilePage() {

  const theme = useTheme();
  const isDarkMode = theme.palette.mode === 'dark';
  const [isClient, setIsClient] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  
  useEffect(() => {
    setIsClient(true);
    const mediaQuery = window.matchMedia(`(max-width: ${theme.breakpoints.values.md}px)`);
    setIsMobile(mediaQuery.matches);
    
    // Встановлюємо початкові значення року та місяця тільки на клієнті
    const now = new Date();
    setSelectedYear(now.getFullYear());
    setSelectedMonth(now.getMonth() + 1);
    
    // Додаємо listener для зміни розміру екрана
    const handleResize = () => {
      setIsMobile(mediaQuery.matches);
    };
    
    mediaQuery.addListener(handleResize);
    
    return () => {
      mediaQuery.removeListener(handleResize);
    };
  }, [theme.breakpoints.values.md]);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [changePassword, setChangePassword] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    newPassword: ''
  });
  const [payrollData, setPayrollData] = useState<any>(null);
  const [payrollLoading, setPayrollLoading] = useState(false);
  const [percentageData, setPercentageData] = useState<any>(null);
  const [percentageLoading, setPercentageLoading] = useState(false);
  const [earningsData, setEarningsData] = useState<any>(null);
  const [earningsLoading, setEarningsLoading] = useState(false);
  const [fullBalanceData, setFullBalanceData] = useState<any>(null);
  const [monthlyBalanceData, setMonthlyBalanceData] = useState<any>(null);
  const [auctionsData, setAuctionsData] = useState<any>(null);
  const [restoredData, setRestoredData] = useState<any>(null);
  const [auctionsLoading, setAuctionsLoading] = useState(false);
  const [restoredLoading, setRestoredLoading] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [calendarDialogOpen, setCalendarDialogOpen] = useState(false);
  const [exchangeRatesCache, setExchangeRatesCache] = useState<{ [date: string]: number }>({}); // Кеш курсів на дати
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [currentUserRoles, setCurrentUserRoles] = useState<string[]>([]);
  // Кеш для даних та станів завантаження
  const [dataCache, setDataCache] = useState<{ [key: string]: any }>({});
  const dataCacheRef = useRef<{ [key: string]: any }>({});
  const [loadingStates, setLoadingStates] = useState<{ [key: string]: boolean }>({});
  const [auctionsCumulativeBalance, setAuctionsCumulativeBalance] = useState<number>(0);
  const [collapsedSections, setCollapsedSections] = useState<{ [key: string]: boolean }>({
    payrollPayments: true,
    percentagePayments: true
  });

  // Рік починається з 2022, максимум поточний рік
  const currentYear = isClient ? new Date().getFullYear() : 2024; // Фоллбек на 2024 для SSR
  const currentMonth = isClient ? new Date().getMonth() + 1 : 1; // Поточний місяць (1-12)
  const startYear = 2022;
  const maxYear = currentYear; // Обмежуємо поточним роком
  const years = Array.from({ length: maxYear - startYear + 1 }, (_, i) => startYear + i).reverse();

  useEffect(() => {
    fetchUserProfile();
    fetchCurrentUserRole();
    fetchAllUsers();
  }, []);

  const clearCacheForPeriod = (year: number, month: number) => {
    const newCache = { ...dataCacheRef.current };
    Object.keys(newCache).forEach(key => {
      if (key.includes(`${year}_${month}`)) {
        delete newCache[key];
      }
    });
    dataCacheRef.current = newCache;
    setDataCache(newCache);
  };

  const refreshPayrollData = async (forceRefresh = true, silent = false) => {
    if (!selectedYear || !selectedMonth) return;

    const userId = selectedUserId;
    await Promise.all([
      fetchPayrollData(userId, forceRefresh, silent),
      fetchPercentageData(userId, forceRefresh, silent),
      fetchEarningsData(userId, forceRefresh, silent),
      fetchFullBalanceData(userId, forceRefresh),
      fetchMonthlyBalanceData(userId, forceRefresh),
      fetchAuctionsData(userId, forceRefresh),
      fetchRestoredData(userId, forceRefresh),
    ]);
  };

  // Слухаємо оновлення payroll/продажів (та сама вкладка та інші вкладки)
  useEffect(() => {
    const unsubscribe = subscribePayrollUpdates(async ({ year, month }) => {
      console.log('🔄 Отримано подію оновлення payroll:', { year, month, selectedYear, selectedMonth, selectedUserId });

      clearCacheForPeriod(year, month);

      if (selectedYear === year && selectedMonth === month) {
        await refreshPayrollData(true, true);
      }
    });

    return unsubscribe;
  }, [selectedYear, selectedMonth, selectedUserId]);

  useEffect(() => {
    // Очищаємо кеш при зміні року/місяця для актуальності даних
    if (selectedYear && selectedMonth) {
      clearCacheForPeriod(selectedYear, selectedMonth);
    }

    // Очищуємо накопичувальний баланс при зміні користувача
    setAuctionsCumulativeBalance(0);
    // Очищуємо дані аукціонів при зміні користувача
    setAuctionsData(null);
    setRestoredData(null);
    // Очищуємо дані відсотків при зміні користувача
    setPercentageData(null);
    setEarningsData(null);

    // Завантажуємо дані тільки якщо є рік і місяць
    if (selectedYear && selectedMonth) {
      if (selectedUserId) {
        fetchUserProfile(selectedUserId);
        fetchPayrollData(selectedUserId);
        fetchPercentageData(selectedUserId);
        fetchEarningsData(selectedUserId);
        fetchFullBalanceData(selectedUserId);
        fetchMonthlyBalanceData(selectedUserId);
        fetchAuctionsData(selectedUserId);
        fetchRestoredData(selectedUserId);
      } else {
        fetchUserProfile();
        fetchPayrollData();
        fetchPercentageData();
        fetchEarningsData();
        fetchFullBalanceData();
        fetchMonthlyBalanceData();
        fetchAuctionsData();
        fetchRestoredData();
      }
      
      // Запускаємо синхронізацію даних відсотків для поточного періоду
      syncPercentageFromEarnings();
    }
    
    // Вимикаємо режим редагування при зміні користувача
    setEditMode(false);
    setChangePassword(false);
  }, [selectedUserId, selectedYear, selectedMonth]);

  // Розрахунок накопичувального балансу аукціонів
  useEffect(() => {
    const updateCumulativeBalance = async () => {
      const balance = await calculateAuctionsBalance();
      setAuctionsCumulativeBalance(balance);
    };
    
    updateCumulativeBalance();
  }, [auctionsData, restoredData, selectedYear, selectedMonth, selectedUserId]);

  const fetchCurrentUserRole = async () => {
    try {
      const response = await fetch('/api/users/verify', {
        method: 'GET',
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        setCurrentUserRoles(getUserRoles(data.user?.roles ?? data.user?.role));
      }
    } catch (error) {
      console.error('Помилка отримання ролі користувача:', error);
    }
  };

  const fetchAllUsers = async () => {
    try {
      const response = await fetch('/api/users', {
        method: 'GET',
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        // Сортуємо користувачів в алфавітному порядку за ім'ям
        const sortedUsers = (data.users || []).sort((a: any, b: any) => {
          const nameA = (a.name || '').toLowerCase();
          const nameB = (b.name || '').toLowerCase();
          return nameA.localeCompare(nameB, 'uk');
        });
        setAllUsers(sortedUsers);
      }
    } catch (error) {
      console.error('Помилка завантаження списку користувачів:', error);
    }
  };

  // Функція для правильного відмінювання слова "автомобіль"
  const getCarWord = (count: number): string => {
    if (count === 1) return 'автомобіль';
    if (count >= 2 && count <= 4) return 'автомобілі';
    return 'автомобілів';
  };

  // Функція для перемикання згорнутих секцій
  const toggleSection = (section: string) => {
    setCollapsedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  // Функція для розрахунку накопичувального балансу аукціонів
  const calculateAuctionsBalance = async () => {
    if (!selectedYear || !selectedMonth) return 0;

    const userIdParam = selectedUserId ? `&userId=${selectedUserId}` : '';
    let totalBalance = 0;

    // Отримуємо виплати для поточного місяця
    try {
      const paymentsResponse = await fetch(`/api/payroll/auctions?year=${selectedYear}&month=${selectedMonth}${userIdParam}`, {
        method: 'GET',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      
      if (paymentsResponse.ok) {
        const paymentsData = await paymentsResponse.json();
        const currentMonthPayments = paymentsData.totalPaid || 0;
        
        // Поточний місяць: нарахування - виплати
        const currentMonthData = (auctionsData?.totalRewardAmount || 0) + (restoredData?.totalRewardAmount || 0);
        totalBalance += currentMonthData - currentMonthPayments;
      } else {
        // Якщо не вдалося отримати виплати, рахуємо тільки нарахування
        const currentMonthData = (auctionsData?.totalRewardAmount || 0) + (restoredData?.totalRewardAmount || 0);
        totalBalance += currentMonthData;
      }
    } catch (error) {
      console.error('Error fetching auction payments:', error);
      // При помилці рахуємо тільки нарахування
      const currentMonthData = (auctionsData?.totalRewardAmount || 0) + (restoredData?.totalRewardAmount || 0);
      totalBalance += currentMonthData;
    }
    
    // Попередні місяці в поточному році
    for (let month = 1; month < selectedMonth; month++) {
      const key = `auctions_balance_${selectedUserId || 'current'}_${selectedYear}_${month}`;

      if (!dataCacheRef.current[key]) {
        // Завантажуємо дані за попередній місяць
        try {
          const startDate = new Date(selectedYear, month - 1, 1);
          const endDate = new Date(selectedYear, month, 0, 23, 59, 59, 999);

          const [auctionsResponse, restoredResponse, paymentsResponse] = await Promise.all([
            fetch(`/api/auctions/user?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}${userIdParam}`, {
              method: 'GET',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
            }),
            fetch(`/api/cars-restored/user?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}${userIdParam}`, {
              method: 'GET',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
            }),
            fetch(`/api/payroll/auctions?year=${selectedYear}&month=${month}${userIdParam}`, {
              method: 'GET',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
            })
          ]);
          
          if (auctionsResponse.ok && restoredResponse.ok) {
            const auctionsData = await auctionsResponse.json();
            const restoredData = await restoredResponse.json();
            
            const monthRewards = (auctionsData?.totalRewardAmount || 0) + (restoredData?.totalRewardAmount || 0);
            
            // Отримуємо виплати за попередній місяць
            let monthPayments = 0;
            if (paymentsResponse.ok) {
              const paymentsData = await paymentsResponse.json();
              monthPayments = paymentsData.totalPaid || 0;
            }
            
            const monthBalance = monthRewards - monthPayments;
            
            // Кешуємо результат
            dataCacheRef.current = { ...dataCacheRef.current, [key]: monthBalance };
            setDataCache({ ...dataCacheRef.current });
            totalBalance += monthBalance;
          }
        } catch (error) {
          console.error(`Error loading balance for ${selectedYear}-${month}:`, error);
        }
      } else {
        totalBalance += dataCacheRef.current[key];
      }
    }
    
    return totalBalance;
  };

  // Проста функція кешування
  const fetchWithCache = async (key: string, fetchFn: () => Promise<any>, forceRefresh = false) => {
    if (!forceRefresh && dataCacheRef.current[key]) {
      console.log(`📦 Кеш для ${key}: використано з пам'яті`);
      return dataCacheRef.current[key];
    }

    if (!forceRefresh && loadingStates[key]) {
      console.log(`⏳ Кеш для ${key}: вже завантажується`);
      return null;
    }

    console.log(`🔄 Кеш для ${key}: початок завантаження${forceRefresh ? ' (примусово)' : ''}`);
    setLoadingStates(prev => ({ ...prev, [key]: true }));

    try {
      const data = await fetchFn();
      const newCache = { ...dataCacheRef.current, [key]: data };
      dataCacheRef.current = newCache;
      setDataCache(newCache);
      console.log(`✅ Кеш для ${key}: завантажено успішно`);
      return data;
    } catch (error) {
      console.error(`❌ Помилка завантаження ${key}:`, error);
      return null;
    } finally {
      setLoadingStates(prev => ({ ...prev, [key]: false }));
    }
  };

  const fetchPayrollData = async (userId?: string | null, forceRefresh = false, silent = false) => {
    if (!selectedYear || !selectedMonth) return;
    
    const key = `payroll_${userId || 'current'}_${selectedYear}_${selectedMonth}`;
    const url = userId 
      ? `/api/payroll/user?year=${selectedYear}&month=${selectedMonth}&userId=${userId}`
      : `/api/payroll/user?year=${selectedYear}&month=${selectedMonth}`;
    
    if (!silent) setPayrollLoading(true);
    const data = await fetchWithCache(key, () => fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    }).then(res => res.ok ? res.json() : null), forceRefresh);
    
    if (data) setPayrollData(data);
    if (!silent) setPayrollLoading(false);
  };

  const fetchPercentageData = async (userId?: string | null, forceRefresh = false, silent = false) => {
    if (!selectedYear || !selectedMonth) return;
    
    const key = `percentage_${userId || 'current'}_${selectedYear}_${selectedMonth}`;
    const url = userId 
      ? `/api/payroll/percentage/user?year=${selectedYear}&month=${selectedMonth}&userId=${userId}`
      : `/api/payroll/percentage/user?year=${selectedYear}&month=${selectedMonth}`;
    
    console.log('🔍 fetchPercentageData викликано:', { key, url, userId, selectedYear, selectedMonth });
    
    if (!silent) setPercentageLoading(true);
    const data = await fetchWithCache(key, () => fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    }).then(res => res.ok ? res.json() : null), forceRefresh);
    
    console.log('📊 fetchPercentageData отримав дані:', { key, data });
    
    if (data) setPercentageData(data);
    if (!silent) setPercentageLoading(false);
  };

  const fetchEarningsData = async (userId?: string | null, forceRefresh = false, silent = false) => {
    if (!selectedYear || !selectedMonth) return;
    
    const key = `earnings_${userId || 'current'}_${selectedYear}_${selectedMonth}`;
    const url = userId 
      ? `/api/payroll/earnings/user?year=${selectedYear}&month=${selectedMonth}&userId=${userId}`
      : `/api/payroll/earnings/user?year=${selectedYear}&month=${selectedMonth}`;
    
    console.log('🔍 fetchEarningsData викликано:', { key, url, userId, selectedYear, selectedMonth });
    
    if (!silent) setEarningsLoading(true);
    const data = await fetchWithCache(key, () => fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    }).then(res => res.ok ? res.json() : null), forceRefresh);
    
    console.log('📊 fetchEarningsData отримав дані:', { key, data });
    
    if (data) setEarningsData(data);
    if (!silent) setEarningsLoading(false);
  };

  // Функція для синхронізації даних відсотків з earnings в percentageUsers
  const syncPercentageFromEarnings = async () => {
    if (!selectedYear || !selectedMonth) return;
    
    try {
      console.log('🔄 Синхронізація даних відсотків для профілю:', { selectedYear, selectedMonth });
      
      // Отримуємо дані про заробіток (earnings) за місяць
      const earningsResponse = await fetch(`/api/payroll/earnings?year=${selectedYear}&month=${selectedMonth}`, {
        method: 'GET',
        credentials: 'include',
      });
      
      if (!earningsResponse.ok) {
        console.log('⚠️ Не вдалося отримати дані earnings для синхронізації');
        return;
      }
      
      const earningsData = await earningsResponse.json();
      const earnings = earningsData.earnings || [];
      
      console.log('🔍 ДІАГНОСТИКА EARNINGS ДАННИХ:', {
        responseStatus: earningsResponse.status,
        earningsCount: earnings.length,
        earningsData: earningsData,
        earningsSample: earnings.slice(0, 2).map((e: any) => ({
          userId: e.userId,
          userName: e.userName,
          ordersCount: e.ordersCount,
          zarobitok: e.zarobitok,
          zapobitok: e.zapobitok,
          percent1Amount: e.percent1Amount,
          percent2Amount: e.percent2Amount,
          extra: e.extra
        }))
      });
      
      if (earnings.length === 0) {
        console.log('ℹ️ Немає даних earnings для синхронізації');
        return;
      }
      
      // Отримуємо поточний payroll
      const payrollResponse = await fetch(`/api/payroll?year=${selectedYear}&month=${selectedMonth}`, {
        credentials: 'include',
      });
      
      let currentPayroll: any = null;
      if (payrollResponse.ok) {
        const payrollData = await payrollResponse.json();
        currentPayroll = payrollData.payroll;
      }
      
      // Підготовка даних для синхронізації (аналогічно до settings/payroll)
      const usersToSync = earnings.map((e: any) => {
        const earningUserId = String(e.userId || '').trim();
        
        const existingUser = currentPayroll?.percentageUsers?.find((u: any) => {
          let uId: string;
          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
            uId = (u.userId as any)._id.toString();
          } else {
            uId = String(u.userId || '');
          }
          return uId.trim() === earningUserId;
        });
        
        if (existingUser) {
          // Оновлюємо існуючого користувача
          const zarobitokValue = e.zarobitok || e.zapobitok || 0;
          console.log(`🔄 Оновлення існуючого користувача ${e.userName}: zarobitok=${zarobitokValue}`);
          
          const newCalculatedAmount = zarobitokValue;
          const totalAmount = newCalculatedAmount + (existingUser.balance || 0) + (existingUser.receivedAmount || 0);
          const newBalance = totalAmount - (existingUser.receivedAmount || 0);
          
          return {
            userId: e.userId,
            userName: e.userName,
            calculatedAmount: newCalculatedAmount,
            receivedAmount: existingUser.receivedAmount || 0,
            balance: newBalance,
            payments: existingUser.payments || [],
            isActive: existingUser.isActive !== undefined ? existingUser.isActive : true,
            ordersCount: e.ordersCount || 0,
            percent1Amount: e.percent1Amount || 0,
            percent2Amount: e.percent2Amount || 0,
            extra: e.extra || 0,
            manualPreviousBalance: existingUser.manualPreviousBalance || 0
          };
        } else {
          // Додаємо нового працівника
          const zarobitokValue = e.zarobitok || e.zapobitok || 0;
          console.log(`➕ Додавання нового користувача ${e.userName}: zarobitok=${zarobitokValue}`);
          
          return {
            userId: e.userId,
            userName: e.userName,
            calculatedAmount: zarobitokValue,
            receivedAmount: 0,
            balance: zarobitokValue,
            payments: [],
            isActive: true,
            ordersCount: e.ordersCount || 0,
            percent1Amount: e.percent1Amount || 0,
            percent2Amount: e.percent2Amount || 0,
            extra: e.extra || 0,
            manualPreviousBalance: 0
          };
        }
      });
      
      // Зберігаємо у базу даних
      if (usersToSync.length > 0) {
        const syncResponse = await fetch('/api/payroll/percentage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            year: selectedYear,
            month: selectedMonth,
            users: usersToSync
          }),
        });
        
        if (syncResponse.ok) {
          console.log('✅ Дані відсотків успішно синхронізовано для профілю');
          clearCacheForPeriod(selectedYear, selectedMonth);
          if (selectedUserId) {
            fetchEarningsData(selectedUserId, true);
            fetchPercentageData(selectedUserId, true);
            fetchPayrollData(selectedUserId, true);
          } else {
            fetchEarningsData(undefined, true);
            fetchPercentageData(undefined, true);
            fetchPayrollData(undefined, true);
          }
        } else {
          console.log('❌ Помилка синхронізації даних відсотків');
        }
      }
    } catch (error) {
      console.error('Помилка синхронізації відсотків:', error);
    }
  };

  const fetchFullBalanceData = async (userId?: string | null, forceRefresh = false) => {
    if (!selectedYear || !selectedMonth) return;
    
    const key = `fullBalance_${userId || 'current'}_${selectedYear}_${selectedMonth}`;
    const url = userId 
      ? `/api/payroll/percentage/full-balance?year=${selectedYear}&month=${selectedMonth}&userId=${userId}`
      : `/api/payroll/percentage/full-balance?year=${selectedYear}&month=${selectedMonth}`;
    
    const data = await fetchWithCache(key, () => fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    }).then(res => res.ok ? res.json() : null), forceRefresh);
    
    if (data) setFullBalanceData(data);
  };

  const fetchMonthlyBalanceData = async (userId?: string | null, forceRefresh = false) => {
    if (!selectedYear || !selectedMonth) return;
    
    const key = `monthlyBalance_${userId || 'current'}_${selectedYear}_${selectedMonth}`;
    const url = userId 
      ? `/api/payroll/percentage/monthly-balance?year=${selectedYear}&month=${selectedMonth}&userId=${userId}`
      : `/api/payroll/percentage/monthly-balance?year=${selectedYear}&month=${selectedMonth}`;
    
    const data = await fetchWithCache(key, () => fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    }).then(res => res.ok ? res.json() : null), forceRefresh);
    
    if (data) setMonthlyBalanceData(data);
  };

  const fetchAuctionsData = async (userId?: string | null, forceRefresh = false) => {
    if (!selectedYear || !selectedMonth) return;
    
    // Формуємо дати для фільтрації
    const startDate = new Date(selectedYear, selectedMonth - 1, 1);
    const endDate = new Date(selectedYear, selectedMonth, 0, 23, 59, 59, 999); // Останній день місяця

    const key = `auctions_${userId || 'current'}_${selectedYear}_${selectedMonth}`;
    // Використовуємо той самий endpoint, що і в /auctions
    const url = userId 
      ? `/api/auctions/user?userId=${userId}&startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`
      : `/api/auctions/user?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`;
    
    console.log('🔍 ЗАВАНТАЖЕННЯ АУКЦІОНІВ ДЛЯ ПРОФІЛЮ:', { key, url, userId, selectedYear, selectedMonth });
    
    setAuctionsLoading(true);
    const data = await fetchWithCache(key, () => fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    }).then(res => res.ok ? res.json() : null), forceRefresh);
    
    console.log('📊 ОТРИМАНО ДАНІ АУКЦІОНІВ ДЛЯ ПРОФІЛЮ:', { 
      key, 
      data, 
      'data.totalRewardAmount': data?.totalRewardAmount, 
      'data.count': data?.count,
      'selectedUserId': selectedUserId
    });
    
    if (data) {
      setAuctionsData(data);
    }
    setAuctionsLoading(false);
  };

  const fetchRestoredData = async (userId?: string | null, forceRefresh = false) => {
    if (!selectedYear || !selectedMonth) return;
    
    // Формуємо дати для фільтрації
    const startDate = new Date(selectedYear, selectedMonth - 1, 1);
    const endDate = new Date(selectedYear, selectedMonth, 0, 23, 59, 59, 999); // Останній день місяця

    const key = `restored_${userId || 'current'}_${selectedYear}_${selectedMonth}`;
    const url = userId 
      ? `/api/cars-restored/user?userId=${userId}&startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`
      : `/api/cars-restored/user?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`;
    
    console.log('🔍 ЗАВАНТАЖЕННЯ ВІДНОВЛЕНИХ АВТО ДЛЯ ПРОФІЛЮ:', { key, url, userId, selectedYear, selectedMonth });
    
    setRestoredLoading(true);
    const data = await fetchWithCache(key, () => fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    }).then(res => res.ok ? res.json() : null), forceRefresh);
    
    console.log('📊 ОТРИМАНО ДАНІ ВІДНОВЛЕНИХ АВТО ДЛЯ ПРОФІЛЮ:', { 
      key, 
      data, 
      'data.totalRewardAmount': data?.totalRewardAmount, 
      'data.count': data?.count,
      'selectedUserId': selectedUserId
    });
    
    if (data) {
      setRestoredData(data);
    }
    setRestoredLoading(false);
  };

  // Функція для отримання курсу USD на дату виплати
  const getExchangeRateForDate = async (date: Date | string): Promise<number | null> => {
    try {
      const dateObj = typeof date === 'string' ? new Date(date) : date;
      const dateStr = dateObj.toISOString().split('T')[0];
      
      // Спочатку перевіряємо кеш
      if (exchangeRatesCache[dateStr]) {
        return exchangeRatesCache[dateStr];
      }
      
      const response = await fetch(
        `/api/currency-rates?currency=USD&dateFrom=${dateStr}&dateTo=${dateStr}`,
        { credentials: 'include' }
      );
      
      if (response.ok) {
        const data = await response.json();
        if (data.rates && data.rates.length > 0 && data.rates[0].buyRate) {
          const rate = data.rates[0].buyRate;
          // Зберігаємо в кеш
          setExchangeRatesCache(prev => ({ ...prev, [dateStr]: rate }));
          return rate;
        }
      }
      
      // Якщо курс на точну дату не знайдено, шукаємо найближчий попередній курс
      const searchDate = new Date(dateStr);
      const thirtyDaysAgo = new Date(searchDate);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      const prevResponse = await fetch(
        `/api/currency-rates?currency=USD&dateFrom=${thirtyDaysAgo.toISOString().split('T')[0]}&dateTo=${dateStr}`,
        { credentials: 'include' }
      );
      
      if (prevResponse.ok) {
        const prevData = await prevResponse.json();
        if (prevData.rates && prevData.rates.length > 0 && prevData.rates[prevData.rates.length - 1].buyRate) {
          // Беремо останній доступний курс
          const lastRate = prevData.rates[prevData.rates.length - 1].buyRate;
          // Зберігаємо в кеш
          setExchangeRatesCache(prev => ({ ...prev, [dateStr]: lastRate }));
          return lastRate;
        }
      }
    } catch (error) {
      console.error('Помилка отримання курсу на дату:', error);
    }
    // Якщо не вдалося отримати курс, повертаємо null
    return null;
  };

  // Завантажуємо курси для виплат в USD, які не мають exchangeRate
  useEffect(() => {
    const loadExchangeRates = async () => {
      const datesToLoad = new Set<string>();
      
      // Збираємо всі дати виплат в USD без exchangeRate
      if (payrollData?.userPayroll?.payments) {
        payrollData.userPayroll.payments.forEach((payment: any) => {
          if (payment.currency === 'USD' && (!payment.exchangeRate || payment.exchangeRate === 0)) {
            const dateStr = new Date(payment.paymentDate).toISOString().split('T')[0];
            datesToLoad.add(dateStr);
          }
        });
      }
      
      if (percentageData?.userPercentage?.payments) {
        percentageData.userPercentage.payments.forEach((payment: any) => {
          if (payment.currency === 'USD' && (!payment.exchangeRate || payment.exchangeRate === 0)) {
            const dateStr = new Date(payment.paymentDate).toISOString().split('T')[0];
            datesToLoad.add(dateStr);
          }
        });
      }
      
      // Завантажуємо курси для всіх дат
      const rates: { [date: string]: number } = {};
      for (const dateStr of datesToLoad) {
        try {
          const rate = await getExchangeRateForDate(dateStr);
          if (rate !== null) {
            rates[dateStr] = rate;
          }
          // Якщо курс не знайдено, не додаємо в кеш - користувач може ввести вручну при кліку
        } catch (error) {
          console.error(`Помилка завантаження курсу на дату ${dateStr}:`, error);
        }
      }
      
      if (Object.keys(rates).length > 0) {
        setExchangeRatesCache(prev => ({ ...prev, ...rates }));
      }
    };
    
    loadExchangeRates();
  }, [payrollData, percentageData]);

  const calculateUSDAmounts = (userPayroll: any) => {
    if (!userPayroll || !userPayroll.salaryUSD || userPayroll.salaryUSD <= 0) {
      return {
        calculatedAmountUSD: 0,
        receivedAmountUSD: 0,
        balanceUSD: 0
      };
    }

    // Якщо API вже повертає balanceUSD та calculatedAmountUSD, використовуємо їх
    if (userPayroll.balanceUSD !== undefined && userPayroll.calculatedAmountUSD !== undefined) {
      return {
        calculatedAmountUSD: userPayroll.calculatedAmountUSD,
        receivedAmountUSD: 0, // API не повертає receivedAmountUSD, але balanceUSD вже враховує отримані кошти
        balanceUSD: userPayroll.balanceUSD,
        previousBalanceUSD: userPayroll.previousBalanceUSD ?? 0
      };
    }

    // Нормалізуємо salaryType
    let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
    if (userPayroll.salaryType) {
      const salaryTypeStr = String(userPayroll.salaryType).trim().toLowerCase();
      if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
        normalizedSalaryType = salaryTypeStr;
      }
    }

    // Розраховуємо calculatedAmountUSD
    let calculatedAmountUSD = 0;
    if (normalizedSalaryType === 'daily') {
      calculatedAmountUSD = (userPayroll.salaryUSD || 0) * (userPayroll.workedDays || 0);
    } else {
      // Для фіксованої ставки: використовуємо повну кількість робочих днів у місяці
      calculatedAmountUSD = userPayroll.salaryUSD > 0 && userPayroll.workingDays > 0 
        ? (userPayroll.salaryUSD / userPayroll.workingDays) * (userPayroll.workedDays || 0)
        : 0;
    }

    // Застосовуємо округлення, якщо roundToTen встановлено
    if (userPayroll.roundToTen && calculatedAmountUSD > 0) {
      calculatedAmountUSD = Math.round(calculatedAmountUSD / 10) * 10;
    }

    // Розраховуємо receivedAmountUSD з payments
    let receivedAmountUSD = 0;
    if (userPayroll.payments && Array.isArray(userPayroll.payments)) {
      receivedAmountUSD = userPayroll.payments.reduce((sum: number, payment: any) => {
        // Якщо payment має originalCurrency = 'USD', відновлюємо оригінальну суму в USD
        if (payment.originalCurrency === 'USD' && payment.exchangeRate) {
          // Відновлюємо оригінальну суму в USD (amount зберігається в UAH після конвертації)
          const originalAmount = payment.amount / payment.exchangeRate;
          return sum + originalAmount;
        } else if (payment.currency === 'USD') {
          // Якщо payment вже в USD, додаємо безпосередньо
          return sum + payment.amount;
        }
        return sum;
      }, 0);
    }

    // Розраховуємо balanceUSD з урахуванням залишку з попереднього місяця
    const previousBalanceUSD = (userPayroll.previousBalanceUSD || 0) + (userPayroll.manualPreviousBalance || 0);
    const balanceUSD = calculatedAmountUSD + previousBalanceUSD - receivedAmountUSD;

    return {
      calculatedAmountUSD,
      receivedAmountUSD,
      balanceUSD,
      previousBalanceUSD
    };
  };

  const fetchUserProfile = async (userId?: string | null) => {
    try {
      const url = userId 
        ? `/api/users/profile?userId=${userId}`
        : '/api/users/profile';
      
      const response = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        setUser(data);
        setFormData({
          name: data.name ?? '',
          email: data.email ?? '',
          phone: data.phone ?? '',
          newPassword: ''
        });
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Помилка завантаження профілю');
      }
    } catch (error) {
      setError('Мережева помилка');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      const dataToSend = {
        name: formData.name,
        email: formData.email,
        phone: user?.phone || '', // Використовуємо поточний телефон користувача, не дозволяємо змінювати
        ...(formData.newPassword && formData.newPassword.trim() !== '' && { newPassword: formData.newPassword })
      };

      const response = await fetch('/api/users/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dataToSend)
      });

      if (response.ok) {
        const updatedUser = await response.json();
        setUser(updatedUser);
        setEditMode(false);
        setChangePassword(false);
        setFormData({ ...formData, newPassword: '' });
        // Оновлюємо дані після збереження
        await fetchUserProfile(selectedUserId);
        await fetchAllUsers(); // Оновлюємо список користувачів, якщо змінилось ім'я
      } else {
        const data = await response.json();
        setError(data.error || 'Помилка збереження');
      }
    } catch (error) {
      setError('Мережева помилка');
    }
  };

  const handleCancel = () => {
    if (user) {
      setFormData({
        name: user.name ?? '',
        email: user.email ?? '',
        phone: user.phone ?? '', // Залишаємо телефон без змін
        newPassword: ''
      });
    }
    setEditMode(false);
    setChangePassword(false);
  };

  const handleSavePassword = async () => {
    if (!formData.newPassword || formData.newPassword.trim() === '') {
      setError('Введіть новий пароль');
      return;
    }

    if (formData.newPassword.length < 6) {
      setError('Пароль повинен містити мінімум 6 символів');
      return;
    }

    try {
      const dataToSend = {
        name: user?.name || '',
        email: user?.email || '',
        phone: user?.phone || '',
        newPassword: formData.newPassword
      };

      const response = await fetch('/api/users/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(dataToSend)
      });

      if (response.ok) {
        const updatedUser = await response.json();
        setUser(updatedUser);
        setFormData({ ...formData, newPassword: '' });
        setShowPassword(false);
        setError(''); // Очищаємо помилку при успішному збереженні
        // Оновлюємо дані після збереження
        await fetchUserProfile(selectedUserId);
        // Показуємо повідомлення про успіх (можна додати toast notification)
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Помилка збереження пароля' }));
        setError(errorData.error || 'Помилка збереження пароля');
      }
    } catch (error: any) {
      console.error('Помилка збереження пароля:', error);
      setError(error.message || 'Мережева помилка');
    }
  };

  const handleCancelPassword = () => {
    setFormData({ ...formData, newPassword: '' });
    setShowPassword(false);
  };

  const getPermissionDisplayName = (key: string) => {
    const permissionNames: { [key: string]: string } = {
      'catalog': 'Запчастини',
      'cars': 'Автомобілі',
      'admin': 'Адмін-панель',
      'users': 'Управління користувачами',
      'reports': 'Звіти',
      'settings': 'Налаштування',
      'profile': 'Профіль',
      'manageRoles': 'Управління ролями',
      'telegram': 'Telegram'
    };
    return permissionNames[key] || key;
  };

  const getRoleDisplayName = (role: string) => {
    const roleNames: { [key: string]: string } = {
      'superadmin': 'Супер-адміністратор',
      'super-admin': 'Супер-адміністратор',
      'admin': 'Адміністратор',
      'manager': 'Менеджер',
      'owner': 'Власник'
    };
    return roleNames[role] || role;
  };

  const getRoleChipColor = (role: string): 'error' | 'primary' | 'secondary' | 'warning' | 'default' => {
    if (isSuperadminRole(role)) return 'error';
    switch (role) {
      case 'admin': return 'primary';
      case 'manager': return 'secondary';
      case 'owner': return 'warning';
      default: return 'default';
    }
  };

  // Функція форматування валюти
  const formatCurrency = (amount: number) => {
    // Якщо сума ціла, не показуємо копійки
    if (amount % 1 === 0) {
      return `${amount.toLocaleString('uk-UA')} грн`;
    }
    // Інакше показуємо з копійками
    return new Intl.NumberFormat('uk-UA', {
      style: 'currency',
      currency: 'UAH',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  // Функція форматування USD
  const formatUSDAmount = (amount: number) => {
    // Якщо сума ціла, не показуємо центи
    if (amount % 1 === 0) {
      return `$${amount.toLocaleString('uk-UA')}`;
    }
    // Інакше показуємо з центами
    return `$${new Intl.NumberFormat('uk-UA', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount)}`;
  };

  // Анімація перелистування карток
  const animateTransition = (callback: () => void, direction?: 'left' | 'right') => {
    setIsTransitioning(true);
    setSwipeDirection(direction || null);
    
    setTimeout(() => {
      callback();
      
      setTimeout(() => {
        setIsTransitioning(false);
        setSwipeDirection(null);
      }, 100);
    }, 150);
  };

  // Функції для обробки свайпів
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > 50;
    const isRightSwipe = distance < -50;

    if (isLeftSwipe && cardIndex < 2) {
      // Свайп вліво - наступна картка
      animateTransition(() => setCardIndex(prev => prev + 1), 'left');
    }
    if (isRightSwipe && cardIndex > 0) {
      // Свайп вправо - попередня картка
      animateTransition(() => setCardIndex(prev => prev - 1), 'right');
    }
  };

  const handleCardChange = (index: number) => {
    const direction = index > cardIndex ? 'left' : 'right';
    animateTransition(() => setCardIndex(index), direction);
  };

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Skeleton variant="rectangular" height={200} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={100} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={100} />
      </Box>
    );
  }

  if (!user) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Користувача не знайдено</Alert>
      </Box>
    );
  }

  // Чекаємо на клієнтський рендеринг, щоб уникнути гідратаційної помилки
  if (!isClient) {
    return (
      <Box sx={{ p: 3 }}>
        <Skeleton variant="rectangular" height={200} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={100} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={100} />
      </Box>
    );
  }

  return (
    <ErrorBoundary>
      <Box sx={{ flexGrow: 1, pb: 4 }}>
      <Container maxWidth="lg" sx={{ mt: 2, pb: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3, flexWrap: 'wrap', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0, flex: '1 1 auto' }}>
            <PersonIcon sx={{ mr: 2, fontSize: 32, flexShrink: 0 }} />
            <Typography variant="h4" component="h1" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Мій профіль
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
            {isSuperadminRole(currentUserRoles) && allUsers.length > 0 && (
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Користувач</InputLabel>
              <Select
                value={selectedUserId || ''}
                label="Користувач"
                onChange={(e) => setSelectedUserId(e.target.value || null)}
              >
                <MenuItem value="">
                  <em>Мій профіль</em>
                </MenuItem>
                {allUsers.map((u) => (
                  <MenuItem key={u._id} value={u._id}>
                    {u.name} {u.phone ? `(${u.phone})` : ''}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
          {cardIndex === 0 && !selectedUserId && (
            !editMode ? (
              <IconButton
                color="primary"
                onClick={() => setEditMode(true)}
                sx={{ flexShrink: 0 }}
                title="Редагувати"
              >
                <EditIcon />
              </IconButton>
            ) : (
              <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
                <IconButton
                  color="error"
                  onClick={handleCancel}
                  title="Скасувати"
                >
                  <CancelIcon />
                </IconButton>
                <IconButton
                  color="primary"
                  onClick={handleSave}
                  title="Зберегти"
                >
                  <SaveIcon />
                </IconButton>
              </Box>
            )
          )}
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Навігація з піктограмами */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        {/* Індикатор свайпу над табами */}
        <Box sx={{ 
          display: 'flex', 
          justifyContent: 'center', 
          py: 0.5, 
          gap: 1
        }}>
          {[0, 1, 2].map((index) => (
            <Box
              key={index}
              sx={{
                width: cardIndex === index ? 8 : 6,
                height: cardIndex === index ? 8 : 6,
                borderRadius: '50%',
                bgcolor: cardIndex === index ? 'primary.main' : 'grey.300',
                transition: 'all 0.3s ease',
                transform: cardIndex === index ? 'scale(1.1)' : 'scale(1)'
              }}
            />
          ))}
        </Box>
        
        <Tabs 
          value={cardIndex} 
          onChange={(e, newValue) => handleCardChange(newValue)} 
          aria-label="profile tabs"
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{
            '& .MuiTab-root': {
              minWidth: '48px',
              padding: '8px 12px',
              margin: '0 4px'
            }
          }}
        >
          <Tab icon={<PersonIcon />} title="Основна інформація" />
          <Tab icon={<PaymentIcon />} title="Фінанси" />
          <Tab icon={<InfoIcon />} title="Статус та інформація" />
        </Tabs>
      </Box>

      {/* Основна картка */}
      <Box
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        sx={{ 
          userSelect: 'none',
          position: 'relative',
          width: '100%',
          minHeight: '400px',
          backgroundColor: 'background.paper',
          borderRadius: 3,
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
          transform: isTransitioning 
            ? `rotate3d(${swipeDirection === 'left' ? '0, 1, 0' : '0, -1, 0'}, 15deg) scale(0.98)` 
            : 'rotate3d(0, 0, 0, 0deg) scale(1)',
          transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          border: '1px solid rgba(0, 0, 0, 0.08)',
          overflowX: 'hidden',
          overflowY: 'visible',
          perspective: '1000px'
        }}
      >
         <Box sx={{ p: 3, pb: 4 }}>
          <Grid container spacing={0}>
            {/* Основна інформація */}
            <Grid 
              item 
              xs={12} 
              md={12}
              sx={{
                display: { xs: cardIndex === 0 ? 'block' : 'none', md: cardIndex === 0 ? 'block' : 'none' },
                transform: { xs: cardIndex === 0 ? 'translateX(0)' : 'translateX(-100%)', md: 'none' },
                transition: 'transform 0.3s ease, opacity 0.3s ease',
                opacity: { xs: 1, md: cardIndex === 0 ? 1 : 0 },
                width: '100%'
              }}
            >
              <Card sx={{ width: '100%' }}>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <PersonIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">Основна інформація</Typography>
                  </Box>
             
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
              <Avatar sx={{ width: 64, height: 64, mr: 2 }}>
                <PersonIcon sx={{ fontSize: 32 }} />
              </Avatar>
              <Box>
                <Typography variant="h5" fontWeight={600}>
                  {user.name}
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                  {resolveUserRoles(user).map((roleName) => (
                    <Chip
                      key={roleName}
                      label={getRoleDisplayName(roleName)}
                      color={getRoleChipColor(roleName)}
                      size="small"
                    />
                  ))}
                </Box>
              </Box>
            </Box>

                  <Divider sx={{ my: 2 }} />

                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        Ім'я
                      </Typography>
                      {editMode ? (
                        <TextField
                          fullWidth
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          size="small"
                        />
                      ) : (
                        <Typography variant="body1">{user.name}</Typography>
                      )}
                    </Box>

                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        Email (необов'язково)
                      </Typography>
                      {editMode ? (
                        <TextField
                          fullWidth
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          size="small"
                        />
                      ) : (
                        <Typography variant="body1">{user.email || 'Не вказано'}</Typography>
                      )}
                    </Box>

                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        Телефон
                      </Typography>
                      <Typography variant="body1" sx={{ color: 'text.secondary' }}>
                        {user.phone}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                        Номер телефону не можна змінити (зверніться до адміністратора)
                      </Typography>
                    </Box>

                    <Divider sx={{ my: 2 }} />
                    <Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        Змінити пароль
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <TextField
                          label="Новий пароль"
                          type={showPassword ? "text" : "password"}
                          value={formData.newPassword}
                          onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                          size="small"
                          sx={{ width: '200px' }}
                          InputProps={{
                            endAdornment: (
                              <InputAdornment position="end">
                                <IconButton
                                  onClick={() => setShowPassword(!showPassword)}
                                  edge="end"
                                >
                                  {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                </IconButton>
                              </InputAdornment>
                            ),
                          }}
                        />
                        {formData.newPassword && formData.newPassword.trim() !== '' && (
                          <>
                            <IconButton
                              color="error"
                              onClick={handleCancelPassword}
                              title="Скасувати"
                            >
                              <CancelIcon />
                            </IconButton>
                            <IconButton
                              color="primary"
                              onClick={handleSavePassword}
                              title="Зберегти пароль"
                            >
                              <SaveIcon />
                            </IconButton>
                          </>
                        )}
                      </Box>
                    </Box>
                  </Box>
               </CardContent>
             </Card>
        </Grid>

            {/* Статус */}
            <Grid 
              item 
              xs={12} 
              md={12}
              sx={{
                display: { xs: cardIndex === 2 ? 'block' : 'none', md: cardIndex === 2 ? 'block' : 'none' },
                transform: { xs: cardIndex === 2 ? 'translateX(0)' : 'translateX(100%)', md: 'none' },
                transition: 'transform 0.3s ease, opacity 0.3s ease',
                opacity: { xs: 1, md: cardIndex === 2 ? 1 : 0 },
                width: '100%'
              }}
            >
              <Card sx={{ width: '100%' }}>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <InfoIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">
                      Статус та інформація
                    </Typography>
                  </Box>

                  <Divider sx={{ mb: 2 }} />

                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        Статус облікового запису
                      </Typography>
                      <Chip
                        label={user.active ? 'Активний' : 'Неактивний'}
                        color={user.active ? 'success' : 'default'}
                        size="small"
                        sx={{ mt: 0.5 }}
                      />
                    </Box>

                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        Роль в системі
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
                        {resolveUserRoles(user).map((roleName) => (
                          <Chip
                            key={roleName}
                            label={getRoleDisplayName(roleName)}
                            color={getRoleChipColor(roleName)}
                            size="small"
                          />
                        ))}
                      </Box>
                    </Box>

                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        Дата реєстрації
                      </Typography>
                      <Typography variant="body1">
                        {formatDate(user.createdAt, {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        })}
                      </Typography>
                    </Box>

                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        ID користувача
                      </Typography>
                      <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                        {user._id}
                      </Typography>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>

        {/* Загальний блок вибору періоду - показується тільки для фінансових секцій */}
        {cardIndex === 1 && (
          <Grid item xs={12} md={12}>
            <Card sx={{ width: '100%', mb: 2 }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <PaymentIcon sx={{ mr: 1 }} />
                  <Typography variant="h6">
                    Вибір періоду
                  </Typography>
                </Box>

                <Divider sx={{ mb: 2 }} />

                {isClient && (
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                  <FormControl size="small" sx={{ minWidth: 80 }}>
                    <InputLabel>Рік</InputLabel>
                    <Select
                      value={selectedYear || ''}
                      label="Рік"
                      onChange={(e) => setSelectedYear(Number(e.target.value) || null)}
                    >
                      {years.map((year) => (
                        <MenuItem key={year} value={year}>
                          {year}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel>Місяць</InputLabel>
                    <Select
                      value={selectedMonth || ''}
                      label="Місяць"
                      onChange={(e) => setSelectedMonth(Number(e.target.value) || null)}
                    >
                      {[
                        'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
                        'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
                      ]
                        .map((month, index) => {
                          const monthNumber = index + 1;
                          // Якщо обрано поточний рік, показуємо тільки місяці до поточного включно
                          if (selectedYear === currentYear && monthNumber > currentMonth) {
                            return null;
                          }
                          return (
                            <MenuItem key={monthNumber} value={monthNumber}>
                              {month}
                            </MenuItem>
                          );
                        })
                        .filter(Boolean)}
                    </Select>
                  </FormControl>
                </Box>
                )}
              </CardContent>
            </Card>
          </Grid>
        )}

            {/* Загальні виплати і баланс */}
            <Grid 
              item 
              xs={12} 
              md={12}
              sx={{
                display: { xs: cardIndex === 1 ? 'block' : 'none', md: cardIndex === 1 ? 'block' : 'none' },
                transform: { xs: cardIndex === 1 ? 'translateX(0)' : 'translateX(100%)', md: 'none' },
                transition: 'transform 0.3s ease, opacity 0.3s ease',
                opacity: { xs: 1, md: cardIndex === 1 ? 1 : 0 },
                width: '100%'
              }}
            >
              <Card sx={{ width: '100%', mt: 2, mb: 2 }}>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <PaymentIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">
                      Загальні виплати і баланс
                    </Typography>
                  </Box>

                  <Divider sx={{ mb: 2 }} />

                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {/* Виплати протягом місяця зі ставки */}
                    {payrollData?.userPayroll && (
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Виплати протягом місяця (ставка)
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          {(() => {
                            if (payrollData.userPayroll) {
                              // Використовуємо готові дані з API
                              const receivedAmount = payrollData.userPayroll.receivedAmount || 0;
                              const receivedAmountUSD = payrollData.userPayroll.receivedAmountUSD || 0;
                              const receivedConvertedUAH = payrollData.userPayroll.receivedConvertedUAH || 0;

                              if (receivedAmount > 0 && receivedAmountUSD === 0) {
                                
                                return (
                                  <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                    {formatCurrency(receivedAmount)}
                                  </Typography>
                                );
                              }
                              
                              // Якщо є тільки USD сума (receivedAmount = 0, але є USD платежі)
                              if (receivedAmount === 0 && receivedAmountUSD > 0) {
                                return (
                                  <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                    {formatUSDAmount(receivedAmountUSD)} ({formatCurrency(receivedConvertedUAH)})
                                  </Typography>
                                );
                              }
                              
                              // Якщо є і UAH, і USD суми
                              if (receivedAmount > 0 && receivedAmountUSD > 0) {
                                return (
                                  <>
                                    <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                      {formatCurrency(receivedAmount)}
                                    </Typography>
                                    <Typography variant="body1" sx={{ fontWeight: 'bold', display: 'flex', alignItems: 'center' }}>
                                      +
                                    </Typography>
                                    <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                      {formatUSDAmount(receivedAmountUSD)} ({formatCurrency(receivedConvertedUAH)})
                                    </Typography>
                                  </>
                                );
                              }
                            }
                            
                            // Якщо немає виплат
                            return (
                              <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                0 грн
                              </Typography>
                            );
                          })()}
                        </Box>
                      </Box>
                    )}

                    
                    {/* Виплати протягом місяця (відсоток) */}
                    {percentageData?.userPercentage && (percentageData.userPercentage?.balance || 0) !== 0 && (
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Виплати протягом місяця (відсоток)
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          {/* Виплати з відсотків (USD) */}
                          {percentageData.userPercentage.receivedAmount && percentageData.userPercentage.receivedAmount > 0 ? (
                            <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                              $ {percentageData.userPercentage.receivedAmount.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </Typography>
                          ) : (
                            <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                              $ 0,00
                            </Typography>
                          )}
                        </Box>
                      </Box>
                    )}

                    {/* Загальний баланс зі ставки */}
                    {payrollData?.userPayroll && (
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Баланс (ставка)
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography 
                            variant="h6" 
                            sx={{ 
                              fontWeight: 'bold',
                              color: payrollData.userPayroll.balance > 0 ? 'success.main' : payrollData.userPayroll.balance < 0 ? 'error.main' : 'text.primary'
                            }}
                          >
                            {payrollData.userPayroll.salaryCurrency === 'USD' ? '$ ' : ''}{payrollData.userPayroll.balance?.toLocaleString('uk-UA')}{payrollData.userPayroll.salaryCurrency === 'USD' ? '' : ' грн'}
                          </Typography>
                          {(() => {
                            if (payrollData.userPayroll.salaryCurrency !== 'USD') {
                              const usdAmounts = calculateUSDAmounts(payrollData.userPayroll);
                              if (usdAmounts.balanceUSD !== 0) {
                                return (
                                  <>
                                    <Typography 
                                      variant="h6" 
                                      sx={{ 
                                        fontWeight: 'bold',
                                        color: usdAmounts.balanceUSD < 0 ? 'error.main' : usdAmounts.balanceUSD > 0 ? 'success.main' : 'text.primary',
                                        display: 'flex', 
                                        alignItems: 'center' 
                                      }}
                                    >
                                      +
                                    </Typography>
                                    <Typography
                                      variant="h6"
                                      sx={{
                                        fontWeight: 'bold',
                                        color: usdAmounts.balanceUSD < 0 ? 'error.main' : usdAmounts.balanceUSD > 0 ? 'success.main' : 'text.primary'
                                      }}
                                    >
                                      $ {usdAmounts.balanceUSD.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </Typography>
                                  </>
                                );
                              }
                            }
                            return null;
                          })()}
                        </Box>
                      </Box>
                    )}

                    {/* Загальний баланс з відсотків */}
                    {percentageData?.userPercentage && (percentageData.userPercentage?.balance || 0) !== 0 && (
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Баланс (відсотки)
                        </Typography>
                        <Typography 
                          variant="h6" 
                          sx={{ 
                            fontWeight: 'bold',
                            color: (percentageData.userPercentage?.balance || 0) > 0 ? 'success.main' : (percentageData.userPercentage?.balance || 0) < 0 ? 'error.main' : 'text.primary'
                          }}
                        >
                          $ {(percentageData.userPercentage?.balance || 0)?.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </Typography>
                      </Box>
                    )}

                    {/* Загальний баланс з аукціонів */}
                    {auctionsCumulativeBalance !== 0 && (
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Баланс (аукціони)
                        </Typography>
                        <Typography 
                          variant="h6" 
                          sx={{ 
                            fontWeight: 'bold',
                            color: auctionsCumulativeBalance > 0 ? 'success.main' : auctionsCumulativeBalance < 0 ? 'error.main' : 'text.primary'
                          }}
                        >
                          $ {auctionsCumulativeBalance.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </Typography>
                      </Box>
                    )}

                                      </Box>
                </CardContent>
              </Card>
            </Grid>

            {/* Заробітна плата - показуємо тільки якщо є дані */}
            {payrollData?.userPayroll &&
             payrollData.userPayroll.salaryType &&
             ['fixed', 'daily'].includes(payrollData.userPayroll.salaryType) &&
             (payrollData.userPayroll.salary > 0 || payrollData.userPayroll.salaryUSD > 0) && (
            <Grid 
              item 
              xs={12} 
              md={12}
              sx={{
                display: { xs: cardIndex === 1 ? 'block' : 'none', md: cardIndex === 1 ? 'block' : 'none' },
                transform: { xs: cardIndex === 1 ? 'translateX(0)' : 'translateX(100%)', md: 'none' },
                transition: 'transform 0.3s ease, opacity 0.3s ease',
                opacity: { xs: 1, md: cardIndex === 1 ? 1 : 0 },
                width: '100%'
              }}
            >
              <Card sx={{ width: '100%', mt: 2, mb: 2 }}>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <PaymentIcon sx={{ mr: 1 }} />
                    <Typography variant="h6">
                      Заробітна плата
                    </Typography>
                  </Box>

                  <Divider sx={{ mb: 2 }} />

                  {payrollLoading ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                      <Skeleton variant="rectangular" width="100%" height={200} />
                    </Box>
                  ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Тип оплати
                        </Typography>
                        <Typography variant="body1">
                          {payrollData.userPayroll.salaryType === 'fixed' ? 'Ставка' : 'Денна'}
                        </Typography>
                      </Box>

                      {payrollData.userPayroll.salaryType === 'fixed' ? (
                        <>
                          {(payrollData.userPayroll.salary > 0 || payrollData.userPayroll.salaryUSD > 0) && (
                            <Box>
                              <Typography variant="body2" color="text.secondary">
                                Зарплата
                              </Typography>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                {payrollData.userPayroll.salary > 0 && (
                                  <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                    {payrollData.userPayroll.salary.toLocaleString('uk-UA')} грн
                                  </Typography>
                                )}
                                {payrollData.userPayroll.salary > 0 && payrollData.userPayroll.salaryUSD > 0 && (
                                  <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                    +
                                  </Typography>
                                )}
                                {payrollData.userPayroll.salaryUSD > 0 && (
                                  <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                    $ {payrollData.userPayroll.salaryUSD.toLocaleString('uk-UA')}
                                  </Typography>
                                )}
                              </Box>
                            </Box>
                          )}
                        </>
                      ) : (
                        <>
                          <Box>
                            <Typography variant="body2" color="text.secondary">
                              Годинна ставка
                            </Typography>
                            <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                              {payrollData.userPayroll.salaryCurrency === 'USD' ? '$ ' : ''}{payrollData.userPayroll.hourlyRate?.toLocaleString('uk-UA')}{payrollData.userPayroll.salaryCurrency === 'USD' ? '' : ' грн'}
                            </Typography>
                          </Box>
                          <Box>
                            <Typography variant="body2" color="text.secondary">
                              Відпрацьовано годин
                            </Typography>
                            <Typography variant="body1">
                              {payrollData.userPayroll.workedHours || 0}
                            </Typography>
                          </Box>
                        </>
                      )}

                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Робочих днів у місяці
                        </Typography>
                        <Typography variant="body1">
                          {payrollData.userPayroll.workingDays || 0}
                        </Typography>
                      </Box>

                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Box>
                            <Typography variant="body2" color="text.secondary">
                              Відпрацьовано днів
                            </Typography>
                            <Typography variant="body1">
                              {payrollData.userPayroll.workedDays || 0}
                            </Typography>
                          </Box>
                          {payrollData.userPayroll.markedDates && Object.keys(payrollData.userPayroll.markedDates).length > 0 && (
                            <IconButton
                                size="small"
                                onClick={() => setCalendarDialogOpen(true)}
                                color="primary"
                                title="Переглянути виробничий календар"
                            >
                              <CalendarMonthIcon />
                            </IconButton>
                          )}
                        </Box>
                      </Box>

                      {payrollData.userPayroll.absentDays > 0 && (
                        <Box>
                          <Typography variant="body2" color="text.secondary">
                            Не працював днів
                          </Typography>
                          <Typography variant="body1" color="error">
                            {payrollData.userPayroll.absentDays}
                          </Typography>
                        </Box>
                      )}

                      <Divider />

                      <Box>
                        <Typography variant="body2" color="text.secondary">
                          Нараховано
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          {payrollData.userPayroll.calculatedAmount > 0 && (
                            <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                              {payrollData.userPayroll.salaryCurrency === 'USD' ? '$ ' : ''}{payrollData.userPayroll.calculatedAmount?.toLocaleString('uk-UA')}{payrollData.userPayroll.salaryCurrency === 'USD' ? '' : ' грн'}
                            </Typography>
                          )}
                          {(() => {
                            if (payrollData.userPayroll.salaryCurrency !== 'USD') {
                              const usdAmounts = calculateUSDAmounts(payrollData.userPayroll);
                              if (usdAmounts.calculatedAmountUSD > 0) {
                                return (
                                  <>
                                    {payrollData.userPayroll.calculatedAmount > 0 && (
                                      <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'primary.main', display: 'flex', alignItems: 'center' }}>
                                        +
                                      </Typography>
                                    )}
                                    <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                                      $ {usdAmounts.calculatedAmountUSD.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </Typography>
                                  </>
                                );
                              }
                            }
                            return null;
                          })()}
                        </Box>
                      </Box>

                      {payrollData.userPayroll.payments && payrollData.userPayroll.payments.length > 0 && (
                        <>
                          <Divider />
                          <Box>
                            <Box 
                              sx={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                justifyContent: 'space-between',
                                cursor: 'pointer',
                                mb: collapsedSections.payrollPayments ? 0 : 1
                              }}
                              onClick={() => toggleSection('payrollPayments')}
                            >
                              <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                                Останні виплати
                              </Typography>
                              <IconButton size="small" sx={{ p: 0.5 }}>
                                {collapsedSections.payrollPayments ? <ExpandMoreIcon /> : <ExpandLessIcon />}
                              </IconButton>
                            </Box>
                            {!collapsedSections.payrollPayments && (
                              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                              {payrollData.userPayroll.payments
                                .slice()
                                .sort((a: any, b: any) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime())
                                .map((payment: any, index: number) => {
                                  // Визначаємо валюту виплати
                                  const paymentCurrency = payment.currency || 'UAH';
                                  const isConvertedUSD = payment.originalCurrency === 'USD' && payment.exchangeRate;
                                  
                                  // Розраховуємо USD суму для виплати, якщо вона є (тільки для конвертованих виплат)
                                  let paymentUSD = 0;
                                  if (isConvertedUSD && payrollData.userPayroll.salaryCurrency !== 'USD') {
                                    paymentUSD = payment.amount / payment.exchangeRate;
                                  }
                                  
                                  return (
                                    <Box key={index} sx={{ p: 1, bgcolor: 'background.paper', borderRadius: 1 }}>
                                      {/* Дата, коментар і сума в одному рядку */}
                                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                                        {/* Дата і коментар зліва */}
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                          <Typography variant="body2">
                                            {formatDate(payment.paymentDate, {
                                              year: 'numeric',
                                              month: 'long',
                                              day: 'numeric'
                                            })}
                                          </Typography>
                                          {/* Коментар до виплати під датою */}
                                          {payment.comment && (
                                            <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
                                              {payment.comment}
                                            </Typography>
                                          )}
                                        </Box>
                                        {/* Сума справа */}
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                        {/* Якщо виплата в USD і не конвертована - показуємо в доларах з еквівалентом у гривнях */}
                                        {paymentCurrency === 'USD' && !isConvertedUSD ? (
                                          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                                            $ {payment.amount?.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            {(() => {
                                            // Перевіряємо, чи виплата була в грн, але знімалася з USD
                                            // originalCurrency === 'USD' означає, що виплата була в грн, але знімалася з USD
                                            // isAutoDeducted === true означає автоматичне списання з USD балансу
                                            const isUAHPaymentFromUSD = (payment.originalCurrency === 'USD' || payment.isAutoDeducted === true) && payment.exchangeRate && payment.exchangeRate > 0;
                                            // Отримуємо курс обміну: спочатку з payment, потім з кешу на дату
                                            const paymentDateStr = new Date(payment.paymentDate).toISOString().split('T')[0];
                                            const rate = (payment.exchangeRate && payment.exchangeRate > 0) 
                                              ? payment.exchangeRate 
                                              : exchangeRatesCache[paymentDateStr];
                                            
                                            // Показуємо грн в дужках тільки якщо виплата була в грн, але знімалася з USD
                                            if (isUAHPaymentFromUSD && rate) {
                                              const uahEquivalent = Math.round(payment.amount * rate).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                                              return ` (${uahEquivalent} грн)`;
                                            } else {
                                              // Виплата одразу в USD - не показуємо грн в дужках
                                              return '';
                                            }
                                            })()}
                                          </Typography>
                                        ) : (
                                          <>
                                            {/* Показуємо в гривнях (або в доларах, якщо основна валюта USD) */}
                                            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                                              {payrollData.userPayroll.salaryCurrency === 'USD' ? '$ ' : ''}{payment.amount?.toLocaleString('uk-UA')}{payrollData.userPayroll.salaryCurrency === 'USD' ? '' : ' грн'}
                                            </Typography>
                                            {/* Якщо це конвертована виплата, показуємо оригінальну суму в USD */}
                                            {paymentUSD > 0 && (
                                              <>
                                                <Typography variant="body2" sx={{ fontWeight: 'bold', display: 'flex', alignItems: 'center' }}>
                                                  +
                                                </Typography>
                                                <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                                                  $ {paymentUSD.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </Typography>
                                              </>
                                            )}
                                          </>
                                        )}
                                      </Box>
                                      </Box>
                                    </Box>
                                  );
                                })}
                              </Box>
                            )}
                          </Box>
                        </>
                      )}
                    </Box>
                  )}

                  {/* Повідомлення про відсутність інформації про виплати прибрано */}
                </CardContent>
              </Card>
            </Grid>
            )}

            {/* Секція відсотків - окрема картка */}
            <Grid 
              item 
              xs={12} 
              md={12}
              sx={{
                display: { xs: cardIndex === 1 ? 'block' : 'none', md: cardIndex === 1 ? 'block' : 'none' },
                transform: { xs: cardIndex === 1 ? 'translateX(0)' : 'translateX(100%)', md: 'none' },
                transition: 'transform 0.3s ease, opacity 0.3s ease',
                opacity: { xs: 1, md: cardIndex === 1 ? 1 : 0 },
                width: '100%'
              }}
            >
              {(() => {
                // Перевіряємо наявність даних для відсотків (тільки справжні відсотки, не зарплата)
                const hasPercentageData = percentageData?.userPercentage && (
                  (percentageData.userPercentage.calculatedAmount > 0) || 
                  (percentageData.userPercentage.receivedAmount > 0) || 
                  (percentageData.userPercentage.payments && percentageData.userPercentage.payments.length > 0)
                );
                // Перевіряємо наявність даних про заробіток (не враховуємо нульові значення)
                const hasEarningsData = earningsData?.earnings && (
                  (earningsData.earnings.sum1 > 0 || earningsData.earnings.sum2 > 0)
                );
                const shouldShow = hasPercentageData || hasEarningsData;
                
                // Перевіряємо кеш для поточного користувача/періоду
                const currentPercentageKey = `percentage_${selectedUserId || 'current'}_${selectedYear}_${selectedMonth}`;
                const currentEarningsKey = `earnings_${selectedUserId || 'current'}_${selectedYear}_${selectedMonth}`;
                const hasValidPercentageCache = dataCache[currentPercentageKey];
                const hasValidEarningsCache = dataCache[currentEarningsKey];
                
                // Показуємо блок тільки якщо є дані по відсотках І вони завантажені для поточного користувача/періоду
                return hasPercentageData && hasValidPercentageCache;
              })() && (
                <Card sx={{ width: '100%', mt: 2, mb: 2 }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <PaymentIcon sx={{ mr: 1 }} />
                      <Typography variant="h6">
                        Відсотки
                      </Typography>
                    </Box>

                    <Divider sx={{ mb: 2 }} />

                    {percentageLoading ? (
                      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                        <Skeleton variant="rectangular" width="100%" height={200} />
                      </Box>
                    ) : (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {/* Повідомлення, якщо немає продажів у поточному місяці, але є виплати */}
                        {!(percentageData.userPercentage.calculatedAmount > 0 || 
                          percentageData.userPercentage.receivedAmount > 0 || 
                          (percentageData.userPercentage.payments && percentageData.userPercentage.payments.length > 0)) &&
                          (earningsData?.earnings && (earningsData.earnings.sum1 > 0 || earningsData.earnings.sum2 > 0)) && (
                          <Alert severity="info" sx={{ mb: 2 }}>
                            Є продажі у поточному місяці, але ще немає нарахованих відсотків
                          </Alert>
                        )}
                        
                        {/* Продано на суму */}
                        {earningsData?.earnings && (earningsData.earnings.sum1 > 0 || earningsData.earnings.sum2 > 0) && (
                          <Box>
                            <Typography variant="body2" color="text.secondary">
                              Продано на суму
                            </Typography>
                            <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                              $ {(earningsData.earnings.sum1 + earningsData.earnings.sum2).toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </Typography>
                          </Box>
                        )}

                        {/* Екстра, Нараховано % та Всього в одному рядку */}
                        {((earningsData?.earnings && earningsData.earnings.extra > 0) || (earningsData?.earnings && (earningsData.earnings.percent1Amount > 0 || earningsData.earnings.percent2Amount > 0)) || (earningsData?.earnings && earningsData.earnings.zapobitok > 0)) && (
                          <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                            {earningsData?.earnings && earningsData.earnings.extra > 0 && (
                              <Box sx={{ flex: '1 1 auto', minWidth: '150px' }}>
                                <Typography variant="body2" color="text.secondary">
                                  Екстра
                                </Typography>
                                <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                  $ {earningsData.earnings.extra.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </Typography>
                              </Box>
                            )}

                            {earningsData?.earnings && (earningsData.earnings.percent1Amount > 0 || earningsData.earnings.percent2Amount > 0) && (
                              <Box sx={{ flex: '1 1 auto', minWidth: '150px' }}>
                                <Typography variant="body2" color="text.secondary">
                                  Нараховано %
                                </Typography>
                                <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                  $ {(earningsData.earnings.percent1Amount + earningsData.earnings.percent2Amount).toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </Typography>
                              </Box>
                            )}

                            {earningsData?.earnings && (earningsData.earnings.zapobitok > 0) && (
                              <Box sx={{ flex: '1 1 auto', minWidth: '150px' }}>
                                <Typography variant="body2" color="text.secondary">
                                  Всього
                                </Typography>
                                <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                                  $ {earningsData.earnings.zapobitok.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </Typography>
                              </Box>
                            )}
                          </Box>
                        )}

                        {percentageData.userPercentage.payments && percentageData.userPercentage.payments.length > 0 && (
                          <>
                            <Divider />
                            <Box>
                              <Box 
                                sx={{ 
                                  display: 'flex', 
                                  alignItems: 'center', 
                                  justifyContent: 'space-between',
                                  cursor: 'pointer',
                                  mb: collapsedSections.percentagePayments ? 0 : 1
                                }}
                                onClick={() => toggleSection('percentagePayments')}
                              >
                                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                                  Останні виплати
                                </Typography>
                                <IconButton size="small" sx={{ p: 0.5 }}>
                                  {collapsedSections.percentagePayments ? <ExpandMoreIcon /> : <ExpandLessIcon />}
                                </IconButton>
                              </Box>
                              {!collapsedSections.percentagePayments && (
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                {percentageData.userPercentage.payments
                                  .slice()
                                  .sort((a: any, b: any) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime())
                                  .map((payment: any, index: number) => (
                                    <Box key={index} sx={{ p: 1, bgcolor: 'background.paper', borderRadius: 1 }}>
                                      {/* Дата, коментар і сума в одному рядку */}
                                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                                        {/* Дата і коментар зліва */}
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                          <Typography variant="body2">
                                            {formatDate(payment.paymentDate, {
                                              year: 'numeric',
                                              month: 'long',
                                              day: 'numeric'
                                            })}
                                          </Typography>
                                          {/* Коментар до виплати під датою */}
                                          {payment.comment && (
                                            <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
                                              {payment.comment}
                                            </Typography>
                                          )}
                                        </Box>
                                        {/* Сума справа */}
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                        <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                                          $ {payment.amount?.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                          {(() => {
                                            // Перевіряємо, чи виплата була в грн, але знімалася з USD
                                            // originalCurrency === 'USD' означає, що виплата була в грн, але знімалася з USD
                                            // isAutoDeducted === true означає автоматичне списання з USD балансу
                                            const isUAHPaymentFromUSD = (payment.originalCurrency === 'USD' || payment.isAutoDeducted === true) && payment.exchangeRate && payment.exchangeRate > 0;
                                            // Отримуємо курс обміну: спочатку з payment, потім з кешу на дату
                                            const paymentDateStr = new Date(payment.paymentDate).toISOString().split('T')[0];
                                            const rate = (payment.exchangeRate && payment.exchangeRate > 0) 
                                              ? payment.exchangeRate 
                                              : exchangeRatesCache[paymentDateStr];
                                            
                                            // Показуємо грн в дужках тільки якщо виплата була в грн, але знімалася з USD
                                            if (isUAHPaymentFromUSD && rate) {
                                              const uahEquivalent = Math.round(payment.amount * rate).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                                              return ` (${uahEquivalent} грн)`;
                                            } else {
                                              // Виплата одразу в USD - не показуємо грн в дужках
                                              return '';
                                            }
                                            })()}
                                        </Typography>
                                      </Box>
                                      </Box>
                                    </Box>
                                  )
                                )}
                                </Box>
                              )}
                            </Box>
                          </>
                        )}
                      </Box>
                    )}
                  </CardContent>
                </Card>
              )}
            </Grid>

            {/* Секція аукціонів - окрема картка */}
            <Grid 
              item 
              xs={12} 
              md={12}
              sx={{
                display: { xs: cardIndex === 1 ? 'block' : 'none', md: cardIndex === 1 ? 'block' : 'none' },
                transform: { xs: cardIndex === 1 ? 'translateX(0)' : 'translateX(100%)', md: 'none' },
                transition: 'transform 0.3s ease, opacity 0.3s ease',
                opacity: { xs: 1, md: cardIndex === 1 ? 1 : 0 },
                width: '100%'
              }}
            >
              {/* Показуємо блок тільки якщо є дані про аукціони або відновлені авто */}
              {!auctionsLoading && !restoredLoading && 
                (() => {
                  const hasAuctionsData = auctionsData?.totalRewardAmount > 0 || auctionsData?.count > 0;
                  const hasRestoredData = restoredData?.totalRewardAmount > 0 || restoredData?.count > 0;
                  const shouldShow = hasAuctionsData || hasRestoredData;
                  
                  // Додаткова перевірка: переконуємося, що дані завантажені для поточного користувача/періоду
                  const currentAuctionsKey = `auctions_${selectedUserId || 'current'}_${selectedYear}_${selectedMonth}`;
                  const currentRestoredKey = `restored_${selectedUserId || 'current'}_${selectedYear}_${selectedMonth}`;
                  const hasValidAuctionsCache = dataCache[currentAuctionsKey];
                  const hasValidRestoredCache = dataCache[currentRestoredKey];
                  
                  // Показуємо блок тільки якщо є дані І вони завантажені для поточного користувача/періоду
                  return shouldShow && (hasValidAuctionsCache || hasValidRestoredCache);
                })() && (
                <Card sx={{ width: '100%', mt: 2, mb: 2 }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <GavelIcon sx={{ mr: 1 }} />
                      <Typography variant="h6">
                        Аукціони
                      </Typography>
                    </Box>

                    <Divider sx={{ mb: 2 }} />

                    {(auctionsLoading || restoredLoading) ? (
                      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                        <Skeleton variant="rectangular" width="100%" height={200} />
                      </Box>
                    ) : (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {/* Дані з /auctions */}
                        {auctionsData && (auctionsData.totalRewardAmount > 0 || auctionsData.count > 0) && (
                          <Box>
                            <Typography variant="body2" color="text.secondary">
                              На розбірку
                            </Typography>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                              <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                $ {auctionsData.totalRewardAmount.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </Typography>
                              <Typography variant="body2" color="text.secondary">
                                ({auctionsData.count} {getCarWord(auctionsData.count)})
                              </Typography>
                            </Box>
                          </Box>
                        )}

                        {/* Дані з /restored */}
                        {restoredData && (restoredData.totalRewardAmount > 0 || restoredData.count > 0) && (
                          <Box>
                            <Typography variant="body2" color="text.secondary">
                              На відновлення
                            </Typography>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                              <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                                $ {restoredData.totalRewardAmount.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </Typography>
                              <Typography variant="body2" color="text.secondary">
                                ({restoredData.count} {getCarWord(restoredData.count)})
                              </Typography>
                            </Box>
                          </Box>
                        )}

                        {/* Загальна сума */}
                        {(auctionsData?.totalRewardAmount > 0 || restoredData?.totalRewardAmount > 0) && (
                          <>
                            <Divider />
                            <Box>
                              <Typography variant="body2" color="text.secondary">
                                Всього
                              </Typography>
                              <Typography 
                                variant="h6" 
                                sx={{ 
                                  fontWeight: 'bold',
                                  color: 'primary.main'
                                }}
                              >
                                $ {((auctionsData?.totalRewardAmount || 0) + (restoredData?.totalRewardAmount || 0)).toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </Typography>
                            </Box>
                          </>
                        )}
                      </Box>
                    )}
                  </CardContent>
                </Card>
              )}
            </Grid>
          </Grid>
        </Box>
      </Box>
      </Container>

      {/* Діалог календаря відмічених днів */}
      <Dialog
        open={calendarDialogOpen}
        onClose={(event, reason) => {
          // Не закриваємо при кліку поза діалогом
          if (reason === 'backdropClick') {
            return;
          }
          setCalendarDialogOpen(false);
        }}
        maxWidth={isMobile ? "sm" : "xs"}
        fullWidth={isMobile}
        sx={isMobile ? {
          '& .MuiDialog-container': {
            alignItems: 'center',
            paddingLeft: '8px',
            paddingRight: '8px'
          },
          '& .MuiDialog-paper': {
            margin: 0,
            maxHeight: 'calc(90vh - 32px)',
            width: 'calc(100% - 8px)',
            maxWidth: '500px'
          }
        } : {}}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <CalendarMonthIcon />
                        <Typography variant="h6">Виробничий календар</Typography>
                    </Box>
          <IconButton
            onClick={() => setCalendarDialogOpen(false)}
            size="small"
            sx={{ mt: -1, mr: -1 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {payrollData?.userPayroll && selectedYear && selectedMonth && (() => {
            const year = selectedYear;
            const month = selectedMonth;
            const daysInMonth = new Date(year, month, 0).getDate();
            const firstDayOfWeek = new Date(year, month - 1, 1).getDay();
            const adjustedFirstDay = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1; // Понеділок = 0
            
            const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
            const markedDates: MarkedDates = payrollData.userPayroll.markedDates || {};
            
            return (
              <Box sx={{ pt: 2 }}>
                <Box sx={{ 
                  border: '1px solid divider', 
                  borderRadius: 1, 
                  p: 2,
                  backgroundColor: isDarkMode ? 'action.hover' : '#fafafa'
                }}>
                    {/* Заголовки днів тижня */}
                  <Grid container spacing={0.1} sx={{ mb: 0.2 }}>
                    {weekDays.map((day) => (
                      <Grid 
                        item 
                        xs 
                        key={day} 
                        sx={{ 
                          textAlign: 'center', 
                          maxWidth: '35px', 
                          width: '35px', 
                          flex: '0 0 35px',
                          minWidth: '35px'
                        }}
                      >
                        <Typography 
                          variant="caption" 
                          fontWeight="bold" 
                          color="text.secondary" 
                          sx={{ fontSize: '0.7rem' }}
                        >
                          {day}
                        </Typography>
                      </Grid>
                    ))}
                  </Grid>
                  
                  {/* Дні місяця - розбиті на тижні */}
                  {(() => {
                    const weeks: number[][] = [];
                    let currentWeek: (number | null)[] = [];
                    
                    // Додаємо пусті клітинки для першого тижня
                    for (let i = 0; i < adjustedFirstDay; i++) {
                      currentWeek.push(null);
                    }
                    
                    // Додаємо дні місяця
                    for (let day = 1; day <= daysInMonth; day++) {
                      currentWeek.push(day);
                      
                      // Якщо тиждень заповнений (7 днів), додаємо його до списку тижнів
                      if (currentWeek.length === 7) {
                        weeks.push(currentWeek.filter((d): d is number => d !== null));
                        currentWeek = [];
                      }
                    }
                    
                    // Додаємо останній неповний тиждень, якщо він є
                    if (currentWeek.length > 0) {
                      weeks.push(currentWeek.filter((d): d is number => d !== null));
                    }
                    
                    return weeks.map((week, weekIndex) => (
                      <Grid container spacing={0.1} key={`week-${weekIndex}`} sx={{ mb: 0.2 }}>
                        {/* Пусті клітинки на початку першого тижня */}
                        {weekIndex === 0 && adjustedFirstDay > 0 && Array.from({ length: adjustedFirstDay }).map((_, idx) => (
                          <Grid 
                            item 
                            xs 
                            key={`empty-start-${idx}`} 
                            sx={{ 
                              maxWidth: '35px', 
                              width: '35px', 
                              flex: '0 0 35px',
                              minWidth: '35px'
                            }}
                          >
                            <Box sx={{ width: '35px', height: '35px' }} />
                          </Grid>
                        ))}
                        
                        {/* Дні тижня */}
                        {week.map((day) => {
                          const date = new Date(year, month - 1, day);
                          const dayOfWeek = date.getDay();
                          const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                          const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                          const mark = markedDates[dateStr];
                          
                          return (
                            <Grid 
                              item 
                              xs 
                              key={day} 
                              sx={{ 
                                maxWidth: '35px', 
                                width: '35px', 
                                flex: '0 0 35px',
                                minWidth: '35px'
                              }}
                            >
                              <Box
                                sx={{
                                  minWidth: 0,
                                  width: '35px',
                                  height: '35px',
                                  p: 0,
                                  backgroundColor: markedDates[dateStr]
                                    ? getDateColor(day, month, year, markedDates)
                                    : isWeekend
                                      ? (isDarkMode ? 'rgba(255, 255, 255, 0.08)' : '#f5f5f5')
                                      : (isDarkMode ? 'background.paper' : '#ffffff'),
                                  color: markedDates[dateStr]
                                    ? '#fff'
                                    : isWeekend
                                      ? (isDarkMode ? 'text.secondary' : '#9e9e9e')
                                      : (isDarkMode ? 'text.primary' : '#000'),
                                  border: '1px solid divider',
                                  borderRadius: 1,
                                  fontSize: '0.75rem',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'default',
                                  '&.Mui-disabled': {
                                    backgroundColor: isDarkMode ? 'rgba(255, 255, 255, 0.06)' : '#f5f5f5',
                                    color: isDarkMode ? 'text.secondary' : '#9e9e9e',
                                    borderColor: 'divider'
                                  }
                                }}
                              >
                                {getDateText(day, month, year, markedDates)}
                              </Box>
                            </Grid>
                          );
                        })}
                        
                        {/* Пусті клітинки в кінці останнього тижня */}
                        {weekIndex === weeks.length - 1 && week.length < 7 && Array.from({ length: 7 - week.length }).map((_, idx) => (
                          <Grid 
                            item 
                            xs 
                            key={`empty-end-${idx}`} 
                            sx={{ 
                              maxWidth: '35px', 
                              width: '35px', 
                              flex: '0 0 35px',
                              minWidth: '35px'
                            }}
                          >
                            <Box sx={{ width: '35px', height: '35px' }} />
                          </Grid>
                        ))}
                      </Grid>
                    ));
                  })()}
                </Box>
                
                {/* Легенда */}
                <Box sx={{ mt: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                    <Box sx={{ width: 16, height: 16, backgroundColor: '#4caf50', border: '1px solid divider', borderRadius: 0.5 }} />
                    <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>Працював</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                    <Box sx={{ width: 16, height: 16, backgroundColor: '#ff9800', border: '1px solid divider', borderRadius: 0.5 }} />
                    <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>Пів дня</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                    <Box sx={{ width: 16, height: 16, backgroundColor: '#f44336', border: '1px solid divider', borderRadius: 0.5 }} />
                    <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>Не працював</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                    <Box sx={{ width: 16, height: 16, backgroundColor: isDarkMode ? 'rgba(255, 255, 255, 0.15)' : '#f5f5f5', border: '1px solid divider', borderRadius: 0.5 }} />
                    <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>Вихідний</Typography>
                  </Box>
                </Box>
                
                {/* Підсумок */}
                <Box sx={{ mt: 3, p: 2, backgroundColor: isDarkMode ? 'rgba(25, 118, 210, 0.15)' : '#e3f2fd', borderRadius: 1 }}>
                  <Typography variant="body2" fontWeight="bold" gutterBottom>
                    Підсумок:
                  </Typography>
                  {(() => {
                    // Використовуємо спільну утиліту для розрахунку днів
                    const calculation = calculateDays(markedDates, year, month, true);
                    
                    return (
                      <>
                        <Typography variant="body2">
                          Відпрацьовано днів: <strong>{calculation.workedDays}</strong>
                        </Typography>
                        <Typography variant="body2">
                          Не працював днів: <strong>{calculation.absentDays}</strong>
                        </Typography>
                        <Typography variant="body2">
                          Робочі дні: <strong>{payrollData.userPayroll.workingDays || 0}</strong>
                        </Typography>
                      </>
                    );
                  })()}
                </Box>
              </Box>
            );
          })()}
        </DialogContent>
      </Dialog>

      <VersionFooter />
      </Box>
    </ErrorBoundary>
  );
}




