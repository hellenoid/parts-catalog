'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  TextField,
  MenuItem,
  InputLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Chip,
  Grid,
  CircularProgress,
  Alert,
  Checkbox,
  FormControlLabel,
  Autocomplete,
  Card,
  CardContent,
  Divider,
  useMediaQuery,
  useTheme,
  Tooltip,
  ToggleButton,
  ToggleButtonGroup,
  FormControl,
  Select,
  Fade
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import PaymentIcon from '@mui/icons-material/Payment';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import EventIcon from '@mui/icons-material/Event';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import PeopleIcon from '@mui/icons-material/People';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import CachedIcon from '@mui/icons-material/Cached';
import RefreshIcon from '@mui/icons-material/Refresh';
import SyncIcon from '@mui/icons-material/Sync';
import PrintIcon from '@mui/icons-material/Print';
import { useRouter } from 'next/navigation';
import { useNotificationContext } from '../../contexts/NotificationContext';
import { hasToolAccess } from '../../lib/tools-permissions';
import { formatDate } from '../../lib/date-utils';
import { getDateColor, getDateText, calculateDays, MarkedDates, syncMarkedDatesWithDays } from '../../../lib/calendar-utils';
import {
  SALES_REPORT_WEBSITE_ROW_KEY,
  accumulateWebsiteSplitRowFromItems,
  sumExtraAndPercentPartsFromItems,
} from '../../../lib/sales-calculations';
import { fetchUsers, showNotification } from '../../lib/api';
import { notifyPayrollDataUpdated, subscribePayrollUpdates } from '@/lib/payroll-events';
import VersionFooter from '../../components/VersionFooter';
import UserSelectionDialog from '../../components/UserSelectionDialog';
import ConfirmDialog from '../../components/ConfirmDialog';
import ErrorBoundary from '../../components/ErrorBoundary';

interface User {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  salaryUSD?: number; // Базова USD ставка користувача
}

interface PaymentRecord {
  _id: string;
  amount: number;
  paymentDate: string;
  currency?: 'UAH' | 'USD';
  originalCurrency?: 'UAH' | 'USD';
  exchangeRate?: number;
  comment?: string;
  sourceType?: 'salary' | 'percentage';
  period: {
    year: number;
    month: number;
  };
}

interface UserPayroll {
  userId: string;
  userName: string;
  salaryType: 'fixed' | 'daily';
  salary: number;
  salaryCurrency?: 'UAH' | 'USD';
  salaryUSD?: number;
  hourlyRate?: number;
  workedHours?: number;
  workingDays: number;
  workedDays: number;
  absentDays: number;
  calculatedAmount: number;
  receivedAmount: number;
  balance: number;
  payments: PaymentRecord[];
  isActive: boolean;
  roundToTen?: boolean;
  autoFillDays?: boolean; // Автоматично проставляти дні при настанні поточної дати
  markedDates?: { [date: string]: 'worked' | 'absent' | 'half' }; // Відмічені дати: працював, не працював, пів дня
  previousBalanceUSD?: number; // USD баланс з попереднього місяця
  calculatedAmountUSD?: number; // USD нараховано
  balanceUSD?: number; // USD баланс
  manualPreviousBalance?: number; // Додаткова сума залишку, введена вручну
}

interface AuctionUserPayroll {
  userId: string;
  userName: string;
  auctionsCount: number;
  auctionsReward: number;
  restoredCount: number;
  restoredReward: number;
  totalReward: number;
  previousBalance?: number; // Залишок з попереднього місяця
  manualPreviousBalance?: number; // Додаткова сума залишку, введена вручну
  payments?: any[];
  receivedAmount?: number;
  balance?: number; // Поточний баланс
}

interface PercentageUserPayroll {
  userId: string;
  userName: string;
  calculatedAmount: number; // zapobitok з earnings
  receivedAmount: number;
  balance: number;
  payments: PaymentRecord[];
  isActive: boolean;
  ordersCount?: number;
  percent1Amount?: number;
  percent2Amount?: number;
  extra?: number;
  manualPreviousBalance?: number; // Додаткова сума залишку, введена вручну
}

interface Payroll {
  _id: string;
  year: number;
  month: number;
  users: UserPayroll[];
  percentageUsers?: PercentageUserPayroll[];
  createdAt: string;
  updatedAt: string;
}

const monthNames = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
];

function PayrollPageContent() {
  // Функція для розрахунку receivedAmount з платежів
  const calculateReceivedAmount = (payments: PaymentRecord[]): number => {
    if (!payments || !Array.isArray(payments)) {
      return 0;
    }
    
    return payments.reduce((sum, payment) => {
      const amount = parseFloat(String(payment.amount)) || 0;
      return sum + amount;
    }, 0);
  };


  const router = useRouter();
  const { showNotification } = useNotificationContext();
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === 'dark';
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  // Завантажуємо збережені фільтри з localStorage
  // Використовуємо однакові значення за замовчуванням для сервера та клієнта
  // Використовуємо функцію ініціалізації, щоб уникнути помилок гідратації
  const [selectedYear, setSelectedYear] = useState(() => {
    if (typeof window !== 'undefined') {
      return new Date().getFullYear();
    }
    return 2024; // Фіксоване значення для SSR
  });
  const [selectedMonth, setSelectedMonth] = useState(() => {
    if (typeof window !== 'undefined') {
      return new Date().getMonth() + 1;
    }
    return 1; // Фіксоване значення для SSR
  });
  const [isHydrated, setIsHydrated] = useState(false);
  const [payroll, setPayroll] = useState<Payroll | null>(null);
  const [addUserDialogOpen, setAddUserDialogOpen] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserPayroll | null>(null);
  const [paymentUser, setPaymentUser] = useState<UserPayroll | null>(null);
  const [percentageBalanceDialogOpen, setPercentageBalanceDialogOpen] = useState(false);
  const [editingPercentageUser, setEditingPercentageUser] = useState<PercentageUserPayroll | null>(null);
  const [manualPreviousBalance, setManualPreviousBalance] = useState<string>('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => {
    if (typeof window !== 'undefined') {
      return new Date().toISOString().split('T')[0];
    }
    return '2024-01-01'; // Фіксоване значення для SSR
  });
  const [paymentCurrency, setPaymentCurrency] = useState<'UAH' | 'USD'>('UAH');
  const [exchangeRate, setExchangeRate] = useState<string>(''); // Курс обміну USD до UAH
  const [exchangeRatesCache, setExchangeRatesCache] = useState<{ [date: string]: number }>({}); // Кеш курсів на дати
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
  const [editingPayment, setEditingPayment] = useState<{
    userId: string;
    paymentId: string;
    amount: string;
    date: string;
    currency: 'UAH' | 'USD';
    originalCurrency?: 'USD' | 'UAH';
    exchangeRate?: string;
    isPercentageUser?: boolean;
  } | null>(null);
    const [exchangeRateInput, setExchangeRateInput] = useState<string>('');
  const [multiplePayments, setMultiplePayments] = useState<Array<{amount: string, date: string, currency: 'UAH' | 'USD', comment?: string}>>(() => {
    if (typeof window !== 'undefined') {
      return [{amount: '', date: new Date().toISOString().split('T')[0], currency: 'UAH', comment: ''}];
    }
    return [{amount: '', date: '2024-01-01', currency: 'UAH'}]; // Фіксоване значення для SSR
  });
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
    loading: false
  });
  const [paymentsDetailDialogOpen, setPaymentsDetailDialogOpen] = useState(false);
  const [selectedUserForPayments, setSelectedUserForPayments] = useState<UserPayroll | PercentageUserPayroll | null>(null);
  const [yearlyPaymentsDialogOpen, setYearlyPaymentsDialogOpen] = useState(false);
  const [yearlyPayments, setYearlyPayments] = useState<PaymentRecord[]>([]);
  const [yearlyPaymentsLoading, setYearlyPaymentsLoading] = useState(false);
  const [yearlyPaymentsUserType, setYearlyPaymentsUserType] = useState<'salary' | 'percentage'>('salary');
  const [calendarDialogOpen, setCalendarDialogOpen] = useState(false);
  const [yearlyPaymentsTotal, setYearlyPaymentsTotal] = useState(0);
  const [yearlyPaymentsTotalUAH, setYearlyPaymentsTotalUAH] = useState(0);
  const [yearlyPaymentsTotalUSD, setYearlyPaymentsTotalUSD] = useState(0);
  const [monthlyAccruals, setMonthlyAccruals] = useState<{ [key: string]: { 
    amountUAH: number; 
    amountUSD: number; 
    amountUSDFromSalary?: number; 
    amountUSDFromPercentage?: number;
  } }>({});
  const [yearlyAccrualsTotal, setYearlyAccrualsTotal] = useState(0);
  const [yearlyAccrualsTotalUAH, setYearlyAccrualsTotalUAH] = useState(0);
  const [yearlyAccrualsTotalUSD, setYearlyAccrualsTotalUSD] = useState(0);
  const [monthlyWorkedDays, setMonthlyWorkedDays] = useState<{ [key: string]: number }>({});
  const [yearlyFinalBalance, setYearlyFinalBalance] = useState(0);
  const [yearlyFinalBalanceUAH, setYearlyFinalBalanceUAH] = useState<number | undefined>(undefined);
  const [yearlyFinalBalanceUSD, setYearlyFinalBalanceUSD] = useState<number | undefined>(undefined);
  const [yearlyBalanceAtYearStart, setYearlyBalanceAtYearStart] = useState(0);
  const [yearlyBalanceAtYearStartUAH, setYearlyBalanceAtYearStartUAH] = useState(0);
  const [yearlyBalanceAtYearStartUSD, setYearlyBalanceAtYearStartUSD] = useState(0);
  // Підсумки річного звіту окремо по типах нарахування (ставка / відсоток)
  const [yearlyReport, setYearlyReport] = useState<{
    salary?: {
      openingUAH: number;
      openingUSD: number;
      accrualsUAH: number;
      accrualsUSD: number;
      paymentsUAH: number;
      paymentsUSD: number;
      paymentsCount: number;
      finalUAH: number;
      finalUSD: number;
    } | null;
    percentage?: {
      openingUSD: number;
      accrualsUSD: number;
      paymentsUAH: number;
      paymentsUSD: number;
      paymentsCount: number;
      finalUSD: number;
    } | null;
  } | null>(null);
  const [expandedUsers, setExpandedUsers] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<'salary' | 'percentage' | 'auctions'>('salary'); // Режим перегляду: 'salary' - ставка, 'percentage' - відсоток, 'auctions' - аукціони
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [availableMonths, setAvailableMonths] = useState<Set<number>>(new Set());
  const [yearMonths, setYearMonths] = useState<{ [key: number]: number[] }>({});
  const [earnings, setEarnings] = useState<Array<{
    userId: string;
    userName: string;
    ordersCount: number;
    sum1: number;
    sum2: number;
    extra: number;
    total: number;
    percent1Amount: number;
    percent2Amount: number;
    /** Частина заробітку з угод «Сайт» (сума % #1 + % #2 по позиціях), без колонок % у рядку відповідального */
    websiteSplitPercentSum: number;
    zapobitok: number;
  }>>([]);
  const [earningsLoading, setEarningsLoading] = useState(false);
  const [percentagePayroll, setPercentagePayroll] = useState<PercentageUserPayroll[]>([]);
  const [auctionsPayroll, setAuctionsPayroll] = useState<AuctionUserPayroll[]>([]);
  const [manuallyAddedUsers, setManuallyAddedUsers] = useState<Set<string>>(new Set()); // Користувачі, додані вручну
  const [auctionsLoading, setAuctionsLoading] = useState(false);
  const autoAddedRef = useRef<string>(''); // Відстежуємо, для якого періоду вже виконано автоматичне додавання
  const previousMonthUSDRef = useRef<Record<string, number>>({}); // Кеш USD-залишків з попереднього місяця
  const earningsLoadingRef = useRef<boolean>(false); // Відстежуємо, чи вже виконується завантаження earnings
  const prevWorkedDaysRef = useRef<{userId: string, year: number, month: number, workedDays: number, absentDays: number} | null>(null); // Відстежуємо попередні значення для уникнення нескінченних циклів
  const hasUserEditedCalendarRef = useRef<{userId: string, year: number, month: number} | null>(null); // Відстежуємо, чи користувач вже редагував календар
  const lastFetchedEarningsRef = useRef<{year: number, month: number} | null>(null); // Відстежуємо останній завантажений період
  const isHandlingPayrollEventRef = useRef(false);
  const userAbsenceCache = useRef<Map<string, boolean>>(new Map()); // Кеш для зберігання результатів перевірки відсутності користувачів у попередніх місяцях
  const [userAbsenceStates, setUserAbsenceStates] = useState<Map<string, boolean | null>>(new Map()); // Стан відсутності користувачів для UI
  const [tempPaymentDates, setTempPaymentDates] = useState<{ [index: number]: string }>({}); // Тимчасові значення дат для відкритих календарів

  // Допоміжні функції - визначені на початку для уникнення помилок TypeScript
  const normalizePayrollUserId = (userId: any): string => {
    if (!userId) return '';
    if (typeof userId === 'object' && userId !== null && '_id' in userId) {
      return (userId as any)._id.toString();
    }
    return String(userId);
  };

  /** Гарантує непорожній userName (обов'язкове поле в схемі Payroll) */
  const resolveUserName = (userId: any, ...fallbacks: Array<string | undefined | null>): string => {
    for (const value of fallbacks) {
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }
    const id = normalizePayrollUserId(userId);
    const fromUsers = users.find((u) => normalizePayrollUserId(u._id) === id);
    if (fromUsers?.name?.trim()) {
      return fromUsers.name.trim();
    }
    return id ? `User_${id}` : 'Unknown';
  };

  const mergePayrollState = (prev: Payroll | null, next: Payroll | null): Payroll | null => {
    if (!next) return null;
    
    // Обробка users (працівники зі ставкою)
    let mergedUsers = next.users;
    if (next.users && Array.isArray(next.users)) {
      const prevUsersMap = new Map<string, UserPayroll>();
      if (prev?.users) {
        prev.users.forEach((u) => {
          prevUsersMap.set(normalizePayrollUserId(u.userId), u);
        });
      }

      mergedUsers = next.users.map((u) => {
        const id = normalizePayrollUserId(u.userId);
        const prevUser = prevUsersMap.get(id);
        const previousBalanceUSD =
          u.previousBalanceUSD ??
          prevUser?.previousBalanceUSD ??
          previousMonthUSDRef.current[id] ??
          0;

        if (previousBalanceUSD !== 0) {
          previousMonthUSDRef.current[id] = previousBalanceUSD;
        }

        return { ...u, previousBalanceUSD };
      });
    }

    // Обробка percentageUsers (працівники з відсотком)
    let mergedPercentageUsers = next.percentageUsers;
    if (next.percentageUsers && Array.isArray(next.percentageUsers)) {
      const prevPercentageUsersMap = new Map<string, PercentageUserPayroll>();
      if (prev?.percentageUsers) {
        prev.percentageUsers.forEach((u) => {
          prevPercentageUsersMap.set(normalizePayrollUserId(u.userId), u);
        });
      }

      mergedPercentageUsers = next.percentageUsers.map((u) => {
        const id = normalizePayrollUserId(u.userId);
        const prevUser = prevPercentageUsersMap.get(id);
        
        // Зберігаємо важливі поля з попереднього стану, якщо вони відсутні в новому
        return {
          ...u,
          manualPreviousBalance: u.manualPreviousBalance ?? prevUser?.manualPreviousBalance ?? 0,
          balance: u.balance ?? prevUser?.balance ?? 0
        };
      });
    }

    return { 
      ...next, 
      users: mergedUsers,
      percentageUsers: mergedPercentageUsers
    };
  };

  const updatePayrollFromApi = (newPayroll: Payroll | null, options?: { notify?: boolean }) => {
    setPayroll((prev) => mergePayrollState(prev, newPayroll));
    
    if (options?.notify !== false && typeof window !== 'undefined' && newPayroll) {
      notifyPayrollDataUpdated(newPayroll.year, newPayroll.month);
    }
  };

  const getWorkingDays = (year: number, month: number): number => {
    const daysInMonth = new Date(year, month, 0).getDate();
    let workingDays = 0;
    
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month - 1, day);
      const dayOfWeek = date.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        workingDays++;
      }
    }
    
    return workingDays;
  };

  const getExchangeRateForDate = async (date: Date | string, rateType: 'buy' | 'sell' = 'sell'): Promise<number | null> => {
    try {
      const dateObj = typeof date === 'string' ? new Date(date) : date;
      const dateStr = dateObj.toISOString().split('T')[0];
      
      const response = await fetch(`/api/currency-rates?date=${dateStr}&rateType=${rateType}`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        // API повертає об'єкт з rates, де rates.USD містить курс відповідного типу
        return data.rates?.USD || null;
      }
      
      return null;
    } catch (error) {
      console.error('Error fetching exchange rate:', error);
      return null;
    }
  };

  const checkUserAbsentInPreviousMonth = async (userIdOrObj: any): Promise<boolean> => {
    try {
      // Отримуємо попередній місяць
      let previousMonth = selectedMonth - 1;
      let previousYear = selectedYear;
      
      if (previousMonth === 0) {
        previousMonth = 12;
        previousYear = selectedYear - 1;
      }
      
      // Normalize userId (accepts string id, ObjectId-like, or populated user object)
      let userId = '';
      if (!userIdOrObj) {
        userId = '';
      } else if (typeof userIdOrObj === 'string') {
        userId = userIdOrObj;
      } else if (typeof userIdOrObj === 'object') {
        userId = String(userIdOrObj._id || userIdOrObj.id || userIdOrObj.userId || userIdOrObj.toString());
      } else {
        userId = String(userIdOrObj);
      }

      const response = await fetch(`/api/payroll/user-absence?year=${previousYear}&month=${previousMonth}&userId=${encodeURIComponent(userId)}`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        return data.isAbsent || false;
      }
      
      return false;
    } catch (error) {
      console.error('Error checking user absence:', error);
      return false;
    }
  };

  const loadAvailableYearsAndMonths = async () => {
    try {
      const response = await fetch('/api/payroll/available-periods', {
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        setAvailableYears(data.years || []);
        setAvailableMonths(new Set(data.months || []));
        setYearMonths(data.yearMonths || {});
      }
    } catch (error) {
      console.error('Error loading available periods:', error);
    }
  };

  const handleAddPercentageUsers = async (passedSelectedUsers?: any[]) => {
    const usersToProcess = passedSelectedUsers || selectedUsers;
    if (usersToProcess.length === 0) {
      showNotification('Виберіть хоча б одного користувача', 'warning');
      return;
    }

    try {
      setSaving(true);
      
      const response = await fetch('/api/payroll/percentage/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          users: usersToProcess
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setPercentagePayroll(data.percentageUsers || []);
        setSelectedUsers([]);
        setAddUserDialogOpen(false);
        showNotification(`Додано ${usersToProcess.length} ${usersToProcess.length === 1 ? 'працівника' : usersToProcess.length < 5 ? 'працівників' : 'працівників'} з відсотком`, 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка додавання працівників', 'error');
      }
    } catch (error) {
      showNotification('Помилка додавання працівників', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Рік починається з 2022 і автоматично додаються наступні
  // Використовуємо useMemo для уникнення hydration помилок
  // Використовуємо функцію для отримання поточного року, щоб уникнути помилок гідратації
  const getCurrentYear = () => {
    if (typeof window !== 'undefined') {
      return new Date().getFullYear();
    }
    return 2024; // Фіксоване значення для SSR
  };
  const getCurrentMonth = () => {
    if (typeof window !== 'undefined') {
      return new Date().getMonth() + 1;
    }
    return 1;
  };
  const currentYear = getCurrentYear();
  const currentMonth = getCurrentMonth();

  /** Період ще не настав (майбутній рік/місяць) */
  const isFuturePeriod = (year: number, month: number) => {
    // Якщо рік майбутній - завжди майбутній
    if (year > currentYear) return true;
    // Якщо рік минулий - ніколи не майбутній
    if (year < currentYear) return false;
    // Якщо рік поточний, перевіряємо місяць
    if (month > currentMonth) return true;
    return false;
  };

  /** Можна відкрити період: не майбутній і (є дані або це поточний/наступний місяць для заповнення) */
  const isPeriodSelectable = (year: number, month: number) => {
    if (isFuturePeriod(year, month)) return false;
    if (year === currentYear && month === currentMonth) return true;
    const monthsForYear = yearMonths[year] || [];
    return monthsForYear.includes(month);
  };

  const findAdjacentSelectablePeriod = (year: number, month: number, direction: -1 | 1) => {
    let y = year;
    let m = month + direction;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }

    // Шукаємо найближчий дозволений період у напрямку (макс. 24 кроки — 2 роки)
    for (let i = 0; i < 24; i++) {
      if (isPeriodSelectable(y, m)) {
        return { year: y, month: m };
      }
      m += direction;
      if (m < 1) {
        m = 12;
        y -= 1;
      } else if (m > 12) {
        m = 1;
        y += 1;
      }
      if (y < 2022 || (direction === 1 && isFuturePeriod(y, m))) {
        break;
      }
    }
    return null;
  };

  const canGoPrevPeriod = !!findAdjacentSelectablePeriod(selectedYear, selectedMonth, -1);
  const canGoNextPeriod = !!findAdjacentSelectablePeriod(selectedYear, selectedMonth, 1);
  
  // Використовуємо динамічний список років на основі реальних даних
  // Якщо дані ще не завантажені, використовуємо поточний рік
  // Майбутні роки не показуємо
  const years = React.useMemo(() => {
    if (!isHydrated || availableYears.length === 0) {
      return [currentYear];
    }
    const filtered = availableYears.filter((y) => y <= currentYear);
    if (!filtered.includes(currentYear)) {
      return [...filtered, currentYear].sort((a, b) => b - a);
    }
    return filtered;
  }, [isHydrated, availableYears, currentYear]);
  
  // Завантажуємо значення з localStorage після гідратації
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedYear = localStorage.getItem('payroll_year');
      const savedMonth = localStorage.getItem('payroll_month');
      const savedViewMode = localStorage.getItem('payroll_viewMode');
      if (savedYear) {
        setSelectedYear(parseInt(savedYear));
      }
      if (savedMonth) {
        setSelectedMonth(parseInt(savedMonth));
      }
      if (savedViewMode === 'salary' || savedViewMode === 'percentage') {
        setViewMode(savedViewMode);
      }
      setIsHydrated(true);
    }
  }, []);

  // Зберігаємо значення в localStorage після гідратації
  useEffect(() => {
    if (isHydrated && typeof window !== 'undefined') {
      localStorage.setItem('payroll_year', selectedYear.toString());
      localStorage.setItem('payroll_month', selectedMonth.toString());
    }
  }, [selectedYear, selectedMonth, isHydrated]);

  // Якщо збережений/обраний період майбутній або без даних — повертаємось на поточний місяць
  useEffect(() => {
    if (!isHydrated || Object.keys(yearMonths).length === 0) return;
    if (isPeriodSelectable(selectedYear, selectedMonth)) return;

    if (!isFuturePeriod(currentYear, currentMonth) && isPeriodSelectable(currentYear, currentMonth)) {
      setSelectedYear(currentYear);
      setSelectedMonth(currentMonth);
      return;
    }

    // Шукаємо найближчий минулий заповнений період
    const prev = findAdjacentSelectablePeriod(currentYear, currentMonth, -1);
    if (prev) {
      setSelectedYear(prev.year);
      setSelectedMonth(prev.month);
    } else {
      setSelectedYear(currentYear);
      setSelectedMonth(currentMonth);
    }
  }, [isHydrated, yearMonths, selectedYear, selectedMonth, currentYear, currentMonth]);

  // Окремий useEffect для збереження viewMode
  useEffect(() => {
    if (isHydrated && typeof window !== 'undefined') {
      localStorage.setItem('payroll_viewMode', viewMode);
    }
  }, [viewMode, isHydrated]);

  // useEffect для завантаження даних при зміні режиму
  useEffect(() => {
    if (hasToolAccess(userPermissions, 'payroll') && selectedYear && selectedMonth) {
      if (viewMode === 'auctions') {
        // Очищуємо вручну доданих користувачів при зміні режиму
        setManuallyAddedUsers(new Set());
        fetchAuctionsPayroll();

        // Автоматично додаємо користувачів з даними про аукціони
        setTimeout(() => {
          checkAndAddAuctionUsers();
        }, 1000); // Затримка, щоб дані завантажилися
      }
      // Примусове оновлення для 'percentage' видалено, щоб уникнути затримок при перемиканні вкладок
      // Дані оновлюються через основний useEffect при зміні періоду
    }
  }, [viewMode, selectedYear, selectedMonth, userPermissions]);

  // Функція для автоматичного додавання користувачів з даними про аукціони
  const checkAndAddAuctionUsers = async () => {
    try {
      // Отримуємо дані про аукціони для поточного періоду
      const auctionsResponse = await fetch(`/api/auctions?year=${selectedYear}&month=${selectedMonth}`, {
        credentials: 'include',
      });
      
      const restoredResponse = await fetch(`/api/cars-restored?year=${selectedYear}&month=${selectedMonth}`, {
        credentials: 'include',
      });
      
      if (!auctionsResponse.ok || !restoredResponse.ok) {
        return;
      }
      
      const auctionsData = await auctionsResponse.json();
      const restoredData = await restoredResponse.json();
      
      // Отримуємо унікальних користувачів з даними про аукціони
      const auctionUserIds = new Set<string>();
      if (auctionsData.auctions && Array.isArray(auctionsData.auctions)) {
        auctionsData.auctions.forEach((auction: any) => {
          auctionUserIds.add(auction.userId);
        });
      }
      
      if (restoredData.cars && Array.isArray(restoredData.cars)) {
        restoredData.cars.forEach((car: any) => {
          auctionUserIds.add(car.responsible);
        });
      }
      
      // Отримуємо поточний список користувачів в аукціонах
      const currentAuctionUserIds = new Set(auctionsPayroll.map(u => u.userId));
      
      // Знаходимо користувачів, яких ще немає в списку
      const usersToAdd = Array.from(auctionUserIds).filter(userId => !currentAuctionUserIds.has(userId));
      
      if (usersToAdd.length > 0) {
        console.log('🤖 Автоматичне додавання користувачів з аукціонами:', usersToAdd);
        
        // Отримуємо дані про виплати для розрахунку балансу
        const paymentsResponse = await fetch(`/api/payroll/auctions?year=${selectedYear}&month=${selectedMonth}`, {
          credentials: 'include',
        });
        
        let userPayments: any[] = [];
        if (paymentsResponse.ok) {
          const paymentsData = await paymentsResponse.json();
          userPayments = paymentsData.payments || [];
        }
        
        // Додаємо користувачів до списку з балансом з попереднього місяця
        const newUsersData = await Promise.all(usersToAdd.map(async (userId) => {
          const user = users.find(u => u._id === userId);
          
          // Розраховуємо баланс з попереднього місяця
          let previousBalance = 0;
          let previousPayments: any[] = [];
          
          try {
            // Отримуємо виплати з попереднього місяця
            let prevMonth = selectedMonth - 1;
            let prevYear = selectedYear;
            if (prevMonth === 0) {
              prevMonth = 12;
              prevYear = selectedYear - 1;
            }
            
            const prevPaymentsResponse = await fetch(`/api/payroll/auctions?year=${prevYear}&month=${prevMonth}`, {
              credentials: 'include',
            });
            
            if (prevPaymentsResponse.ok) {
              const prevPaymentsData = await prevPaymentsResponse.json();
              previousPayments = prevPaymentsData.payments || [];
              
              // Розраховуємо загальну суму виплат в попередньому місяці
              const userPrevPayments = previousPayments.filter((p: any) => p.userId === userId);
              const totalPrevPayments = userPrevPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
              
              // Отримуємо загальні нарахування в попередньому місяці
              const prevAuctionsResponse = await fetch(`/api/auctions?year=${prevYear}&month=${prevMonth}`, {
                credentials: 'include',
              });
              
              const prevRestoredResponse = await fetch(`/api/cars-restored?year=${prevYear}&month=${prevMonth}`, {
                credentials: 'include',
              });
              
              if (prevAuctionsResponse.ok && prevRestoredResponse.ok) {
                const prevAuctionsData = await prevAuctionsResponse.json();
                const prevRestoredData = await prevRestoredResponse.json();
                
                let totalPrevRewards = 0;
                
                // Розраховуємо винагороду користувача в попередньому місяці
                if (prevAuctionsData.auctions) {
                  const userPrevAuctions = prevAuctionsData.auctions.filter((a: any) => a.userId === userId);
                  userPrevAuctions.forEach((auction: any) => {
                    totalPrevRewards += auction.rewardAmount || 0;
                  });
                }
                
                if (prevRestoredData.cars) {
                  const userPrevCars = prevRestoredData.cars.filter((car: any) => car.responsible === userId);
                  userPrevCars.forEach((car: any) => {
                    totalPrevRewards += car.rewardAmount || 0;
                  });
                }
                
                // Баланс = нарахування - виплати
                previousBalance = totalPrevRewards - totalPrevPayments;
              }
            }
          } catch (error) {
            console.error('Помилка розрахунку балансу для користувача:', userId, error);
          }
          
          return {
            userId,
            userName: user?.name || 'Невідомий',
            auctionsCount: 0,
            auctionsReward: 0,
            restoredCount: 0,
            restoredReward: 0,
            totalReward: 0,
            previousBalance: previousBalance || 0,
            payments: [],
            receivedAmount: 0,
            balance: previousBalance || 0
          };
        }));
        
        setAuctionsPayroll(prev => [...prev, ...newUsersData]);
        showNotification(`Автоматично додано ${usersToAdd.length} користувач(ів) з даними про аукціони та перенесено баланси з попереднього місяця`, 'success');
      }
      
    } catch (error) {
      console.error('Помилка автоматичного додавання користувачів аукціонів:', error);
    }
  };

  useEffect(() => {
    fetchUserPermissions();
    loadAvailableYearsAndMonths();
  }, []);

  // Функція для очищення всіх кешів
  const clearAllCaches = useCallback(() => {
    console.log('🧹 Очищення всіх кешів...');
    
    // Очищуємо кеш earnings
    lastFetchedEarningsRef.current = null;
    
    // Очищуємо кеш відсутності користувачів
    userAbsenceCache.current.clear();
    setUserAbsenceStates(new Map());
    
    // Очищуємо кеш курсів валют
    setExchangeRatesCache({});
    
    // Очищуємо кеш попередніх робочих днів
    prevWorkedDaysRef.current = null;
    
    // Очищуємо кеш редагування календаря
    hasUserEditedCalendarRef.current = null;
    
    console.log('✅ Всі кеші очищено');
  }, []);

  // ВИДАЛЕНО: Функція checkAndClearStaleCache - більше не потрібна
  // Автоматичні оновлення видалені через проблеми з відображенням виплат

  // Додаємо кнопку для ручного очищення кешу в UI
  const [showCacheControls, setShowCacheControls] = useState(false);

  const handleManualCacheClear = () => {
    console.log('🧹 Ручне очищення кешу користувачем');
    clearAllCaches();
    fetchEarnings(true);
    fetchPayroll();
    showNotification('Кеш очищено, дані оновлено', 'success');
  };

  const handleForceRefresh = () => {
    console.log('🔄 Примусове оновлення всіх даних');
    clearAllCaches();
    fetchEarnings(true);
    fetchPayroll();
    fetchUsers();
    showNotification('Всі дані примусово оновлено', 'success');
  };

  // ВИДАЛЕНО: Автоматичне очищення кешу при фокусі вікна та періодична перевірка
  // Це викликало проблеми з відображенням виплат - вони зникали після автоматичного оновлення
  // Користувач може вручну оновити дані через кнопку, якщо це потрібно

  useEffect(() => {
    if (hasToolAccess(userPermissions, 'payroll')) {
      // Скидаємо стейт попереднього місяця, щоб не було хибних перевірок «вже додані»
      setPayroll(null);
      setPercentagePayroll([]);
      autoAddedRef.current = '';
      fetchUsers();
      fetchPayroll();
      // Скидаємо ref при зміні періоду, щоб дані завантажувалися для нового періоду
      lastFetchedEarningsRef.current = null;
      // Очищуємо всі кеші при зміні періоду для забезпечення свіжості даних
      clearAllCaches();
      // Завантажуємо earnings дані після очищення кешу
      setTimeout(() => {
        fetchEarnings(true);
      }, 100);
    }
  }, [selectedYear, selectedMonth, userPermissions, clearAllCaches]);

  // Слухаємо оновлення продажів/payroll (та сама вкладка та інші вкладки)
  useEffect(() => {
    const unsubscribe = subscribePayrollUpdates(({ year, month }, source) => {
      if (selectedYear !== year || selectedMonth !== month || isHandlingPayrollEventRef.current) {
        return;
      }

      isHandlingPayrollEventRef.current = true;
      lastFetchedEarningsRef.current = null;

      const finish = () => {
        window.setTimeout(() => {
          isHandlingPayrollEventRef.current = false;
        }, 300);
      };

      if (source === 'sales') {
        void fetchPayroll({ silent: true, skipEarningsSync: true }).finally(finish);
        return;
      }

      void fetchPayroll({ silent: true, skipEarningsSync: true }).finally(finish);
    });

    return unsubscribe;
  }, [selectedYear, selectedMonth]);

  // Видаляємо дублюючий useEffect, який може спричиняти рекурсію з fetchPayroll

  // Оновлюємо стани відсутності користувачів при зміні періоду або даних
  useEffect(() => {
    if (percentagePayroll.length > 0) {
      const updateStates = async () => {
        const newStates = new Map<string, boolean | null>();
        
        for (const user of percentagePayroll) {
          let userIdStr = '';
          if (!user?.userId) {
            userIdStr = '';
          } else if (typeof user.userId === 'string') {
            userIdStr = user.userId;
          } else if (typeof user.userId === 'object') {
            userIdStr = String((user.userId as any)._id || (user.userId as any).id || (user.userId as any).userId || (user.userId as any).toString());
          } else {
            userIdStr = String(user.userId);
          }
          const key = `${userIdStr}-${selectedYear}-${selectedMonth}`;
          
          // Перевіряємо кеш спочатку
          if (userAbsenceCache.current.has(key)) {
            newStates.set(userIdStr, userAbsenceCache.current.get(key)!);
          } else {
            // Якщо в кеші немає, встановлюємо null і запускаємо перевірку
            newStates.set(userIdStr, null);
            try {
              const isAbsent = await checkUserAbsentInPreviousMonth(user.userId);
              newStates.set(userIdStr, isAbsent);
              userAbsenceCache.current.set(key, isAbsent);
            } catch (error) {
              console.error('Error checking user absence:', error);
              newStates.set(userIdStr, false);
              userAbsenceCache.current.set(key, false);
            }
          }
        }
        
        setUserAbsenceStates(newStates);
      };
      
      updateStates();
    }
  }, [selectedYear, selectedMonth, percentagePayroll]);

  // Автоматично додаємо активних користувачів з попереднього місяця при зміні періоду
  // АЛЕ тільки якщо обраний місяць є наступним після поточного (не далі)
  // Автоматично проставляємо дні при відкритті календаря
  useEffect(() => {
    if (calendarDialogOpen && editingUser && editingUser.autoFillDays) {
      // Скидаємо прапорець редагування, якщо відкривається календар для іншого користувача/періоду
      const currentKey = `${editingUser.userId}-${selectedYear}-${selectedMonth}`;
      const prevEditKey = hasUserEditedCalendarRef.current ? `${hasUserEditedCalendarRef.current.userId}-${hasUserEditedCalendarRef.current.year}-${hasUserEditedCalendarRef.current.month}` : null;
      if (prevEditKey !== currentKey) {
        hasUserEditedCalendarRef.current = null;
      }
      const year = selectedYear;
      const month = selectedMonth;
      const currentDate = new Date();
      const currentYear = currentDate.getFullYear();
      const currentMonth = currentDate.getMonth() + 1;
      const currentDay = currentDate.getDate();
      
      setEditingUser((prevUser) => {
        if (!prevUser) return prevUser;
        
        const currentMarkedDates = prevUser.markedDates || {};
        const newMarkedDates = { ...currentMarkedDates };
        const daysInMonth = new Date(year, month, 0).getDate();
        
        // Спочатку перевіряємо, чи потрібно синхронізувати markedDates з workedDays/absentDays
        // Якщо markedDates порожній або не відповідає workedDays/absentDays, синхронізуємо
        const markedDatesCount = Object.keys(currentMarkedDates).length;
        const expectedWorkedDays = prevUser.workedDays || 0;
        const expectedAbsentDays = prevUser.absentDays || 0;
        const expectedTotal = expectedWorkedDays + expectedAbsentDays;
        
        // Рахуємо поточні значення з markedDates
        let currentWorkedDays = 0;
        let currentAbsentDays = 0;
        Object.entries(currentMarkedDates).forEach(([dateKey, mark]) => {
          if (mark === 'worked') {
            currentWorkedDays += 1;
          } else if (mark === 'half') {
            currentWorkedDays += 0.5;
            currentAbsentDays += 0.5;
          } else if (mark === 'absent') {
            currentAbsentDays += 1;
          }
        });
        
        // Перевіряємо, чи користувач вже редагував календар для цього періоду
        const currentKey = `${prevUser.userId}-${year}-${month}`;
        const prevEditKey = hasUserEditedCalendarRef.current ? `${hasUserEditedCalendarRef.current.userId}-${hasUserEditedCalendarRef.current.year}-${hasUserEditedCalendarRef.current.month}` : null;
        const hasUserEdited = prevEditKey === currentKey;
        
        // Якщо markedDates порожній або не відповідає workedDays/absentDays, синхронізуємо
        // Але НЕ синхронізуємо, якщо:
        // 1. expectedTotal = 0 (workedDays = 0 і absentDays = 0) - щоб дозволити користувачу відмічати дні вручну
        // 2. markedDates вже містить відмітки (користувач вже редагував календар) - щоб не перезаписувати зміни користувача
        // 3. Користувач вже редагував календар для цього періоду (навіть якщо всі відмітки зняті)
        // Синхронізуємо тільки якщо markedDates порожній, є дані для синхронізації, і користувач ще не редагував
        const needsSync = markedDatesCount === 0 && expectedTotal > 0 && !hasUserEdited;
        
        // Визначаємо до якого дня працювати (для поточного місяця - до поточної дати)
        let maxDayForSync = daysInMonth;
        if (year === currentYear && month === currentMonth) {
          maxDayForSync = currentDay;
        } else if (year > currentYear || (year === currentYear && month > currentMonth)) {
          // Для майбутніх місяців не синхронізуємо
          maxDayForSync = 0;
        }
        
        if (needsSync && maxDayForSync > 0) {
          // Синхронізуємо: розподіляємо workedDays та absentDays на конкретні дати
          // Спочатку очищаємо всі відмітки (крім вручну відмічених вихідних)
          const workingDays: number[] = [];
          for (let d = 1; d <= maxDayForSync; d++) {
            const dateObj = new Date(year, month - 1, d);
            const dayOfWeekNum = dateObj.getDay();
            const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
            
            if (!isWeekend) {
              workingDays.push(d);
            }
          }
          
          // Розподіляємо workedDays та absentDays
          let workedDaysToMark = expectedWorkedDays;
          let absentDaysToMark = expectedAbsentDays;
          
          // Спочатку відмічаємо дні як "worked"
          for (let i = 0; i < workingDays.length && workedDaysToMark > 0; i++) {
            const day = workingDays[i];
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            
            // Перевіряємо, чи день вже відмічений вручну (не перезаписуємо)
            const isAlreadyMarked = currentMarkedDates[dateStr] !== undefined && 
              currentMarkedDates[dateStr] !== null;
            
            if (!isAlreadyMarked) {
              if (workedDaysToMark >= 1) {
                newMarkedDates[dateStr] = 'worked';
                workedDaysToMark -= 1;
              } else if (workedDaysToMark >= 0.5) {
                newMarkedDates[dateStr] = 'half';
                workedDaysToMark -= 0.5;
                absentDaysToMark -= 0.5;
              }
            }
          }
          
          // Потім відмічаємо дні як "absent"
          for (let i = 0; i < workingDays.length && absentDaysToMark > 0; i++) {
            const day = workingDays[i];
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            
            // Перевіряємо, чи день вже відмічений вручну (не перезаписуємо)
            const isAlreadyMarked = currentMarkedDates[dateStr] !== undefined && 
              currentMarkedDates[dateStr] !== null;
            
            if (!isAlreadyMarked && !newMarkedDates[dateStr]) {
              if (absentDaysToMark >= 1) {
                newMarkedDates[dateStr] = 'absent';
                absentDaysToMark -= 1;
              }
            }
          }
        }
        
        // Визначаємо до якого дня проставляти автоматично (тільки для майбутніх/поточних місяців)
        let maxDay = daysInMonth;
        if (year === currentYear && month === currentMonth) {
          maxDay = currentDay;
        } else if (year > currentYear || (year === currentYear && month > currentMonth)) {
          // Для майбутніх місяців не проставляємо автоматично
          maxDay = 0;
        }
        
        // НЕ проставляємо автоматично невідмічені дні як "worked"
        // Невідмічені дні мають вважатись як "absent" (не працював)
        // Це дозволяє користувачу явно відмічати дні, які він працював
        let hasChanges = false;
        // Тільки якщо користувач явно хоче автоматично проставити дні, використовуємо кнопку AutoFixHigh
        // Тут не робимо автоматичного проставлення
        
        // Перераховуємо workedDays та absentDays на основі markedDates
        let workedDaysCount = 0;
        let absentDaysCount = 0;
        
        // Рахуємо відмічені дні
        Object.entries(newMarkedDates).forEach(([dateKey, mark]) => {
          if (mark === 'worked') {
            workedDaysCount += 1;
          } else if (mark === 'half') {
            workedDaysCount += 0.5;
            absentDaysCount += 0.5;
          } else if (mark === 'absent') {
            absentDaysCount += 1;
          }
        });
        
        // Додаємо невідмічені робочі дні до підрахунку absentDays
        // Для поточного місяця невідмічені робочі дні (до поточної дати) вважаються неробочими
        // Для минулих місяців рахуємо всі дні місяця
        const isCurrentMonth = (year === currentYear && month === currentMonth);
        const maxDayForAbsentCount = isCurrentMonth ? currentDay : daysInMonth;
        
        // Рахуємо загальну кількість робочих днів до поточної дати (для поточного місяця) або за весь місяць (для минулих)
        let totalWorkingDaysInPeriod = 0;
        // Рахуємо невідмічені робочі дні для поточного місяця
        let unmarkedWorkingDays = 0;
        
        for (let d = 1; d <= maxDayForAbsentCount; d++) {
          const dateObj = new Date(year, month - 1, d);
          const dayOfWeekNum = dateObj.getDay();
          const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
          
          if (!isWeekend) {
            totalWorkingDaysInPeriod += 1;
            
            // Для поточного місяця рахуємо невідмічені робочі дні
            if (isCurrentMonth) {
              const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
              if (!newMarkedDates[dateStr]) {
                unmarkedWorkingDays += 1;
              }
            }
          }
        }
        
        // Відпрацьовані дні вже підраховані з markedDates
        // Для поточного місяця: невідмічені робочі дні додаються до absentDays
        // Для минулих місяців: відсутні дні = загальна кількість робочих днів - відпрацьовані дні
        // Але тільки якщо це не майбутній місяць
        if (!(year > currentYear || (year === currentYear && month > currentMonth))) {
          if (isCurrentMonth) {
            // Для поточного місяця: додаємо невідмічені робочі дні до absentDays
            absentDaysCount += unmarkedWorkingDays;
          } else {
            // Для минулих місяців: відсутні дні = загальна кількість робочих днів - відпрацьовані дні
            absentDaysCount = Math.max(0, totalWorkingDaysInPeriod - workedDaysCount);
          }
        }
        
        // Оновлюємо тільки якщо є зміни
        if (hasChanges || needsSync) {
          return {
            ...prevUser,
            markedDates: newMarkedDates,
            workedDays: workedDaysCount,
            absentDays: absentDaysCount
          };
        }
        
        return prevUser;
      });
    }
  }, [calendarDialogOpen, editingUser?.userId, editingUser?.workedDays, editingUser?.absentDays, selectedYear, selectedMonth]);

  // Оновлюємо значення manualPreviousBalance при відкритті діалогу
  useEffect(() => {
    if (percentageBalanceDialogOpen && editingPercentageUser) {
      // Отримуємо актуальне значення з percentagePayroll
      const currentUser = percentagePayroll.find((u) => {
        let uId: string;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else {
          uId = String(u.userId || '');
        }
        let editUserId: string;
        if (typeof editingPercentageUser.userId === 'object' && editingPercentageUser.userId !== null && '_id' in editingPercentageUser.userId) {
          editUserId = (editingPercentageUser.userId as any)._id.toString();
        } else {
          editUserId = String(editingPercentageUser.userId || '');
        }
        return uId === editUserId;
      });
      
      const balanceValue = currentUser?.manualPreviousBalance ?? editingPercentageUser?.manualPreviousBalance ?? 0;
      setManualPreviousBalance(balanceValue.toString());
    }
  }, [percentageBalanceDialogOpen, editingPercentageUser, percentagePayroll]);

  // Автоматично завантажуємо курс на дату виплати
  useEffect(() => {
    if (!paymentDialogOpen || !paymentUser) return;
    
    // Визначаємо, чи це працівник з відсотком
    const isPercentageUser = !('salaryType' in paymentUser);
    
    // Для працівників з відсотком: завантажуємо курс для UAH виплат (конвертація UAH → USD)
    // Для працівників на ставці: курс НЕ потрібен, API саме визначить конвертацію
    const targetCurrency = isPercentageUser ? 'UAH' : null;
    const paymentsWithTargetCurrency = targetCurrency ? multiplePayments.filter(p => p.currency === targetCurrency && p.date) : [];
    
    // Визначаємо тип курсу: для працівників з відсотком - купівля (buy)
    const rateType = isPercentageUser ? 'buy' : null;
    
    // Для кожної такої виплати завантажуємо курс на її дату
    if (rateType) {
      paymentsWithTargetCurrency.forEach(async (payment) => {
        if (payment.date) {
          const rate = await getExchangeRateForDate(payment.date, rateType);
          if (rate && rate > 0) {
            // Оновлюємо курс, якщо він ще не встановлений або відрізняється
            const currentRate = parseFloat(exchangeRate) || 0;
            if (Math.abs(currentRate - rate) > 0.01) {
              setExchangeRate(rate.toFixed(2));
            }
          }
        }
      });
    }
  }, [multiplePayments, paymentDialogOpen, paymentUser]);

  // Завжди перераховуємо workedDays та absentDays на основі markedDates при відкритті календаря
  useEffect(() => {
    if (calendarDialogOpen && editingUser) {
      const year = selectedYear;
      const month = selectedMonth;
      const currentDate = new Date();
      const currentYear = currentDate.getFullYear();
      const currentMonth = currentDate.getMonth() + 1;
      const currentDay = currentDate.getDate();
      const daysInMonth = new Date(year, month, 0).getDate();
      
      const markedDates = editingUser.markedDates || {};
      
      // Перераховуємо workedDays та absentDays на основі markedDates
      let workedDaysCount = 0;
      let absentDaysCount = 0;
      
      // Рахуємо відмічені дні
      Object.entries(markedDates).forEach(([dateKey, mark]) => {
        if (mark === 'worked') {
          workedDaysCount += 1;
        } else if (mark === 'half') {
          workedDaysCount += 0.5;
          absentDaysCount += 0.5;
        } else if (mark === 'absent') {
          absentDaysCount += 1;
        }
      });
      
      // Рахуємо тільки явно відмічені дні
      // Невідмічені дні не додаються до підрахунку absentDays
      // Користувач має явно відмітити дні, щоб вони враховувалися
      
      // Оновлюємо workedDays та absentDays, якщо вони відрізняються
      // Використовуємо useRef для відстеження попередніх значень, щоб уникнути нескінченних циклів
      const currentKey = `${editingUser.userId}-${year}-${month}`;
      const prevKey = prevWorkedDaysRef.current ? `${prevWorkedDaysRef.current.userId}-${prevWorkedDaysRef.current.year}-${prevWorkedDaysRef.current.month}` : null;
      
      // Перевіряємо, чи це той самий користувач і місяць, і чи значення дійсно змінилися
      if (prevKey !== currentKey || 
          Math.abs(prevWorkedDaysRef.current?.workedDays || 0 - workedDaysCount) > 0.01 || 
          Math.abs(prevWorkedDaysRef.current?.absentDays || 0 - absentDaysCount) > 0.01) {
        
        // Перевіряємо, чи дійсно потрібно оновлювати editingUser
        if (Math.abs(editingUser.workedDays - workedDaysCount) > 0.01 || 
            Math.abs(editingUser.absentDays - absentDaysCount) > 0.01) {
          
          // Оновлюємо ref перед setState
          prevWorkedDaysRef.current = {
            userId: editingUser.userId,
            year: year,
            month: month,
            workedDays: workedDaysCount,
            absentDays: absentDaysCount
          };
          
          setEditingUser((prevUser) => {
            if (!prevUser) return prevUser;
            // Додаткова перевірка, щоб уникнути зайвих оновлень
            if (Math.abs(prevUser.workedDays - workedDaysCount) < 0.01 && 
                Math.abs(prevUser.absentDays - absentDaysCount) < 0.01) {
              return prevUser;
            }
            return {
              ...prevUser,
              workedDays: workedDaysCount,
              absentDays: absentDaysCount
            };
          });
        }
      }
    }
  }, [calendarDialogOpen, editingUser?.userId, editingUser?.markedDates, selectedYear, selectedMonth]);

  useEffect(() => {
    if (hasToolAccess(userPermissions, 'payroll') && !loading) {
      const periodKey = `${selectedYear}-${selectedMonth}`;
      
      // Перевіряємо, чи вже виконувалось автоматичне додавання для цього періоду
      if (autoAddedRef.current === periodKey) {
        return;
      }

      // Не створюємо / не доповнюємо відомості для майбутніх або недоступних періодів
      if (!isPeriodSelectable(selectedYear, selectedMonth)) {
        autoAddedRef.current = periodKey;
        return;
      }
      
      // Перевіряємо, чи обраний місяць є наступним після поточного
      const currentDate = new Date();
      const currentYear = currentDate.getFullYear();
      const currentMonth = currentDate.getMonth() + 1; // getMonth() повертає 0-11
      
      // Обчислюємо наступний місяць від поточного
      let nextMonth = currentMonth + 1;
      let nextYear = currentYear;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear = currentYear + 1;
      }
      
      const checkAndAddActiveUsers = async () => {
        let previousMonth = selectedMonth - 1;
        let previousYear = selectedYear;
        if (previousMonth === 0) {
          previousMonth = 12;
          previousYear = selectedYear - 1;
        }

        try {
          // Спочатку перевіряємо, чи існує поточний місяць.
          // Якщо стейт payroll вже відповідає обраному періоду - використовуємо його,
          // щоб не робити повторний важкий запит
          let currentPayroll = null;
          if (payroll && payroll.year === selectedYear && payroll.month === selectedMonth) {
            currentPayroll = payroll;
          } else {
            const currentResponse = await fetch(`/api/payroll?year=${selectedYear}&month=${selectedMonth}`, {
              credentials: 'include',
            });

            if (currentResponse.ok) {
              const currentData = await currentResponse.json();
              currentPayroll = currentData.payroll;
            }
          }
          
          const prevResponse = await fetch(`/api/payroll?year=${previousYear}&month=${previousMonth}`, {
            credentials: 'include',
          });
          if (prevResponse.ok) {
            const prevData = await prevResponse.json();
            if (prevData.payroll && prevData.payroll.users.length > 0) {
              const activeUsers = prevData.payroll.users.filter((u: UserPayroll) => u.isActive);
              
              // Отримуємо список ID користувачів, які вже є в поточному місяці
              const currentUserIds = (currentPayroll?.users || []).map((u: UserPayroll) => {
                if (typeof u.userId === 'string') {
                  return u.userId;
                } else if (u.userId && typeof u.userId === 'object' && '_id' in u.userId) {
                  return (u.userId as any)._id.toString();
                } else {
                  return String(u.userId);
                }
              });
              
              // Фільтруємо тільки тих активних користувачів, яких ще немає в поточному місяці
              const usersToAdd = activeUsers
                .filter((u: UserPayroll) => {
                  const userId = typeof u.userId === 'string' 
                    ? u.userId 
                    : (u.userId && typeof u.userId === 'object' && '_id' in u.userId 
                      ? (u.userId as any)._id.toString() 
                      : String(u.userId));
                  return !currentUserIds.includes(userId);
                })
                .map((u: UserPayroll) => {
                  const user = users.find(us => {
                    const usId = typeof us._id === 'string' ? us._id : String(us._id);
                    const uId = typeof u.userId === 'string' 
                      ? u.userId 
                      : (u.userId && typeof u.userId === 'object' && '_id' in u.userId 
                        ? (u.userId as any)._id.toString() 
                        : String(u.userId));
                    return usId === uId;
                  });
                  
                  // Нормалізуємо salaryType
                  let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
                  if (u.salaryType) {
                    const salaryTypeStr = String(u.salaryType).trim().toLowerCase();
                    if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                      normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
                    }
                  }
                  
                  // Отримуємо залишок з попереднього місяця
                  const previousBalance = u.balance || 0;
                  
                  // Отримуємо roundToTen з попереднього місяця
                  const roundToTen = u.roundToTen !== undefined ? u.roundToTen : false;
                  
                  return {
                    userId: u.userId,
                    salaryType: normalizedSalaryType,
                    salary: u.salary || 0,
                    salaryCurrency: u.salaryCurrency || 'UAH',
                    salaryUSD: u.salaryUSD || 0,
                    hourlyRate: u.hourlyRate !== undefined && u.hourlyRate !== null ? u.hourlyRate : 0,
                    workedHours: u.workedHours !== undefined && u.workedHours !== null ? u.workedHours : 0,
                    workedDays: 0,
                    absentDays: 0,
                    isActive: true,
                    receivedAmount: 0,
                    payments: [],
                    previousBalance: previousBalance,
                    roundToTen: roundToTen
                  };
                });

              // Якщо користувач вже є в поточному місяці, нічого не робимо
              // Додаємо тільки тих користувачів, яких ще немає
                if (usersToAdd.length > 0) {
                autoAddedRef.current = periodKey; // Позначаємо, що для цього періоду вже виконано додавання
                  handleAddUsersAutomatically(usersToAdd);
              } else {
                autoAddedRef.current = periodKey; // Позначаємо навіть якщо немає користувачів для додавання
                }
            } else {
              autoAddedRef.current = periodKey; // Позначаємо навіть якщо немає попереднього місяця
              }
          } else {
            autoAddedRef.current = periodKey; // Позначаємо навіть якщо немає попереднього місяця
          }
        } catch (error) {
          // Ігноруємо помилку
          console.error('Помилка автоматичного додавання користувачів:', error);
          autoAddedRef.current = periodKey; // Позначаємо навіть при помилці
        }
      };
      
      // Якщо обраний період не є наступним місяцем, перевіряємо чи потрібно додати користувачів
      if (selectedYear !== nextYear || selectedMonth !== nextMonth) {
        // Для поточного місяця або минулих місяців перевіряємо, чи є користувачі
        // Перевірка буде виконана в асинхронній функції нижче
        checkAndAddActiveUsers();
        return;
      }
    }
  }, [selectedYear, selectedMonth, payroll, users, userPermissions, loading]);

  const handleAddUsersAutomatically = async (usersToAdd: any[]) => {
    try {
      const workingDays = getWorkingDays(selectedYear, selectedMonth);

      // ВАЖЛИВО: беремо поточний місяць з API, а не зі стейту React.
      // При зміні місяця стейт ще може містити користувачів попереднього періоду —
      // тоді здається, що «всі вже додані», хоча UI порожній.
      let currentUsers: UserPayroll[] = [];
      // Якщо стейт payroll вже відповідає обраному періоду - використовуємо його,
      // щоб не робити повторний важкий запит
      if (payroll && payroll.year === selectedYear && payroll.month === selectedMonth) {
        currentUsers = payroll.users || [];
      } else {
        try {
          const currentResponse = await fetch(
            `/api/payroll?year=${selectedYear}&month=${selectedMonth}`,
            { credentials: 'include' }
          );
          if (currentResponse.ok) {
            const currentData = await currentResponse.json();
            currentUsers = currentData.payroll?.users || [];
          }
        } catch {
          currentUsers = payroll?.users || [];
        }
      }

      const usersData = usersToAdd.map((u) => {
        const uId = normalizePayrollUserId(u.userId);
        const previousBalance = u.previousBalance || 0;
        const roundToTen = u.roundToTen !== undefined ? u.roundToTen : false;

        return {
          userId: uId || u.userId,
          userName: resolveUserName(u.userId, u.userName),
          salaryType: u.salaryType,
          salary: u.salary,
          salaryCurrency: u.salaryCurrency,
          salaryUSD: u.salaryUSD,
          hourlyRate: u.hourlyRate,
          workedHours: u.workedHours,
          workingDays: workingDays,
          workedDays: 0, // Завжди встановлюємо 0 для відпрацьованих днів при переносі
          absentDays: 0,
          calculatedAmount: 0,
          receivedAmount: 0,
          balance: previousBalance, // Переносимо залишок з попереднього місяця
          previousBalance: previousBalance, // Передаємо previousBalance для бекенду
          payments: [],
          isActive: u.isActive !== undefined ? u.isActive : true,
          roundToTen: roundToTen,
        };
      });

      const currentUserIds = currentUsers.map((u: UserPayroll) => normalizePayrollUserId(u.userId));

      const uniqueUsersToAdd = usersData.filter((u) => {
        const uId = normalizePayrollUserId(u.userId);
        return uId && !currentUserIds.includes(uId);
      });

      if (uniqueUsersToAdd.length === 0) {
        showNotification('Всі користувачі вже додані', 'info');
        return;
      }

      const response = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          users: uniqueUsersToAdd,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        updatePayrollFromApi(data.payroll);
        showNotification(
          `Автоматично додано ${uniqueUsersToAdd.length} активних користувачів з попереднього місяця`,
          'success'
        );
      } else {
        const error = await response.json().catch(() => ({}));
        showNotification(error.error || 'Помилка додавання користувачів', 'error');
      }
    } catch (error) {
      console.error('Помилка автоматичного додавання користувачів:', error);
      showNotification('Помилка додавання користувачів', 'error');
    }
  };

  const fetchUserPermissions = async () => {
    try {
      const response = await fetch('/api/users/verify', {
        method: 'GET',
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        setUserPermissions(data.user.permissions);
        
        if (!hasToolAccess(data.user.permissions, 'payroll')) {
          router.push('/settings');
          return;
        }
      }
    } catch (error) {
      console.error('Помилка перевірки дозволів:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch('/api/users', {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      }
    } catch (error) {
      console.error('Помилка завантаження користувачів:', error);
    }
  };

  // Не завантажуємо курси автоматично - вони мають бути збережені в БД при створенні виплати
  // Користувач може ввести курс вручну через діалог, якщо він не встановлений

  const fetchPayroll = async (options?: { silent?: boolean; skipEarningsSync?: boolean }) => {
    const silent = options?.silent === true;
    const skipEarningsSync = options?.skipEarningsSync === true;
    console.log('💼 fetchPayroll викликана:', { selectedYear, selectedMonth, silent });
    try {
      if (!silent) {
        setLoading(true);
      }
      previousMonthUSDRef.current = {};
      // Оновлюємо список доступних періодів при кожному завантаженні даних
      await loadAvailableYearsAndMonths();
      const response = await fetch(`/api/payroll?year=${selectedYear}&month=${selectedMonth}`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        // Переконуємося, що salaryType правильно відображається для всіх користувачів
        if (data.payroll && data.payroll.users && Array.isArray(data.payroll.users)) {
          data.payroll.users = data.payroll.users.map((u: any) => {
            // Нормалізуємо salaryType
            let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
            if (u.salaryType) {
              const salaryTypeStr = String(u.salaryType).trim().toLowerCase();
              if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
              }
            }
            
            // Нормалізуємо roundToTen - переконуємося, що це boolean
            const normalizedRoundToTen = u.roundToTen !== undefined ? Boolean(u.roundToTen) : false;
            
            // Нормалізуємо autoFillDays - переконуємося, що це boolean (за замовчуванням true)
            const normalizedAutoFillDays = u.autoFillDays !== undefined ? Boolean(u.autoFillDays) : true;
            
            // Конвертуємо markedDates з Map в об'єкт для frontend
            let markedDatesObj: { [key: string]: string } = {};
            if (u.markedDates) {
              if (u.markedDates instanceof Map) {
                u.markedDates.forEach((value: any, key: any) => {
                  markedDatesObj[String(key)] = String(value);
                });
              } else if (typeof u.markedDates === 'object' && u.markedDates !== null) {
                markedDatesObj = u.markedDates as { [key: string]: string };
              }
            }
            
            // Перераховуємо workedDays та absentDays на основі markedDates
            let recalculatedWorkedDays = 0;
            let recalculatedAbsentDays = 0;
            
            Object.entries(markedDatesObj).forEach(([dateKey, mark]) => {
              if (mark === 'worked') {
                recalculatedWorkedDays += 1;
              } else if (mark === 'half') {
                recalculatedWorkedDays += 0.5;
                recalculatedAbsentDays += 0.5;
              } else if (mark === 'absent') {
                recalculatedAbsentDays += 1;
              }
            });
            
            return {
            ...u,
              salaryType: normalizedSalaryType,
              roundToTen: normalizedRoundToTen,
              autoFillDays: normalizedAutoFillDays,
              markedDates: markedDatesObj,
              workedDays: recalculatedWorkedDays,
              absentDays: recalculatedAbsentDays,
              calculatedAmountUSD: u.calculatedAmountUSD || 0, // Зберігаємо розраховану USD суму
              previousBalanceUSD: u.previousBalanceUSD ?? 0, // Зберігаємо USD баланс з попереднього місяця
              // Браємо receivedAmount з API, бо локальний перерахунок не враховує валюту виплат
              receivedAmount: u.receivedAmount ?? calculateReceivedAmount(u.payments || [])
            };
          });

          data.payroll.users.forEach((u: UserPayroll) => {
            const id = normalizePayrollUserId(u.userId);
            if (u.previousBalanceUSD !== undefined && u.previousBalanceUSD !== null && u.previousBalanceUSD !== 0) {
              previousMonthUSDRef.current[id] = u.previousBalanceUSD;
            }
          });
        }
        
        setPayroll(data.payroll);
        // Оновлюємо percentagePayroll з даних payroll
        if (data.payroll?.percentageUsers) {
          console.log('📊 ЗАВАНТАЖЕННЯ: Знайдено', data.payroll.percentageUsers.length, 'користувачів з відсотками в payroll');
          console.log('👥 Список користувачів:', data.payroll.percentageUsers.map((u: any) => ({
            userName: u.userName,
            userId: u.userId,
            calculatedAmount: u.calculatedAmount,
            balance: u.balance,
            paymentsCount: u.payments?.length || 0,
            manualPreviousBalance: u.manualPreviousBalance || 0
          })));
          // Переконуємося, що manualPreviousBalance правильно завантажується
          const percentageUsers = data.payroll.percentageUsers.map((u: any) => ({
            ...u,
            calculatedAmount: u.calculatedAmount !== undefined && u.calculatedAmount !== null
              ? parseFloat(String(u.calculatedAmount)) || 0
              : 0,
            // Браємо receivedAmount з API, бо локальний перерахунок не враховує валюту виплат
            receivedAmount: u.receivedAmount !== undefined && u.receivedAmount !== null
              ? parseFloat(String(u.receivedAmount)) || 0
              : calculateReceivedAmount(u.payments || []),
            balance: u.balance !== undefined && u.balance !== null
              ? parseFloat(String(u.balance)) || 0
              : 0,
            manualPreviousBalance: u.manualPreviousBalance !== undefined && u.manualPreviousBalance !== null
              ? parseFloat(String(u.manualPreviousBalance)) || 0
              : 0
          }));
          // Фільтруємо користувачів з нульовим балансом
          const filteredUsers = percentageUsers.filter((user: any) => {
            const balance = user.balance || 0;
            return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
          });
          setPercentagePayroll(filteredUsers);
          
          if (!skipEarningsSync) {
            // Завжди синхронізуємо дані з earnings для працівників з відсотковою оплатою
            // щоб переконатися, що calculatedAmount актуальний незалежно від режиму перегляду
            setTimeout(() => {
              fetchEarnings(true);
            }, 100);
          }
        } else {
          setPercentagePayroll([]);
        }
      } else {
        setPayroll(null);
        setPercentagePayroll([]);
      }
    } catch (error) {
      console.error('Помилка завантаження зарплатної відомості:', error);
      showNotification('Помилка завантаження даних', 'error');
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  const fetchEarnings = async (forceRefresh: boolean = false, options?: { silent?: boolean }) => {
    const silent = options?.silent === true;
    console.log('🔍 fetchEarnings викликана:', { 
      forceRefresh, 
      selectedYear, 
      selectedMonth,
      currentlyLoading: earningsLoadingRef.current 
    });
    
    // Перевіряємо, чи вже виконується завантаження
    if (earningsLoadingRef.current) {
      console.log('⏳ Завантаження вже виконується, пропускаємо');
      return;
    }
    
    // ВИДАЛЕНО: Автоматична перевірка свіжості кешу
    // Це викликало проблеми з відображенням виплат
    
    // Перевіряємо, чи дані вже завантажені для цього періоду
    // Але якщо forceRefresh = true, завантажуємо дані
    const lastFetched = lastFetchedEarningsRef.current;
    console.log('📋 Перевірка кешу:', {
      lastFetched,
      selectedYear,
      selectedMonth,
      forceRefresh,
      willSkip: !forceRefresh && lastFetched && lastFetched.year === selectedYear && lastFetched.month === selectedMonth
    });
    
    if (!forceRefresh && lastFetched && 
        lastFetched.year === selectedYear && 
        lastFetched.month === selectedMonth) {
      console.log('🚫 Дані вже завантажені для цього періоду, пропускаємо завантаження');
      // Дані вже завантажені для цього періоду, не завантажуємо знову (якщо не примусове оновлення)
      return;
    }
    
    try {
      earningsLoadingRef.current = true;
      if (!silent) {
        setEarningsLoading(true);
      }
      
      // Завантажуємо дані з /api/sales з пагінацією для отримання всіх записів
      const startDate = new Date(selectedYear, selectedMonth - 1, 1);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(selectedYear, selectedMonth, 0, 23, 59, 59, 999);
      
      let allSales: any[] = [];
      let skip = 0;
      const pageSize = 1000;
      let hasMore = true;
      let maxIterations = 50; // Обмежуємо кількість ітерацій для уникнення нескінченного циклу
      
      for (let iteration = 0; iteration < maxIterations && hasMore; iteration++) {
        const salesResponse = await fetch(
          `/api/sales?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}&limit=${pageSize}&skip=${skip}`,
          {
            method: 'GET',
            credentials: 'include',
          }
        );
        
        if (!salesResponse.ok) {
          throw new Error('Помилка завантаження продажів');
        }
        
        const salesData = await salesResponse.json();
        const sales = salesData.sales || [];
        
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
        
        // Перевіряємо, чи цикл завершився через досягнення ліміту
        if (iteration >= maxIterations - 1 && hasMore) {
          console.warn('⚠️ Досягнуто ліміту ітерацій завантаження продажів (50). Можливо є проблеми з пагінацією.');
          hasMore = false;
        }
      }
      
      console.log(`Завантажено ${allSales.length} продажів для розрахунку зарплати`);
      console.log('📊 ДІАГНОСТИКА SALES:', {
        selectedYear,
        selectedMonth,
        totalSales: allSales.length,
        salesSample: allSales.slice(0, 3).map(s => ({
          id: s._id,
          responsibleUserId: s.responsibleUserId,
          total: s.totalAmount || s.total
        }))
      });
      
      // Завантажуємо активних користувачів
      const usersResponse = await fetch('/api/users/active', {
        method: 'GET',
        credentials: 'include',
      });
      
      let users: any[] = [];
      if (usersResponse.ok) {
        const usersData = await usersResponse.json();
        users = usersData.users || [];
      }
      
      // Обробляємо дані ТОЧНО як у звіті (reportData useMemo)
      const groupedByUser = new Map<string, any>();
      const noResponsibleKey = '__no_responsible__';
      
      // Ініціалізуємо дані для всіх користувачів
      users.forEach((user: any) => {
        groupedByUser.set(user._id, {
          userId: user._id,
          userName: user.name,
          ordersCount: 0,
          sum1: 0,
          sum2: 0,
          extra: 0,
          total: 0,
          percent1Amount: 0,
          percent2Amount: 0,
          websiteSplitPercentSum: 0,
          zapobitok: 0,
        });
      });
      
      // Додаємо запис для замовлень без відповідального
      if (!groupedByUser.has(noResponsibleKey)) {
        groupedByUser.set(noResponsibleKey, {
          userId: noResponsibleKey,
          userName: 'Не обрано',
          ordersCount: 0,
          sum1: 0,
          sum2: 0,
          extra: 0,
          total: 0,
          percent1Amount: 0,
          percent2Amount: 0,
          websiteSplitPercentSum: 0,
          zapobitok: 0,
        });
      }

      groupedByUser.set(SALES_REPORT_WEBSITE_ROW_KEY, {
        userId: SALES_REPORT_WEBSITE_ROW_KEY,
        userName: 'Сайт',
        ordersCount: 0,
        sum1: 0,
        sum2: 0,
        extra: 0,
        total: 0,
        percent1Amount: 0,
        percent2Amount: 0,
        websiteSplitPercentSum: 0,
        zapobitok: 0,
      });
      
      // Обробляємо продажі (узгоджено з SalesReportModal та /api/payroll/earnings)
      allSales.forEach((sale: any) => {
        // Нормалізуємо responsibleUserId (ТОЧНО як у звіті)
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
            const normalizedResponsibleId = responsibleId.trim();
            const foundUser = users.find((u: any) => {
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
          
          const newUserData = {
            userId: responsibleId,
            userName,
            ordersCount: 0,
            sum1: 0,
            sum2: 0,
            extra: 0,
            total: 0,
            percent1Amount: 0,
            percent2Amount: 0,
            websiteSplitPercentSum: 0,
            zapobitok: 0,
          };
          groupedByUser.set(responsibleId, newUserData);
          userData = newUserData;
        }
        
        const data = groupedByUser.get(responsibleId)!;
        const lineItems =
          sale.saleItems?.length > 0
            ? sale.saleItems
            : sale.manualItems?.length > 0
              ? sale.manualItems
              : [];

        if (sale.websiteSalesSplit) {
          const siteData = groupedByUser.get(SALES_REPORT_WEBSITE_ROW_KEY)!;
          siteData.ordersCount += 1;
          accumulateWebsiteSplitRowFromItems(lineItems as any, siteData);
          siteData.total = siteData.sum1 + siteData.sum2;
          siteData.extra = 0;
          siteData.zapobitok = 0;

          const { extraSum, percentSum } = sumExtraAndPercentPartsFromItems(lineItems as any);
          data.extra += extraSum;
          data.websiteSplitPercentSum += percentSum;
          data.total = data.sum1 + data.sum2;
          data.zapobitok =
            data.percent1Amount +
            data.percent2Amount +
            data.extra +
            data.websiteSplitPercentSum;
          return;
        }

        data.ordersCount += 1;
        
        // Обробляємо saleItems (ТОЧНО як у звіті)
        if (sale.saleItems && Array.isArray(sale.saleItems)) {
          sale.saleItems.forEach((item: any) => {
            const price1 = item.price1 ?? item.price ?? 0;
            const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
            data.sum1 += price1 * Math.max(0, effectiveQuantity);
            
            const price2 = item.price2 ?? 0;
            data.sum2 += price2 * Math.max(0, effectiveQuantity);
            
            const priceExtra = item.priceExtra ?? 0;
            data.extra += priceExtra * Math.max(0, effectiveQuantity);
            
            const percentValue = item.pricePercent ?? 7;
            const percent = percentValue / 100;
            data.percent1Amount += price1 * percent * Math.max(0, effectiveQuantity);
            data.percent2Amount += price2 * percent * Math.max(0, effectiveQuantity);
          });
        }
        
        // Якщо saleItems немає або порожнє, використовуємо manualItems (для старих замовлень)
        // Але перевіряємо, щоб не рахувати двічі - ТОЧНО як у звіті "Продажі"
        if ((!sale.saleItems || sale.saleItems.length === 0) && sale.manualItems && Array.isArray(sale.manualItems)) {
          sale.manualItems.forEach((item: any) => {
            const price1 = item.price1 ?? item.price ?? 0;
            const qty = item.quantity || 1;
            data.sum1 += price1 * qty;
            
            const price2 = item.price2 ?? 0;
            data.sum2 += price2 * qty;
            
            const priceExtra = item.priceExtra ?? 0;
            data.extra += priceExtra * qty;
            
            const percentValue = item.pricePercent ?? 7;
            const percent = percentValue / 100;
            data.percent1Amount += price1 * percent * qty;
            data.percent2Amount += price2 * percent * qty;
          });
        }
        
        // Всього = Сума #1 + Сума #2 (без Екстра)
        data.total = data.sum1 + data.sum2;
        
        // Запобіток = % #1 + % #2 + Екстра (+ сума відсотків з угод «Сайт»)
        data.zapobitok =
          data.percent1Amount + data.percent2Amount + data.extra + data.websiteSplitPercentSum;
      });
      
      // Показуємо всіх користувачів з відсотками (навіть без замовлень за поточний місяць)
      const earnings = Array.from(groupedByUser.values()).sort((a, b) => {
        const siteKey = SALES_REPORT_WEBSITE_ROW_KEY;
        if (a.userId === siteKey && b.userId !== siteKey) return -1;
        if (b.userId === siteKey && a.userId !== siteKey) return 1;
        if (a.userId === noResponsibleKey) return 1;
        if (b.userId === noResponsibleKey) return -1;
        return a.userName.localeCompare(b.userName, 'uk');
      });

      // Для сторінки payroll рядок "Сайт" не має відображатись як окремий працівник:
      // він використовується лише для розрахунку частки в заробітку, але не для таблиці працівників.
      const earningsForUi = earnings.filter((e: any) => e?.userId !== SALES_REPORT_WEBSITE_ROW_KEY);

      setEarnings(earningsForUi);
      
      console.log('📊 ДІАГНОСТИКА EARNINGS:', {
        totalEarnings: earningsForUi.length,
        earningsSample: earningsForUi
          .filter(
            (e: any) =>
              e &&
              e.userId &&
              e.userId !== '__no_responsible__' &&
              e.userId !== SALES_REPORT_WEBSITE_ROW_KEY
          )
          .slice(0, 3)
          .map((e) => ({
          userId: e.userId,
          userName: e.userName,
          ordersCount: e.ordersCount,
          zapobitok: e.zapobitok
        }))
      });
      
      // Автоматично синхронізуємо та зберігаємо працівників з відсотком у базу даних
      // Отримуємо поточний payroll
      const currentPayrollResponse = await fetch(`/api/payroll?year=${selectedYear}&month=${selectedMonth}`, {
        credentials: 'include',
      });
      
      let currentPayroll: Payroll | null = null;
      if (currentPayrollResponse.ok) {
        const payrollData = await currentPayrollResponse.json();
        currentPayroll = payrollData.payroll;
      }
      
      console.log('📊 ДІАГНОСТИКА PAYROLL:', {
        hasPayroll: !!currentPayroll,
        percentageUsersCount: currentPayroll?.percentageUsers?.length || 0,
        percentageUsersSample: currentPayroll?.percentageUsers?.slice(0, 3).map(u => ({
          userId: u.userId,
          userName: u.userName,
          paymentsCount: u.payments?.length || 0,
          receivedAmount: u.receivedAmount || 0,
          manualBalance: u.manualPreviousBalance || 0
        })) || []
      });
        
        // Якщо немає earnings, видаляємо тільки тих працівників з відсотком, у яких немає жодних даних (виплат, manualPreviousBalance, receivedAmount)
        if (!earnings || earnings.length === 0) {
          console.log('⚠️ EARNINGS ПОРІДНІ - перевіряємо працівників для видалення');
          
          // ДОДАТКОВИЙ ЗАХИСТ: перевіряємо, чи є взагалі якісь виплати в системі за цей місяць
          const hasAnyPayments = currentPayroll?.percentageUsers?.some((u: PercentageUserPayroll) => 
            u.payments && u.payments.length > 0
          ) || false;
          
          if (hasAnyPayments) {
            console.log('🛡️ ЗАХИСТ ВИПЛАТ: є виплати в системі, не видаляємо працівників навіть без earnings');
            // Якщо є хоча б одна виплата, не видаляємо нікого
            return;
          }
          
          // Показуємо ВСІХ працівників з відсотками з зарплатної відомості
          if (currentPayroll?.percentageUsers && currentPayroll.percentageUsers.length > 0) {
            console.log('💰 ПОКАЗУЄМО ВСІХ ПРАЦІВНИКІВ З ВІДСОТКАМИ:', currentPayroll.percentageUsers.length);
            console.log('👥 Список користувачів:', currentPayroll.percentageUsers.map(u => ({
              userName: u.userName,
              userId: u.userId,
              calculatedAmount: u.calculatedAmount,
              balance: u.balance,
              paymentsCount: u.payments?.length || 0,
              manualPreviousBalance: u.manualPreviousBalance || 0
            })));
            // Фільтруємо користувачів з нульовим балансом
            const filteredUsers = currentPayroll.percentageUsers.filter((user: any) => {
              const balance = user.balance || 0;
              return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
            });
            setPercentagePayroll(filteredUsers);
          } else {
            console.log('❌ Немає користувачів з відсотками у currentPayroll');
          }
          return;
        }
        
        console.log('✅ EARNINGS Є - синхронізуємо працівників');
        
        // Підготовлюємо дані для синхронізації (currentPayroll вже отримано вище)
        const existingUserIds = (currentPayroll?.percentageUsers || []).map((u: PercentageUserPayroll) => {
          let uId: string;
          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
            uId = (u.userId as any)._id.toString();
          } else {
            uId = String(u.userId || '');
          }
          return uId.trim();
        });
        
        // Отримуємо залишок з попереднього місяця з бази даних
        let previousMonth = selectedMonth - 1;
        let previousYear = selectedYear;
        if (previousMonth === 0) {
          previousMonth = 12;
          previousYear = selectedYear - 1;
        }

        const prevPayrollResponse = await fetch(`/api/payroll?year=${previousYear}&month=${previousMonth}`, {
          credentials: 'include',
        });
        
        let previousPayrollData: any = null;
        if (prevPayrollResponse.ok) {
          const prevData = await prevPayrollResponse.json();
          previousPayrollData = prevData.payroll;
        }

        // Оновлюємо існуючих та додаємо нових працівників
        const usersToSync = earnings.filter(
          (e: any) =>
            e &&
            e.userId &&
            e.userId !== '__no_responsible__' &&
            e.userId !== SALES_REPORT_WEBSITE_ROW_KEY
        ).map((e: any) => {
          const earningUserId = String(e.userId || '').trim();
          
          const existingUser = currentPayroll?.percentageUsers?.find((u: PercentageUserPayroll) => {
            let uId: string;
            if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
              uId = (u.userId as any)._id.toString();
            } else {
              uId = String(u.userId || '');
            }
            return uId.trim() === earningUserId;
          });
          
          // Отримуємо залишок з попереднього місяця для цього користувача
          let previousBalance = 0;
          if (previousPayrollData && previousPayrollData.percentageUsers && Array.isArray(previousPayrollData.percentageUsers)) {
            const previousUserData = previousPayrollData.percentageUsers.find((pu: any) => {
              let puId: string;
              if (!pu.userId) return false;
              if (typeof pu.userId === 'object' && pu.userId !== null && '_id' in pu.userId) {
                puId = (pu.userId as any)._id.toString();
              } else {
                puId = String(pu.userId || '');
              }
              return puId.trim() === earningUserId;
            });
            
            if (previousUserData) {
              previousBalance = previousUserData.balance || 0;
            }
          }
          
          if (existingUser) {
            // Оновлюємо існуючого працівника
            // Зберігаємо manualPreviousBalance з існуючого користувача (не перезаписуємо)
            let manualPrevBalance = 0;
            if (existingUser.manualPreviousBalance !== undefined && existingUser.manualPreviousBalance !== null) {
              if (typeof existingUser.manualPreviousBalance === 'number') {
                manualPrevBalance = existingUser.manualPreviousBalance;
              } else {
                manualPrevBalance = parseFloat(String(existingUser.manualPreviousBalance)) || 0;
              }
            }
            const newCalculatedAmount = e.zapobitok;

            const userName = resolveUserName(e.userId, e.userName, existingUser.userName);

            // Використовуємо залишок з попереднього місяця з бази + manualPreviousBalance + нові нарахування - виплати
            const totalAmount = newCalculatedAmount + previousBalance + manualPrevBalance;
            const newBalance = totalAmount - (existingUser.receivedAmount || 0);

            return {
              userId: e.userId,
              userName,
              calculatedAmount: newCalculatedAmount,
              receivedAmount: existingUser.receivedAmount,
              balance: newBalance,
              payments: existingUser.payments,
              isActive: existingUser.isActive,
              ordersCount: e.ordersCount,
              percent1Amount: e.percent1Amount,
              percent2Amount: e.percent2Amount,
              extra: e.extra,
              manualPreviousBalance: manualPrevBalance // Зберігаємо існуюче значення
            };
          } else {
            // Додаємо нового працівника
            // Використовуємо залишок з попереднього місяця + нові нарахування
            const totalAmount = e.zapobitok + previousBalance;

            const userName = resolveUserName(e.userId, e.userName);

            return {
              userId: e.userId,
              userName,
              calculatedAmount: e.zapobitok,
              receivedAmount: 0,
              balance: totalAmount,
              payments: [],
              isActive: true,
              ordersCount: e.ordersCount,
              percent1Amount: e.percent1Amount,
              percent2Amount: e.percent2Amount,
              extra: e.extra,
              manualPreviousBalance: 0
            };
          }
        });
        
        // Визначаємо, яких працівників потрібно видалити (яких немає в earnings)
        const earningsUserIds = earnings
          .filter(
            (e: any) =>
              e &&
              e.userId &&
              e.userId !== '__no_responsible__' &&
              e.userId !== SALES_REPORT_WEBSITE_ROW_KEY
          )
          .map((e: any) => String(e.userId || '').trim());
        console.log('🔄 СИНХРОНІЗАЦІЯ З EARNINGS:', {
          earningsUserIds,
          currentPayrollUsers: currentPayroll?.percentageUsers?.map(u => ({
            userId: u.userId,
            userName: u.userName
          })) || []
        });
        
        const usersToRemove = (currentPayroll?.percentageUsers || []).filter((u: PercentageUserPayroll) => {
          let uId: string;
          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
            uId = (u.userId as any)._id.toString();
          } else {
            uId = String(u.userId || '');
          }
          const normalizedUId = uId.trim();
          
          // Не видаляємо, якщо є виплати, manualPreviousBalance або receivedAmount
          const hasPayments = u.payments && u.payments.length > 0;
          const hasManualBalance = (u.manualPreviousBalance || 0) > 0;
          const hasReceivedAmount = (u.receivedAmount || 0) > 0;
          
          // Видаляємо тільки якщо немає в earnings і немає виплат/балансу
          return !earningsUserIds.includes(normalizedUId) && !hasPayments && !hasManualBalance && !hasReceivedAmount;
        });
        
        // Видаляємо працівників, яких немає в earnings
        if (usersToRemove.length > 0) {
          for (const user of usersToRemove) {
            const userId = typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId
              ? (user.userId as any)._id.toString()
              : String(user.userId || '');
            
            try {
              await fetch(`/api/payroll/percentage?year=${selectedYear}&month=${selectedMonth}&userId=${userId}`, {
                method: 'DELETE',
                credentials: 'include',
              });
            } catch (error) {
              console.error('Помилка видалення працівника:', error);
            }
          }
        }
        
        // Зберігаємо у базу даних
        if (usersToSync.length > 0) {
          const syncResponse = await fetch('/api/payroll/percentage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              year: selectedYear,
              month: selectedMonth,
              users: usersToSync.map((u: PercentageUserPayroll) => ({
                userId: u.userId,
                userName: resolveUserName(u.userId, u.userName),
                calculatedAmount: u.calculatedAmount,
                receivedAmount: u.receivedAmount,
                payments: u.payments,
                isActive: u.isActive,
                ordersCount: u.ordersCount,
                percent1Amount: u.percent1Amount,
                percent2Amount: u.percent2Amount,
                extra: u.extra,
                // Важливо: передаємо manualPreviousBalance тільки якщо воно явно встановлено
                // Якщо воно 0, не передаємо, щоб не перезаписати існуюче значення в базі
                manualPreviousBalance: u.manualPreviousBalance !== undefined && u.manualPreviousBalance !== null
                  ? (typeof u.manualPreviousBalance === 'number' 
                      ? u.manualPreviousBalance 
                      : parseFloat(String(u.manualPreviousBalance)) || 0)
                  : undefined
              }))
            }),
          });
          
          if (syncResponse.ok) {
            const syncData = await syncResponse.json();
            if (syncData.payroll) {
              updatePayrollFromApi(syncData.payroll, { notify: false });
              
              if (syncData.payroll.percentageUsers) {
                // Переконуємося, що manualPreviousBalance правильно завантажується
                const updatedUsers = syncData.payroll.percentageUsers.map((u: any) => ({
                  ...u,
                  manualPreviousBalance: u.manualPreviousBalance !== undefined && u.manualPreviousBalance !== null
                    ? parseFloat(u.manualPreviousBalance) || 0
                    : 0
                }));
                // Фільтруємо користувачів з нульовим балансом
                const filteredUsers = updatedUsers.filter((user: any) => {
                  const balance = user.balance || 0;
                  return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
                });
                setPercentagePayroll(filteredUsers);
              }
            }
          } else {
            console.error('Failed to save to payroll, response status:', syncResponse.status);
            const errorText = await syncResponse.text();
            console.error('Error response:', errorText);
            // Якщо синхронізація не вдалася, все одно показуємо дані локально
            // Фільтруємо користувачів з нульовим балансом
            const filteredUsers = usersToSync.filter((user: any) => {
              const balance = user.balance || 0;
              return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
            });
            setPercentagePayroll(filteredUsers);
          }
        } else {
          // Якщо немає даних для синхронізації, просто оновлюємо локальний стан
          // Фільтруємо користувачів з нульовим балансом
          const filteredUsers = usersToSync.filter((user: any) => {
            const balance = user.balance || 0;
            return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
          });
          setPercentagePayroll(filteredUsers);
        }
    } catch (error) {
      console.error('Помилка завантаження заробітку:', error);
      showNotification('Помилка завантаження заробітку', 'error');
      setEarnings([]);
    } finally {
      if (!silent) {
        setEarningsLoading(false);
      }
      earningsLoadingRef.current = false;
      // Зберігаємо інформацію про останнє завантаження (без viewMode, оскільки earnings тепер незалежні від режиму)
      lastFetchedEarningsRef.current = {
        year: selectedYear,
        month: selectedMonth
      };
    }
  };

  const fetchAuctionsPayroll = async () => {
    try {
      setAuctionsLoading(true);
      
      // Завантажуємо дані аукціонів та відновлених авто за обраний період
      const startDate = new Date(selectedYear, selectedMonth - 1, 1);
      const endDate = new Date(selectedYear, selectedMonth, 0, 23, 59, 59, 999);
      
      console.log('🔍 Завантаження даних аукціонів:', {
        selectedYear,
        selectedMonth,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString()
      });
      
      const [auctionsResponse, restoredResponse] = await Promise.all([
        fetch(`/api/auctions/user?userId=all&startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`, {
          method: 'GET',
          credentials: 'include',
        }),
        fetch(`/api/cars-restored/user?userId=all&startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`, {
          method: 'GET',
          credentials: 'include',
        })
      ]);
      
      console.log('📊 Відповіді API:', {
        auctionsOk: auctionsResponse.ok,
        restoredOk: restoredResponse.ok,
        auctionsStatus: auctionsResponse.status,
        restoredStatus: restoredResponse.status
      });
      
      if (!auctionsResponse.ok || !restoredResponse.ok) {
        throw new Error('Помилка завантаження даних аукціонів');
      }
      
      const auctionsData = await auctionsResponse.json();
      const restoredData = await restoredResponse.json();
      
      console.log('📋 Дані з API:', {
        auctionsData: {
          count: auctionsData.count || 0,
          totalReward: auctionsData.totalRewardAmount || 0,
          auctionsLength: auctionsData.auctions?.length || 0
        },
        restoredData: {
          count: restoredData.count || 0,
          totalReward: restoredData.totalRewardAmount || 0,
          carsLength: restoredData.cars?.length || 0
        }
      });
      
      // Групуємо дані за користувачами
      const groupedByUser = new Map();
      
      // Обробляємо аукціони
      if (auctionsData.auctions && Array.isArray(auctionsData.auctions)) {
        auctionsData.auctions.forEach((auction: any) => {
          const userId = auction.userId;
          // Отримуємо ім'я користувача зі списку користувачів
          const user = users.find(u => u._id === userId);
          const userName = user?.name || auction.userName || 'Невідомий';
          
          if (!groupedByUser.has(userId)) {
            groupedByUser.set(userId, {
              userId,
              userName,
              auctionsCount: 0,
              auctionsReward: 0,
              restoredCount: 0,
              restoredReward: 0,
              totalReward: 0
            });
          }
          
          const userData = groupedByUser.get(userId);
          userData.auctionsCount += 1;
          userData.auctionsReward += auction.rewardAmount || 0;
          userData.totalReward += auction.rewardAmount || 0;
        });
      }
      
      // Обробляємо відновлені авто
      if (restoredData.cars && Array.isArray(restoredData.cars)) {
        restoredData.cars.forEach((car: any) => {
          const userId = car.responsible;
          // Отримуємо ім'я користувача зі списку користувачів
          const user = users.find(u => u._id === userId);
          const userName = user?.name || 'Невідомий';
          
          if (!groupedByUser.has(userId)) {
            groupedByUser.set(userId, {
              userId,
              userName,
              auctionsCount: 0,
              auctionsReward: 0,
              restoredCount: 0,
              restoredReward: 0,
              totalReward: 0
            });
          }
          
          const userData = groupedByUser.get(userId);
          userData.restoredCount += 1;
          userData.restoredReward += car.rewardAmount || 0;
          userData.totalReward += car.rewardAmount || 0;
        });
      }
      
      // Перетворюємо Map в масив та сортуємо
      const auctionsDataWithRewards = Array.from(groupedByUser.values())
        .filter(user => user.auctionsCount > 0 || user.restoredCount > 0) // Показуємо користувачів з аукціонами або відновленими авто
        .sort((a, b) => b.totalReward - a.totalReward);
      
      // Додаємо вручну доданих користувачів без даних
      const manuallyAddedUsersList = Array.from(manuallyAddedUsers)
        .filter(userId => !auctionsDataWithRewards.some(u => u.userId === userId))
        .map(userId => {
          const user = users.find(u => u._id === userId);
          return {
            userId,
            userName: user?.name || 'Невідомий',
            auctionsCount: 0,
            auctionsReward: 0,
            restoredCount: 0,
            restoredReward: 0,
            totalReward: 0,
            previousBalance: 0,
            payments: [],
            receivedAmount: 0,
            balance: 0
          };
        });
      
      // Об'єднуємо користувачів з даними та вручну доданих
      const allAuctionsUsers = [...auctionsDataWithRewards, ...manuallyAddedUsersList]
        .sort((a, b) => {
          // Спочатку сортуємо за наявністю даних, потім за винагородою
          const aHasData = a.auctionsCount > 0 || a.restoredCount > 0;
          const bHasData = b.auctionsCount > 0 || b.restoredCount > 0;
          if (aHasData && !bHasData) return -1;
          if (!aHasData && bHasData) return 1;
          return b.totalReward - a.totalReward;
        });
      
      // Отримуємо дані про виплати для поточного місяця
      try {
        const paymentsResponse = await fetch(`/api/payroll/auctions?year=${selectedYear}&month=${selectedMonth}`, {
          credentials: 'include',
        });
        
        if (paymentsResponse.ok) {
          const paymentsData = await paymentsResponse.json();
          const userPayments = paymentsData.payments || [];
          
          // Оновлюємо дані користувачів з виплатами
          const updatedUsers = allAuctionsUsers.map(user => {
            const currentUserPayments = userPayments.filter((p: any) => p.userId === user.userId);
            const totalPayments = currentUserPayments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
            
            // Розраховуємо поточний баланс
            const currentBalance = (user.previousBalance || 0) + (user.totalReward || 0) - totalPayments - (user.receivedAmount || 0);
            
            return {
              ...user,
              payments: currentUserPayments,
              receivedAmount: user.receivedAmount || 0,
              balance: currentBalance
            };
          });
          
          console.log('👥 Згруповані користувачі з виплатами:', {
            totalUsers: groupedByUser.size,
            usersWithData: auctionsDataWithRewards.length,
            manuallyAdded: manuallyAddedUsersList.length,
            totalUsersWithData: updatedUsers.length,
            users: updatedUsers.map(u => ({
              userId: u.userId,
              userName: u.userName,
              auctionsCount: u.auctionsCount,
              restoredCount: u.restoredCount,
              totalReward: u.totalReward,
              previousBalance: u.previousBalance,
              balance: u.balance,
              paymentsCount: u.payments?.length || 0
            }))
          });
          
          setAuctionsPayroll(updatedUsers);
        } else {
          setAuctionsPayroll(allAuctionsUsers);
        }
      } catch (error) {
        console.error('Помилка завантаження виплат аукціонів:', error);
        setAuctionsPayroll(allAuctionsUsers);
      }
      
    } catch (error) {
      console.error('Error fetching auctions payroll:', error);
      showNotification('Помилка завантаження даних аукціонів', 'error');
      setAuctionsPayroll([]);
    } finally {
      setAuctionsLoading(false);
    }
  };

  const handleAddUsers = async (selectedUsers: any[]) => {
    if (selectedUsers.length === 0) {
      showNotification('Виберіть хоча б одного користувача', 'warning');
      return;
    }

    // Якщо режим відсоток, використовуємо handleAddPercentageUsers
    if (viewMode === 'percentage') {
      await handleAddPercentageUsers(selectedUsers);
      return;
    }

    // Якщо режим аукціони, використовуємо handleAddAuctionsUsers
    if (viewMode === 'auctions') {
      await handleAddAuctionsUsers(selectedUsers);
      return;
    }

    try {
      setSaving(true);
      const existingUserIds = (payroll?.users || []).map((u) => normalizePayrollUserId(u.userId));
      const newUsers = selectedUsers
        .filter((u) => !existingUserIds.includes(normalizePayrollUserId(u._id)))
        .map((user) => ({
          userId: user._id,
          salaryType: 'fixed' as 'fixed' | 'daily',
          salary: 0,
          salaryCurrency: 'UAH' as 'UAH' | 'USD',
          salaryUSD: (user as any).salaryUSD || 0, // Використовуємо базову ставку з User
          hourlyRate: 0,
          workedHours: 0,
          workedDays: 0,
          absentDays: 0,
          isActive: true,
          receivedAmount: 0,
          payments: [],
          roundToTen: false
        }));

      // Отримуємо дані з попереднього місяця для нових користувачів
      let previousMonth = selectedMonth - 1;
      let previousYear = selectedYear;
      if (previousMonth === 0) {
        previousMonth = 12;
        previousYear = selectedYear - 1;
      }

      let previousPayroll = null;
      try {
        const prevResponse = await fetch(`/api/payroll?year=${previousYear}&month=${previousMonth}`, {
          credentials: 'include',
        });
        if (prevResponse.ok) {
          const prevData = await prevResponse.json();
          previousPayroll = prevData.payroll;
        }
      } catch (error) {
        // Ігноруємо помилку, якщо попереднього місяця немає
      }

      const updatedUsers = [
        ...(payroll?.users || []),
        ...newUsers.map(u => {
          const user = selectedUsers.find(su => su._id === u.userId);
          
          // Перевіряємо чи є дані з попереднього місяця
          let previousBalance = 0;
          if (previousPayroll) {
            const previousUserData = previousPayroll.users.find(
              (pu: any) => pu.userId.toString() === u.userId
            );
            if (previousUserData) {
              previousBalance = previousUserData.balance || 0;
              // Якщо користувач був активним, переносимо залишок та зарплату
              if (previousUserData.isActive) {
                // Нормалізуємо salaryType
                let prevSalaryType = 'fixed';
                if (previousUserData.salaryType) {
                  const salaryTypeStr = String(previousUserData.salaryType).trim().toLowerCase();
                  if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                    prevSalaryType = salaryTypeStr;
                  }
                }
                u.salaryType = prevSalaryType as 'fixed' | 'daily';
                u.salary = previousUserData.salary || 0;
                u.salaryCurrency = previousUserData.salaryCurrency || 'UAH';
                // Не копіюємо salaryUSD з попереднього місяця - це базова ставка користувача
                // вона має бути в даних користувача, а не переноситися з попереднього місяця
                u.hourlyRate = previousUserData.hourlyRate !== undefined && previousUserData.hourlyRate !== null ? previousUserData.hourlyRate : 0;
                u.workedHours = previousUserData.workedHours !== undefined && previousUserData.workedHours !== null ? previousUserData.workedHours : 0;
                u.receivedAmount = previousUserData.receivedAmount || 0;
                u.payments = previousUserData.payments || [];
                u.roundToTen = previousUserData.roundToTen || false;
              }
            }
          }

          // Нормалізуємо salaryType перед відправкою
          let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
          if (u.salaryType) {
            const salaryTypeStr = String(u.salaryType).trim().toLowerCase();
                  if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
              normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
            }
          }

          return {
            userId: normalizePayrollUserId(u.userId) || u.userId,
            userName: resolveUserName(u.userId, user?.name),
            salaryType: normalizedSalaryType,
            salary: u.salary,
            salaryCurrency: u.salaryCurrency || 'UAH',
            salaryUSD: (user as any).salaryUSD || 0, // Використовуємо базову ставку з User
            hourlyRate: u.hourlyRate !== undefined && u.hourlyRate !== null ? u.hourlyRate : 0,
            workedHours: u.workedHours !== undefined && u.workedHours !== null ? u.workedHours : 0,
            workingDays: getWorkingDays(selectedYear, selectedMonth),
            workedDays: u.workedDays,
            absentDays: u.absentDays,
            calculatedAmount: 0,
            receivedAmount: u.receivedAmount,
            balance: previousBalance,
            payments: u.payments,
            isActive: u.isActive,
            roundToTen: u.roundToTen || false
          };
        })
      ];

      const response = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          users: updatedUsers
        }),
      });

      if (response.ok) {
        const data = await response.json();
        updatePayrollFromApi(data.payroll);
        showNotification(`Додано ${newUsers.length} користувачів`, 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка додавання користувачів', 'error');
      }
    } catch (error) {
      showNotification('Помилка додавання користувачів', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAuctionsUsers = async (selectedUsers: any[]) => {
    if (selectedUsers.length === 0) {
      showNotification('Виберіть хоча б одного користувача', 'warning');
      return;
    }

    try {
      setSaving(true);
      
      console.log('🔍 Додавання користувачів до аукціонів:', {
        selectedUsers: selectedUsers.map(u => ({ _id: u._id, name: u.name })),
        currentAuctionsPayroll: auctionsPayroll.map(u => ({ userId: u.userId, userName: u.userName }))
      });
      
      // Перевіряємо, чи обрані користувачі вже мають дані про аукціони
      const existingUserIds = auctionsPayroll.map(u => u.userId);
      const usersWithAuctionData = selectedUsers.filter(user => 
        existingUserIds.includes(user._id)
      );
      const usersWithoutAuctionData = selectedUsers.filter(user => 
        !existingUserIds.includes(user._id)
      );
      
      console.log('📊 Результати перевірки:', {
        existingUserIds,
        usersWithAuctionData: usersWithAuctionData.map(u => ({ _id: u._id, name: u.name })),
        usersWithoutAuctionData: usersWithoutAuctionData.map(u => ({ _id: u._id, name: u.name }))
      });
      
      // Додаємо користувачів без даних до списку вручну доданих
      if (usersWithoutAuctionData.length > 0) {
        setManuallyAddedUsers(prev => {
          const newSet = new Set(prev);
          usersWithoutAuctionData.forEach(user => newSet.add(user._id));
          return newSet;
        });
      }
      
      if (usersWithAuctionData.length > 0 && usersWithoutAuctionData.length === 0) {
        showNotification(`Всі обрані користувачі (${usersWithAuctionData.length}) вже мають дані про аукціони та відображаються в списку`, 'info');
        return;
      }
      
      // Оновлюємо дані аукціонів, щоб показати актуальний стан
      await fetchAuctionsPayroll();
      
      if (usersWithAuctionData.length > 0) {
        showNotification(`${usersWithAuctionData.length} користувач(ів) вже мають дані про аукціони та відображаються в списку`, 'success');
      }
      
      if (usersWithoutAuctionData.length > 0) {
        showNotification(`${usersWithoutAuctionData.length} користувач(ів) додано до списку. Вони будуть відображатися, коли матимуть дані про аукціони або відновлені авто`, 'success');
      }
      
    } catch (error) {
      console.error('❌ Помилка в handleAddAuctionsUsers:', error);
      showNotification('Помилка додавання користувачів', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEditUser = async () => {
    if (!editingUser) return;

    try {
      setSaving(true);
      
      // Нормалізуємо salaryType перед відправкою
      let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
      if (editingUser.salaryType) {
        const salaryTypeStr = String(editingUser.salaryType).trim().toLowerCase();
                  if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
          normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
        }
      }
      
      const response = await fetch('/api/payroll', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
          body: JSON.stringify({
            year: selectedYear,
            month: selectedMonth,
            userId: String(editingUser.userId), // Переконуємося, що userId - рядок
            updates: {
              salaryType: normalizedSalaryType,
              salary: editingUser.salary,
              salaryCurrency: editingUser.salaryCurrency || 'UAH',
              salaryUSD: editingUser.salaryUSD || 0,
              // Завжди відправляємо hourlyRate та workedHours
              hourlyRate: editingUser.hourlyRate !== undefined && editingUser.hourlyRate !== null ? editingUser.hourlyRate : 0,
              workedHours: editingUser.workedHours !== undefined && editingUser.workedHours !== null ? editingUser.workedHours : 0,
              workedDays: editingUser.workedDays,
              absentDays: editingUser.absentDays,
              isActive: editingUser.isActive,
              roundToTen: editingUser.roundToTen || false,
              autoFillDays: editingUser.autoFillDays !== undefined ? editingUser.autoFillDays : true,
              markedDates: editingUser.markedDates || {}
            }
          }),
      });

      if (response.ok) {
        const data = await response.json();
        
        // Перевіряємо, чи salaryType правильно повернувся
        if (data.payroll && data.payroll.users) {
          // Нормалізуємо дані перед встановленням
          data.payroll.users = data.payroll.users.map((u: any) => {
            let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
            if (u.salaryType) {
              const salaryTypeStr = String(u.salaryType).trim().toLowerCase();
              if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
              }
            }
            return {
              ...u,
              salaryType: normalizedSalaryType,
              // Браємо receivedAmount з API, бо локальний перерахунок не враховує валюту виплат
              receivedAmount: u.receivedAmount ?? calculateReceivedAmount(u.payments || [])
            };
          });
          
          const updatedUser = data.payroll.users.find((u: any) => {
            let uId: string;
            if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
              uId = (u.userId as any)._id.toString();
            } else {
              uId = String(u.userId || '');
            }
            return uId === String(editingUser.userId);
          });
          
          if (updatedUser) {
            // Оновлюємо editingUser, щоб roundToTen та markedDates відображалися правильно
            if (editDialogOpen && editingUser) {
              setEditingUser({
                ...editingUser,
                ...updatedUser,
                userId: editingUser.userId, // Зберігаємо поточний userId
                salaryType: normalizedSalaryType,
                markedDates: updatedUser.markedDates || editingUser.markedDates || {}
              });
            }
          }
        }
        
        // Оновлюємо стан з даними, які повернув сервер
        updatePayrollFromApi(data.payroll);
        
        // Дані вже оновлені через updatePayrollFromApi вище
        // Перевантаження не потрібне, оскільки сервер повертає актуальні дані
        
        // Закриваємо діалог
        setEditDialogOpen(false);
        setEditingUser(null);
        
        showNotification('Дані оновлено успішно', 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка оновлення даних', 'error');
      }
    } catch (error) {
      showNotification('Помилка оновлення даних', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPayment = async () => {
    console.log('🚀 handleAddPayment called:', {
      paymentUserExists: !!paymentUser,
      paymentUserData: paymentUser ? {
        userId: paymentUser.userId,
        hasSalaryType: 'salaryType' in paymentUser,
        salaryType: (paymentUser as any).salaryType,
        paymentsCount: paymentUser.payments?.length || 0
      } : null
    });
    
    if (!paymentUser) {
      showNotification('Користувач не вибрано', 'warning');
      return;
    }

    // Фільтруємо тільки виплати з заповненими сумами
    const validPayments = multiplePayments.filter(p => p.amount && parseFloat(p.amount) > 0);
    
    if (validPayments.length === 0) {
      showNotification('Введіть хоча б одну коректну суму', 'warning');
      return;
    }

    try {
      setSaving(true);
      
      // Нормалізуємо userId - може бути об'єктом після populate
      let normalizedUserId: string;
      if (typeof paymentUser.userId === 'string') {
        normalizedUserId = paymentUser.userId;
      } else if (paymentUser.userId && typeof paymentUser.userId === 'object' && '_id' in paymentUser.userId) {
        normalizedUserId = (paymentUser.userId as any)._id.toString();
      } else {
        normalizedUserId = String(paymentUser.userId);
      }
      
      // Перевіряємо, чи це працівник з відсотком (немає salaryType)
      const isPercentageUser = !('salaryType' in paymentUser);
      
      // Додаємо всі виплати послідовно
      let addedCount = 0;
      
      const rate = parseFloat(exchangeRate) || 0;
      
      for (const payment of validPayments) {
        let amountToSend = parseFloat(payment.amount);
        let finalCurrency = payment.currency;
        let exchangeRateToSend: number | undefined = undefined;
        
        // Визначаємо originalCurrency:
        // originalCurrency === 'USD' означає, що виплата була в грн, але знімалася з USD балансу
        // Якщо виплата в USD і обрано USD (пряма виплата) → originalCurrency не передається
        // Якщо виплата в грн і обрано USD (знімається з USD) → originalCurrency: 'USD'
        let originalCurrencyToSend: 'USD' | 'UAH' | undefined = undefined;
        
        if (isPercentageUser) {
          // Для працівників з відсотком баланс в USD
          // Всі виплати відправляємо в API як USD для коректного віднімання з балансу
          if (payment.currency === 'UAH' && rate > 0) {
            // Конвертуємо UAH в USD для відправки в API
            amountToSend = parseFloat(payment.amount) / rate;
            finalCurrency = 'USD';
            exchangeRateToSend = rate;
            originalCurrencyToSend = 'USD'; // Вказуємо, що виплата була в грн
          } else {
            // Виплата в USD - відправляємо як є
            finalCurrency = 'USD';
            amountToSend = parseFloat(payment.amount);
            // originalCurrency залишається undefined (пряма виплата в USD)
          }
        } else {
          // Для працівників на ставці - нова логіка валютних виплат
          // API саме визначить, з якого балансу списувати і чи потрібна конвертація
          if (payment.currency === 'USD') {
            // Виплата в USD - відправляємо як є, API вирішить:
            // - якщо USD баланс достатній → списує з USD
            // - якщо USD баланс недостатній → списує доступний USD, решту з UAH за курсом Продаж
            finalCurrency = 'USD';
            amountToSend = parseFloat(payment.amount);
            // originalCurrency залишається undefined (пряма виплата в USD)
          } else if (payment.currency === 'UAH') {
            // Виплата в UAH - відправляємо як є, API вирішить:
            // - якщо UAH баланс достатній → списує з UAH
            // - якщо UAH баланс недостатній → списує доступний UAH, решту з USD за курсом Купівля
            finalCurrency = 'UAH';
            amountToSend = parseFloat(payment.amount);
            // originalCurrency залишається undefined
          }
        }
        
        // Використовуємо різні endpoints для працівників на ставці та з відсотком
        const endpoint = isPercentageUser ? '/api/payroll/percentage/payment' : '/api/payroll/payment';
        
        // Визначаємо метод та тіло запиту залежно від того, чи редагуємо існуючий платіж
        const isEditing = editingPayment?.paymentId && validPayments.length === 1;
        const method = isEditing ? 'PUT' : 'POST';
        
        let requestBody: any;
        
        if (isEditing) {
          // Редагування існуючого платежу
          requestBody = {
            year: selectedYear,
            month: selectedMonth,
            userId: editingPayment.userId,
            paymentId: editingPayment.paymentId,
            amount: amountToSend,
            paymentDate: payment.date,
            currency: finalCurrency,
            originalCurrency: editingPayment.originalCurrency,
            exchangeRate: editingPayment.exchangeRate || exchangeRateToSend,
            comment: payment.comment
          };
        } else {
          // Додавання нового платежу
          requestBody = {
            year: selectedYear,
            month: selectedMonth,
            userId: normalizedUserId,
            amount: amountToSend,
            paymentDate: payment.date,
            currency: finalCurrency,
            originalCurrency: originalCurrencyToSend,
            exchangeRate: exchangeRateToSend,
            comment: payment.comment
          };
        }
        
        const response = await fetch(endpoint, {
          method,
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(requestBody),
        });

        if (response.ok) {
          const data = await response.json();
          
          // Збільшуємо лічильник при успішному додаванні
          if (!isEditing) {
            addedCount++;
          }
          
          console.log('🔍 API Response data:', {
            isEditing,
            isPercentageUser,
            hasPayment: !!data.payment,
            paymentId: data.payment?._id,
            paymentData: data.payment,
            hasPayroll: !!data.payroll,
            normalizedUserId,
            addedCount
          });
          
          // Якщо це нова виплата і сервер повернув реальний ID, оновлюємо дані
          if (!isEditing && data.payment && data.payment._id) {
            const realPaymentId = data.payment._id;
            
            console.log('🔄 Syncing payment ID:', {
              realId: realPaymentId,
              amount: amountToSend
            });
            
            // Оновлюємо дані, додаючи новий платіж з реальним ID
            if (isPercentageUser) {
              setPercentagePayroll(prev => 
                prev.map(user => {
                  if (user.userId === normalizedUserId) {
                    const newPayment: PaymentRecord = {
                      _id: realPaymentId,
                      amount: amountToSend,
                      paymentDate: payment.date,
                      currency: finalCurrency,
                      originalCurrency: originalCurrencyToSend,
                      exchangeRate: exchangeRateToSend,
                      comment: payment.comment,
                      period: {
                        year: selectedYear,
                        month: selectedMonth
                      }
                    };
                    
                    const updatedPayments = [...user.payments, newPayment].sort((a, b) => 
                      new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
                    );
                    
                    return {
                      ...user,
                      payments: updatedPayments,
                      receivedAmount: user.receivedAmount + amountToSend,
                      balance: user.balance - amountToSend
                    };
                  }
                  return user;
                })
              );
            } else {
              setPayroll(prev => {
                if (!prev) return prev;
                return {
                  ...prev,
                  users: prev.users.map(user => {
                    if (user.userId === normalizedUserId) {
                      const newPayment: PaymentRecord = {
                        _id: realPaymentId,
                        amount: amountToSend,
                        paymentDate: payment.date,
                        currency: finalCurrency,
                        originalCurrency: originalCurrencyToSend,
                        exchangeRate: exchangeRateToSend,
                        comment: payment.comment,
                        period: {
                          year: selectedYear,
                          month: selectedMonth
                        }
                      };
                      
                      const updatedPayments = [...user.payments, newPayment].sort((a, b) =>
                        new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
                      );

                      // Грн баланс змінюємо тільки для UAH виплат.
                      // Для USD виплат USD баланс перераховується з payments,
                      // а точні значення прийдуть з GET /api/payroll.
                      const isUsdPayment = finalCurrency === 'USD';

                      return {
                        ...user,
                        payments: updatedPayments,
                        receivedAmount: isUsdPayment ? user.receivedAmount : user.receivedAmount + amountToSend,
                        balance: isUsdPayment ? user.balance : user.balance - amountToSend,
                        ...(isUsdPayment && user.balanceUSD !== undefined
                          ? { balanceUSD: (user.balanceUSD || 0) - amountToSend }
                          : {})
                      };
                    }
                    return user;
                  })
                };
              });
            }
          } else if (!isEditing && !isPercentageUser) {
            // Як у режимі «Відсоток»: не додаємо фейкові temp_* id — видалення таких записів не викликало API,
            // тому виплата лишалась у БД і знову з’являлась після оновлення сторінки.
            await fetchPayroll({ silent: true });
          }
          
          if (isEditing) {
            showNotification('Виплату успішно оновлено', 'success');
            
            // Сповіщаємо профіль про оновлення даних при редагуванні виплат
            if (typeof window !== 'undefined') {
              notifyPayrollDataUpdated(selectedYear, selectedMonth);
            }
            
            // Оновлюємо дані відомості лише якщо API повернув відомість за обраний період (інакше перезавантажуємо поточний місяць)
            if (data.payroll) {
              const payrollYear = (data.payroll as any).year;
              const payrollMonth = (data.payroll as any).month;
              if (payrollYear === selectedYear && payrollMonth === selectedMonth) {
                updatePayrollFromApi(data.payroll);
                if (isPercentageUser && data.payroll?.percentageUsers) {
                  // Фільтруємо користувачів з нульовим балансом
                  const filteredUsers = data.payroll.percentageUsers.filter((user: any) => {
                    const balance = user.balance || 0;
                    return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
                  });
                  setPercentagePayroll(filteredUsers);
                }
                // Видаляємо зайвий виклик fetchEarnings - дані вже оновлені в API
              } else {
                await fetchPayroll();
              }
            } else {
              await fetchPayroll();
            }
          } else {
            // Нова виплата - дані вже оновлені вище через синхронізацію ID
            showNotification('Виплату успішно додано', 'success');
          }
        } else {
          const error = await response.json();
          const action = isEditing ? 'оновлення' : 'додавання';
          showNotification(`Помилка ${action} виплати: ${error.error || 'невідома помилка'}`, 'error');
        }
      } // Кінець циклу for
        
      if (addedCount > 0) {
        // Перезавантажуємо відомість через GET /api/payroll, бо локальне оновлення
        // не враховує розділені виплати (USD + UAH) та перераховані баланси
        await fetchPayroll({ silent: true, skipEarningsSync: true });

        // Для однієї виплати повідомлення вже показано в циклі ("Виплату успішно додано")
        if (addedCount > 1) {
          showNotification(`Додано ${addedCount} ${addedCount < 5 ? 'записи' : 'записів'} про отримання коштів`, 'success');
        }

        // Сповіщаємо профіль про оновлення даних при додаванні виплат
        if (typeof window !== 'undefined') {
          notifyPayrollDataUpdated(selectedYear, selectedMonth);
        }
      }
        
      setPaymentDialogOpen(false);
      setPaymentUser(null);
      setEditingPayment(null);
      setMultiplePayments([{amount: '', date: new Date().toISOString().split('T')[0], currency: 'UAH', comment: ''}]);
    } catch (error) {
      showNotification('Помилка додавання записів', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleViewYearlyPayments = async (user: UserPayroll) => {
    try {
      setYearlyPaymentsLoading(true);
      setSelectedUserForPayments(user);
      setYearlyPaymentsUserType('salary');
      setYearlyPaymentsDialogOpen(true);
      
      // Витягуємо userId правильно
      let userIdValue: string;
      if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
        userIdValue = (user.userId as any)._id.toString();
      } else {
        userIdValue = String(user.userId || '');
      }
      
      const response = await fetch(`/api/payroll/yearly-payments?year=${selectedYear}&userId=${userIdValue}`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        setYearlyPayments(data.payments || []);
        setYearlyPaymentsTotal(data.totalAmount || 0);
        setYearlyPaymentsTotalUAH(data.totalPaymentsUAH || 0);
        setYearlyPaymentsTotalUSD(data.totalPaymentsUSD || 0);
        setMonthlyAccruals(data.monthlyAccruals || {});
        setYearlyAccrualsTotal(data.totalAccruals || 0);
        setYearlyAccrualsTotalUAH(data.totalAccrualsUAH || 0);
        setYearlyAccrualsTotalUSD(data.totalAccrualsUSD || 0);
        setMonthlyWorkedDays(data.monthlyWorkedDays || {});
        setYearlyFinalBalance(data.finalBalance || 0);
        setYearlyFinalBalanceUAH(data.finalBalanceUAH);
        setYearlyFinalBalanceUSD(data.finalBalanceUSD);
        setYearlyBalanceAtYearStart(data.balanceAtYearStart || 0);
        setYearlyBalanceAtYearStartUAH(data.balanceAtYearStartUAH || 0);
        setYearlyBalanceAtYearStartUSD(data.balanceAtYearStartUSD || 0);
        setYearlyReport(data.report || null);
      } else {
        showNotification('Помилка завантаження виплат за рік', 'error');
        setYearlyPayments([]);
        setYearlyPaymentsTotal(0);
        setYearlyPaymentsTotalUAH(0);
        setYearlyPaymentsTotalUSD(0);
        setMonthlyAccruals({});
        setYearlyAccrualsTotal(0);
        setYearlyAccrualsTotalUAH(0);
        setYearlyAccrualsTotalUSD(0);
        setMonthlyWorkedDays({});
        setYearlyFinalBalanceUAH(undefined);
        setYearlyFinalBalanceUSD(undefined);
        setYearlyBalanceAtYearStartUAH(0);
        setYearlyBalanceAtYearStartUSD(0);
        setYearlyReport(null);
      }
    } catch (error) {
      console.error('Помилка завантаження виплат за рік:', error);
      showNotification('Помилка завантаження виплат за рік', 'error');
      setYearlyPayments([]);
      setYearlyPaymentsTotal(0);
      setYearlyPaymentsTotalUAH(0);
      setYearlyPaymentsTotalUSD(0);
      setMonthlyAccruals({});
      setYearlyAccrualsTotal(0);
      setYearlyAccrualsTotalUAH(0);
      setYearlyAccrualsTotalUSD(0);
      setMonthlyWorkedDays({});
      setYearlyFinalBalanceUAH(undefined);
      setYearlyFinalBalanceUSD(undefined);
      setYearlyBalanceAtYearStartUAH(0);
      setYearlyBalanceAtYearStartUSD(0);
      setYearlyReport(null);
    } finally {
      setYearlyPaymentsLoading(false);
    }
  };

  const handleViewYearlyPaymentsPercentage = async (user: PercentageUserPayroll) => {
    try {
      setYearlyPaymentsLoading(true);
      setSelectedUserForPayments(user);
      setYearlyPaymentsUserType('percentage');
      setYearlyPaymentsDialogOpen(true);
      
      // Витягуємо userId правильно
      let userIdValue: string;
      if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
        userIdValue = (user.userId as any)._id.toString();
      } else {
        userIdValue = String(user.userId || '');
      }
      
      const response = await fetch(`/api/payroll/yearly-payments?year=${selectedYear}&userId=${userIdValue}`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        setYearlyPayments(data.payments || []);
        setYearlyPaymentsTotal(data.totalAmount || 0);
        setYearlyPaymentsTotalUAH(data.totalPaymentsUAH || 0);
        setYearlyPaymentsTotalUSD(data.totalPaymentsUSD || 0);
        setMonthlyAccruals(data.monthlyAccruals || {});
        setYearlyAccrualsTotal(data.totalAccruals || 0);
        setYearlyAccrualsTotalUAH(data.totalAccrualsUAH || 0);
        setYearlyAccrualsTotalUSD(data.totalAccrualsUSD || 0);
        setMonthlyWorkedDays(data.monthlyWorkedDays || {});
        setYearlyFinalBalance(data.finalBalance || 0);
        setYearlyFinalBalanceUAH(data.finalBalanceUAH);
        setYearlyFinalBalanceUSD(data.finalBalanceUSD);
        setYearlyBalanceAtYearStart(data.balanceAtYearStart || 0);
        setYearlyBalanceAtYearStartUAH(data.balanceAtYearStartUAH || 0);
        setYearlyBalanceAtYearStartUSD(data.balanceAtYearStartUSD || 0);
        setYearlyReport(data.report || null);
      } else {
        showNotification('Помилка завантаження виплат за рік', 'error');
        setYearlyPayments([]);
        setYearlyPaymentsTotal(0);
        setYearlyPaymentsTotalUAH(0);
        setYearlyPaymentsTotalUSD(0);
        setMonthlyAccruals({});
        setYearlyAccrualsTotal(0);
        setYearlyAccrualsTotalUAH(0);
        setYearlyAccrualsTotalUSD(0);
        setMonthlyWorkedDays({});
        setYearlyFinalBalanceUAH(undefined);
        setYearlyFinalBalanceUSD(undefined);
        setYearlyBalanceAtYearStartUAH(0);
        setYearlyBalanceAtYearStartUSD(0);
        setYearlyReport(null);
      }
    } catch (error) {
      console.error('Помилка завантаження виплат за рік:', error);
      showNotification('Помилка завантаження виплат за рік', 'error');
      setYearlyPayments([]);
      setYearlyPaymentsTotal(0);
      setYearlyPaymentsTotalUAH(0);
      setYearlyPaymentsTotalUSD(0);
      setMonthlyAccruals({});
      setYearlyAccrualsTotal(0);
      setYearlyAccrualsTotalUAH(0);
      setYearlyAccrualsTotalUSD(0);
      setMonthlyWorkedDays({});
      setYearlyFinalBalanceUAH(undefined);
      setYearlyFinalBalanceUSD(undefined);
      setYearlyBalanceAtYearStartUAH(0);
      setYearlyBalanceAtYearStartUSD(0);
      setYearlyReport(null);
    } finally {
      setYearlyPaymentsLoading(false);
    }
  };

  const generateYearlyReportPDF = () => {
    try {
      // Створюємо нове вікно для PDF
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        showNotification('Не вдалося відкрити вікно для друку', 'error');
        return;
      }

      // Форматуємо дані для PDF
      const userName = selectedUserForPayments?.userName || 'Невідомий користувач';
      const year = selectedYear;

      // Дані активного типу нарахування (ставка / відсоток) - незалежні баланси
      const pdfIsPercentage = yearlyPaymentsUserType === 'percentage';
      const pdfReport: any = pdfIsPercentage
        ? (yearlyReport?.percentage ?? null)
        : (yearlyReport?.salary ?? null);
      const pdfPayments = yearlyReport
        ? yearlyPayments.filter(p => !p.sourceType || p.sourceType === yearlyPaymentsUserType)
        : yearlyPayments;

      // Підсумкові значення активного типу (з API) або legacy поля
      const sumOpeningUAH = pdfReport
        ? (pdfIsPercentage ? 0 : (pdfReport.openingUAH ?? 0))
        : (yearlyBalanceAtYearStartUAH !== 0 ? yearlyBalanceAtYearStartUAH : yearlyBalanceAtYearStart);
      const sumOpeningUSD = pdfReport ? (pdfReport.openingUSD ?? 0) : yearlyBalanceAtYearStartUSD;
      const sumAccrualsUAH = pdfReport ? (pdfIsPercentage ? 0 : (pdfReport.accrualsUAH ?? 0)) : yearlyAccrualsTotalUAH;
      const sumAccrualsUSD = pdfReport ? (pdfReport.accrualsUSD ?? 0) : yearlyAccrualsTotalUSD;
      const sumPaymentsUAH = pdfReport ? (pdfReport.paymentsUAH ?? 0) : yearlyPaymentsTotalUAH;
      const sumPaymentsUSD = pdfReport ? (pdfReport.paymentsUSD ?? 0) : yearlyPaymentsTotalUSD;
      const sumFinalUAH = pdfReport ? (pdfIsPercentage ? 0 : (pdfReport.finalUAH ?? 0)) : yearlyFinalBalanceUAH;
      const sumFinalUSD = pdfReport ? (pdfReport.finalUSD ?? 0) : yearlyFinalBalanceUSD;
      const sumPaymentsCount = pdfReport ? (pdfReport.paymentsCount ?? pdfPayments.length) : yearlyPayments.length;
      
      // Розраховуємо загальні суми
      const formatCurrencyUAH = (amount: number) => {
        return new Intl.NumberFormat('uk-UA', {
          style: 'currency',
          currency: 'UAH',
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(amount);
      };

      const formatCurrencyUSD = (amount: number) => {
        return new Intl.NumberFormat('uk-UA', {
          style: 'currency',
          currency: 'USD',
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(amount);
      };

      // Генеруємо HTML для PDF
      let htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <title>Звіт про виплати за ${year} рік - ${userName}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 20px;
              font-size: 12px;
            }
            h1 {
              text-align: center;
              color: #1976d2;
              margin-bottom: 30px;
            }
            h2 {
              color: #1976d2;
              margin-top: 20px;
              margin-bottom: 10px;
            }
            .summary-box {
              background-color: #f5f5f5;
              padding: 15px;
              border-radius: 5px;
              margin-bottom: 20px;
              border: 1px solid #ddd;
            }
            .summary-row {
              display: flex;
              justify-content: space-between;
              margin-bottom: 8px;
              padding: 5px 0;
              border-bottom: 1px solid #eee;
            }
            .summary-row:last-child {
              border-bottom: none;
            }
            .summary-label {
              font-weight: bold;
              color: #555;
            }
            .summary-value {
              font-weight: bold;
              color: #1976d2;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
            }
            th, td {
              border: 1px solid #ddd;
              padding: 8px;
              text-align: left;
            }
            th {
              background-color: #1976d2;
              color: white;
              font-weight: bold;
              white-space: nowrap;
            }
            td:nth-child(2) {
              width: 120px;
              min-width: 120px;
              max-width: none;
              text-align: left;
              white-space: nowrap;
            }
            tr:nth-child(even) {
              background-color: #f9f9f9;
            }
            .month-header {
              background-color: #e3f2fd !important;
              font-weight: bold;
            }
            .total-row {
              background-color: #fff3e0 !important;
              font-weight: bold;
            }
            .footer {
              margin-top: 40px;
              text-align: center;
              color: #666;
              font-size: 10px;
            }
            @media print {
              body {
                margin: 0;
              }
              .no-print {
                display: none;
              }
              thead {
                display: table-header-group;
              }
              table {
                page-break-inside: auto;
              }
              tr {
                page-break-inside: avoid;
                break-inside: avoid;
              }
              tbody.month-group {
                page-break-inside: avoid;
                break-inside: avoid;
              }
              tbody.month-group:not(:first-of-type) {
                page-break-before: always;
                break-before: page;
              }
              tbody.month-separator {
                page-break-inside: avoid;
                break-inside: avoid;
              }
              .summary-box {
                page-break-inside: avoid;
              }
            }
          </style>
        </head>
        <body>
          <h1>Звіт про виплати</h1>
          <h2>Період: ${year} рік</h2>
          <h2>Співробітник: ${userName}</h2>
          
          <div class="summary-box">
            ${sumOpeningUAH !== 0 || sumOpeningUSD === 0
              ? `<div class="summary-row">
              <span class="summary-label">Залишок на кінець ${year - 1} року (UAH):</span>
              <span class="summary-value">${formatCurrencyUAH(sumOpeningUAH !== 0 ? sumOpeningUAH : yearlyBalanceAtYearStart)}</span>
            </div>` : ''}
            ${sumOpeningUSD !== 0
              ? `<div class="summary-row">
              <span class="summary-label">Залишок на кінець ${year - 1} року (USD):</span>
              <span class="summary-value">${formatUSDAmount(sumOpeningUSD)}</span>
            </div>` : ''}
            ${sumAccrualsUAH !== 0
              ? `<div class="summary-row">
              <span class="summary-label">Нараховано за ${year} рік (UAH):</span>
              <span class="summary-value">${formatCurrencyUAH(sumAccrualsUAH)}</span>
            </div>` : ''}
            ${sumAccrualsUSD !== 0
              ? `<div class="summary-row">
              <span class="summary-label">Нараховано за ${year} рік (USD):</span>
              <span class="summary-value">${formatUSDAmount(sumAccrualsUSD)}</span>
            </div>` : ''}
            ${sumPaymentsUAH !== 0
              ? `<div class="summary-row">
              <span class="summary-label">Виплачено за ${year} рік (UAH):</span>
              <span class="summary-value">${formatCurrencyUAH(sumPaymentsUAH)}</span>
            </div>` : ''}
            ${sumPaymentsUSD !== 0
              ? `<div class="summary-row">
              <span class="summary-label">Виплачено за ${year} рік (USD):</span>
              <span class="summary-value">${formatUSDAmount(sumPaymentsUSD)}</span>
            </div>` : ''}
            <div class="summary-row" style="border-top: 2px solid #1976d2; padding-top: 10px; margin-top: 10px;">
              <span class="summary-label" style="font-size: 14px;">Залишок на кінець ${year} року:</span>
              <span class="summary-value" style="font-size: 14px;">${pdfReport
                ? `${sumFinalUAH !== 0 || sumFinalUSD === 0 ? formatCurrencyUAH(sumFinalUAH) : ''}${sumFinalUAH !== 0 && sumFinalUSD !== 0 ? ' + ' : ''}${sumFinalUSD !== 0 ? formatUSDAmount(sumFinalUSD) : ''}`
                : (yearlyFinalBalanceUAH !== undefined || yearlyFinalBalanceUSD !== undefined
                  ? `${yearlyFinalBalanceUAH !== 0 || yearlyFinalBalanceUSD === 0 ? formatCurrencyUAH(yearlyFinalBalanceUAH ?? 0) : ''}${yearlyFinalBalanceUAH !== 0 && yearlyFinalBalanceUSD !== 0 ? ' + ' : ''}${yearlyFinalBalanceUSD !== 0 ? formatUSDAmount(yearlyFinalBalanceUSD ?? 0) : ''}`
                  : formatCurrencyUAH(yearlyFinalBalance))}</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">Кількість виплат:</span>
              <span class="summary-value">${sumPaymentsCount}</span>
            </div>
            <div class="summary-row">
              <span class="summary-label">Всього відпрацьовано днів:</span>
              <span class="summary-value">${Object.values(monthlyWorkedDays).reduce((sum, days) => sum + (days || 0), 0)}</span>
            </div>
          </div>

          <h2 style="page-break-after: avoid;">Деталі виплат за місяцями</h2>
      `;

      htmlContent += `
        <table>
          <thead>
            <tr>
              <th>Місяць</th>
              <th style="width: 120px; min-width: 120px; max-width: 120px; text-align: left;">Відпрацьовано днів</th>
              <th>Нараховано</th>
              <th>Виплачено</th>
              <th>Залишок</th>
            </tr>
          </thead>
      `;

      // Групуємо виплати по місяцях (тільки активного типу нарахування)
      const paymentsByMonth: { [key: string]: PaymentRecord[] } = {};
      pdfPayments.forEach((payment) => {
        const monthKey = `${payment.period?.year || year}-${payment.period?.month || 1}`;
        if (!paymentsByMonth[monthKey]) {
          paymentsByMonth[monthKey] = [];
        }
        paymentsByMonth[monthKey].push(payment);
      });

      // Створюємо список місяців з нарахуваннями
      const monthsWithData = new Set<string>();
      Object.keys(monthlyAccruals).forEach(key => monthsWithData.add(key));
      Object.keys(paymentsByMonth).forEach(key => monthsWithData.add(key));

      // Сортуємо місяці; лишаємо тільки ті, де є нарахування або виплати активного типу
      const sortedMonths = Array.from(monthsWithData).filter(monthKey => {
        if ((paymentsByMonth[monthKey]?.length ?? 0) > 0) return true;
        const a = monthlyAccruals[monthKey];
        if (!a) return false;
        if (pdfIsPercentage) return (a.amountUSDFromPercentage || 0) !== 0;
        const usdFromSalary = a.amountUSDFromSalary !== undefined ? a.amountUSDFromSalary : (a.amountUSD || 0);
        return (a.amountUAH || 0) !== 0 || usdFromSalary !== 0;
      }).sort((a, b) => {
        const [yearA, monthA] = a.split('-').map(Number);
        const [yearB, monthB] = b.split('-').map(Number);
        if (yearA !== yearB) return yearA - yearB;
        return monthA - monthB;
      });

      const monthNames = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
                          'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];

      // Накопичені баланси по валютах (залишок на кінець минулого року)
      const hasSplitBalances = yearlyBalanceAtYearStartUAH !== 0 || yearlyBalanceAtYearStartUSD !== 0
        || yearlyFinalBalanceUAH !== undefined || yearlyFinalBalanceUSD !== undefined;
      const openingBalanceUAH = pdfReport
        ? (pdfIsPercentage ? 0 : (pdfReport.openingUAH ?? 0))
        : (hasSplitBalances ? yearlyBalanceAtYearStartUAH : yearlyBalanceAtYearStart);
      const openingBalanceUSD = pdfReport
        ? (pdfReport.openingUSD ?? 0)
        : (hasSplitBalances ? yearlyBalanceAtYearStartUSD : 0);
      let cumulativeBalanceUAH = openingBalanceUAH;
      let cumulativeBalanceUSD = openingBalanceUSD;
      const isPercentageReport = yearlyPaymentsUserType === 'percentage';

      // Форматує суму в комірці: UAH та USD з нового рядка, без нульових валют
      const formatCellAmount = (uah: number, usd: number): string => {
        const parts: string[] = [];
        if (uah !== 0 || usd === 0) {
          parts.push(formatCurrencyUAH(uah));
        }
        if (usd !== 0) {
          parts.push(formatUSDAmount(usd));
        }
        return parts.join('<br>');
      };

      sortedMonths.forEach((monthKey, index) => {
        const [year, month] = monthKey.split('-').map(Number);
        const monthName = monthNames[month - 1] || `Місяць ${month}`;
        const accrual = monthlyAccruals[monthKey] || { amountUAH: 0, amountUSD: 0 };
        // Нарахування тільки активного типу: ставка (UAH + USD від salaryUSD)
        // або відсоток (USD)
        const monthAccrualUAH = pdfIsPercentage ? 0 : (accrual.amountUAH || 0);
        const monthAccrualUSD = pdfIsPercentage
          ? (accrual.amountUSDFromPercentage || 0)
          : (accrual.amountUSDFromSalary !== undefined
              ? accrual.amountUSDFromSalary
              : (accrual.amountUSD || 0));
        const payments = paymentsByMonth[monthKey] || [];
        const workedDays = monthlyWorkedDays[monthKey] || 0;

        // Додаємо порожній рядок перед кожним місяцем (крім першого)
        if (index > 0) {
          htmlContent += `
            <tbody>
              <tr class="month-separator" style="border: none; height: 15px;">
                <td colspan="5" style="border: none; background: transparent;"></td>
              </tr>
            </tbody>
          `;
        }

        // Починаємо групу місяця
        htmlContent += `<tbody class="month-group">`;

        // Розраховуємо виплати за місяць, списані з UAH та USD балансів
        const uahTotal = isPercentageReport ? 0 : payments.reduce((sum, p) => {
          const pAny = p as any;
          const paymentCurrency = pAny.currency || 'UAH';
          if (paymentCurrency === 'UAH' && pAny.originalCurrency !== 'USD') {
            if (pAny.isAutoDeducted !== true || pAny.relatedUsdPayment) {
              return sum + (p.amount || 0);
            }
          }
          return sum;
        }, 0);
        const usdTotal = payments.reduce((sum, p) => {
          const pAny = p as any;
          if (isPercentageReport) {
            // Для відсотків amount вже в USD, originalCurrency 'USD' = "виплачено в грн, знято з USD"
            if ((pAny.currency || 'UAH') === 'USD') {
              return sum + (p.amount || 0);
            }
            return sum;
          }
          if (pAny.originalCurrency === 'USD' && pAny.exchangeRate) {
            return sum + ((p.amount || 0) / pAny.exchangeRate);
          }
          if ((pAny.currency || 'UAH') === 'USD') {
            return sum + (p.amount || 0);
          }
          return sum;
        }, 0);

        // Зберігаємо баланс на початок місяця для інформаційного рядка
        const balanceAtMonthStartUAH = cumulativeBalanceUAH;
        const balanceAtMonthStartUSD = cumulativeBalanceUSD;

        // Оновлюємо накопичені баланси по валютах
        cumulativeBalanceUAH = cumulativeBalanceUAH + monthAccrualUAH - uahTotal;
        cumulativeBalanceUSD = cumulativeBalanceUSD + monthAccrualUSD - usdTotal;

        const accrualText = formatCellAmount(monthAccrualUAH, monthAccrualUSD);
        const paymentsText = formatCellAmount(uahTotal, usdTotal);
        const balanceText = formatCellAmount(cumulativeBalanceUAH, cumulativeBalanceUSD);

        // Додаємо рядок місяця
        htmlContent += `
          <tr class="month-group">
            <td>${monthName}</td>
            <td style="width: 120px; min-width: 120px; max-width: 120px; text-align: left;">${workedDays}</td>
            <td style="text-align: right;">${accrualText}</td>
            <td style="text-align: right;">${paymentsText}</td>
            <td style="text-align: right;">${balanceText}</td>
          </tr>
        `;

        // Додаємо рядок з залишком на початок місяця (для першого місяця - залишок на кінець минулого року)
        if (index === 0 && (openingBalanceUAH !== 0 || openingBalanceUSD !== 0)) {
          const openingText = formatCellAmount(balanceAtMonthStartUAH, balanceAtMonthStartUSD);
          htmlContent += `
            <tr class="month-group" style="border: none;">
              <td style="border: none; background: transparent;"></td>
              <td colspan="3" style="border: none; text-align: right; padding-right: 10px; color: #666;">Залишок на кінець ${year - 1} року:</td>
              <td style="border: none; text-align: right; color: #666;">${openingText}</td>
              <td style="border: none; background: transparent;"></td>
            </tr>
          `;
        } else if (index > 0 && (balanceAtMonthStartUAH !== 0 || balanceAtMonthStartUSD !== 0)) {
          const [prevYearNum, prevMonthNum] = sortedMonths[index - 1].split('-').map(Number);
          const prevMonthName = monthNames[prevMonthNum - 1] || 'попереднього';
          const prevText = formatCellAmount(balanceAtMonthStartUAH, balanceAtMonthStartUSD);
          htmlContent += `
            <tr class="month-group" style="border: none;">
              <td style="border: none; background: transparent;"></td>
              <td colspan="3" style="border: none; text-align: right; padding-right: 10px; color: #666;">Залишок на кінець ${prevMonthName}:</td>
              <td style="border: none; text-align: right; color: #666;">${prevText}</td>
              <td style="border: none; background: transparent;"></td>
            </tr>
          `;
        }

        // Додаємо детальну інформацію про виплати за цей місяць
        if (payments.length > 0) {
          htmlContent += `
            <tr class="month-group">
              <td style="border: none; background: transparent;"></td>
              <td style="border: none; background: transparent; text-align: left;">
                <strong>Деталі виплат за ${monthName}:</strong>
              </td>
              <td colspan="3" style="border: none; background: transparent;"></td>
            </tr>
          `;

          // Сортуємо виплати за датою
          const sortedPayments = payments.sort((a, b) => {
            const dateA = new Date(a.paymentDate).getTime();
            const dateB = new Date(b.paymentDate).getTime();
            return dateA - dateB;
          });

          sortedPayments.forEach((payment) => {
            const paymentDate = new Date(payment.paymentDate).toLocaleDateString('uk-UA');
            const paymentAny = payment as any;
            const paymentCurrency = paymentAny.currency || 'UAH';
            let paymentAmountText = '';
            if (paymentCurrency === 'USD') {
              const usdAmount = formatUSDAmount(payment.amount || 0);
              // Виплата в грн, але знімалася з USD балансу - показуємо UAH еквівалент
              const isUAHPaymentFromUSD = (paymentAny.originalCurrency === 'USD' || paymentAny.isAutoDeducted === true)
                && paymentAny.exchangeRate && paymentAny.exchangeRate > 0;
              if (isUAHPaymentFromUSD) {
                const uahEquivalent = Math.round((payment.amount || 0) * paymentAny.exchangeRate)
                  .toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                paymentAmountText = `${usdAmount} (${uahEquivalent} грн)`;
              } else {
                paymentAmountText = usdAmount;
              }
            } else {
              paymentAmountText = formatCurrencyUAH(payment.amount || 0);
            }

            htmlContent += `
              <tr class="month-group">
                <td style="border: none; background: transparent;"></td>
                <td style="border: none; background: transparent; text-align: left; color: #666;">${paymentDate}</td>
                <td style="border: none; background: transparent;"></td>
                <td style="border: none; background: transparent; text-align: right;">${paymentAmountText}</td>
                <td style="border: none; background: transparent;"></td>
              </tr>
            `;
          });

          // Додаємо підсумок за місяць
          htmlContent += `
            <tr class="month-group" style="border: none;">
              <td colspan="3" style="border: none; text-align: right; padding-right: 10px; font-weight: bold;">Всього виплачено за ${monthName}:</td>
              <td style="border: none; text-align: right; font-weight: bold;">${formatCellAmount(uahTotal, usdTotal)}</td>
              <td style="border: none; background: transparent;"></td>
            </tr>
          `;
        }

        // Закриваємо групу місяця
        htmlContent += `</tbody>`;
      });

      htmlContent += `
          </table>

          <div class="footer">
            <p>Звіт згенеровано: ${new Date().toLocaleDateString('uk-UA')}</p>
            <p>Система управління зарплатою</p>
          </div>

          <script>
            window.onload = function() {
              // Автоматично відкриваємо діалог друку
              setTimeout(function() {
                window.print();
              }, 500);
            };
          <\/script>
        </body>
        </html>
      `;

      // Відкриваємо вікно з HTML
      printWindow.document.write(htmlContent);
      printWindow.document.close();

      // Додаємо слухач для закриття діалогу друку
      printWindow.addEventListener('afterprint', () => {
        // Закриваємо вікно після друку
        printWindow.close();
      });

      // Не показуємо сповіщення - воно не потрібне, бо відкривається нова вкладка
    } catch (error) {
      console.error('Помилка генерації PDF:', error);
      showNotification('Помилка генерації PDF звіту', 'error');
    }
  };

  const handleDeleteUser = async (userId: string, userName?: string) => {
    // Якщо ім'я не передано, шукаємо його в payroll
    let displayName = userName;
    if (!displayName && payroll) {
      const userToDelete = payroll.users.find((u: any) => {
        let uId: string;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else {
          uId = String(u.userId || '');
        }
        return uId === userId;
      });
      if (userToDelete) {
        displayName = userToDelete.userName;
      }
    }
    
    setConfirmDialog({
      open: true,
      title: `Видалення користувача${displayName ? ` - ${displayName}` : ''}`,
      message: 'Ви впевнені, що хочете видалити цього користувача з відомості?',
      onConfirm: async () => {
        try {
          setConfirmDialog(prev => ({ ...prev, loading: true }));
          const response = await fetch(`/api/payroll?year=${selectedYear}&month=${selectedMonth}&userId=${userId}`, {
            method: 'DELETE',
            credentials: 'include',
          });

          if (response.ok) {
            const data = await response.json();
            setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
            // Оновлюємо стан з даними, поверненими з сервера
            if (data.payroll) {
              updatePayrollFromApi(data.payroll);
            }
            showNotification('Користувача видалено з відомості', 'success');
          } else {
            const error = await response.json();
            setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
            showNotification(error.error || 'Помилка видалення', 'error');
          }
        } catch (error) {
          setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
          showNotification('Помилка видалення', 'error');
        }
      },
      loading: false
    });
  };

  const handleDeletePayment = async (userId: string, paymentId: string) => {
    setConfirmDialog({
      open: true,
      title: 'Видалення запису',
      message: 'Ви впевнені, що хочете видалити цей запис про отримання коштів?',
      onConfirm: async () => {
        try {
          setConfirmDialog(prev => ({ ...prev, loading: true }));
          
          // Перевіряємо, чи це тимчасовий ID
          const isTempId = paymentId.startsWith('temp_');
          
          if (isTempId) {
            // Для тимчасових ID - видаляємо тільки локально без API виклику
            console.log('🗑️ Deleting temp payment locally:', paymentId);
            
            setPayroll(prev => {
              if (!prev) return prev;
              return {
                ...prev,
                users: prev.users.map(user => {
                  // Нормалізуємо userId для порівняння
                  let userUserId: string;
                  if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                    userUserId = (user.userId as any)._id.toString();
                  } else {
                    userUserId = String(user.userId || '');
                  }
                  
                  if (userUserId === userId) {
                    const deletedPayment = user.payments.find(p => String(p._id || '') === paymentId);
                    const updatedPayments = user.payments.filter(p => String(p._id || '') !== paymentId);
                    const updatedUser = { ...user, payments: updatedPayments };
                    const newReceivedAmount = calculateUahReceivedAmount(updatedUser);
                    const receivedDiff = (user.receivedAmount || 0) - newReceivedAmount;
                    const usdBalanceDiff =
                      deletedPayment?.currency === 'USD' && (deletedPayment as any)?.originalCurrency !== 'USD'
                        ? (deletedPayment?.amount || 0)
                        : 0;

                    return {
                      ...user,
                      payments: updatedPayments,
                      receivedAmount: newReceivedAmount,
                      balance: (user.balance || 0) + receivedDiff,
                      ...(user.balanceUSD !== undefined
                        ? { balanceUSD: (user.balanceUSD || 0) + usdBalanceDiff }
                        : {})
                    };
                  }
                  return user;
                })
              };
            });

            setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
            showNotification('Запис про отримання коштів видалено', 'success');
          } else {
            // Для реальних ID - викликаємо API
            const response = await fetch(`/api/payroll/payment?year=${selectedYear}&month=${selectedMonth}&userId=${userId}&paymentId=${paymentId}`, {
              method: 'DELETE',
              credentials: 'include',
            });

            if (response.ok) {
              await response.json();
              setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));

              // Оновлюємо локальний стан миттєво
              setPayroll(prev => {
                if (!prev) return prev;
                return {
                  ...prev,
                  users: prev.users.map(user => {
                    // Нормалізуємо userId для порівняння
                    let userUserId: string;
                    if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                      userUserId = (user.userId as any)._id.toString();
                    } else {
                      userUserId = String(user.userId || '');
                    }

                    if (userUserId === userId) {
                      const updatedPayments = user.payments.filter(p => {
                        const paymentIdStr = typeof p._id === 'object' && p._id !== null && '_id' in p._id
                          ? (p._id as any)._id.toString()
                          : String(p._id || '');
                        return paymentIdStr !== paymentId;
                      });
                      const deletedPayment = user.payments.find(p => {
                        const paymentIdStr = typeof p._id === 'object' && p._id !== null && '_id' in p._id
                          ? (p._id as any)._id.toString()
                          : String(p._id || '');
                        return paymentIdStr === paymentId;
                      });
                      const updatedUser = { ...user, payments: updatedPayments };
                      const newReceivedAmount = calculateUahReceivedAmount(updatedUser);
                      const receivedDiff = (user.receivedAmount || 0) - newReceivedAmount;
                      const usdBalanceDiff =
                        deletedPayment?.currency === 'USD' && (deletedPayment as any)?.originalCurrency !== 'USD'
                          ? (deletedPayment?.amount || 0)
                          : 0;

                      return {
                        ...user,
                        payments: updatedPayments,
                        receivedAmount: newReceivedAmount,
                        balance: (user.balance || 0) + receivedDiff,
                        ...(user.balanceUSD !== undefined
                          ? { balanceUSD: (user.balanceUSD || 0) + usdBalanceDiff }
                          : {})
                      };
                    }
                    return user;
                  })
                };
              });
              
              // Перезавантажуємо відомість через GET /api/payroll, щоб отримати
              // перераховані значення (USD баланси, workedDays тощо), яких немає
              // в "сирій" відповіді DELETE
              await fetchPayroll({ silent: true, skipEarningsSync: true });

              // Сповіщаємо профіль про оновлення даних при видаленні виплати
              if (typeof window !== 'undefined') {
                notifyPayrollDataUpdated(selectedYear, selectedMonth);
              }
              
              showNotification('Запис про отримання коштів видалено', 'success');
            } else {
              const error = await response.json();
              setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
              showNotification(error.error || 'Помилка видалення', 'error');
            }
          }
        } catch (error) {
          setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
          showNotification('Помилка видалення', 'error');
        }
      },
      loading: false
    });
  };

  const handleEditPayment = (userId: string, paymentId: string, payment: any) => {
    // Визначаємо правильну валюту для редагування
    // Якщо є originalCurrency === 'USD', то виплата була в грн, але знімалася з USD
    // Тому для редагування показуємо грн
    const editingCurrency = (payment.originalCurrency === 'USD' && payment.exchangeRate) ? 'UAH' : (payment.currency || 'UAH');
    
    // Для конвертованих платежів показуємо оригінальну суму в грн
    let editingAmount = payment.amount.toString();
    if (payment.originalCurrency === 'USD' && payment.exchangeRate && payment.currency === 'USD') {
      // Конвертуємо USD суму назад в грн для редагування
      editingAmount = (payment.amount * payment.exchangeRate).toString();
    }
    
    // Знаходимо користувача для редагування (нормалізуємо userId: після API він може бути об'єктом { _id } або рядком)
    const normalizeUserId = (u: { userId?: any }): string => {
      if (!u?.userId) return '';
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) return (u.userId as any)._id.toString();
      return String(u.userId);
    };
    const userIdNorm = String(userId).trim();
    const user = payroll?.users?.find(u => normalizeUserId(u) === userIdNorm) || percentagePayroll.find(u => normalizeUserId(u) === userIdNorm);
    
    if (user) {
      // Встановлюємо користувача та валюту
      setPaymentUser(user as any);
      setPaymentCurrency(editingCurrency);
      
      // Створюємо масив платежів з одним платежем для редагування
      const singlePayment = {
        amount: editingAmount,
        date: new Date(payment.paymentDate).toISOString().split('T')[0],
        currency: editingCurrency,
        comment: payment.comment || ''
      };
      
      setMultiplePayments([singlePayment]);
      
      // Зберігаємо інформацію про редагування
      setEditingPayment({
        userId,
        paymentId,
        amount: editingAmount,
        date: new Date(payment.paymentDate).toISOString().split('T')[0],
        currency: editingCurrency,
        originalCurrency: payment.originalCurrency,
        exchangeRate: payment.exchangeRate?.toString() || '',
        isPercentageUser: !('salaryType' in user)
      });
      
      // Відкриваємо основний діалог
      setPaymentDialogOpen(true);
    }
  };

  const handleEditPercentagePayment = (userId: string, paymentId: string, payment: any) => {
    // Визначаємо правильну валюту для редагування
    // Якщо є originalCurrency === 'USD', то виплата була в грн, але знімалася з USD
    // Тому для редагування показуємо грн
    const editingCurrency = (payment.originalCurrency === 'USD' && payment.exchangeRate) ? 'UAH' : (payment.currency || 'USD');
    
    // Для конвертованих платежів показуємо оригінальну суму в грн
    let editingAmount = payment.amount.toString();
    if (payment.originalCurrency === 'USD' && payment.exchangeRate && payment.currency === 'USD') {
      // Конвертуємо USD суму назад в грн для редагування
      editingAmount = (payment.amount * payment.exchangeRate).toString();
    }
    
    // Знаходимо користувача для редагування (нормалізуємо userId: після API він може бути об'єктом { _id } або рядком)
    const normalizeUserId = (u: { userId?: any }): string => {
      if (!u?.userId) return '';
      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) return (u.userId as any)._id.toString();
      return String(u.userId);
    };
    const userIdNorm = String(userId).trim();
    const user = percentagePayroll.find(u => normalizeUserId(u) === userIdNorm);
    
    if (user) {
      // Встановлюємо користувача та валюту
      setPaymentUser(user as any);
      setPaymentCurrency(editingCurrency);
      
      // Створюємо масив платежів з одним платежем для редагування
      const singlePayment = {
        amount: editingAmount,
        date: new Date(payment.paymentDate).toISOString().split('T')[0],
        currency: editingCurrency,
        comment: payment.comment || ''
      };
      
      setMultiplePayments([singlePayment]);
      
      // Зберігаємо інформацію про редагування
      setEditingPayment({
        userId,
        paymentId,
        amount: editingAmount,
        date: new Date(payment.paymentDate).toISOString().split('T')[0],
        currency: editingCurrency,
        originalCurrency: payment.originalCurrency,
        exchangeRate: payment.exchangeRate?.toString() || '',
        isPercentageUser: true
      });
      
      // Відкриваємо основний діалог
      setPaymentDialogOpen(true);
    }
  };

  const handleDeletePercentageUser = async (userId: string, userName?: string) => {
    let displayName = userName;
    if (!displayName && percentagePayroll) {
      const userToDelete = percentagePayroll.find((u: any) => {
        let uId: string;
        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
          uId = (u.userId as any)._id.toString();
        } else {
          uId = String(u.userId || '');
        }
        return uId === userId;
      });
      if (userToDelete) {
        displayName = userToDelete.userName;
      }
    }
    
    setConfirmDialog({
      open: true,
      title: `Видалення працівника з відсотком${displayName ? ` - ${displayName}` : ''}`,
      message: 'Ви впевнені, що хочете видалити цього працівника з відомості?',
      onConfirm: async () => {
        try {
          setConfirmDialog(prev => ({ ...prev, loading: true }));
          const response = await fetch(`/api/payroll/percentage?year=${selectedYear}&month=${selectedMonth}&userId=${userId}`, {
            method: 'DELETE',
            credentials: 'include',
          });

          if (response.ok) {
            const data = await response.json();
            setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
            if (data.payroll) {
              updatePayrollFromApi(data.payroll);
              if (data.payroll.percentageUsers) {
                // Фільтруємо користувачів з нульовим балансом
                const filteredUsers = data.payroll.percentageUsers.filter((user: any) => {
                  const balance = user.balance || 0;
                  return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
                });
                setPercentagePayroll(filteredUsers);
              }
            }
            showNotification('Працівника видалено з відомості', 'success');
          } else {
            const error = await response.json();
            setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
            showNotification(error.error || 'Помилка видалення', 'error');
          }
        } catch (error) {
          setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
          showNotification('Помилка видалення', 'error');
        }
      },
      loading: false
    });
  };

  const handleDeletePercentagePayment = async (userId: string, paymentId: string) => {
    setConfirmDialog({
      open: true,
      title: 'Видалення запису',
      message: 'Ви впевнені, що хочете видалити цей запис про отримання коштів?',
      onConfirm: async () => {
        try {
          setConfirmDialog(prev => ({ ...prev, loading: true }));
          const response = await fetch(`/api/payroll/percentage/payment?year=${selectedYear}&month=${selectedMonth}&userId=${userId}&paymentId=${paymentId}`, {
            method: 'DELETE',
            credentials: 'include',
          });

          if (response.ok) {
            const data = await response.json();
            setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
            
            // Оновлюємо локальний стан миттєво
            setPercentagePayroll(prev => prev.map(user => {
              if (user.userId === userId) {
                const updatedPayments = user.payments.filter(p => {
                  const paymentIdStr = typeof p._id === 'object' && p._id !== null && '_id' in p._id
                    ? (p._id as any)._id.toString()
                    : String(p._id || '');
                  return paymentIdStr !== paymentId;
                });
                const deletedPayment = user.payments.find(p => {
                  const paymentIdStr = typeof p._id === 'object' && p._id !== null && '_id' in p._id
                    ? (p._id as any)._id.toString()
                    : String(p._id || '');
                  return paymentIdStr === paymentId;
                });
                const deletedAmount = deletedPayment?.amount || 0;
                const newReceivedAmount = user.receivedAmount - deletedAmount;
                const newBalance = user.balance + deletedAmount;
                
                return {
                  ...user,
                  payments: updatedPayments,
                  receivedAmount: newReceivedAmount,
                  balance: newBalance
                };
              }
              return user;
            }));
            
            // Оновлюємо дані з сервера, якщо вони повернуті
            if (data.payroll) {
              updatePayrollFromApi(data.payroll);
              if (data.payroll.percentageUsers) {
                // Фільтруємо користувачів з нульовим балансом
                const filteredUsers = data.payroll.percentageUsers.filter((user: any) => {
                  const balance = user.balance || 0;
                  return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
                });
                setPercentagePayroll(filteredUsers);
              }
            }

            // Перезавантажуємо відомість через GET /api/payroll для перерахованих значень
            await fetchPayroll({ silent: true, skipEarningsSync: true });

            // Сповіщаємо профіль про оновлення даних при видаленні виплати працівника з відсотком
            if (typeof window !== 'undefined') {
              notifyPayrollDataUpdated(selectedYear, selectedMonth);
            }
            
            showNotification('Запис про отримання коштів видалено', 'success');
          } else {
            const error = await response.json();
            setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
            showNotification(error.error || 'Помилка видалення', 'error');
          }
        } catch (error) {
          setConfirmDialog(prev => ({ ...prev, open: false, loading: false }));
          showNotification('Помилка видалення', 'error');
        }
      },
      loading: false
    });
  };

  const handleEditPercentageBalance = async () => {
    if (!editingPercentageUser) return;

    try {
      setSaving(true);
      
      // Перевіряємо, чи є записи за попередній місяць
      let previousMonth = selectedMonth - 1;
      let previousYear = selectedYear;
      if (previousMonth === 0) {
        previousMonth = 12;
        previousYear = selectedYear - 1;
      }

      const prevResponse = await fetch(`/api/payroll?year=${previousYear}&month=${previousMonth}`, {
        credentials: 'include',
      });

      if (prevResponse.ok) {
        const prevData = await prevResponse.json();
        if (prevData.payroll && prevData.payroll.percentageUsers && prevData.payroll.percentageUsers.length > 0) {
          // Перевіряємо, чи є запис для цього користувача за попередній місяць
          const userIdStr = typeof editingPercentageUser.userId === 'string' 
            ? editingPercentageUser.userId 
            : String(editingPercentageUser.userId);
          
          const prevUser = prevData.payroll.percentageUsers.find((u: any) => {
            let uId: string;
            if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
              uId = (u.userId as any)._id.toString();
            } else {
              uId = String(u.userId || '');
            }
            return uId === userIdStr;
          });

          if (prevUser) {
            // Дозволяємо додавання залишку, якщо нарахування відсутні або дорівнюють нулю
            const hasAccruals = prevUser.calculatedAmount !== undefined &&
                              prevUser.calculatedAmount !== null &&
                              prevUser.calculatedAmount > 0;

            if (hasAccruals) {
              showNotification('Неможливо додати додаткову суму залишку, оскільки є нарахування за попередній місяць', 'error');
              return;
            }
          }
        }
      }

      // Нормалізуємо значення: замінюємо кому на крапку для коректного парсингу
      const normalizedValue = manualPreviousBalance.replace(',', '.');
      const manualBalance = parseFloat(normalizedValue) || 0;
      
      if (isNaN(manualBalance)) {
        showNotification('Введіть коректне числове значення', 'error');
        return;
      }
      
      const response = await fetch('/api/payroll/percentage/balance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          year: selectedYear,
          month: selectedMonth,
          userId: editingPercentageUser.userId,
          manualPreviousBalance: manualBalance
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.payroll) {
          updatePayrollFromApi(data.payroll);
          if (data.payroll.percentageUsers) {
            // Переконуємося, що manualPreviousBalance правильно завантажується
            const updatedUsers = data.payroll.percentageUsers.map((u: any) => ({
              ...u,
              manualPreviousBalance: u.manualPreviousBalance !== undefined && u.manualPreviousBalance !== null
                ? parseFloat(u.manualPreviousBalance) || 0
                : 0
            }));
            // Фільтруємо користувачів з нульовим балансом
            const filteredUsers = updatedUsers.filter((user: any) => {
              const balance = user.balance || 0;
              return balance !== 0 && user.userId !== SALES_REPORT_WEBSITE_ROW_KEY;
            });
            setPercentagePayroll(filteredUsers);
          }
        }
        // Оновлюємо editingPercentageUser з актуальними даними перед закриттям
        if (editingPercentageUser && data.payroll?.percentageUsers) {
          const updatedUser = data.payroll.percentageUsers.find((u: any) => {
            let uId: string;
            if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
              uId = (u.userId as any)._id.toString();
            } else {
              uId = String(u.userId || '');
            }
            let editUserId: string;
            if (typeof editingPercentageUser.userId === 'object' && editingPercentageUser.userId !== null && '_id' in editingPercentageUser.userId) {
              editUserId = (editingPercentageUser.userId as any)._id.toString();
            } else {
              editUserId = String(editingPercentageUser.userId || '');
            }
            return uId === editUserId;
          });
          if (updatedUser) {
            setEditingPercentageUser({
              ...updatedUser,
              manualPreviousBalance: updatedUser.manualPreviousBalance !== undefined && updatedUser.manualPreviousBalance !== null
                ? parseFloat(updatedUser.manualPreviousBalance) || 0
                : 0
            });
          }
        }
        setPercentageBalanceDialogOpen(false);
        setEditingPercentageUser(null);
        setManualPreviousBalance('');
        showNotification('Додаткову суму залишку збережено', 'success');
        
        // Перезавантажуємо дані для переконання, що все синхронізовано
        await fetchPayroll();
        
        // Сповіщаємо профіль про оновлення даних для очищення кешу
        if (typeof window !== 'undefined') {
          notifyPayrollDataUpdated(selectedYear, selectedMonth);
        }
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка збереження', 'error');
      }
    } catch (error) {
      showNotification('Помилка збереження', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Розраховуємо фактичні UAH виплати (без автоматичних списань з USD)
  const calculateUahReceivedAmount = (user: UserPayroll): number => {
    if (!user.payments || !Array.isArray(user.payments)) {
      return 0;
    }
    
    return user.payments.reduce((sum, payment) => {
      const paymentCurrency = payment.currency || 'UAH';
      const originalCurrency = (payment as any).originalCurrency;
      const isAutoDeducted = (payment as any).isAutoDeducted === true;
      const relatedUsdPayment = (payment as any).relatedUsdPayment;
      
      // Рахуємо тільки прямі UAH виплати:
      // - currency === 'UAH'
      // - БЕЗ originalCurrency === 'USD' (це UAH виплата з USD балансу)
      // - Якщо isAutoDeducted === true, то це UAH частина USD виплати (relatedUsdPayment)
      if (paymentCurrency === 'UAH' && originalCurrency !== 'USD') {
        if (!isAutoDeducted || relatedUsdPayment) {
          return sum + payment.amount;
        }
      }
      return sum;
    }, 0);
  };

  // Розраховуємо USD еквіваленти для користувача
  const calculateUSDAmounts = (user: UserPayroll) => {
    if (!user.salaryUSD || user.salaryUSD <= 0) {
      return {
        calculatedAmountUSD: 0,
        receivedAmountUSD: 0,
        balanceUSD: 0
      };
    }

    // Розраховуємо receivedAmountUSD з payments.
    // Рахуємо тільки прямі USD виплати (currency === 'USD' без originalCurrency === 'USD')
    // Виплати з originalCurrency === 'USD' - це UAH виплати, які списалися з USD балансу
    let receivedAmountUSD = 0;
    if (user.payments && Array.isArray(user.payments)) {
      receivedAmountUSD = user.payments.reduce((sum, payment) => {
        const paymentCurrency = payment.currency || 'UAH';
        const originalCurrency = (payment as any).originalCurrency;

        // Рахуємо тільки прямі USD виплати (без originalCurrency === 'USD')
        if (paymentCurrency === 'USD' && originalCurrency !== 'USD') {
          return sum + payment.amount;
        }
        return sum;
      }, 0);
    }

    // Якщо API вже повертає balanceUSD та calculatedAmountUSD, використовуємо їх
    if (user.balanceUSD !== undefined && user.calculatedAmountUSD !== undefined) {
      return {
        calculatedAmountUSD: user.calculatedAmountUSD,
        receivedAmountUSD,
        balanceUSD: user.balanceUSD,
        previousBalanceUSD: user.previousBalanceUSD ?? 0
      };
    }

    // Нормалізуємо salaryType
    let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
    if (user.salaryType) {
      const salaryTypeStr = String(user.salaryType).trim().toLowerCase();
      if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
        normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
      }
    }

    // Розраховуємо calculatedAmountUSD
    let calculatedAmountUSD = 0;
    if (normalizedSalaryType === 'daily') {
      calculatedAmountUSD = (user.salaryUSD || 0) * user.workedDays;
    } else {
      // Для фіксованої ставки: використовуємо повну кількість робочих днів у місяці
      calculatedAmountUSD = user.salaryUSD > 0 && user.workingDays > 0 
        ? (user.salaryUSD / user.workingDays) * user.workedDays 
        : 0;
    }

    // USD суми не округлюємо - залишаємо точне значення
    // Округлення до 10 застосовується тільки для UAH

    // Розраховуємо balanceUSD з урахуванням залишку з попереднього місяця в USD
    const userId = normalizePayrollUserId(user.userId);
    const previousBalanceUSD =
      user.previousBalanceUSD ??
      previousMonthUSDRef.current[userId] ??
      0;
    const manualPreviousBalance = (user as any).manualPreviousBalance || 0;
    const balanceUSD = calculatedAmountUSD + previousBalanceUSD + manualPreviousBalance - receivedAmountUSD;

    return {
      calculatedAmountUSD,
      receivedAmountUSD,
      balanceUSD,
      previousBalanceUSD
    };
  };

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

  const formatCurrencyUSD = (amount: number) => {
    // Якщо сума ціла, не показуємо центи
    if (amount % 1 === 0) {
      return `${amount.toLocaleString('uk-UA')}`;
    }
    // Інакше показуємо з центами
    return new Intl.NumberFormat('uk-UA', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  };

  const formatUSDAmount = (amount: number) => {
    // Якщо сума ціла, не показуємо центи
    if (amount % 1 === 0) {
      return `$${amount.toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
    }
    // Інакше показуємо з центами
    return `$${amount.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('uk-UA');
  };

  // Функція для запиту курсу у користувача
  const requestExchangeRateFromUser = (date: Date | string, paymentId?: string, userId?: string): Promise<number> => {
    return new Promise((resolve) => {
      const dateObj = typeof date === 'string' ? new Date(date) : date;
      const dateStr = dateObj.toISOString().split('T')[0];
      const dateFormatted = dateObj.toLocaleDateString('uk-UA');
      
      setExchangeRateDialog({
        open: true,
        date: dateStr,
        dateFormatted,
        onConfirm: async (rate: number) => {
          // Зберігаємо в кеш
          setExchangeRatesCache(prev => ({ ...prev, [dateStr]: rate }));
          
          // Якщо є paymentId та userId, зберігаємо курс в базі даних
          if (paymentId && userId) {
            try {
              const response = await fetch(`/api/payroll/payment/rate`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                  year: selectedYear,
                  month: selectedMonth,
                  userId,
                  paymentId,
                  exchangeRate: rate
                })
              });
              
              if (response.ok) {
                // Оновлюємо дані
                await fetchPayroll();
                showNotification('Курс обміну збережено', 'success');
              } else {
                const errorData = await response.json();
                showNotification(errorData.error || 'Помилка збереження курсу', 'error');
              }
            } catch (error) {
              console.error('Помилка збереження курсу:', error);
              showNotification('Помилка збереження курсу', 'error');
            }
          }
          
          setExchangeRateDialog({ open: false, date: '', dateFormatted: '', onConfirm: () => {} });
          setExchangeRateInput('');
          resolve(rate);
        }
      });
    });
  };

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
      const prevResponse = await fetch(`/api/payroll?year=${previousYear}&month=${previousMonth}`, {
        credentials: 'include',
      });

      if (!prevResponse.ok) {
        showNotification('Не вдалося завантажити дані з попереднього місяця', 'error');
        return;
      }

      const prevData = await prevResponse.json();
      if (!prevData.payroll || !prevData.payroll.users || prevData.payroll.users.length === 0) {
        showNotification('У попередньому місяці немає користувачів', 'info');
        return;
      }

      // Поточний місяць — з API (стейт може бути ще від попереднього періоду)
      let currentUserIds: string[] = [];
      try {
        const currentResponse = await fetch(
          `/api/payroll?year=${selectedYear}&month=${selectedMonth}`,
          { credentials: 'include' }
        );
        if (currentResponse.ok) {
          const currentData = await currentResponse.json();
          currentUserIds = (currentData.payroll?.users || []).map((u: UserPayroll) =>
            normalizePayrollUserId(u.userId)
          );
        }
      } catch {
        currentUserIds = (payroll?.users || []).map((u: UserPayroll) =>
          normalizePayrollUserId(u.userId)
        );
      }

      // Фільтруємо активних користувачів з попереднього місяця, яких ще немає в поточному
      const activeUsers = prevData.payroll.users.filter((u: UserPayroll) => u.isActive);
      const usersToAdd = activeUsers
        .filter((u: UserPayroll) => {
          const userId = normalizePayrollUserId(u.userId);
          return userId && !currentUserIds.includes(userId);
        })
        .map((u: UserPayroll) => {
          // Нормалізуємо salaryType
          let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
          if (u.salaryType) {
            const salaryTypeStr = String(u.salaryType).trim().toLowerCase();
            if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
              normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
            }
          }

          // Отримуємо залишок з попереднього місяця
          const previousBalance = u.balance || 0;
          
          // Отримуємо roundToTen з попереднього місяця
          const roundToTen = u.roundToTen !== undefined ? u.roundToTen : false;

          return {
            userId: normalizePayrollUserId(u.userId) || u.userId,
            userName: resolveUserName(u.userId, u.userName),
            salaryType: normalizedSalaryType,
            salary: u.salary || 0,
            salaryCurrency: u.salaryCurrency || 'UAH',
            salaryUSD: u.salaryUSD || 0,
            hourlyRate: u.hourlyRate !== undefined && u.hourlyRate !== null ? u.hourlyRate : 0,
            workedHours: u.workedHours !== undefined && u.workedHours !== null ? u.workedHours : 0,
            workedDays: 0, // Встановлюємо 0 для відпрацьованих днів
            absentDays: 0,
            isActive: true,
            receivedAmount: 0,
            payments: [],
            previousBalance: previousBalance,
            roundToTen: roundToTen
          };
        });

      if (usersToAdd.length === 0) {
        showNotification('Всі користувачі з попереднього місяця вже є в поточному місяці', 'info');
        return;
      }

      // Використовуємо існуючу функцію для додавання користувачів
      await handleAddUsersAutomatically(usersToAdd);
    } catch (error) {
      console.error('Помилка переносу користувачів:', error);
      showNotification('Помилка переносу користувачів', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyAuctionsFromPreviousMonth = async () => {
    try {
      setSaving(true);
      
      // Очищуємо список вручну доданих користувачів при оновленні
      setManuallyAddedUsers(new Set());
      
      // Отримуємо попередній місяць
      let previousMonth = selectedMonth - 1;
      let previousYear = selectedYear;
      if (previousMonth === 0) {
        previousMonth = 12;
        previousYear = selectedYear - 1;
      }

      // Для режиму аукціонів просто оновлюємо дані
      // Оскільки дані про аукціони беруться автоматично з /api/auctions та /api/cars-restored
      // і не залежать від зарплатної відомості
      
      showNotification('Дані про аукціони оновлено', 'info');
      
      // Оновлюємо дані аукціонів
      await fetchAuctionsPayroll();
      
    } catch (error) {
      console.error('Помилка оновлення даних аукціонів:', error);
      showNotification('Помилка оновлення даних аукціонів', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !userPermissions) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (!hasToolAccess(userPermissions, 'payroll')) {
    return (
      <Container maxWidth="xl">
        <Box sx={{ py: 3, textAlign: 'center' }}>
          <Alert severity="error">У вас немає дозволу на доступ до цього розділу</Alert>
        </Box>
      </Container>
    );
  }

  // Дані річного звіту для активного типу нарахування (ставка / відсоток).
  // Користувач може бути одночасно на ставці та відсотку - це два незалежні баланси.
  const yearlyIsPercentageReport = yearlyPaymentsUserType === 'percentage';
  const yearlyReportSalary = yearlyReport?.salary ?? null;
  const yearlyReportPercentage = yearlyReport?.percentage ?? null;
  const yearlyActiveReport = yearlyIsPercentageReport ? yearlyReportPercentage : yearlyReportSalary;
  // Виплати активного типу: sourceType приходить з API; якщо його немає (старий формат) - показуємо всі
  const yearlyActivePayments = yearlyReport
    ? yearlyPayments.filter(p => !p.sourceType || p.sourceType === yearlyPaymentsUserType)
    : yearlyPayments;

  return (
    <Container maxWidth="xl">
      <Box sx={{ py: 3 }}>
        <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 3 }}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={6} md={2}>
              <FormControl fullWidth>
                <InputLabel>Рік</InputLabel>
                <Select
                  value={years.includes(selectedYear) ? selectedYear : (years[0] ?? currentYear)}
                  label="Рік"
                  onChange={(e) => {
                    const newYear = Number(e.target.value);
                    setSelectedYear(newYear);
                    // Якщо поточний місяць у новому році недоступний — беремо останній доступний
                    if (!isPeriodSelectable(newYear, selectedMonth)) {
                      const monthsForYear = (yearMonths[newYear] || [])
                        .filter((m) => !isFuturePeriod(newYear, m))
                        .sort((a, b) => b - a);
                      if (monthsForYear.length > 0) {
                        setSelectedMonth(monthsForYear[0]);
                      } else if (newYear === currentYear) {
                        setSelectedMonth(currentMonth);
                      }
                    }
                  }}
                >
                  {years.map((year: number) => (
                    <MenuItem key={year} value={year}>{year}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={6}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <IconButton
                  onClick={() => {
                    const prev = findAdjacentSelectablePeriod(selectedYear, selectedMonth, -1);
                    if (!prev) return;
                    setSelectedMonth(prev.month);
                    setSelectedYear(prev.year);
                  }}
                  disabled={!canGoPrevPeriod}
                  color="primary"
                  title="Попередній місяць"
                >
                  <ChevronLeftIcon />
                </IconButton>
              <FormControl fullWidth>
                <InputLabel>Місяць</InputLabel>
                <Select
                  value={selectedMonth}
                  label="Місяць"
                  onChange={(e) => {
                    const newMonth = Number(e.target.value);
                    if (!isPeriodSelectable(selectedYear, newMonth)) return;
                    setSelectedMonth(newMonth);
                  }}
                >
                  {monthNames.map((name, index) => {
                    const monthValue = index + 1;
                    const selectable = isPeriodSelectable(selectedYear, monthValue);
                    const yearMonthsList = yearMonths[selectedYear] || [];
                    const hasData = yearMonthsList.includes(monthValue);
                    return (
                      <MenuItem 
                        key={monthValue} 
                        value={monthValue}
                        disabled={!selectable}
                        sx={{
                          color: selectable ? 'inherit' : 'text.disabled',
                          fontWeight: hasData ? 'inherit' : 'normal'
                        }}
                      >
                        {name}
                      </MenuItem>
                    );
                  })}
                </Select>
              </FormControl>
                <IconButton
                  onClick={() => {
                    const next = findAdjacentSelectablePeriod(selectedYear, selectedMonth, 1);
                    if (!next) return;
                    setSelectedMonth(next.month);
                    setSelectedYear(next.year);
                  }}
                  disabled={!canGoNextPeriod}
                  color="primary"
                  title="Наступний місяць"
                >
                  <ChevronRightIcon />
                </IconButton>
              </Box>
            </Grid>
            <Grid item xs={12} sm={12} md={4}>
              <Box sx={{ display: 'flex', gap: 1, justifyContent: { xs: 'flex-start', md: 'flex-end' }, alignItems: 'center', flexWrap: 'wrap' }}>
                {(viewMode === 'salary' || viewMode === 'percentage' || viewMode === 'auctions') && (
                  <>
                    <IconButton
                      color="primary"
                      onClick={viewMode === 'auctions' ? handleCopyAuctionsFromPreviousMonth : handleCopyFromPreviousMonth}
                      disabled={saving}
                      title={viewMode === 'auctions' ? "Оновити дані аукціонів" : "Перенести користувачів з минулого місяця"}
                    >
                      <PeopleIcon />
                    </IconButton>
                    <IconButton
                      color="info"
                      onClick={() => setShowCacheControls(!showCacheControls)}
                      title="Управління кешем"
                    >
                      <CachedIcon />
                    </IconButton>
                    {showCacheControls && (
                      <Box sx={{ display: 'flex', gap: 0.5, ml: 1 }}>
                        <IconButton
                          color="warning"
                          onClick={handleManualCacheClear}
                          title="Очистити кеш"
                          size="small"
                        >
                          <RefreshIcon />
                        </IconButton>
                        <IconButton
                          color="error"
                          onClick={handleForceRefresh}
                          title="Примусове оновлення всіх даних"
                          size="small"
                        >
                          <SyncIcon />
                        </IconButton>
                      </Box>
                    )}
                    <IconButton
                      color="primary"
                      onClick={async () => {
                        if (viewMode === 'auctions') {
                          // Для режиму аукціонів просто відкриваємо діалог вибору користувачів
                          setSelectedUsers([]);
                          setAddUserDialogOpen(true);
                          return;
                        }
                        
                        // Завантажуємо активних користувачів з попереднього місяця
                        let previousMonth = selectedMonth - 1;
                        let previousYear = selectedYear;
                        if (previousMonth === 0) {
                          previousMonth = 12;
                          previousYear = selectedYear - 1;
                        }

                        try {
                          const prevResponse = await fetch(`/api/payroll?year=${previousYear}&month=${previousMonth}`, {
                            credentials: 'include',
                          });
                          if (prevResponse.ok) {
                            const prevData = await prevResponse.json();
                            if (prevData.payroll) {
                              const activeUsersFromPrev = prevData.payroll.users
                                .filter((u: UserPayroll) => u.isActive)
                                .map((u: UserPayroll) => {
                                  const user = users.find(us => us._id === u.userId);
                                  return user;
                                })
                                .filter(Boolean) as User[];
                              
                              if (activeUsersFromPrev.length > 0) {
                                setSelectedUsers(activeUsersFromPrev);
                              }
                            }
                          }
                        } catch (error) {
                          // Ігноруємо помилку
                        }
                        setAddUserDialogOpen(true);
                      }}
                      title="Додати користувачів"
                    >
                      <PersonAddIcon />
                    </IconButton>
                  </>
                )}
                <ToggleButtonGroup
                  value={viewMode}
                  exclusive
                  onChange={(e, newMode) => {
                    if (newMode !== null) {
                      setViewMode(newMode);
                    }
                  }}
                  size="small"
                >
                  <ToggleButton value="salary">Ставка</ToggleButton>
                  <ToggleButton value="percentage">Відсоток</ToggleButton>
                  <ToggleButton value="auctions">Аукціони</ToggleButton>
                </ToggleButtonGroup>
              </Box>
            </Grid>
          </Grid>
        </Paper>

        {loading || (viewMode === 'percentage' && earningsLoading) || (viewMode === 'auctions' && auctionsLoading) ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            {viewMode === 'percentage' ? (
          // Режим відображення працівників з відсотком
          percentagePayroll.length > 0 ? (
            isMobile ? (
              // Мобільна версія - картки
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {[...percentagePayroll].sort((a, b) => {
                  const nameA = (a.userName || '').toLowerCase();
                  const nameB = (b.userName || '').toLowerCase();
                  return nameA.localeCompare(nameB, 'uk');
                }).map((pUser) => {
                  // Перевіряємо, чи є цей працівник у зарплатній відомості (комбінований випадок)
                  const payrollUser = payroll?.users?.find((u: UserPayroll) => {
                    let uId: string;
                    if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                      uId = (u.userId as any)._id.toString();
                    } else {
                      uId = String(u.userId || '');
                    }
                    let pUserId: string;
                    if (typeof pUser.userId === 'object' && pUser.userId !== null && '_id' in pUser.userId) {
                      pUserId = (pUser.userId as any)._id.toString();
                    } else {
                      pUserId = String(pUser.userId || '');
                    }
                    return uId === pUserId;
                  });

                  let userIdKey: string;
                  if (typeof pUser.userId === 'object' && pUser.userId !== null && '_id' in pUser.userId) {
                    userIdKey = (pUser.userId as any)._id.toString();
                  } else {
                    userIdKey = String(pUser.userId || '');
                  }

                  return (
                    <Card key={userIdKey} sx={{ mb: 2 }}>
                      <CardContent>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                          <Box>
                            <Typography variant="h6" fontWeight="bold">
                              {pUser.userName}
                            </Typography>
                            {!pUser.isActive && (
                              <Chip label="Прибрано" size="small" color="default" sx={{ mt: 0.5 }} />
                            )}
                          </Box>
                        </Box>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                          {pUser.ordersCount !== undefined && (
                            <>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                <Typography variant="caption" color="text.secondary">Замовлень</Typography>
                                <Typography variant="body2" fontWeight="medium">{pUser.ordersCount}</Typography>
                              </Box>
                              <Divider />
                            </>
                          )}
                          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption" color="text.secondary">Нараховано</Typography>
                            <Typography variant="body2" fontWeight="bold" color="success.main">
                              ${pUser.calculatedAmount.toFixed(2)}
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption" color="text.secondary">Отримано</Typography>
                            <Typography variant="body2">${pUser.receivedAmount.toFixed(2)}</Typography>
                          </Box>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption" color="text.secondary">Баланс</Typography>
                            <Typography 
                              variant="body2" 
                              fontWeight="bold"
                              color={pUser.balance < 0 ? 'error.main' : pUser.balance > 0 ? 'success.main' : 'text.primary'}
                            >
                              ${pUser.balance.toFixed(2)}
                            </Typography>
                          </Box>
                          {pUser.manualPreviousBalance !== undefined && pUser.manualPreviousBalance > 0 && (
                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                              <Typography variant="caption" color="text.secondary">Додатковий залишок</Typography>
                              <Typography variant="body2" color="info.main">
                                ${pUser.manualPreviousBalance.toFixed(2)}
                              </Typography>
                            </Box>
                          )}
                          {pUser.percent1Amount !== undefined && (
                            <>
                              <Divider />
                              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                <Typography variant="caption" color="text.secondary">% #1</Typography>
                                <Typography variant="body2">${pUser.percent1Amount.toFixed(2)}</Typography>
                              </Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                <Typography variant="caption" color="text.secondary">% #2</Typography>
                                <Typography variant="body2">${pUser.percent2Amount?.toFixed(2) || '0.00'}</Typography>
                              </Box>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                <Typography variant="caption" color="text.secondary">Екстра</Typography>
                                <Typography variant="body2">${pUser.extra?.toFixed(2) || '0.00'}</Typography>
                              </Box>
                            </>
                          )}
                          {pUser.payments.length > 0 && (
                            <>
                              <Divider />
                              <Box>
                                <Typography variant="caption" fontWeight="bold" sx={{ display: 'block', mb: 1 }}>
                                  Отримання коштів:
                                </Typography>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                  {[...pUser.payments].sort((a, b) => {
                                    const dateA = new Date(a.paymentDate).getTime();
                                    const dateB = new Date(b.paymentDate).getTime();
                                    return dateA - dateB;
                                  }).map((payment) => {
                                    const paymentId = typeof payment._id === 'object' && payment._id !== null && '_id' in payment._id
                                      ? (payment._id as any)._id.toString()
                                      : String(payment._id || '');
                                    
                                    // Для працівників з відсотком показуємо суму в тій валюті, в якій вона була виплачена
                                    const paymentAny = payment as any;
                                    const paymentAmount = paymentAny.amount;
                                    const paymentCurrency = paymentAny.currency || 'USD';
                                    
                                    // Отримуємо курс обміну тільки з payment (з БД)
                                    const rate = (paymentAny.exchangeRate && paymentAny.exchangeRate > 0) 
                                      ? paymentAny.exchangeRate 
                                      : null;
                                    
                                    let labelText = '';
                                    if (paymentCurrency === 'UAH') {
                                      // Виплата в грн - показуємо суму в грн з еквівалентом в $ в дужках
                                      const uahAmount = paymentAmount.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                                      if (rate) {
                                        const usdEquivalent = (paymentAmount / rate).toFixed(2);
                                        labelText = `${uahAmount} грн ($${usdEquivalent}) - ${formatDate(payment.paymentDate)}`;
                                      } else {
                                        labelText = `${uahAmount} грн - ${formatDate(payment.paymentDate)}`;
                                      }
                                    } else {
                                      // Виплата в USD - показуємо суму в $ з еквівалентом в грн в дужках (якщо є курс)
                                      const usdAmount = formatUSDAmount(paymentAmount);
                                      if (rate) {
                                        const uahEquivalent = Math.round(paymentAmount * rate).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                                        labelText = `${usdAmount} (${uahEquivalent} грн) - ${formatDate(payment.paymentDate)}`;
                                      } else {
                                        labelText = `${usdAmount} - ${formatDate(payment.paymentDate)}`;
                                      }
                                    }
                                    
                                    return (
                                      <Tooltip key={paymentId} title={payment.comment || ''} arrow>
                                        <Chip
                                          label={labelText}
                                          size="small"
                                          onDelete={() => {
                                            handleDeletePercentagePayment(userIdKey, paymentId);
                                          }}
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
                                                  handleEditPercentagePayment(userIdKey, paymentId, payment);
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
                                                  handleDeletePercentagePayment(userIdKey, paymentId);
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
                                          sx={{ 
                                            mr: 1, 
                                            mb: 0.5
                                          }}
                                        />
                                      </Tooltip>
                                    );
                                  })}
                                </Box>
                              </Box>
                            </>
                          )}
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 2 }}>
                          {(() => {
                            // Перевіряємо, чи це поточний місяць (не майбутній)
                            const currentDate = new Date();
                            const currentYear = currentDate.getFullYear();
                            const currentMonth = currentDate.getMonth() + 1;
                            const isCurrentOrPastMonth = selectedYear < currentYear || 
                              (selectedYear === currentYear && selectedMonth <= currentMonth);
                            
                            if (!isCurrentOrPastMonth) {
                              return null; // Не показуємо кнопку для майбутніх місяців
                            }
                            
                            return (
                              <IconButton
                                size="small"
                                onClick={() => {
                                  // Отримуємо актуальне значення з percentagePayroll
                                  const currentUser = percentagePayroll.find((u) => {
                                    let uId: string;
                                    if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                                      uId = (u.userId as any)._id.toString();
                                    } else {
                                      uId = String(u.userId || '');
                                    }
                                    let pUserId: string;
                                    if (typeof pUser.userId === 'object' && pUser.userId !== null && '_id' in pUser.userId) {
                                      pUserId = (pUser.userId as any)._id.toString();
                                    } else {
                                      pUserId = String(pUser.userId || '');
                                    }
                                    return uId === pUserId;
                                  });
                                  
                                  const balanceValue = currentUser?.manualPreviousBalance ?? pUser.manualPreviousBalance ?? 0;
                                  setEditingPercentageUser(pUser);
                                  setManualPreviousBalance(balanceValue.toString());
                                  setPercentageBalanceDialogOpen(true);
                                }}
                                color="secondary"
                                title="Додати залишок за попередні періоди"
                              >
                                <AccountBalanceIcon />
                              </IconButton>
                            );
                          })()}
                          <IconButton
                            size="small"
                            onClick={() => {
                              setPaymentUser(pUser as any);
                              setPaymentCurrency('USD');
                              setMultiplePayments([{amount: '', date: new Date().toISOString().split('T')[0], currency: 'USD', comment: ''}]);
                              setPaymentDialogOpen(true);
                            }}
                            color="primary"
                            title="Додати виплату"
                          >
                            <PaymentIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => handleViewYearlyPaymentsPercentage(pUser)}
                            color="primary"
                            title="Перегляд виплат за рік"
                          >
                            <ReceiptLongIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => {
                              handleDeletePercentageUser(userIdKey, pUser.userName);
                            }}
                            color="error"
                            title="Видалити працівника"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Box>
                      </CardContent>
                    </Card>
                  );
                })}
              </Box>
            ) : (
              // Десктопна версія - таблиця
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Ім'я</TableCell>
                      <TableCell align="right">Нараховано</TableCell>
                      <TableCell align="right">Отримано</TableCell>
                      <TableCell align="right">Баланс</TableCell>
                      <TableCell align="center">Дії</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {[...percentagePayroll].sort((a, b) => {
                      const nameA = (a.userName || '').toLowerCase();
                      const nameB = (b.userName || '').toLowerCase();
                      return nameA.localeCompare(nameB, 'uk');
                    }).map((pUser) => {
                      // Перевіряємо, чи є цей працівник у зарплатній відомості (комбінований випадок)
                      const payrollUser = payroll?.users.find((u: UserPayroll) => {
                        let uId: string;
                        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                          uId = (u.userId as any)._id.toString();
                        } else {
                          uId = String(u.userId || '');
                        }
                        let pUserId: string;
                        if (typeof pUser.userId === 'object' && pUser.userId !== null && '_id' in pUser.userId) {
                          pUserId = (pUser.userId as any)._id.toString();
                        } else {
                          pUserId = String(pUser.userId || '');
                        }
                        return uId === pUserId;
                      });

                      let userIdKey: string;
                      if (typeof pUser.userId === 'object' && pUser.userId !== null && '_id' in pUser.userId) {
                        userIdKey = (pUser.userId as any)._id.toString();
                      } else {
                        userIdKey = String(pUser.userId || '');
                      }

                      return (
                        <React.Fragment key={userIdKey}>
                          <TableRow hover>
                            <TableCell>
                              <Box>
                                <Typography variant="body2" fontWeight="bold">
                                  {pUser.userName}
                                </Typography>
                                {!pUser.isActive && (
                                  <Chip label="Прибрано" size="small" color="default" sx={{ mt: 0.5 }} />
                                )}
                              </Box>
                            </TableCell>
                            <TableCell align="right">
                              <Typography variant="body2" fontWeight="bold" color="success.main">
                                ${pUser.calculatedAmount.toFixed(2)}
                              </Typography>
                            </TableCell>
                            <TableCell align="right">
                              <Box>
                                <Typography variant="body2">${pUser.receivedAmount.toFixed(2)}</Typography>
                              </Box>
                            </TableCell>
                            <TableCell align="right">
                              <Box>
                                <Typography
                                  variant="body2"
                                  color={pUser.balance < 0 ? 'error.main' : pUser.balance > 0 ? 'success.main' : 'text.primary'}
                                  fontWeight="bold"
                                >
                                  ${pUser.balance.toFixed(2)}
                                </Typography>
                                {pUser.manualPreviousBalance !== undefined && pUser.manualPreviousBalance > 0 && (
                                  <Typography variant="caption" color="info.main" sx={{ display: 'block', mt: 0.5 }}>
                                    +${pUser.manualPreviousBalance.toFixed(2)} (додатково)
                                  </Typography>
                                )}
                              </Box>
                            </TableCell>
                            <TableCell align="center">
                              {(() => {
                                // Перевіряємо, чи це поточний місяць (не майбутній)
                                const currentDate = new Date();
                                const currentYear = currentDate.getFullYear();
                                const currentMonth = currentDate.getMonth() + 1;
                                const isCurrentOrPastMonth = selectedYear < currentYear || 
                                  (selectedYear === currentYear && selectedMonth <= currentMonth);
                                
                                if (!isCurrentOrPastMonth) {
                                  return null; // Не показуємо кнопку для майбутніх місяців
                                }
                                
                                return (
                                  <IconButton
                                    size="small"
                                    onClick={() => {
                                      // Отримуємо актуальне значення з percentagePayroll
                                      const currentUser = percentagePayroll.find((u) => {
                                        let uId: string;
                                        if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                                          uId = (u.userId as any)._id.toString();
                                        } else {
                                          uId = String(u.userId || '');
                                        }
                                        let pUserId: string;
                                        if (typeof pUser.userId === 'object' && pUser.userId !== null && '_id' in pUser.userId) {
                                          pUserId = (pUser.userId as any)._id.toString();
                                        } else {
                                          pUserId = String(pUser.userId || '');
                                        }
                                        return uId === pUserId;
                                      });
                                      
                                      const balanceValue = currentUser?.manualPreviousBalance ?? pUser.manualPreviousBalance ?? 0;
                                      setEditingPercentageUser(pUser);
                                      setManualPreviousBalance(balanceValue.toString());
                                      setPercentageBalanceDialogOpen(true);
                                    }}
                                    color="secondary"
                                    title="Додати залишок за попередні періоди"
                                  >
                                    <AccountBalanceIcon />
                                  </IconButton>
                                );
                              })()}
                              <IconButton
                                size="small"
                                onClick={() => {
                                  setPaymentUser(pUser as any);
                                  setPaymentCurrency('USD');
                                  setMultiplePayments([{amount: '', date: new Date().toISOString().split('T')[0], currency: 'USD', comment: ''}]);
                                  setPaymentDialogOpen(true);
                                }}
                                color="primary"
                                title="Додати виплату"
                              >
                                <PaymentIcon />
                              </IconButton>
                              <IconButton
                                size="small"
                                onClick={() => handleViewYearlyPaymentsPercentage(pUser)}
                                color="primary"
                                title="Перегляд виплат за рік"
                              >
                                <ReceiptLongIcon />
                              </IconButton>
                              <IconButton
                                size="small"
                                onClick={() => {
                                  handleDeletePercentageUser(userIdKey, pUser.userName);
                                }}
                                color="error"
                              >
                                <DeleteIcon />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                          {pUser.payments.length > 0 && (
                            <TableRow>
                              <TableCell colSpan={5} sx={{ py: 1, pl: 4, backgroundColor: isDarkMode ? 'action.hover' : 'grey.50' }}>
                                <Typography variant="caption" fontWeight="bold" sx={{ mr: 2 }}>
                                  Отримання коштів:
                                </Typography>
                                {[...pUser.payments].sort((a, b) => {
                                  const dateA = new Date(a.paymentDate).getTime();
                                  const dateB = new Date(b.paymentDate).getTime();
                                  return dateA - dateB;
                                }).map((payment) => {
                                  const paymentId = typeof payment._id === 'object' && payment._id !== null && '_id' in payment._id
                                    ? (payment._id as any)._id.toString()
                                    : String(payment._id || '');
                                  
                                  // Для працівників з відсотком показуємо суму в тій валюті, в якій вона була виплачена
                                  const paymentAny = payment as any;
                                  const paymentAmount = paymentAny.amount;
                                  const paymentCurrency = paymentAny.currency || 'USD';
                                  
                                  // Отримуємо курс обміну тільки з payment (з БД)
                                  const rate = (paymentAny.exchangeRate && paymentAny.exchangeRate > 0) 
                                    ? paymentAny.exchangeRate 
                                    : null;
                                  
                                  let labelText = '';
                                  if (paymentCurrency === 'UAH') {
                                    // Виплата в грн - показуємо суму в грн з еквівалентом в $ в дужках
                                    const uahAmount = paymentAmount.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                                    if (rate) {
                                      const usdEquivalent = (paymentAmount / rate).toFixed(2);
                                      labelText = `${uahAmount} грн ($${usdEquivalent}) - ${formatDate(payment.paymentDate)}`;
                                    } else {
                                      labelText = `${uahAmount} грн - ${formatDate(payment.paymentDate)}`;
                                    }
                                  } else {
                                    // Виплата в USD - показуємо суму в $ з еквівалентом в грн в дужках (якщо є курс)
                                    const usdAmount = formatUSDAmount(paymentAmount);
                                    if (rate) {
                                      const uahEquivalent = Math.round(paymentAmount * rate).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                                      labelText = `${usdAmount} (${uahEquivalent} грн) - ${formatDate(payment.paymentDate)}`;
                                    } else {
                                      labelText = `${usdAmount} - ${formatDate(payment.paymentDate)}`;
                                    }
                                  }
                                  
                                  return (
                                    <Tooltip key={paymentId} title={payment.comment || ''} arrow>
                                      <Chip
                                        label={labelText}
                                        size="small"
                                        onDelete={() => {
                                          handleDeletePercentagePayment(userIdKey, paymentId);
                                        }}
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
                                              handleEditPercentagePayment(userIdKey, paymentId, payment);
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
                                              handleDeletePercentagePayment(userIdKey, paymentId);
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
                                      sx={{ mr: 1, mb: 0.5 }}
                                    />
                                    </Tooltip>
                                  );
                                })}
                              </TableCell>
                            </TableRow>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )
          ) : (
            <Paper sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body1" color="text.secondary">
                Немає даних про заробіток за вибраний місяць
              </Typography>
            </Paper>
          )
        ) : viewMode === 'auctions' ? (
          // Режим відображення аукціонів
          auctionsPayroll.length > 0 ? (
            isMobile ? (
              // Мобільна версія - картки
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {auctionsPayroll.map((user) => (
                  <Card key={user.userId} sx={{ mb: 2 }}>
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                        <Box>
                          <Typography variant="h6" fontWeight="bold">
                            {user.userName}
                          </Typography>
                        </Box>
                      </Box>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        {user.auctionsCount > 0 && (
                          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption" color="text.secondary">Аукціони</Typography>
                            <Typography variant="body2" fontWeight="medium">{user.auctionsCount} шт.</Typography>
                          </Box>
                        )}
                        {user.restoredCount > 0 && (
                          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption" color="text.secondary">Відновлені</Typography>
                            <Typography variant="body2" fontWeight="medium">{user.restoredCount} шт.</Typography>
                          </Box>
                        )}
                        {user.auctionsReward > 0 && (
                          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption" color="text.secondary">Винагорода аукціони</Typography>
                            <Typography variant="body2" fontWeight="medium" color="success.main">
                              ${user.auctionsReward.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </Typography>
                          </Box>
                        )}
                        {user.restoredReward > 0 && (
                          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption" color="text.secondary">Винагорода відновлені</Typography>
                            <Typography variant="body2" fontWeight="medium" color="success.main">
                              ${user.restoredReward.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </Typography>
                          </Box>
                        )}
                        <Divider />
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                          <Typography variant="subtitle2" fontWeight="bold">Загальна винагорода</Typography>
                          <Typography variant="h6" fontWeight="bold" color="primary.main">
                            ${user.totalReward.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </Typography>
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                ))}
              </Box>
            ) : (
              // Десктопна версія - таблиця
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Користувач</TableCell>
                      <TableCell align="center">Аукціони</TableCell>
                      <TableCell align="center">Відновлені</TableCell>
                      <TableCell align="right">Винагорода аукціони</TableCell>
                      <TableCell align="right">Винагорода відновлені</TableCell>
                      <TableCell align="right">Загальна винагорода</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {auctionsPayroll.map((user) => (
                      <TableRow key={user.userId}>
                        <TableCell>
                          <Typography variant="body2" fontWeight="medium">
                            {user.userName}
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          {user.auctionsCount > 0 ? (
                            <Chip 
                              label={`${user.auctionsCount} шт.`} 
                              size="small" 
                              color="primary" 
                              variant="outlined"
                            />
                          ) : (
                            <Typography variant="body2" color="text.secondary">-</Typography>
                          )}
                        </TableCell>
                        <TableCell align="center">
                          {user.restoredCount > 0 ? (
                            <Chip 
                              label={`${user.restoredCount} шт.`} 
                              size="small" 
                              color="secondary" 
                              variant="outlined"
                            />
                          ) : (
                            <Typography variant="body2" color="text.secondary">-</Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          {user.auctionsReward > 0 ? (
                            <Typography variant="body2" fontWeight="medium" color="success.main">
                              ${user.auctionsReward.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </Typography>
                          ) : (
                            <Typography variant="body2" color="text.secondary">-</Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          {user.restoredReward > 0 ? (
                            <Typography variant="body2" fontWeight="medium" color="success.main">
                              ${user.restoredReward.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </Typography>
                          ) : (
                            <Typography variant="body2" color="text.secondary">-</Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="h6" fontWeight="bold" color="primary.main">
                            ${user.totalReward.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )
          ) : (
            <Paper sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body1" color="text.secondary">
                Немає даних про аукціони за вибраний місяць
              </Typography>
            </Paper>
          )
        ) : payroll && payroll.users.length > 0 ? (
          isMobile ? (
            // Мобільна версія - картки
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {[...(payroll?.users || [])].sort((a, b) => {
                const nameA = (a.userName || '').toLowerCase();
                const nameB = (b.userName || '').toLowerCase();
                return nameA.localeCompare(nameB, 'uk');
              }).map((user) => {
                let userIdKey: string;
                if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                  userIdKey = (user.userId as any)._id.toString();
                } else {
                  userIdKey = String(user.userId || '');
                }
                
                let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
                if (user.salaryType) {
                  const salaryTypeStr = String(user.salaryType).trim().toLowerCase();
                  if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                    normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
                  }
                }
                
                let userIdValue: string;
                if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                  userIdValue = (user.userId as any)._id.toString();
                } else {
                  userIdValue = String(user.userId || '');
                }
                
                const userRoundToTen = user.roundToTen !== undefined ? Boolean(user.roundToTen) : false;
                const userAutoFillDays = user.autoFillDays !== undefined ? Boolean(user.autoFillDays) : true;
                
                const isExpanded = expandedUsers.has(userIdKey);
                
                return (
                  <Card key={userIdKey} sx={{ mb: 2 }}>
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                          <IconButton
                            size="small"
                            onClick={() => {
                              setExpandedUsers((prev) => {
                                const newSet = new Set(prev);
                                if (newSet.has(userIdKey)) {
                                  newSet.delete(userIdKey);
                                } else {
                                  newSet.add(userIdKey);
                                }
                                return newSet;
                              });
                            }}
                            sx={{ p: 0.5 }}
                          >
                            {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                          </IconButton>
                          <Box>
                            <Typography variant="h6" fontWeight="bold">
                              {user.userName}
                            </Typography>
                            {!user.isActive && (
                              <Chip label="Прибрано" size="small" color="default" sx={{ mt: 0.5 }} />
                            )}
                          </Box>
                        </Box>
                        <Box sx={{ display: 'flex', gap: 0.5 }}>
                          <IconButton
                            size="small"
                            onClick={() => {
                              setEditingUser({ 
                                ...user,
                                userId: userIdValue,
                                salaryType: normalizedSalaryType,
                                salaryCurrency: user.salaryCurrency || 'UAH',
                                salaryUSD: user.salaryUSD || 0,
                                hourlyRate: user.hourlyRate !== undefined && user.hourlyRate !== null ? user.hourlyRate : 0,
                                workedHours: user.workedHours !== undefined && user.workedHours !== null ? user.workedHours : 0,
                                roundToTen: userRoundToTen,
                                autoFillDays: userAutoFillDays,
                                markedDates: user.markedDates || {}
                              });
                              setEditDialogOpen(true);
                            }}
                          >
                            <EditIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => {
                              setPaymentUser(user);
                              // Визначаємо валюту за замовчуванням
                              const defaultCurrency = (user.salaryCurrency === 'USD' || (user.salaryUSD && user.salaryUSD > 0)) ? 'USD' : 'UAH';
                              setPaymentCurrency(defaultCurrency);
                              setMultiplePayments([{amount: '', date: new Date().toISOString().split('T')[0], currency: defaultCurrency, comment: ''}]);
                              setPaymentDialogOpen(true);
                            }}
                            color="primary"
                          >
                            <PaymentIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => {
                              setEditingUser({ 
                                ...user,
                                userId: userIdValue,
                                salaryType: normalizedSalaryType,
                                roundToTen: userRoundToTen,
                                markedDates: user.markedDates || {}
                              });
                              setCalendarDialogOpen(true);
                            }}
                            color="primary"
                          >
                            <EventIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => {
                              let userIdToDelete: string;
                              if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                                userIdToDelete = (user.userId as any)._id.toString();
                              } else {
                                userIdToDelete = String(user.userId || '');
                              }
                              handleDeleteUser(userIdToDelete, user.userName);
                            }}
                            color="error"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Box>
                      </Box>
                      
                      <Divider sx={{ my: 1.5 }} />
                      
                      {/* Основна інформація (завжди видима) */}
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        {/* Перший рядок - Тип оплати та Ставка */}
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Box>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                              Тип оплати
                            </Typography>
                            <Chip 
                              label={normalizedSalaryType === 'fixed' ? 'Ставка' : 'Денна'}
                              size="small"
                              color={normalizedSalaryType === 'fixed' ? 'primary' : 'secondary'}
                            />
                          </Box>
                          <Box sx={{ textAlign: 'right' }}>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                              Ставка/Зарплата
                            </Typography>
                            <Typography variant="body2" fontWeight="bold">
                              {formatCurrency(user.salary)}
                            </Typography>
                            {user.salaryUSD !== undefined && user.salaryUSD !== null && user.salaryUSD > 0 && (
                              <Typography variant="body2" fontWeight="bold" sx={{ display: 'block', mt: 0.5 }}>
                                {formatUSDAmount(user.salaryUSD)}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                        
                        <Divider />
                        
                        {/* Баланс */}
                        <Box>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                            Баланс
                          </Typography>
                          {(() => {
                            const hasOnlyUSDSalary = (!user.salary || user.salary <= 0) && user.salaryUSD && user.salaryUSD > 0;
                            const shouldShowUAH = !hasOnlyUSDSalary || user.balance !== 0;
                            return shouldShowUAH ? (
                              <Typography
                                variant="h6"
                                color={user.balance < 0 ? 'error.main' : user.balance > 0 ? 'success.main' : 'text.primary'}
                                fontWeight="bold"
                              >
                                {formatCurrency(user.balance)}
                              </Typography>
                            ) : null;
                          })()}
                          {(() => {
                            const usdAmounts = calculateUSDAmounts(user);
                            if (usdAmounts.balanceUSD !== 0) {
                              return (
                                <Typography
                                  variant="body2"
                                  color={usdAmounts.balanceUSD < 0 ? 'error.main' : usdAmounts.balanceUSD > 0 ? 'success.main' : 'text.primary'}
                                  fontWeight="bold"
                                  sx={{ display: 'block', mt: 0.5 }}
                                >
                                  {formatUSDAmount(usdAmounts.balanceUSD)}
                                </Typography>
                              );
                            }
                            return null;
                          })()}
                                                  </Box>
                      </Box>
                      
                      {/* Детальна інформація (тільки при розгортанні) */}
                      {isExpanded && (
                        <>
                          <Divider sx={{ my: 1.5 }} />
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                            {/* Другий рядок - Дні */}
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                              <Box sx={{ flex: 1 }}>
                                <Tooltip title="Робочі дні - Відпрацьовано днів / Не працював" arrow>
                                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, cursor: 'help' }}>
                                    Відпрацьовано
                                  </Typography>
                                </Tooltip>
                                <Typography variant="body2" fontWeight="medium">
                                  {user.workingDays} - {user.workedDays % 1 === 0 ? user.workedDays : user.workedDays.toFixed(1)} / {user.absentDays % 1 === 0 ? user.absentDays : user.absentDays.toFixed(1)}
                                </Typography>
                              </Box>
                            </Box>
                            
                            <Divider />
                            
                            {/* Третій рядок - Нараховано та Отримано */}
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                              <Box sx={{ flex: 1 }}>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                  Нараховано
                                </Typography>
                                <Typography variant="body2" fontWeight="bold">
                                  {formatCurrency(user.calculatedAmount)}
                                </Typography>
                                {(() => {
                                  const usdAmounts = calculateUSDAmounts(user);
                                  if (usdAmounts.calculatedAmountUSD > 0) {
                                    return (
                                      <Typography variant="body2" fontWeight="bold" sx={{ display: 'block', mt: 0.5 }}>
                                        {formatUSDAmount(usdAmounts.calculatedAmountUSD)}
                                      </Typography>
                                    );
                                  }
                                  return null;
                                })()}
                              </Box>
                              <Box sx={{ flex: 1, textAlign: 'right' }}>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                  Отримано
                                </Typography>
                                <Typography variant="body2" fontWeight="medium">
                                  {formatCurrency(calculateUahReceivedAmount(user))}
                                </Typography>
                                {(() => {
                                  const usdAmounts = calculateUSDAmounts(user);
                                  if (usdAmounts.receivedAmountUSD > 0) {
                                    return (
                                      <Typography variant="body2" fontWeight="medium" sx={{ display: 'block', mt: 0.5 }}>
                                        {formatUSDAmount(usdAmounts.receivedAmountUSD)}
                                      </Typography>
                                    );
                                  }
                                  return null;
                                })()}
                              </Box>
                            </Box>
                            
                            {/* Виплати */}
                            {user.payments.length > 0 && (
                              <>
                                <Divider />
                                <Box>
                                  <Typography variant="caption" fontWeight="bold" sx={{ display: 'block', mb: 1 }}>
                                    Отримання коштів:
                                  </Typography>
                                  {(() => {
                                    // Діагностика для порівняння з профілем
                                    console.log(`=== ДІАГНОСТИКА ВИПЛАТ В PAYROLL (${user.userName}) ===`);
                                    console.log('Received Amount (з API):', user.receivedAmount);
                                    console.log('Payments:', user.payments);
                                    
                                    let totalUAH = 0;
                                    let totalUSD = 0;
                                    let convertedUSDAmount = 0;
                                    
                                    user.payments.forEach((payment: any, index: number) => {
                                      const paymentCurrency = payment.currency || 'UAH';
                                      const isConvertedUSD = payment.originalCurrency === 'USD' && payment.exchangeRate;
                                      
                                      console.log(`Виплата ${index + 1}:`, {
                                        amount: payment.amount,
                                        currency: paymentCurrency,
                                        originalCurrency: payment.originalCurrency,
                                        exchangeRate: payment.exchangeRate,
                                        isConvertedUSD: isConvertedUSD
                                      });
                                      
                                      if (paymentCurrency === 'UAH' && !isConvertedUSD) {
                                        totalUAH += payment.amount || 0;
                                      } else if (isConvertedUSD) {
                                        totalUAH += payment.amount || 0;
                                        convertedUSDAmount += payment.amount || 0;
                                      } else if (paymentCurrency === 'USD') {
                                        totalUSD += payment.amount || 0;
                                      }
                                    });
                                    
                                    console.log('Розрахунок в payroll:');
                                    console.log('totalUAH:', totalUAH);
                                    console.log('totalUSD:', totalUSD);
                                    console.log('convertedUSDAmount:', convertedUSDAmount);
                                    console.log('user.receivedAmount:', user.receivedAmount);
                                    console.log('Різниця (totalUAH - receivedAmount):', totalUAH - user.receivedAmount);
                                    console.log('Чи збігається сума?', totalUAH === user.receivedAmount ? 'ТАК' : 'НІ');
                                    console.log('=====================================');
                                    
                                    return null; // Не показуємо в UI, тільки в консолі
                                  })()}
                                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                    {[...user.payments].sort((a, b) => {
                                      const dateA = new Date(a.paymentDate).getTime();
                                      const dateB = new Date(b.paymentDate).getTime();
                                      return dateA - dateB;
                                    }).map((payment) => {
                                      const paymentId = typeof payment._id === 'object' && payment._id !== null && '_id' in payment._id
                                        ? (payment._id as any)._id.toString()
                                        : String(payment._id || '');
                                      
                                      // Визначаємо валюту виплати
                                      const paymentAny = payment as any;
                                      const paymentCurrency = paymentAny.currency || 'UAH';
                                      const isUSD = paymentCurrency === 'USD';
                                      
                                      // Форматуємо суму відповідно до валюти
                                      let formattedAmount = '';
                                      if (isUSD) {
                                        const usdAmount = formatUSDAmount(payment.amount);
                                        // Перевіряємо, чи виплата була в грн, але знімалася з USD
                                        // originalCurrency === 'USD' означає, що виплата була в грн, але знімалася з USD
                                        // isAutoDeducted === true означає автоматичне списання з USD балансу
                                        const isUAHPaymentFromUSD = (paymentAny.originalCurrency === 'USD' || paymentAny.isAutoDeducted === true) && paymentAny.exchangeRate && paymentAny.exchangeRate > 0;
                                        // Отримуємо курс обміну тільки з payment (з БД)
                                        const rate = (paymentAny.exchangeRate && paymentAny.exchangeRate > 0) 
                                          ? paymentAny.exchangeRate 
                                          : null;
                                        
                                        // Показуємо грн в дужках тільки якщо виплата була в грн, але знімалася з USD
                                        if (isUAHPaymentFromUSD && rate) {
                                          const uahEquivalent = Math.round(payment.amount * rate).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                                          formattedAmount = `${usdAmount} (${uahEquivalent} грн)`;
                                        } else {
                                          // Виплата одразу в USD - не показуємо грн в дужках
                                          formattedAmount = `${usdAmount}`;
                                        }
                                      } else {
                                        formattedAmount = `${formatCurrency(payment.amount)}`;
                                      }
                                      
                                      return (
                                        <Tooltip key={paymentId} title={payment.comment || ''} arrow>
                                          <Chip
                                            label={`${formattedAmount} - ${formatDate(payment.paymentDate)}`}
                                            size="small"
                                            onDelete={() => {
                                              handleDeletePayment(userIdValue, paymentId);
                                            }}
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
                                                  handleEditPayment(userIdValue, paymentId, payment);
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
                                                  handleDeletePayment(userIdValue, paymentId);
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
                                        />
                                      </Tooltip>
                                    );
                                    })}
                                  </Box>
                                </Box>
                              </>
                            )}
                          </Box>
                        </>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </Box>
          ) : (
            // Десктопна версія - таблиця
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Ім'я</TableCell>
                  <TableCell align="right">Тип оплати</TableCell>
                  <TableCell align="right">Ставка/Зарплата</TableCell>
                  <TableCell align="right">
                    <Tooltip title="Робочі дні - Відпрацьовано днів / Не працював" arrow>
                      <span>Відпрацьовано</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell align="right">Нараховано</TableCell>
                  <TableCell align="right">Отримано</TableCell>
                    <TableCell align="right">Баланс</TableCell>
                  <TableCell align="center">Дії</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {[...(payroll?.users || [])].sort((a, b) => {
                  const nameA = (a.userName || '').toLowerCase();
                  const nameB = (b.userName || '').toLowerCase();
                  return nameA.localeCompare(nameB, 'uk');
                }).map((user) => {
                  // Витягуємо userId правильно для ключа (може бути об'єктом після populate)
                  let userIdKey: string;
                  if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                    userIdKey = (user.userId as any)._id.toString();
                  } else {
                    userIdKey = String(user.userId || '');
                  }
                  
                  return (
                  <React.Fragment key={userIdKey}>
                    <TableRow>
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
                        {(() => {
                          // Нормалізуємо salaryType для правильного відображення
                          let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
                          if (user.salaryType) {
                            const salaryTypeStr = String(user.salaryType).trim().toLowerCase();
                            if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                              normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
                            }
                          }
                          
                          return (
                            <Chip 
                              label={
                                normalizedSalaryType === 'fixed' 
                                  ? 'Ставка' 
                                  : 'Денна'
                              }
                              size="small"
                              color={
                                normalizedSalaryType === 'fixed' 
                                  ? 'primary' 
                                  : 'secondary'
                              }
                            />
                          );
                        })()}
                      </TableCell>
                      <TableCell align="right">
                        {(() => {
                          // Нормалізуємо salaryType для правильного відображення
                          let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
                          if (user.salaryType) {
                            const salaryTypeStr = String(user.salaryType).trim().toLowerCase();
                            if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                              normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
                            }
                          }
                          
                          return (
                            <Box>
                              <Typography variant="body2">
                                {formatCurrency(user.salary)}
                              </Typography>
                              {user.salaryUSD !== undefined && user.salaryUSD !== null && user.salaryUSD > 0 && (
                                <Typography variant="body2" sx={{ display: 'block', mt: 0.5 }}>
                                  {formatUSDAmount(user.salaryUSD)}
                                </Typography>
                              )}
                            </Box>
                          );
                        })()}
                      </TableCell>
                      <TableCell align="right">
                        {user.workingDays} - {user.workedDays % 1 === 0 ? user.workedDays : user.workedDays.toFixed(1)} / {user.absentDays % 1 === 0 ? user.absentDays : user.absentDays.toFixed(1)}
                      </TableCell>
                      <TableCell align="right">
                        <Box>
                          <Typography variant="body2">
                            {formatCurrency(user.calculatedAmount)}
                          </Typography>
                          {(() => {
                            const usdAmounts = calculateUSDAmounts(user);
                            if (usdAmounts.calculatedAmountUSD > 0) {
                              return (
                                <Typography variant="body2" sx={{ display: 'block', mt: 0.5 }}>
                                  {formatUSDAmount(usdAmounts.calculatedAmountUSD)}
                                </Typography>
                              );
                            }
                            return null;
                          })()}
                        </Box>
                      </TableCell>
                      <TableCell align="right">
                        <Box>
                          <Typography variant="body2">{formatCurrency(calculateUahReceivedAmount(user))}</Typography>
                          {(() => {
                            const usdAmounts = calculateUSDAmounts(user);
                            if (usdAmounts.receivedAmountUSD > 0) {
                              return (
                                <Typography variant="body2" sx={{ display: 'block', mt: 0.5 }}>
                                  {formatUSDAmount(usdAmounts.receivedAmountUSD)}
                                </Typography>
                              );
                            }
                            return null;
                          })()}
                        </Box>
                      </TableCell>
                      <TableCell align="right">
                        <Box>
                          {(() => {
                            const hasOnlyUSDSalary = (!user.salary || user.salary <= 0) && user.salaryUSD && user.salaryUSD > 0;
                            const shouldShowUAH = !hasOnlyUSDSalary || user.balance !== 0;
                            return shouldShowUAH ? (
                              <Typography
                                variant="body2"
                                color={user.balance < 0 ? 'error.main' : user.balance > 0 ? 'success.main' : 'text.primary'}
                                fontWeight="bold"
                              >
                                {formatCurrency(user.balance)}
                              </Typography>
                            ) : null;
                          })()}
                          {(() => {
                            const usdAmounts = calculateUSDAmounts(user);
                            if (usdAmounts.balanceUSD !== 0) {
                              return (
                                <Typography
                                  variant="body2"
                                  color={usdAmounts.balanceUSD < 0 ? 'error.main' : usdAmounts.balanceUSD > 0 ? 'success.main' : 'text.primary'}
                                  fontWeight="bold"
                                  sx={{ display: 'block', mt: 0.5 }}
                                >
                                  {formatUSDAmount(usdAmounts.balanceUSD)}
                                </Typography>
                              );
                            }
                            return null;
                          })()}
                                                  </Box>
                      </TableCell>
                      <TableCell align="center">
                        <IconButton
                          size="small"
                          onClick={() => {
                            // Витягуємо userId правильно (може бути об'єктом після populate)
                            let userIdValue: string;
                            if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                              userIdValue = (user.userId as any)._id.toString();
                            } else {
                              userIdValue = String(user.userId || '');
                            }
                            
                            // Переконуємося, що всі поля присутні
                            // Визначаємо правильний salaryType - переконуємося, що читаємо його правильно
                            let userSalaryType: 'fixed' | 'daily' = 'fixed';
                            if (user.salaryType) {
                              const salaryTypeStr = String(user.salaryType).trim().toLowerCase();
                              if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                                userSalaryType = salaryTypeStr as 'fixed' | 'daily';
                              }
                            }
                            
                            // Нормалізуємо roundToTen - переконуємося, що це boolean
                            const userRoundToTen = user.roundToTen !== undefined ? Boolean(user.roundToTen) : false;
                            
                            // Нормалізуємо autoFillDays - переконуємося, що це boolean (за замовчуванням true)
                            const userAutoFillDays = user.autoFillDays !== undefined ? Boolean(user.autoFillDays) : true;
                            
                            // Переконуємося, що salaryType правильно встановлюється
                            const finalSalaryType = userSalaryType;
                            
                            setEditingUser({ 
                              ...user,
                              userId: userIdValue,
                              salaryType: finalSalaryType,
                              salaryCurrency: user.salaryCurrency || 'UAH',
                              salaryUSD: user.salaryUSD || 0,
                              // Переконуємося, що значення 0 не втрачається
                              hourlyRate: user.hourlyRate !== undefined && user.hourlyRate !== null ? user.hourlyRate : 0,
                              workedHours: user.workedHours !== undefined && user.workedHours !== null ? user.workedHours : 0,
                              roundToTen: userRoundToTen,
                              autoFillDays: userAutoFillDays,
                              markedDates: user.markedDates || {}
                            });
                            
                            setEditDialogOpen(true);
                          }}
                        >
                          <EditIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => {
                            setPaymentUser(user);
                            // Визначаємо валюту за замовчуванням
                            const defaultCurrency = (user.salaryCurrency === 'USD' || (user.salaryUSD && user.salaryUSD > 0)) ? 'USD' : 'UAH';
                            setPaymentCurrency(defaultCurrency);
                            setMultiplePayments([{amount: '', date: new Date().toISOString().split('T')[0], currency: defaultCurrency}]);
                            setPaymentDialogOpen(true);
                          }}
                          color="primary"
                          title="Додати виплату"
                        >
                          <PaymentIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => {
                            // Витягуємо userId правильно
                            let userIdValue: string;
                            if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                              userIdValue = (user.userId as any)._id.toString();
                            } else {
                              userIdValue = String(user.userId || '');
                            }
                            
                            // Встановлюємо editingUser для календаря
                            let userSalaryType: 'fixed' | 'daily' = 'fixed';
                            if (user.salaryType) {
                              const salaryTypeStr = String(user.salaryType).trim().toLowerCase();
                              if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                                userSalaryType = salaryTypeStr as 'fixed' | 'daily';
                              }
                            }
                            
                            const userRoundToTen = user.roundToTen !== undefined ? Boolean(user.roundToTen) : false;
                            
                            setEditingUser({ 
                              ...user,
                              userId: userIdValue,
                              salaryType: userSalaryType,
                              salaryCurrency: user.salaryCurrency || 'UAH',
                              salaryUSD: user.salaryUSD || 0,
                              hourlyRate: user.hourlyRate !== undefined && user.hourlyRate !== null ? user.hourlyRate : 0,
                              workedHours: user.workedHours !== undefined && user.workedHours !== null ? user.workedHours : 0,
                              roundToTen: userRoundToTen,
                              markedDates: user.markedDates || {}
                            });
                            
                            setCalendarDialogOpen(true);
                          }}
                          color="secondary"
                          title="Календар відмітки днів"
                        >
                          <EventIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleViewYearlyPayments(user)}
                          color="primary"
                          title="Перегляд виплат за рік"
                        >
                          <ReceiptLongIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => {
                            // Нормалізуємо userId перед передачею
                            let userIdToDelete: string;
                            if (typeof user.userId === 'string') {
                              userIdToDelete = user.userId;
                            } else if (user.userId && typeof user.userId === 'object' && '_id' in user.userId) {
                              userIdToDelete = (user.userId as any)._id.toString();
                            } else {
                              userIdToDelete = String(user.userId || '');
                            }
                            handleDeleteUser(userIdToDelete, user.userName);
                          }}
                          color="error"
                        >
                          <DeleteIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                    {user.payments.length > 0 && (
                      <TableRow>
                        <TableCell colSpan={10} sx={{ py: 1, pl: 4, backgroundColor: isDarkMode ? 'action.hover' : 'grey.50' }}>
                          <Typography variant="caption" fontWeight="bold" sx={{ mr: 2 }}>
                            Отримання коштів:
                          </Typography>
                          {[...user.payments].sort((a, b) => {
                            const dateA = new Date(a.paymentDate).getTime();
                            const dateB = new Date(b.paymentDate).getTime();
                            return dateA - dateB; // Сортування від старіших до новіших
                          }).map((payment) => {
                            // Переконуємося, що _id - рядок для ключа
                            const paymentId = typeof payment._id === 'object' && payment._id !== null && '_id' in payment._id
                              ? (payment._id as any)._id.toString()
                              : String(payment._id || '');
                            
                            return (
                              <Tooltip key={paymentId} title={payment.comment || ''} arrow>
                                <Chip
                                    label={(() => {
                                    const paymentAny = payment as any;
                                    const paymentCurrency = paymentAny.currency || 'UAH';
                                    const isUSD = paymentCurrency === 'USD';
                                    let formattedAmount = '';
                                    if (isUSD) {
                                      const usdAmount = formatUSDAmount(payment.amount);
                                      // Перевіряємо, чи виплата була в грн, але знімалася з USD
                                      // originalCurrency === 'USD' означає, що виплата була в грн, але знімалася з USD
                                      // isAutoDeducted === true означає автоматичне списання з USD балансу
                                      const isUAHPaymentFromUSD = (paymentAny.originalCurrency === 'USD' || paymentAny.isAutoDeducted === true) && paymentAny.exchangeRate && paymentAny.exchangeRate > 0;
                                      // Отримуємо курс обміну: спочатку з payment, потім з кешу на дату
                                      const paymentDateStr = new Date(payment.paymentDate).toISOString().split('T')[0];
                                      const rate = (paymentAny.exchangeRate && paymentAny.exchangeRate > 0) 
                                        ? paymentAny.exchangeRate 
                                        : exchangeRatesCache[paymentDateStr];
                                      
                                      // Показуємо грн в дужках тільки якщо виплата була в грн, але знімалася з USD
                                      if (isUAHPaymentFromUSD && rate) {
                                        const uahEquivalent = Math.round(payment.amount * rate).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                                        formattedAmount = `${usdAmount} (${uahEquivalent} грн)`;
                                      } else {
                                        // Виплата одразу в USD - не показуємо грн в дужках
                                        formattedAmount = `${usdAmount}`;
                                      }
                                    } else {
                                      formattedAmount = `${formatCurrency(payment.amount)}`;
                                    }
                                    return `${formattedAmount} - ${formatDate(payment.paymentDate)}`;
                                  })()}
                                  size="small"
                                  onDelete={() => {
                                    // Витягуємо userId правильно
                                    let userIdValue: string;
                                    if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                                      userIdValue = (user.userId as any)._id.toString();
                                    } else {
                                      userIdValue = String(user.userId || '');
                                    }
                                    handleDeletePayment(userIdValue, paymentId);
                                  }}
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
                                          // Витягуємо userId правильно
                                          let userIdValue: string;
                                          if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                                            userIdValue = (user.userId as any)._id.toString();
                                          } else {
                                            userIdValue = String(user.userId || '');
                                          }
                                          handleEditPayment(userIdValue, paymentId, payment);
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
                                          // Витягуємо userId правильно
                                          let userIdValue: string;
                                          if (typeof user.userId === 'object' && user.userId !== null && '_id' in user.userId) {
                                            userIdValue = (user.userId as any)._id.toString();
                                          } else {
                                            userIdValue = String(user.userId || '');
                                          }
                                          handleDeletePayment(userIdValue, paymentId);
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
                                  sx={{ 
                                    mr: 1, 
                                    mb: 0.5
                                  }}
                                />
                              </Tooltip>
                            );
                          })}
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          )
        ) : (
          <Paper sx={{ p: 4, textAlign: 'center' }}>
            <Typography variant="body1" color="text.secondary">
              Немає даних за вибраний період. Додайте користувачів для початку роботи.
            </Typography>
          </Paper>
        )}
            </>
        )}

        {/* Глобальний діалог вибору користувачів */}
        <UserSelectionDialog
          open={addUserDialogOpen}
          onClose={() => setAddUserDialogOpen(false)}
          onUsersSelected={handleAddUsers}
          title={viewMode === 'auctions' ? "Додати користувачів до режиму аукціонів" : "Додати користувачів до зарплатної відомості"}
          excludeUserIds={
            viewMode === 'auctions' 
              ? [...auctionsPayroll.map(u => u.userId), ...Array.from(manuallyAddedUsers)]
              : payroll?.users.map(u => u.userId) || []
          }
          loading={saving}
          getOptionLabel={(user) => `${user.name} (${user.phone})`}
          searchFields={['name', 'phone', 'email']}
        />

        {/* Діалог редагування користувача */}
        <Dialog 
          open={editDialogOpen} 
          onClose={(event, reason) => {
            // Не закриваємо при кліку поза діалогом
            if (reason === 'backdropClick') {
              return;
            }
            setEditDialogOpen(false);
          }}
          maxWidth="sm" 
          fullWidth
          fullScreen={isMobile}
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {editingUser ? `Редагувати дані користувача: ${editingUser.userName}` : 'Редагувати дані користувача'}
            <IconButton
              onClick={() => setEditDialogOpen(false)}
              size="small"
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            {editingUser && (
              <Box sx={{ pt: 2 }}>
                <FormControl fullWidth sx={{ mb: 2 }}>
                  <InputLabel>Тип оплати</InputLabel>
                  <Select
                    value={(() => {
                      // Нормалізуємо salaryType для правильного відображення в Select
                      let normalizedValue = 'fixed';
                      if (editingUser.salaryType) {
                        const salaryTypeStr = String(editingUser.salaryType).trim().toLowerCase();
                        if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                          normalizedValue = salaryTypeStr;
                        }
                      }
                      
                      return normalizedValue;
                    })()}
                    label="Тип оплати"
                    onChange={(e) => {
                      const newType = e.target.value as 'fixed' | 'daily';
                      
                      // Нормалізуємо новий тип
                      const normalizedNewType = String(newType).trim().toLowerCase() as 'fixed' | 'daily';
                      
                      const updatedUser = {
                        ...editingUser,
                        salaryType: normalizedNewType,
                        // Скидаємо поля, які не потрібні для нового типу
                        hourlyRate: 0,
                        workedHours: 0
                      };
                      
                      setEditingUser(updatedUser);
                    }}
                  >
                    <MenuItem value="fixed">Ставка</MenuItem>
                    <MenuItem value="daily">Денна</MenuItem>
                  </Select>
                </FormControl>
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                      <Grid item xs={6}>
                        <TextField
                          fullWidth
                          label={editingUser.salaryType === 'daily' ? 'Денна ставка (грн)' : 'Зарплата (грн)'}
                          type="number"
                          value={editingUser.salary}
                          onChange={(e) => setEditingUser({
                            ...editingUser,
                            salary: parseFloat(e.target.value) || 0
                          })}
                          inputProps={{ min: 0, step: 0.01 }}
                        />
                      </Grid>
                      <Grid item xs={6}>
                        <TextField
                          fullWidth
                          label={editingUser.salaryType === 'daily' ? 'Денна ставка ($)' : 'Зарплата ($)'}
                          type="number"
                          value={editingUser.salaryUSD || 0}
                          onChange={(e) => setEditingUser({
                            ...editingUser,
                            salaryUSD: parseFloat(e.target.value) || 0
                          })}
                          inputProps={{ min: 0, step: 0.01 }}
                        />
                      </Grid>
                    </Grid>
                <Grid container spacing={2} sx={{ mb: 2 }}>
                  <Grid item xs={12}>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={<CalendarMonthIcon />}
                      onClick={() => setCalendarDialogOpen(true)}
                      sx={{ mb: 2 }}
                    >
                      Відкрити календар для відмітки днів
                    </Button>
                  </Grid>
                </Grid>
                <Grid container spacing={2} sx={{ mb: 2 }}>
                  <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Відпрацьовано днів"
                  type="number"
                  value={editingUser.workedDays}
                  onChange={(e) => {
                    const workedDays = parseFloat(e.target.value) || 0;
                    const maxDays = editingUser.workingDays;
                    const validWorkedDays = Math.min(Math.max(0, workedDays), maxDays);
                    const absentDays = Math.max(0, maxDays - validWorkedDays);
                    setEditingUser({
                      ...editingUser,
                      workedDays: validWorkedDays,
                      absentDays: absentDays
                    });
                  }}
                  inputProps={{ min: 0, max: editingUser.workingDays, step: 0.5 }}
                  helperText="Можна вводити пів дня (0.5)"
                />
                  </Grid>
                  <Grid item xs={6}>
                    <Box sx={{ 
                      display: 'flex', 
                      alignItems: 'center',
                      height: '100%',
                      gap: 1
                    }}>
                      <Typography variant="body2" color="text.secondary">
                        Сума:
                      </Typography>
                      <Typography variant="body1" fontWeight="bold" color="primary">
                        {(() => {
                          const salary = editingUser.salary || 0;
                          const workedDays = editingUser.workedDays || 0;
                          const workingDays = editingUser.workingDays || 1;
                          let calculatedAmount = 0;
                          
                          if (editingUser.salaryType === 'daily') {
                            calculatedAmount = salary * workedDays;
                          } else {
                            // fixed
                            calculatedAmount = salary > 0 && workingDays > 0 
                              ? (salary / workingDays) * workedDays 
                              : 0;
                          }
                          
                          // Застосовуємо округлення, якщо roundToTen встановлено
                          if (editingUser.roundToTen && calculatedAmount > 0) {
                            calculatedAmount = Math.round(calculatedAmount / 10) * 10;
                          }
                          
                          return new Intl.NumberFormat('uk-UA', {
                            style: 'currency',
                            currency: 'UAH',
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2
                          }).format(calculatedAmount);
                        })()}
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>
                <Grid container spacing={2} sx={{ mb: 2 }}>
                  <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="Не працював днів"
                  type="number"
                  value={editingUser.absentDays}
                  onChange={(e) => {
                    const absentDays = parseFloat(e.target.value) || 0;
                    const maxDays = editingUser.workingDays;
                    const validAbsentDays = Math.min(Math.max(0, absentDays), maxDays);
                    const workedDays = Math.max(0, maxDays - validAbsentDays);
                    setEditingUser({
                      ...editingUser,
                      absentDays: validAbsentDays,
                      workedDays: workedDays
                    });
                  }}
                  inputProps={{ min: 0, max: editingUser.workingDays, step: 0.5 }}
                  helperText="Можна вводити пів дня (0.5)"
                />
                  </Grid>
                  <Grid item xs={6}>
                    {/* Пустий простір для вирівнювання */}
                  </Grid>
                </Grid>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={editingUser.isActive}
                      onChange={(e) => setEditingUser({
                        ...editingUser,
                        isActive: e.target.checked
                      })}
                    />
                  }
                  label="Активний (відображати в наступних місяцях)"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={editingUser.roundToTen || false}
                      onChange={(e) => setEditingUser({
                        ...editingUser,
                        roundToTen: e.target.checked
                      })}
                    />
                  }
                  label="Округлювати суму до кратного 10"
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={editingUser.autoFillDays !== undefined ? editingUser.autoFillDays : true}
                      onChange={(e) => setEditingUser({
                        ...editingUser,
                        autoFillDays: e.target.checked
                      })}
                    />
                  }
                  label="Автоматично проставляти дні при настанні поточної дати"
                />
                <Alert severity="info" sx={{ mt: 2 }}>
                  Робочі дні: {editingUser.workingDays}
                </Alert>
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={handleEditUser} variant="contained" disabled={saving} fullWidth>
              {saving ? 'Збереження...' : 'Зберегти'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог календаря для відмітки днів */}
        <Dialog 
          open={calendarDialogOpen} 
          onClose={async (event, reason) => {
            // Не закриваємо при кліку поза діалогом
            if (reason === 'backdropClick') {
              return;
            }
            
            // Автоматично зберігаємо зміни при закритті календаря
            if (editingUser) {
              try {
                setSaving(true);
                
                // Отримуємо актуальні дані з editingUser перед збереженням
                const currentUserData = editingUser;
                
                // Нормалізуємо salaryType перед відправкою
                let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
                if (currentUserData.salaryType) {
                  const salaryTypeStr = String(currentUserData.salaryType).trim().toLowerCase();
                  if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                    normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
                  }
                }
                
                // Перераховуємо workedDays та absentDays на основі markedDates
                const markedDatesForCalc = currentUserData.markedDates || {};
                let calculatedWorkedDays = 0;
                let calculatedAbsentDays = 0;
                
                // Рахуємо відмічені дні
                Object.entries(markedDatesForCalc).forEach(([dateKey, mark]) => {
                  if (mark === 'worked') {
                    calculatedWorkedDays += 1;
                  } else if (mark === 'half') {
                    calculatedWorkedDays += 0.5;
                    calculatedAbsentDays += 0.5;
                  } else if (mark === 'absent') {
                    calculatedAbsentDays += 1;
                  }
                });
                
                // Рахуємо тільки явно відмічені дні
                // Невідмічені дні не додаються до підрахунку absentDays
                // Користувач має явно відмітити дні, щоб вони враховувалися
                
                // Отримуємо поточну дату та вибрані рік/місяць
                const currentDate = new Date();
                const currentYear = currentDate.getFullYear();
                const currentMonth = currentDate.getMonth() + 1;
                const currentDay = currentDate.getDate();
                const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
                const isCurrentMonth = (selectedYear === currentYear && selectedMonth === currentMonth);
                const maxDayForCalc = isCurrentMonth ? currentDay : daysInMonth;
                
                // Рахуємо загальну кількість робочих днів до поточної дати (для поточного місяця) або за весь місяць (для минулих)
                let totalWorkingDaysInPeriod = 0;
                for (let d = 1; d <= maxDayForCalc; d++) {
                  const dateObj = new Date(selectedYear, selectedMonth - 1, d);
                  const dayOfWeekNum = dateObj.getDay();
                  const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
                  
                  if (!isWeekend) {
                    totalWorkingDaysInPeriod += 1;
                  }
                }
                
                console.log('Збереження відміток:', {
                  markedDates: markedDatesForCalc,
                  markedDatesCount: Object.keys(markedDatesForCalc).length,
                  calculatedWorkedDays,
                  calculatedAbsentDays,
                  totalWorkingDaysInPeriod,
                  maxDayForCalc,
                  isCurrentMonth,
                  selectedYear,
                  selectedMonth,
                  currentYear,
                  currentMonth,
                  currentDay,
                  oldWorkedDays: currentUserData.workedDays,
                  oldAbsentDays: currentUserData.absentDays
                });
                
                const response = await fetch('/api/payroll', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'include',
                  body: JSON.stringify({
                    year: selectedYear,
                    month: selectedMonth,
                    userId: String(currentUserData.userId),
                    updates: {
                      salaryType: normalizedSalaryType,
                      salary: currentUserData.salary,
                      salaryCurrency: currentUserData.salaryCurrency || 'UAH',
                      salaryUSD: currentUserData.salaryUSD || 0,
                      hourlyRate: currentUserData.hourlyRate !== undefined && currentUserData.hourlyRate !== null ? currentUserData.hourlyRate : 0,
                      workedHours: currentUserData.workedHours !== undefined && currentUserData.workedHours !== null ? currentUserData.workedHours : 0,
                      workedDays: calculatedWorkedDays,
                      absentDays: calculatedAbsentDays,
                      isActive: currentUserData.isActive,
                      roundToTen: currentUserData.roundToTen || false,
                      markedDates: currentUserData.markedDates || {}
                    }
                  }),
                });
                
                if (response.ok) {
                  const data = await response.json();
                  if (data.payroll && data.payroll.users) {
                    const updatedUser = data.payroll.users.find((u: any) => {
                      let uId: string;
                      if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                        uId = (u.userId as any)._id.toString();
                      } else {
                        uId = String(u.userId || '');
                      }
                      return uId === String(editingUser.userId);
                    });
                    
                    if (updatedUser) {
                      // Конвертуємо markedDates з Map в об'єкт
                      let markedDatesObj: { [key: string]: string } = {};
                      if (updatedUser.markedDates) {
                        if (updatedUser.markedDates instanceof Map) {
                          updatedUser.markedDates.forEach((value: any, key: any) => {
                            markedDatesObj[String(key)] = String(value);
                          });
                        } else if (typeof updatedUser.markedDates === 'object' && updatedUser.markedDates !== null) {
                          markedDatesObj = updatedUser.markedDates as { [key: string]: string };
                        }
                      }
                      
                      // Перераховуємо workedDays та absentDays на основі markedDates
                      let recalculatedWorkedDaysForEditing = 0;
                      let recalculatedAbsentDaysForEditing = 0;
                      
                      Object.entries(markedDatesObj).forEach(([dateKey, mark]) => {
                        if (mark === 'worked') {
                          recalculatedWorkedDaysForEditing += 1;
                        } else if (mark === 'half') {
                          recalculatedWorkedDaysForEditing += 0.5;
                          recalculatedAbsentDaysForEditing += 0.5;
                        } else if (mark === 'absent') {
                          recalculatedAbsentDaysForEditing += 1;
                        }
                      });
                      
                      setEditingUser({
                        ...editingUser,
                        ...updatedUser,
                        userId: editingUser.userId,
                        markedDates: markedDatesObj,
                        workedDays: recalculatedWorkedDaysForEditing,
                        absentDays: recalculatedAbsentDaysForEditing
                      });
                      
                      // Оновлюємо payroll - оновлюємо конкретного користувача в списку
                      setPayroll((prevPayroll) => {
                        if (!prevPayroll) return data.payroll;
                        
                        const updatedUsers = prevPayroll.users.map((u: any) => {
                          let uId: string;
                          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                            uId = (u.userId as any)._id.toString();
                          } else {
                            uId = String(u.userId || '');
                          }
                          
                          if (uId === String(editingUser.userId)) {
                            // Конвертуємо markedDates з Map в об'єкт для оновленого користувача
                            let userMarkedDatesObj: { [key: string]: string } = {};
                            if (updatedUser.markedDates) {
                              if (updatedUser.markedDates instanceof Map) {
                                updatedUser.markedDates.forEach((value: any, key: any) => {
                                  userMarkedDatesObj[String(key)] = String(value);
                                });
                              } else if (typeof updatedUser.markedDates === 'object' && updatedUser.markedDates !== null) {
                                userMarkedDatesObj = updatedUser.markedDates as { [key: string]: string };
                              }
                            }
                            
                            // Перераховуємо workedDays та absentDays на основі markedDates
                            let recalculatedWorkedDays = 0;
                            let recalculatedAbsentDays = 0;
                            
                            Object.entries(userMarkedDatesObj).forEach(([dateKey, mark]) => {
                              if (mark === 'worked') {
                                recalculatedWorkedDays += 1;
                              } else if (mark === 'half') {
                                recalculatedWorkedDays += 0.5;
                                recalculatedAbsentDays += 0.5;
                              } else if (mark === 'absent') {
                                recalculatedAbsentDays += 1;
                              }
                            });
                            
                            return {
                              ...updatedUser,
                              previousBalanceUSD: u.previousBalanceUSD ?? updatedUser.previousBalanceUSD,
                              markedDates: userMarkedDatesObj,
                              workedDays: recalculatedWorkedDays,
                              absentDays: recalculatedAbsentDays
                            };
                          }
                          return u;
                        });
                        
                        return {
                          ...prevPayroll,
                          users: updatedUsers
                        };
                      });
                    }
                  }
                  
                  // Стан вже оновлено вище через setPayroll, тому перезавантаження не потрібне
                }
              } catch (error) {
                console.error('Помилка збереження відміток:', error);
              } finally {
                setSaving(false);
              }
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
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flex: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CalendarMonthIcon />
                <Typography variant="h6">Відмітка робочих днів</Typography>
              </Box>
              {editingUser && (
                <Typography variant="body2" color="text.secondary" sx={{ pl: 4 }}>
                  {editingUser.userName} - {monthNames[selectedMonth - 1]} {selectedYear}
                </Typography>
              )}
            </Box>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              <IconButton
                onClick={() => {
                  if (!editingUser) return;
                  
                  const year = selectedYear;
                  const month = selectedMonth;
                  const currentDate = new Date();
                  const currentYear = currentDate.getFullYear();
                  const currentMonth = currentDate.getMonth() + 1;
                  const currentDay = currentDate.getDate();
                  
                  // Проставляємо всі невідмічені робочі дні до поточної дати як "worked"
                  setEditingUser((prevUser) => {
                    if (!prevUser) return prevUser;
                    
                    const currentMarkedDates = prevUser.markedDates || {};
                    const newMarkedDates = { ...currentMarkedDates };
                    const daysInMonth = new Date(year, month, 0).getDate();
                    
                    // Визначаємо до якого дня проставляти
                    let maxDay = daysInMonth;
                    if (year === currentYear && month === currentMonth) {
                      maxDay = currentDay;
                    } else if (year < currentYear || (year === currentYear && month < currentMonth)) {
                      maxDay = daysInMonth; // Для минулих місяців - всі дні
                    }
                    
                    // Проставляємо невідмічені робочі дні до поточної дати
                    // ВАЖЛИВО: не перезаписуємо вже відмічені дні (включно з вихідними та пів дня)
                    for (let d = 1; d <= maxDay; d++) {
                      const dateObj = new Date(year, month - 1, d);
                      const dayOfWeekNum = dateObj.getDay();
                      const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
                      
                      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                      
                      // Перевіряємо, чи день вже відмічений (будь-яким способом: worked, absent, half)
                      const isAlreadyMarked = newMarkedDates[dateStr] !== undefined && newMarkedDates[dateStr] !== null;
                      
                      // Якщо день вже відмічений, пропускаємо його (не перезаписуємо)
                      if (isAlreadyMarked) continue;
                      
                      // Пропускаємо вихідні дні, якщо вони не відмічені вручну
                      if (isWeekend) continue;
                      
                      // Проставляємо тільки невідмічені робочі дні
                      newMarkedDates[dateStr] = 'worked';
                    }
                    
                    // Перераховуємо workedDays та absentDays
                    let workedDaysCount = 0;
                    let absentDaysCount = 0;
                    
                    // Рахуємо відмічені дні
                    Object.entries(newMarkedDates).forEach(([dateKey, mark]) => {
                      if (mark === 'worked') {
                        workedDaysCount += 1;
                      } else if (mark === 'half') {
                        workedDaysCount += 0.5;
                        absentDaysCount += 0.5;
                      } else if (mark === 'absent') {
                        absentDaysCount += 1;
                      }
                    });
                    
                    // Додаємо невідмічені робочі дні до підрахунку absentDays
                    // Для поточного місяця рахуємо тільки до поточної дати
                    const currentDateForAbsent = new Date();
                    const currentYearForAbsent = currentDateForAbsent.getFullYear();
                    const currentMonthForAbsent = currentDateForAbsent.getMonth() + 1;
                    const currentDayForAbsent = currentDateForAbsent.getDate();
                    const maxDayForAbsentCount = (year === currentYearForAbsent && month === currentMonthForAbsent) ? currentDayForAbsent : daysInMonth;
                    
                    for (let d = 1; d <= maxDayForAbsentCount; d++) {
                      const dateObj = new Date(year, month - 1, d);
                      const dayOfWeekNum = dateObj.getDay();
                      const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
                      
                      if (isWeekend) continue;
                      
                      const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                      
                      if (!newMarkedDates[dateKey]) {
                        absentDaysCount += 1;
                      }
                    }
                    
                    // Позначаємо, що користувач редагував календар для цього періоду
                    hasUserEditedCalendarRef.current = {
                      userId: String(prevUser.userId),
                      year: year,
                      month: month
                    };
                    
                    return {
                      ...prevUser,
                      markedDates: newMarkedDates,
                      workedDays: workedDaysCount,
                      absentDays: absentDaysCount
                    };
                  });
                }}
                size="small"
                title="Проставити всі невідмічені дні до поточної дати як 'Працював'"
                color="primary"
              >
                <AutoFixHighIcon />
              </IconButton>
              <IconButton
                onClick={() => setCalendarDialogOpen(false)}
                size="small"
                sx={{ mt: -1, mr: -1 }}
              >
                <CloseIcon />
              </IconButton>
            </Box>
          </DialogTitle>
          <DialogContent>
            {editingUser && (() => {
              const year = selectedYear;
              const month = selectedMonth;
              const daysInMonth = new Date(year, month, 0).getDate();
              const firstDayOfWeek = new Date(year, month - 1, 1).getDay();
              const adjustedFirstDay = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1; // Понеділок = 0
              
              const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
              
              // Функція для обробки кліку по даті
              const handleDateClick = (day: number) => {
                // Використовуємо функцію оновлення для отримання актуального стану
                setEditingUser((prevUser) => {
                  if (!prevUser) return prevUser;
                  
                  // Отримуємо актуальні markedDates з попереднього стану
                  const currentMarkedDates = prevUser.markedDates || {};
                  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const date = new Date(year, month - 1, day);
                  const dayOfWeek = date.getDay();
                  
                  // Дозволяємо змінювати вихідні дні
                  
                  const currentMark = currentMarkedDates[dateStr];
                  let newMark: 'worked' | 'absent' | 'half' | undefined;
                  
                  // Єдиний цикл для всіх дат: worked → half → absent → unmarked
                  // Дозволяє знімати позначки з будь-яких днів, включно з вихідними
                  if (!currentMark) {
                    newMark = 'worked';
                  } else if (currentMark === 'worked') {
                    newMark = 'half';
                  } else if (currentMark === 'half') {
                    newMark = 'absent';
                  } else if (currentMark === 'absent') {
                    newMark = undefined; // Знімаємо позначку повністю
                  } else {
                    newMark = 'worked'; // Якщо щось інше, встановлюємо працював
                  }
                  
                  const newMarkedDates = { ...currentMarkedDates };
                  if (newMark) {
                    newMarkedDates[dateStr] = newMark;
                  } else {
                    delete newMarkedDates[dateStr];
                  }
                  
                  // Перераховуємо workedDays та absentDays ТІЛЬКИ на основі явно відмічених днів
                  // Невідмічені дні не додаються автоматично до absentDays при кліку на дату
                  // Вони будуть враховані при збереженні або в підсумку
                  let workedDaysCount = 0;
                  let absentDaysCount = 0;
                  
                  // Рахуємо тільки відмічені дні
                  Object.entries(newMarkedDates).forEach(([dateKey, mark]) => {
                    if (mark === 'worked') {
                      workedDaysCount += 1;
                    } else if (mark === 'half') {
                      workedDaysCount += 0.5;
                      absentDaysCount += 0.5;
                    } else if (mark === 'absent') {
                      absentDaysCount += 1;
                    }
                  });
                  
                  // Позначаємо, що користувач редагував календар для цього періоду
                  hasUserEditedCalendarRef.current = {
                    userId: String(prevUser.userId),
                    year: year,
                    month: month
                  };
                  
                  return {
                    ...prevUser,
                    markedDates: newMarkedDates,
                    workedDays: workedDaysCount,
                    absentDays: absentDaysCount
                  };
                });
              };
              
              // Отримуємо актуальні markedDates для відображення
              const markedDates: MarkedDates = editingUser.markedDates || {};
              
              return (
              <Box sx={{ pt: 2 }}>
                  <Box sx={{ 
                    border: '1px solid divider', 
                    borderRadius: 1, 
                    p: 2,
                    backgroundColor: isDarkMode ? 'action.hover' : '#fafafa'
                  }}>
                    {/* Заголовки днів тижня */}
                    <Grid container spacing={isMobile ? 0.5 : 0.1} sx={{ mb: 0.2 }}>
                      {weekDays.map((day) => (
                        <Grid 
                          item 
                          xs 
                          key={day} 
                          sx={{ 
                            textAlign: 'center', 
                            maxWidth: isMobile ? 'auto' : '35px', 
                            width: isMobile ? 'auto' : '35px', 
                            flex: isMobile ? '1 1 0' : '0 0 35px',
                            minWidth: isMobile ? '0' : '35px'
                          }}
                        >
                          <Typography 
                            variant="caption" 
                            fontWeight="bold" 
                            color="text.secondary" 
                            sx={{ fontSize: isMobile ? '0.75rem' : '0.7rem' }}
                          >
                            {day}
                </Typography>
                        </Grid>
                      ))}
                    </Grid>
                    
                    {/* Дні місяця - розбиті на тижні */}
                    {(() => {
                      const weeks: (number | null)[][] = [];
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
                          weeks.push([...currentWeek]);
                          currentWeek = [];
                        }
                      }
                      
                      // Додаємо останній неповний тиждень, якщо він є
                      if (currentWeek.length > 0) {
                        // Додаємо пусті клітинки в кінці, щоб тиждень мав 7 елементів
                        while (currentWeek.length < 7) {
                          currentWeek.push(null);
                        }
                        weeks.push(currentWeek);
                      }
                      
                      return weeks.map((week, weekIndex) => (
                        <Grid container spacing={isMobile ? 0.5 : 0.1} key={`week-${weekIndex}`} sx={{ mb: 0.2 }}>
                          {/* Дні тижня та пусті клітинки */}
                          {week.map((day, dayIndex) => {
                            if (day === null) {
                              // Пуста клітинка
                              return (
                                <Grid 
                                  item 
                                  xs 
                                  key={`empty-${weekIndex}-${dayIndex}`} 
                                  sx={{ 
                                    maxWidth: isMobile ? 'auto' : '35px', 
                                    width: isMobile ? 'auto' : '35px', 
                                    flex: isMobile ? '1 1 0' : '0 0 35px',
                                    minWidth: isMobile ? '0' : '35px'
                                  }}
                                >
                                  <Box sx={{ width: isMobile ? '100%' : '35px', height: isMobile ? '40px' : '35px' }} />
                                </Grid>
                              );
                            }
                            
                            const date = new Date(year, month - 1, day);
                            const dayOfWeek = date.getDay();
                            const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                            
                            return (
                              <Grid 
                                item 
                                xs 
                                key={`day-${weekIndex}-${day}`} 
                                sx={{ 
                                  maxWidth: isMobile ? 'auto' : '35px', 
                                  width: isMobile ? 'auto' : '35px', 
                                  flex: isMobile ? '1 1 0' : '0 0 35px',
                                  minWidth: isMobile ? '0' : '35px'
                                }}
                              >
                                <Button
                                  variant={markedDates[dateStr] ? 'contained' : 'outlined'}
                                  onClick={() => handleDateClick(day)}
                                  sx={{
                                    minWidth: isMobile ? 'auto' : 0,
                                    width: isMobile ? '100%' : '35px',
                                    height: isMobile ? '40px' : '35px',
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
                                    borderColor: 'divider',
                                    fontSize: isMobile ? '0.8rem' : '0.75rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    '&:hover': {
                                      backgroundColor: markedDates[dateStr]
                                        ? getDateColor(day, month, year, markedDates)
                                        : isWeekend
                                          ? (isDarkMode ? 'rgba(255, 255, 255, 0.14)' : '#f5f5f5')
                                          : (isDarkMode ? 'action.hover' : '#e3f2fd'),
                                      opacity: markedDates[dateStr] ? 0.9 : (isWeekend ? 1 : 0.8)
                                    },
                                    '&.Mui-disabled': {
                                      backgroundColor: isDarkMode ? 'rgba(255, 255, 255, 0.06)' : '#f5f5f5',
                                      color: isDarkMode ? 'text.secondary' : '#9e9e9e',
                                      borderColor: 'divider'
                                    }
                                  }}
                                >
                                  {getDateText(day, month, year, markedDates)}
                                </Button>
                              </Grid>
                            );
                          })}
                        </Grid>
                      ));
                    })()}
                    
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
                        // Перераховуємо з урахуванням невідмічених днів
                        let workedDaysCount = 0;
                        let absentDaysCount = 0;
                        
                        // Рахуємо відмічені дні
                        Object.entries(markedDates).forEach(([dateKey, mark]) => {
                          if (mark === 'worked') {
                            workedDaysCount += 1;
                          } else if (mark === 'half') {
                            workedDaysCount += 0.5;
                            absentDaysCount += 0.5;
                          } else if (mark === 'absent') {
                            absentDaysCount += 1;
                          }
                        });
                        
                        // Рахуємо тільки явно відмічені дні
                        // Невідмічені дні не додаються до підрахунку "Не працював днів"
                        // Користувач має явно відмітити дні, щоб вони враховувалися
                        
                        return (
                          <>
                            <Typography variant="body2">
                              Відпрацьовано днів: <strong>{workedDaysCount}</strong>
                            </Typography>
                            <Typography variant="body2">
                              Не працював днів: <strong>{absentDaysCount}</strong>
                            </Typography>
                            <Typography variant="body2">
                              Робочі дні: <strong>{(() => {
                                // Розраховуємо фактичну кількість робочих днів у місяці
                                const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
                                let actualWorkingDays = 0;
                                
                                for (let day = 1; day <= daysInMonth; day++) {
                                  const date = new Date(selectedYear, selectedMonth - 1, day);
                                  const dayOfWeek = date.getDay();
                                  if (dayOfWeek !== 0 && dayOfWeek !== 6) {
                                    actualWorkingDays++;
                                  }
                                }
                                
                                return actualWorkingDays;
                              })()}</strong>
                            </Typography>
                          </>
                        );
                      })()}
                    </Box>
                  </Box>
                </Box>
              );
            })()}
          </DialogContent>
          <DialogActions>
            <Button 
              onClick={async () => {
                // Зберігаємо зміни при натисканні кнопки
                if (editingUser) {
                  try {
                    setSaving(true);
                    
                    // Нормалізуємо salaryType перед відправкою
                    let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
                    if (editingUser.salaryType) {
                      const salaryTypeStr = String(editingUser.salaryType).trim().toLowerCase();
                      if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                        normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
                      }
                    }
                    
                    // Отримуємо актуальні дані з editingUser перед збереженням
                    const currentUserData = editingUser;
                    
                    // Перераховуємо workedDays та absentDays на основі markedDates
                    const markedDatesForCalc = currentUserData.markedDates || {};
                    let calculatedWorkedDays = 0;
                    let calculatedAbsentDays = 0;
                    
                    // Рахуємо відмічені дні
                    Object.entries(markedDatesForCalc).forEach(([dateKey, mark]) => {
                      if (mark === 'worked') {
                        calculatedWorkedDays += 1;
                      } else if (mark === 'half') {
                        calculatedWorkedDays += 0.5;
                        calculatedAbsentDays += 0.5;
                      } else if (mark === 'absent') {
                        calculatedAbsentDays += 1;
                      }
                    });
                    
                    // Додаємо невідмічені робочі дні до підрахунку absentDays
                    // Для поточного місяця рахуємо тільки до поточної дати
                    // Для минулих місяців рахуємо всі дні місяця
                    const currentDate = new Date();
                    const currentYear = currentDate.getFullYear();
                    const currentMonth = currentDate.getMonth() + 1;
                    const currentDay = currentDate.getDate();
                    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
                    const isCurrentMonth = (selectedYear === currentYear && selectedMonth === currentMonth);
                    const maxDayForCalc = isCurrentMonth ? currentDay : daysInMonth;
                    
                    // Рахуємо загальну кількість робочих днів до поточної дати (для поточного місяця) або за весь місяць (для минулих)
                    let totalWorkingDaysInPeriod = 0;
                    for (let d = 1; d <= maxDayForCalc; d++) {
                      const dateObj = new Date(selectedYear, selectedMonth - 1, d);
                      const dayOfWeekNum = dateObj.getDay();
                      const isWeekend = dayOfWeekNum === 0 || dayOfWeekNum === 6;
                      
                      if (!isWeekend) {
                        totalWorkingDaysInPeriod += 1;
                      }
                    }
                    
                    // Відпрацьовані дні вже підраховані з markedDates
                    // Відсутні дні = загальна кількість робочих днів - відпрацьовані дні
                    // Але тільки якщо це не майбутній місяць
                    if (!(selectedYear > currentYear || (selectedYear === currentYear && selectedMonth > currentMonth))) {
                      calculatedAbsentDays = Math.max(0, totalWorkingDaysInPeriod - calculatedWorkedDays);
                    }
                    
                    console.log('Збереження відміток через кнопку:', {
                      markedDates: markedDatesForCalc,
                      markedDatesCount: Object.keys(markedDatesForCalc).length,
                      calculatedWorkedDays,
                      calculatedAbsentDays,
                      totalWorkingDaysInPeriod,
                      maxDayForCalc,
                      isCurrentMonth,
                      selectedYear,
                      selectedMonth,
                      currentYear,
                      currentMonth,
                      currentDay,
                      oldWorkedDays: currentUserData.workedDays,
                      oldAbsentDays: currentUserData.absentDays
                    });
                    
                    const response = await fetch('/api/payroll', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({
                        year: selectedYear,
                        month: selectedMonth,
                        userId: String(currentUserData.userId),
                        updates: {
                          salaryType: normalizedSalaryType,
                          salary: currentUserData.salary,
                          salaryCurrency: currentUserData.salaryCurrency || 'UAH',
                          salaryUSD: currentUserData.salaryUSD || 0,
                          hourlyRate: currentUserData.hourlyRate !== undefined && currentUserData.hourlyRate !== null ? currentUserData.hourlyRate : 0,
                          workedHours: currentUserData.workedHours !== undefined && currentUserData.workedHours !== null ? currentUserData.workedHours : 0,
                          workedDays: calculatedWorkedDays,
                          absentDays: calculatedAbsentDays,
                          isActive: currentUserData.isActive,
                          roundToTen: currentUserData.roundToTen || false,
                          markedDates: currentUserData.markedDates || {}
                        }
                      }),
                    });
                    
                    if (response.ok) {
                      const data = await response.json();
                      if (data.payroll && data.payroll.users) {
                        const updatedUser = data.payroll.users.find((u: any) => {
                          let uId: string;
                          if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                            uId = (u.userId as any)._id.toString();
                          } else {
                            uId = String(u.userId || '');
                          }
                          return uId === String(currentUserData.userId);
                        });
                        
                        if (updatedUser) {
                          // Конвертуємо markedDates з Map в об'єкт
                          let markedDatesObj: { [key: string]: string } = {};
                          if (updatedUser.markedDates) {
                            if (updatedUser.markedDates instanceof Map) {
                              updatedUser.markedDates.forEach((value: any, key: any) => {
                                markedDatesObj[String(key)] = String(value);
                              });
                            } else if (typeof updatedUser.markedDates === 'object' && updatedUser.markedDates !== null) {
                              markedDatesObj = updatedUser.markedDates as { [key: string]: string };
                            }
                          }
                          
                          setEditingUser({
                            ...currentUserData,
                            ...updatedUser,
                            userId: currentUserData.userId,
                            markedDates: markedDatesObj
                          });
                          
                          // Оновлюємо payroll - оновлюємо конкретного користувача в списку
                          setPayroll((prevPayroll) => {
                            if (!prevPayroll) return data.payroll;
                            
                            const updatedUsers = prevPayroll.users.map((u: any) => {
                              let uId: string;
                              if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                                uId = (u.userId as any)._id.toString();
                              } else {
                                uId = String(u.userId || '');
                              }
                              
                              if (uId === String(currentUserData.userId)) {
                                return {
                                  ...updatedUser,
                                  previousBalanceUSD: u.previousBalanceUSD ?? updatedUser.previousBalanceUSD
                                };
                              }
                              return u;
                            });
                            
                            return {
                              ...prevPayroll,
                              users: updatedUsers
                            };
                          });
                        }
                      }
                      
                      // Дані вже оновлені через setPayroll(data.payroll) вище
                      // Перевантаження не потрібне, оскільки сервер повертає актуальні дані
                      
                      showNotification('Відмітки збережено успішно', 'success');
                      
                      // Закриваємо діалог після успішного збереження
                      setCalendarDialogOpen(false);
                    } else {
                      const error = await response.json();
                      showNotification(error.error || 'Помилка збереження відміток', 'error');
                    }
                  } catch (error) {
                    console.error('Помилка збереження відміток:', error);
                    showNotification('Помилка збереження відміток', 'error');
                  } finally {
                    setSaving(false);
                  }
                }
              }}
              variant="contained" 
              disabled={saving}
                  fullWidth
            >
              {saving ? 'Збереження...' : 'Зберегти'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог додавання запису про отримання коштів */}
        <Dialog
          open={paymentDialogOpen}
          onClose={() => {
            setPaymentDialogOpen(false);
            setPaymentUser(null);
            setEditingPayment(null);
            setMultiplePayments([{amount: '', date: new Date().toISOString().split('T')[0], currency: 'UAH', comment: ''}]);
            setTempPaymentDates({});
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pr: 1 }}>
            <span>{editingPayment?.paymentId ? 'Редагування виплати' : 'Запис про отримання коштів'} - {paymentUser?.userName || ''}</span>
            <IconButton
              onClick={() => {
                setPaymentDialogOpen(false);
                setPaymentUser(null);
                setEditingPayment(null);
                setMultiplePayments([{amount: '', date: new Date().toISOString().split('T')[0], currency: 'UAH', comment: ''}]);
                setTempPaymentDates({});
              }}
              size="small"
              sx={{ ml: 2 }}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            {paymentUser && (
              <Box sx={{ pt: 2 }}>
                {multiplePayments.map((payment, index) => (
                  <Box key={`payment-${index}-${payment.date || ''}`} sx={{ mb: 2 }}>
                    <Box sx={{ 
                      display: { xs: 'block', sm: 'flex' }, 
                      gap: 2, 
                      alignItems: 'flex-start', 
                      mb: 1 
                    }}>
                      <TextField
                        label="Дата отримання"
                        type="date"
                        value={tempPaymentDates[index] !== undefined ? tempPaymentDates[index] : payment.date}
                        onChange={async (e) => {
                          const newValue = e.target.value;
                          setTempPaymentDates(prev => ({ ...prev, [index]: newValue }));
                          
                          // Визначаємо, чи це працівник з відсотком
                          const isPercentageUser = paymentUser && !('salaryType' in paymentUser);
                          
                          // Для працівників з відсотком: курс потрібен для UAH (конвертація UAH → USD)
                          // Для працівників на ставці: курс НЕ потрібен, API саме визначить конвертацію
                          const shouldLoadRate = isPercentageUser && payment.currency === 'UAH';
                          
                          if (shouldLoadRate && newValue) {
                            const rateType = 'buy';
                            const rate = await getExchangeRateForDate(newValue, rateType);
                            if (rate && rate > 0) {
                              setExchangeRate(rate.toFixed(2));
                            }
                          }
                        }}
                        onBlur={async () => {
                          const newValue = tempPaymentDates[index] ?? payment.date;
                          if (newValue !== payment.date) {
                            const newPayments = [...multiplePayments];
                            newPayments[index].date = newValue;
                            setMultiplePayments(newPayments);
                            
                            // Визначаємо, чи це працівник з відсотком
                            const isPercentageUser = paymentUser && !('salaryType' in paymentUser);
                            
                            // Для працівників з відсотком: курс потрібен для UAH (конвертація UAH → USD)
                            // Для працівників на ставці: курс НЕ потрібен, API саме визначить конвертацію
                            const shouldLoadRate = isPercentageUser && payment.currency === 'UAH';
                            
                            if (shouldLoadRate && newValue) {
                              const rateType = 'buy';
                              const rate = await getExchangeRateForDate(newValue, rateType);
                              if (rate && rate > 0) {
                                setExchangeRate(rate.toFixed(2));
                              }
                            }
                          }
                          setTempPaymentDates(prev => {
                            const updated = { ...prev };
                            delete updated[index];
                            return updated;
                          });
                        }}
                        onPaste={async (e) => {
                          e.preventDefault();
                          const pastedText = e.clipboardData.getData('text').trim();
                          
                          // Функція для конвертації різних форматів дат у YYYY-MM-DD
                          const parseDate = (dateStr: string): string | null => {
                            // Прибираємо всі пробіли
                            const cleanDate = dateStr.replace(/\s/g, '');
                            
                            // Формат DD.MM.YYYY або DD/MM/YYYY
                            const ddmmyyyy = cleanDate.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/);
                            if (ddmmyyyy) {
                              const day = ddmmyyyy[1].padStart(2, '0');
                              const month = ddmmyyyy[2].padStart(2, '0');
                              const year = ddmmyyyy[3];
                              return `${year}-${month}-${day}`;
                            }
                            
                            // Формат YYYY-MM-DD (вже правильний формат)
                            const yyyymmdd = cleanDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
                            if (yyyymmdd) {
                              const year = yyyymmdd[1];
                              const month = yyyymmdd[2].padStart(2, '0');
                              const day = yyyymmdd[3].padStart(2, '0');
                              return `${year}-${month}-${day}`;
                            }
                            
                            // Формат DD.MM.YY або DD/MM/YY (2 цифри року)
                            const ddmmyy = cleanDate.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{2})$/);
                            if (ddmmyy) {
                              const day = ddmmyy[1].padStart(2, '0');
                              const month = ddmmyy[2].padStart(2, '0');
                              const year = parseInt(ddmmyy[3]) < 50 ? `20${ddmmyy[3]}` : `19${ddmmyy[3]}`;
                              return `${year}-${month}-${day}`;
                            }
                            
                            // Спробуємо розпарсити як Date
                            const dateObj = new Date(cleanDate);
                            if (!isNaN(dateObj.getTime())) {
                              const year = dateObj.getFullYear();
                              const month = String(dateObj.getMonth() + 1).padStart(2, '0');
                              const day = String(dateObj.getDate()).padStart(2, '0');
                              return `${year}-${month}-${day}`;
                            }
                            
                            return null;
                          };
                          
                          const parsedDate = parseDate(pastedText);
                          if (parsedDate) {
                            const newPayments = [...multiplePayments];
                            newPayments[index].date = parsedDate;
                            setMultiplePayments(newPayments);
                            setTempPaymentDates(prev => {
                              const updated = { ...prev };
                              delete updated[index];
                              return updated;
                            });
                            
                            // Визначаємо, чи це працівник з відсотком
                            const isPercentageUser = paymentUser && !('salaryType' in paymentUser);
                            
                            // Для працівників з відсотком: курс потрібен для UAH (конвертація UAH → USD)
                            // Для працівників на ставці: курс НЕ потрібен, API саме визначить конвертацію
                            const shouldLoadRate = isPercentageUser && payment.currency === 'UAH';
                            
                            if (shouldLoadRate) {
                              const rateType = 'buy';
                              const rate = await getExchangeRateForDate(parsedDate, rateType);
                              if (rate && rate > 0) {
                                setExchangeRate(rate.toFixed(2));
                              }
                            }
                          }
                        }}
                        InputLabelProps={{ shrink: true }}
                        sx={{ 
                          flex: { xs: 'none', sm: '0 0 180px' },
                          width: { xs: '100%', sm: 'auto' },
                          mb: { xs: 2, sm: 0 }
                        }}
                      />
                      <TextField
                        label="Сума"
                        type="number"
                        value={payment.amount}
                        onChange={(e) => {
                          const newPayments = [...multiplePayments];
                          newPayments[index].amount = e.target.value;
                          setMultiplePayments(newPayments);
                        }}
                        inputProps={{ min: 0, step: 0.01 }}
                        sx={{ 
                          flex: { xs: 'none', sm: 1 },
                          width: { xs: '100%', sm: 'auto' },
                          mb: { xs: 2, sm: 0 }
                        }}
                      />
                      <FormControl sx={{ 
                        flex: { xs: 'none', sm: '0 0 120px' },
                        width: { xs: '100%', sm: 'auto' },
                        mb: { xs: 2, sm: 0 }
                      }}>
                        <InputLabel>Валюта</InputLabel>
                        <Select
                          value={payment.currency}
                          label="Валюта"
                          onChange={(e) => {
                            const newPayments = [...multiplePayments];
                            newPayments[index].currency = e.target.value as 'UAH' | 'USD';
                            setMultiplePayments(newPayments);
                          }}
                        >
                          <MenuItem value="UAH">UAH</MenuItem>
                          <MenuItem value="USD">USD</MenuItem>
                        </Select>
                      </FormControl>
                      {multiplePayments.length > 1 && (
                        <IconButton
                          onClick={() => {
                            const newPayments = multiplePayments.filter((_, i) => i !== index);
                            setMultiplePayments(newPayments);
                          }}
                          size="small"
                          color="error"
                          sx={{ 
                            mt: { xs: 0, sm: 1 },
                            mb: { xs: 2, sm: 0 },
                            alignSelf: { xs: 'flex-start', sm: 'auto' }
                          }}
                        >
                          <DeleteIcon />
                        </IconButton>
                      )}
                    </Box>
                    {/* Поле курсу */}
                    {(() => {
                      const isPercentageUser = paymentUser && !('salaryType' in paymentUser);
                      // Для працівників з відсотком: курс потрібен для UAH (конвертація UAH → USD)
                      // Для працівників на ставці: курс НЕ потрібен, API саме визначить конвертацію
                      const showExchangeRate = isPercentageUser && payment.currency === 'UAH';
                      
                      if (!showExchangeRate) return null;
                      
                      return (
                      <Box sx={{ mb: 1 }}>
                        <Box sx={{ 
                          display: { xs: 'block', sm: 'flex' }, 
                          gap: 2, 
                          alignItems: 'flex-start' 
                        }}>
                          <Box sx={{ 
                            display: { xs: 'none', sm: 'block' },
                            flex: '0 0 180px' 
                          }} /> {/* Spacer для вирівнювання з полем "Дата" */}
                          <Box sx={{ 
                            display: { xs: 'none', sm: 'block' },
                            flex: 1 
                          }} /> {/* Spacer для вирівнювання з полем "Сума" */}
                          <TextField
                            label={isPercentageUser ? 'Курс UAH/USD' : 'Курс USD/UAH'}
                            type="number"
                            value={exchangeRate}
                            onChange={(e) => setExchangeRate(e.target.value)}
                            inputProps={{ min: 0, step: 0.01 }}
                            sx={{ 
                              flex: { xs: 'none', sm: '0 0 120px' },
                              width: { xs: '100%', sm: 'auto' }
                            }}
                            helperText={(() => {
                              // Для працівників з відсотком, коли валюта UAH, показуємо конвертацію в USD
                              if (isPercentageUser && payment.amount && exchangeRate) {
                                const uahAmount = parseFloat(payment.amount);
                                const usdAmount = uahAmount / parseFloat(exchangeRate);
                                return `= ${formatUSDAmount(usdAmount)}`;
                              } else if (payment.amount && exchangeRate) {
                                // Для працівників на ставці показуємо конвертацію в грн
                                return `= ${((parseFloat(payment.amount) || 0) * (parseFloat(exchangeRate) || 0)).toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} грн`;
                              }
                              return '';
                            })()}
                          />
                        </Box>
                      </Box>
                      );
                    })()}
                    <TextField
                      label="Коментар"
                      value={payment.comment || ''}
                      onChange={(e) => {
                        const newPayments = [...multiplePayments];
                        newPayments[index].comment = e.target.value;
                        setMultiplePayments(newPayments);
                      }}
                      fullWidth
                      sx={{ mt: 1 }}
                    />
                  </Box>
                ))}
                <Button
                  startIcon={<AddIcon />}
                  onClick={() => {
                    setMultiplePayments([...multiplePayments, {amount: '', date: new Date().toISOString().split('T')[0], currency: 'UAH', comment: ''}]);
                  }}
                  sx={{ mt: 1 }}
                >
                  Додати ще одну виплату
                </Button>
                
                
                {/* Відображення загальної суми */}
                {(() => {
                  const isPercentageUser = paymentUser && !('salaryType' in paymentUser);
                  const rate = parseFloat(exchangeRate) || 0;
                  
                  // Розраховуємо суми окремо для кожної валюти
                  let totalUAH = 0;
                  let totalUSD = 0;
                  
                  multiplePayments.forEach(payment => {
                    const amount = parseFloat(payment.amount) || 0;
                    
                    if (payment.currency === 'UAH') {
                      totalUAH += amount;
                    } else if (payment.currency === 'USD') {
                      totalUSD += amount;
                    }
                  });
                  
                  // Для працівників з відсотком конвертуємо USD в UAH для відображення
                  // Для працівників на ставці показуємо обидві валюти окремо
                  if (isPercentageUser && totalUSD > 0 && rate > 0) {
                    totalUAH += totalUSD * rate;
                    totalUSD = 0; // USD вже конвертовано в UAH
                  }
                  
                  if (totalUAH > 0 || totalUSD > 0) {
                    return (
                      <Box sx={{ mt: 2, p: 2, backgroundColor: 'rgba(25, 118, 210, 0.08)', borderRadius: 1, border: '1px solid rgba(25, 118, 210, 0.2)' }}>
                        <Typography variant="body1" sx={{ fontWeight: 500, color: 'primary.main' }}>
                          {totalUAH > 0 && `Загальна сума: ${totalUAH.toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} грн`}
                          {totalUAH > 0 && totalUSD > 0 && ' + '}
                          {totalUSD > 0 && `${totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`}
                        </Typography>
                      </Box>
                    );
                  }
                  return null;
                })()}
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={handleAddPayment} variant="contained" disabled={saving} fullWidth>
              {saving ? 'Збереження...' : (editingPayment?.paymentId ? 'Оновити виплату' : 'Додати виплати')}
            </Button>
          </DialogActions>
        </Dialog>


        {/* Діалог підтвердження */}
        <ConfirmDialog
          open={confirmDialog.open}
          onClose={() => setConfirmDialog(prev => ({ ...prev, open: false }))}
          onConfirm={confirmDialog.onConfirm}
          title={confirmDialog.title}
          message={confirmDialog.message}
          loading={confirmDialog.loading}
          type="warning"
        />

        {/* Діалог детального перегляду виплат */}
        <Dialog 
          open={paymentsDetailDialogOpen} 
          onClose={() => setPaymentsDetailDialogOpen(false)} 
          maxWidth="md" 
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            Детальний перегляд виплат - {selectedUserForPayments?.userName}
            <IconButton
              onClick={() => setPaymentsDetailDialogOpen(false)}
              size="small"
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            {selectedUserForPayments && selectedUserForPayments.payments.length > 0 ? (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Дата</TableCell>
                      <TableCell align="right">Сума</TableCell>
                      <TableCell align="right">Період</TableCell>
                      <TableCell align="center">Дії</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {[...selectedUserForPayments.payments].sort((a, b) => {
                      const dateA = new Date(a.paymentDate).getTime();
                      const dateB = new Date(b.paymentDate).getTime();
                      return dateA - dateB; // Сортування від старіших до новіших
                    }).map((payment) => {
                      // Переконуємося, що _id - рядок для ключа
                      const paymentId = typeof payment._id === 'object' && payment._id !== null && '_id' in payment._id
                        ? (payment._id as any)._id.toString()
                        : String(payment._id || '');
                      
                      return (
                      <TableRow key={paymentId}>
                        <TableCell>{formatDate(payment.paymentDate)}</TableCell>
                        <TableCell align="right">{formatCurrency(payment.amount)}</TableCell>
                        <TableCell align="right">
                          {monthNames[payment.period.month - 1]} {payment.period.year}
                        </TableCell>
                        <TableCell align="center">
                          <IconButton
                            size="small"
                            onClick={() => {
                              // Витягуємо userId правильно
                              let userIdValue: string;
                              if (typeof selectedUserForPayments.userId === 'object' && selectedUserForPayments.userId !== null && '_id' in selectedUserForPayments.userId) {
                                userIdValue = (selectedUserForPayments.userId as any)._id.toString();
                              } else {
                                userIdValue = String(selectedUserForPayments.userId || '');
                              }
                              handleDeletePayment(userIdValue, paymentId);
                            }}
                            color="error"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                Немає записів про виплати
              </Typography>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setPaymentsDetailDialogOpen(false)} variant="contained" fullWidth>
              Закрити
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог перегляду виплат за рік */}
        <Dialog 
          open={yearlyPaymentsDialogOpen} 
          onClose={() => {}} 
          maxWidth="md" 
          fullWidth
          fullScreen={isMobile}
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            Виплати за {selectedYear} рік{selectedUserForPayments ? ` - ${selectedUserForPayments.userName}` : ''}
            <Box sx={{ display: 'flex', gap: 1 }}>
              <IconButton
                onClick={() => {
                  // Генерація PDF звіту
                  generateYearlyReportPDF();
                }}
                size="small"
                disabled={yearlyPaymentsLoading || (yearlyPayments.length === 0 && Object.keys(monthlyAccruals).length === 0)}
                title="Друк звіту"
              >
                <PrintIcon />
              </IconButton>
              <IconButton
                onClick={() => setYearlyPaymentsDialogOpen(false)}
                size="small"
              >
                <CloseIcon />
              </IconButton>
            </Box>
          </DialogTitle>
          <DialogContent>
            {yearlyPaymentsLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress />
              </Box>
            ) : (yearlyPayments.length > 0 || Object.keys(monthlyAccruals).length > 0) ? (
              <Box>
                {(() => {
                  const rep = yearlyActiveReport;
                  const formatUAHSummary = (amount: number) => new Intl.NumberFormat('uk-UA', {
                    style: 'currency',
                    currency: 'UAH',
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                  }).format(amount);

                  if (rep) {
                    // Підсумки з API, розділені за типом нарахування
                    const openingUAH = yearlyIsPercentageReport ? 0 : ((rep as any).openingUAH ?? 0);
                    const openingUSD = (rep as any).openingUSD ?? 0;
                    const accrualsUAH = yearlyIsPercentageReport ? 0 : ((rep as any).accrualsUAH ?? 0);
                    const accrualsUSD = (rep as any).accrualsUSD ?? 0;
                    const payUAH = (rep as any).paymentsUAH ?? 0;
                    const payUSD = (rep as any).paymentsUSD ?? 0;
                    const finalUAH = yearlyIsPercentageReport ? 0 : ((rep as any).finalUAH ?? 0);
                    const finalUSD = (rep as any).finalUSD ?? 0;
                    const paymentsCount = (rep as any).paymentsCount ?? yearlyActivePayments.length;

                    return (
                      <Box sx={{ mb: 2, p: 2, backgroundColor: 'primary.light', borderRadius: 1 }}>
                        {(openingUAH !== 0 || openingUSD !== 0) && (
                          <>
                            <Typography variant="subtitle2" color="primary.contrastText" sx={{ mb: 0.5 }}>
                              Залишок на кінець {selectedYear - 1} року:
                            </Typography>
                            {openingUAH !== 0 && (
                              <Typography variant="body2" color="primary.contrastText" sx={{ mb: 0.5 }}>
                                (UAH): {formatUAHSummary(openingUAH)}
                              </Typography>
                            )}
                            {openingUSD !== 0 && (
                              <Typography variant="body2" color="primary.contrastText" sx={{ mb: 0.5 }}>
                                (USD): {formatUSDAmount(openingUSD)}
                              </Typography>
                            )}
                          </>
                        )}
                        {accrualsUAH !== 0 && (
                          <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                            Нараховано (UAH): {formatUAHSummary(accrualsUAH)}
                          </Typography>
                        )}
                        {accrualsUSD !== 0 && (
                          <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                            Нараховано (USD): {formatUSDAmount(accrualsUSD)}
                          </Typography>
                        )}
                        {payUAH !== 0 && (
                          <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                            Виплачено (UAH): {formatUAHSummary(payUAH)}
                          </Typography>
                        )}
                        {payUSD !== 0 && (
                          <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                            Виплачено (USD): {formatUSDAmount(payUSD)}
                          </Typography>
                        )}
                        {(finalUAH !== 0 || finalUSD === 0) && (
                          <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                            Залишок (UAH): {formatUAHSummary(finalUAH)}
                          </Typography>
                        )}
                        {finalUSD !== 0 && (
                          <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                            Залишок (USD): {formatUSDAmount(finalUSD)}
                          </Typography>
                        )}
                        <Typography variant="body2" color="primary.contrastText">
                          Кількість виплат: {paymentsCount}
                        </Typography>
                      </Box>
                    );
                  }

                  return (
                    <>
                <Box sx={{ mb: 2, p: 2, backgroundColor: 'primary.light', borderRadius: 1 }}>
                  <Typography variant="subtitle2" color="primary.contrastText" sx={{ mb: 0.5 }}>
                    Залишок на кінець {selectedYear - 1} року
                    {yearlyBalanceAtYearStartUSD !== 0 && yearlyBalanceAtYearStartUAH === 0
                      ? ` (USD): ${formatUSDAmount(yearlyBalanceAtYearStartUSD)}`
                      : yearlyBalanceAtYearStartUAH !== 0 && yearlyBalanceAtYearStartUSD !== 0
                        ? ` (UAH): ${new Intl.NumberFormat('uk-UA', { style: 'currency', currency: 'UAH', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(yearlyBalanceAtYearStartUAH)} + (USD): ${formatUSDAmount(yearlyBalanceAtYearStartUSD)}`
                        : `: ${new Intl.NumberFormat('uk-UA', { style: 'currency', currency: 'UAH', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(yearlyBalanceAtYearStartUAH !== 0 ? yearlyBalanceAtYearStartUAH : yearlyBalanceAtYearStart)}`}
                  </Typography>
                  {yearlyAccrualsTotalUAH > 0 && (
                    <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                      Нараховано (UAH): {new Intl.NumberFormat('uk-UA', {
                        style: 'currency',
                        currency: 'UAH',
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      }).format(yearlyAccrualsTotalUAH)}
                    </Typography>
                  )}
                  {yearlyAccrualsTotalUSD > 0 && (
                    <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                      Нараховано (USD): {formatUSDAmount(yearlyAccrualsTotalUSD)}
                    </Typography>
                  )}
                  {yearlyPaymentsTotalUAH > 0 && (
                    <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                      Виплачено (UAH): {new Intl.NumberFormat('uk-UA', {
                        style: 'currency',
                        currency: 'UAH',
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      }).format(yearlyPaymentsTotalUAH)}
                    </Typography>
                  )}
                  {yearlyPaymentsTotalUSD > 0 && (
                    <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                      Виплачено (USD): {formatUSDAmount(yearlyPaymentsTotalUSD)}
                    </Typography>
                  )}
                  {(() => {
                    // Використовуємо розділені баланси з API (finalBalanceUAH / finalBalanceUSD),
                    // які враховують залишок на початок року окремо по валютах
                    if (yearlyFinalBalanceUAH !== undefined || yearlyFinalBalanceUSD !== undefined) {
                      const uah = yearlyFinalBalanceUAH ?? 0;
                      const usd = yearlyFinalBalanceUSD ?? 0;
                      const formatUAH = (amount: number) => new Intl.NumberFormat('uk-UA', {
                        style: 'currency',
                        currency: 'UAH',
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      }).format(amount);
                      return (
                        <>
                          {(uah !== 0 || usd === 0) && (
                            <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                              Залишок (UAH): {formatUAH(uah)}
                            </Typography>
                          )}
                          {usd !== 0 && (
                            <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                              Залишок (USD): {formatUSDAmount(usd)}
                            </Typography>
                          )}
                        </>
                      );
                    }

                    // Fallback для старого API: єдине значення finalBalance
                    if (yearlyFinalBalance !== undefined && yearlyFinalBalance !== null) {
                      return (
                        <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                          Залишок: {new Intl.NumberFormat('uk-UA', {
                            style: 'currency',
                            currency: 'UAH',
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2
                          }).format(yearlyFinalBalance)}
                        </Typography>
                      );
                    }

                    // Fallback: старий розрахунок якщо finalBalance не доступний
                    const isPercentageReport = yearlyPaymentsUserType === 'percentage';
                    // Розраховуємо виплати, які знімаються з UAH балансу (не з USD балансу)
                    const paymentsFromUAHBalance = isPercentageReport ? 0 : yearlyPayments
                      .filter(payment => {
                        const pAny = payment as any;
                        if ((pAny.currency || 'UAH') === 'UAH') {
                          if (pAny.originalCurrency === 'USD' || pAny.isAutoDeducted === true) {
                            return false;
                          }
                          return true;
                        }
                        return false;
                      })
                      .reduce((sum, payment) => sum + (payment.amount || 0), 0);

                    // Розраховуємо виплати, які знімаються з USD балансу
                    const paymentsFromUSDBalance = yearlyPayments
                      .filter(payment => {
                        const pAny = payment as any;
                        const paymentCurrency = pAny.currency || 'UAH';
                        if (paymentCurrency === 'USD') {
                          return true;
                        }
                        if (!isPercentageReport && (pAny.originalCurrency === 'USD' || pAny.isAutoDeducted === true)) {
                          return true;
                        }
                        return false;
                      })
                      .reduce((sum, payment) => {
                        const pAny = payment as any;
                        const paymentCurrency = pAny.currency || 'UAH';
                        if (paymentCurrency === 'USD') {
                          return sum + (payment.amount || 0);
                        }
                        if (pAny.exchangeRate && pAny.exchangeRate > 0) {
                          return sum + (payment.amount / pAny.exchangeRate);
                        }
                        return sum + (payment.amount || 0);
                      }, 0);

                    // Додаємо поточні нарахування, якщо поточний місяць відповідає обраному року та місяцю
                    const currentDate = new Date();
                    const currentYear = currentDate.getFullYear();
                    const currentMonth = currentDate.getMonth() + 1;
                    const isCurrentMonth = selectedYear === currentYear && selectedMonth === currentMonth;

                    let currentAccrualsUAH = 0;
                    let currentAccrualsUSD = 0;

                    if (isCurrentMonth && selectedUserForPayments) {
                      if ('salaryType' in selectedUserForPayments) {
                        const user = selectedUserForPayments as UserPayroll;
                        if (user.calculatedAmount) {
                          const accrualCurrency = (user.salaryCurrency || 'UAH') === 'USD' ? 'USD' : 'UAH';
                          if (accrualCurrency === 'USD') {
                            currentAccrualsUSD += user.calculatedAmount;
                          } else {
                            currentAccrualsUAH += user.calculatedAmount;
                          }
                        }
                        if (user.salaryUSD && user.salaryUSD > 0) {
                          let normalizedSalaryType: 'fixed' | 'daily' = 'fixed';
                          if (user.salaryType) {
                            const salaryTypeStr = String(user.salaryType).trim().toLowerCase();
                            if (salaryTypeStr === 'daily' || salaryTypeStr === 'fixed') {
                              normalizedSalaryType = salaryTypeStr as 'fixed' | 'daily';
                            }
                          }
                          let calculatedAmountUSD = 0;
                          if (normalizedSalaryType === 'daily') {
                            calculatedAmountUSD = (user.salaryUSD || 0) * (user.workedDays || 0);
                          } else {
                            calculatedAmountUSD = user.salaryUSD > 0 && user.workingDays > 0
                              ? (user.salaryUSD / user.workingDays) * (user.workedDays || 0)
                              : 0;
                          }
                          currentAccrualsUSD += calculatedAmountUSD;
                        }
                      } else {
                        const pUser = selectedUserForPayments as PercentageUserPayroll;
                        if (pUser.calculatedAmount) {
                          currentAccrualsUSD += pUser.calculatedAmount;
                        }
                      }
                    }

                    const totalAccrualsUAH = yearlyAccrualsTotalUAH + currentAccrualsUAH;
                    const totalAccrualsUSD = yearlyAccrualsTotalUSD + currentAccrualsUSD;
                    const balanceUAH = totalAccrualsUAH - paymentsFromUAHBalance;
                    const balanceUSD = totalAccrualsUSD - paymentsFromUSDBalance;

                    const formatUAH = (amount: number) => new Intl.NumberFormat('uk-UA', {
                      style: 'currency',
                      currency: 'UAH',
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2
                    }).format(amount);

                    return (
                      <>
                        {(balanceUAH !== 0 || balanceUSD === 0) && (
                          <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                            Залишок (UAH): {formatUAH(balanceUAH)}
                          </Typography>
                        )}
                        {balanceUSD !== 0 && (
                          <Typography variant="h6" color="primary.contrastText" sx={{ mb: 1 }}>
                            Залишок (USD): {formatUSDAmount(balanceUSD)}
                          </Typography>
                        )}
                      </>
                    );
                  })()}
                  <Typography variant="body2" color="primary.contrastText">
                    Кількість виплат: {yearlyPayments.length}
                  </Typography>
                </Box>
                    </>
                  );
                })()}
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Дата</TableCell>
                        <TableCell align="right">Сума</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {(() => {
                        // Групуємо виплати по місяцях (тільки активного типу нарахування)
                        const paymentsByMonth: { [key: string]: PaymentRecord[] } = {};
                        yearlyActivePayments.forEach((payment) => {
                          const monthKey = `${payment.period?.year || selectedYear}-${payment.period?.month || 1}`;
                          if (!paymentsByMonth[monthKey]) {
                            paymentsByMonth[monthKey] = [];
                          }
                          paymentsByMonth[monthKey].push(payment);
                        });

                        // Створюємо список місяців з нарахуваннями
                        const monthsWithData = new Set<string>();
                        Object.keys(monthlyAccruals).forEach(key => monthsWithData.add(key));
                        Object.keys(paymentsByMonth).forEach(key => monthsWithData.add(key));

                        // Сортуємо місяці
                        const sortedMonths = Array.from(monthsWithData).sort((a, b) => {
                          const [yearA, monthA] = a.split('-').map(Number);
                          const [yearB, monthB] = b.split('-').map(Number);
                          if (yearA !== yearB) return yearA - yearB;
                          return monthA - monthB;
                        });

                        const rows: React.JSX.Element[] = [];

                        sortedMonths.forEach((monthKey) => {
                          const [year, month] = monthKey.split('-').map(Number);
                          const accrualData = monthlyAccruals[monthKey] || { 
                            amountUAH: 0, 
                            amountUSD: 0, 
                            amountUSDFromSalary: 0, 
                            amountUSDFromPercentage: 0 
                          };
                          // Нарахування тільки активного типу: ставка або відсоток
                          const accrualAmountUAH = yearlyIsPercentageReport ? 0 : (accrualData.amountUAH || 0);
                          const accrualUSDFromSalary = yearlyIsPercentageReport ? 0 : (accrualData.amountUSDFromSalary || 0);
                          const accrualUSDFromPercentage = yearlyIsPercentageReport ? (accrualData.amountUSDFromPercentage || 0) : 0;
                          const accrualAmountUSD = yearlyIsPercentageReport
                            ? accrualUSDFromPercentage
                            : (accrualData.amountUSDFromSalary !== undefined
                                ? accrualUSDFromSalary
                                : (accrualData.amountUSD || 0));
                          const payments = paymentsByMonth[monthKey] || [];

                          // Додаємо заголовок місяця з нарахуванням (якщо є нарахування або виплати)
                          if ((accrualAmountUAH > 0 || accrualAmountUSD > 0) || payments.length > 0) {
                            const workedDays = monthlyWorkedDays[monthKey] || 0;
                            
                            // Форматуємо нарахування відповідно до валюти з розбивкою на ставку та відсоток
                            let accrualText = '';
                            if (accrualAmountUAH > 0 && accrualAmountUSD > 0) {
                              // Якщо є обидві валюти
                              let usdPart = '';
                              // Якщо є і ставка, і відсоток в USD, показуємо їх окремо
                              // Порядок: спочатку відсоток (з днів), потім ставка
                              if (accrualUSDFromSalary > 0 && accrualUSDFromPercentage > 0) {
                                usdPart = ` + ${formatUSDAmount(accrualUSDFromPercentage)} (${workedDays} дн.) + ${formatUSDAmount(accrualUSDFromSalary)}`;
                              } else if (accrualUSDFromPercentage > 0) {
                                // Тільки відсоток
                                usdPart = ` + ${formatUSDAmount(accrualUSDFromPercentage)} (${workedDays} дн.)`;
                              } else if (accrualUSDFromSalary > 0) {
                                // Тільки ставка
                                usdPart = ` + ${formatUSDAmount(accrualUSDFromSalary)}`;
                              } else {
                                // Загальна сума (для зворотної сумісності)
                                usdPart = ` + ${formatUSDAmount(accrualAmountUSD)}`;
                              }
                              accrualText = ` - ${formatCurrency(accrualAmountUAH)}${usdPart}`;
                            } else if (accrualAmountUAH > 0) {
                              // Тільки UAH
                              accrualText = ` - ${formatCurrency(accrualAmountUAH)}`;
                            } else if (accrualAmountUSD > 0) {
                              // Тільки USD - показуємо розбивку, якщо є
                              if (accrualUSDFromSalary > 0 && accrualUSDFromPercentage > 0) {
                                accrualText = ` - ${formatUSDAmount(accrualUSDFromPercentage)} (${workedDays} дн.) + ${formatUSDAmount(accrualUSDFromSalary)}`;
                              } else if (accrualUSDFromPercentage > 0) {
                                accrualText = ` - ${formatUSDAmount(accrualUSDFromPercentage)} (${workedDays} дн.)`;
                              } else if (accrualUSDFromSalary > 0) {
                                accrualText = ` - ${formatUSDAmount(accrualUSDFromSalary)}`;
                              } else {
                                accrualText = ` - ${formatUSDAmount(accrualAmountUSD)}`;
                              }
                            }
                            
                            rows.push(
                              <React.Fragment key={`month-header-${monthKey}`}>
                                <TableRow>
                                  <TableCell colSpan={2} sx={{ py: 2, borderBottom: '2px solid', borderColor: 'divider' }}>
                                    <Typography variant="h6" fontWeight="bold">
                                      {monthNames[month - 1]} {year}{accrualText}
                                      {workedDays > 0 && accrualUSDFromSalary === 0 && accrualUSDFromPercentage === 0 && ` (${workedDays} дн.)`}
                                    </Typography>
                                  </TableCell>
                                </TableRow>
                                <TableRow>
                                  <TableCell colSpan={2} sx={{ py: 0, borderBottom: '1px solid', borderColor: 'divider' }}>
                                    <Box sx={{ height: '1px', backgroundColor: 'divider' }} />
                                  </TableCell>
                                </TableRow>
                              </React.Fragment>
                            );
                          }

                          // Додаємо виплати за цей місяць
                          payments.forEach((payment) => {
                            const paymentId = typeof payment._id === 'object' && payment._id !== null && '_id' in payment._id
                              ? (payment._id as any)._id.toString()
                              : String(payment._id || '');
                            
                            // Визначаємо валюту виплати
                            const paymentAny = payment as any;
                            const paymentCurrency = paymentAny.currency || 'UAH';
                            const isUSD = paymentCurrency === 'USD';
                            
                            // Форматуємо суму відповідно до валюти
                            let formattedAmount = '';
                            if (isUSD) {
                              const usdAmount = formatUSDAmount(payment.amount);
                              // Перевіряємо, чи виплата була в грн, але знімалася з USD
                              const isUAHPaymentFromUSD = (paymentAny.originalCurrency === 'USD' || paymentAny.isAutoDeducted === true) && paymentAny.exchangeRate && paymentAny.exchangeRate > 0;
                              const rate = (paymentAny.exchangeRate && paymentAny.exchangeRate > 0) ? paymentAny.exchangeRate : null;
                              
                              if (isUAHPaymentFromUSD && rate) {
                                const uahEquivalent = Math.round(payment.amount * rate).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
                                formattedAmount = `${usdAmount} (${uahEquivalent} грн)`;
                              } else {
                                formattedAmount = `${usdAmount}`;
                              }
                            } else {
                              formattedAmount = formatCurrency(payment.amount);
                            }
                            
                            rows.push(
                              <TableRow key={paymentId}>
                                <TableCell>{formatDate(payment.paymentDate)}</TableCell>
                                <TableCell align="right">{formattedAmount}</TableCell>
                              </TableRow>
                            );
                          });

                          // Додаємо підсумкову суму виплат за місяць
                          if (payments.length > 0) {
                            // Розділяємо виплати за валютами
                            const uahPayments = payments.filter(p => {
                              const pAny = p as any;
                              return (pAny.currency || 'UAH') === 'UAH';
                            });
                            const usdPayments = payments.filter(p => {
                              const pAny = p as any;
                              return (pAny.currency || 'UAH') === 'USD';
                            });
                            
                            const uahTotal = uahPayments.reduce((sum, payment) => sum + (payment.amount || 0), 0);
                            const usdTotal = usdPayments.reduce((sum, payment) => sum + (payment.amount || 0), 0);
                            
                            rows.push(
                              <TableRow key={`month-total-${monthKey}`} sx={{ backgroundColor: isDarkMode ? 'action.hover' : 'grey.50' }}>
                                <TableCell sx={{ fontWeight: 'bold', pr: 2 }}>
                                  Всього (UAH):
                                </TableCell>
                                <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                                  {formatCurrency(uahTotal)}
                                </TableCell>
                              </TableRow>
                            );
                            if (usdTotal > 0) {
                              rows.push(
                                <TableRow key={`month-total-usd-${monthKey}`} sx={{ backgroundColor: isDarkMode ? 'action.hover' : 'grey.50' }}>
                                  <TableCell sx={{ fontWeight: 'bold', pr: 2 }}>
                                    Всього (USD):
                                  </TableCell>
                                  <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                                    {formatUSDAmount(usdTotal)}
                                  </TableCell>
                                </TableRow>
                              );
                            }
                          }
                        });

                        return rows;
                      })()}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                Немає виплат та нарахувань за {selectedYear} рік
              </Typography>
            )}
          </DialogContent>
          <DialogActions sx={{ display: 'none' }}>
            {/* Кнопка закрити видалена - використовується іконка хрестика зверху */}
          </DialogActions>
        </Dialog>

        {/* Діалог редагування додаткової суми залишку для працівників з відсотком */}
        <Dialog 
          open={percentageBalanceDialogOpen} 
          onClose={() => {
            setPercentageBalanceDialogOpen(false);
            setEditingPercentageUser(null);
            setManualPreviousBalance('');
          }}
          maxWidth="sm" 
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {editingPercentageUser ? `Додати залишок за попередні періоди: ${editingPercentageUser.userName}` : 'Додати залишок за попередні періоди'}
            <IconButton
              onClick={() => {
                setPercentageBalanceDialogOpen(false);
                setEditingPercentageUser(null);
                setManualPreviousBalance('');
              }}
              size="small"
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <Alert severity="info" sx={{ mb: 2 }}>
              Додаткову суму залишку можна додати якщо користувач був відсутній у попередньому місяці або нарахування відсутні.
              Це дозволяє врахувати невиплачені відсотки за періоди, коли користувач не працював або не мав нарахувань.
            </Alert>
            <TextField
              fullWidth
              label="Додаткова сума залишку ($)"
              type="number"
              value={manualPreviousBalance}
              onChange={(e) => {
                // Замінюємо кому на крапку для коректного парсингу
                const normalizedValue = e.target.value.replace(',', '.');
                setManualPreviousBalance(normalizedValue);
              }}
              inputProps={{ min: 0, step: 0.01 }}
              sx={{ mt: 2 }}
              helperText="Введіть суму в доларах США"
            />
            {(() => {
              // Отримуємо актуальне значення з percentagePayroll
              if (!editingPercentageUser) return null;
              
              const currentUser = percentagePayroll.find((u) => {
                let uId: string;
                if (typeof u.userId === 'object' && u.userId !== null && '_id' in u.userId) {
                  uId = (u.userId as any)._id.toString();
                } else {
                  uId = String(u.userId || '');
                }
                let editUserId: string;
                if (typeof editingPercentageUser.userId === 'object' && editingPercentageUser.userId !== null && '_id' in editingPercentageUser.userId) {
                  editUserId = (editingPercentageUser.userId as any)._id.toString();
                } else {
                  editUserId = String(editingPercentageUser.userId || '');
                }
                return uId === editUserId;
              });
              
              const currentBalance = currentUser?.manualPreviousBalance ?? editingPercentageUser?.manualPreviousBalance ?? 0;
              
              if (currentBalance > 0) {
                return (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Поточна додаткова сума: ${currentBalance.toFixed(2)}
                  </Typography>
                );
              }
              return null;
            })()}
          </DialogContent>
          <DialogActions>
            <Button 
              onClick={() => {
                setPercentageBalanceDialogOpen(false);
                setEditingPercentageUser(null);
                setManualPreviousBalance('');
              }}
            >
              Скасувати
            </Button>
            <Button 
              onClick={handleEditPercentageBalance} 
              variant="contained" 
              disabled={saving}
            >
              {saving ? 'Збереження...' : 'Зберегти'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Діалог для введення курсу обміну */}
        <Dialog 
          open={exchangeRateDialog.open} 
          onClose={() => {
            setExchangeRateDialog({ open: false, date: '', dateFormatted: '', onConfirm: () => {} });
            setExchangeRateInput('');
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pr: 1 }}>
            <span>Введіть курс USD/UAH</span>
            <IconButton
              onClick={() => {
                setExchangeRateDialog({ open: false, date: '', dateFormatted: '', onConfirm: () => {} });
                setExchangeRateInput('');
              }}
              size="small"
              sx={{ ml: 2 }}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <Alert severity="info" sx={{ mb: 2 }}>
              Курс обміну для дати {exchangeRateDialog.dateFormatted} не знайдено в системі.
            </Alert>
            <TextField
              fullWidth
              label="Курс USD/UAH"
              type="number"
              value={exchangeRateInput}
              onChange={(e) => setExchangeRateInput(e.target.value)}
              inputProps={{ min: 0, step: 0.01 }}
              placeholder="Наприклад: 42.50"
              autoFocus
            />
          </DialogContent>
          <DialogActions>
            <Button 
              onClick={() => {
                setExchangeRateDialog({ open: false, date: '', dateFormatted: '', onConfirm: () => {} });
                setExchangeRateInput('');
              }}
            >
              Скасувати
            </Button>
            <Button 
              onClick={() => {
                const rate = parseFloat(exchangeRateInput);
                if (rate && rate > 0) {
                  exchangeRateDialog.onConfirm(rate);
                } else {
                  showNotification('Введіть коректний курс обміну', 'error');
                }
              }}
              variant="contained"
              disabled={!exchangeRateInput || parseFloat(exchangeRateInput) <= 0}
            >
              Зберегти
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
      <VersionFooter />
    </Container>
  );
}

export default function PayrollPage() {
  return (
    <ErrorBoundary>
      <PayrollPageContent />
    </ErrorBoundary>
  );
}

