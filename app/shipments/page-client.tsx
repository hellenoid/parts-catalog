'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import ErrorBoundary from '@/app/components/ErrorBoundary';
import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  Grid,
  Button,
  Chip,
  Alert,
  Paper,
  TablePagination,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControlLabel,
  Switch,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  IconButton,
  CircularProgress,
  Tooltip,
  Stack,
  Menu,
  Divider,
  InputAdornment,
  Autocomplete,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  ToggleButtonGroup,
  ToggleButton,
  useMediaQuery,
  useTheme
} from '@mui/material';
import {
  CallMade as ShippingIcon,
  CallReceived as CallReceivedIcon,
  Add as AddIcon,
  Refresh as RefreshIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Sync as SyncIcon,
  Info as InfoIcon,
  BarChart as BarChartIcon,
  Close as CloseIcon,
  Clear as ClearIcon,
  Tune as TuneIcon,
  People as PeopleIcon,
  CalendarToday as CalendarTodayIcon,
  CalendarMonth as CalendarMonthIcon,
  ImportExport as ImportExportIcon,
  Archive as ArchiveIcon,
  Unarchive as UnarchiveIcon,
  KeyboardReturn as KeyboardReturnIcon,
  Undo as UndoIcon,
  Phone as PhoneIcon,
  ContentCopy as ContentCopyIcon,
  Telegram as TelegramIcon,
  Assessment as ReportIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
} from '@mui/icons-material';
import { useAuth } from '../hooks/useAuth';
import { useNotificationContext } from '../contexts/NotificationContext';
import ScrollToTop from '../components/ScrollToTop';
import ViberIcon from '../components/ViberIcon';
import { formatDate, formatDateTime } from '../lib/date-utils';
import { canViewShipments } from '../lib/shipments-permissions';

interface Sender {
  _id: string;
  name: string;
  apiKey: string;
  phoneNumber?: string;
  documentNumbers?: string[];
  excludedDocumentNumbers?: string[];
  isActive: boolean;
  syncIntervalMinutes?: number; // Інтервал автоматичної синхронізації в хвилинах
  lastSyncAt?: string;
  useAutoFetch?: boolean; // Використовувати автоматичне отримання відправок через getDocumentList
  autoFetchDays?: number; // Кількість днів для автоматичного отримання відправок
}

interface Shipment {
  _id: string;
  senderId: string;
  senderName: string;
  documentNumber: string;
  documentRef: string;
  status: string;
  statusCode: number;
  isActual: boolean;
  recipientFullName?: string;
  recipientFullNameEW?: string;
  recipientPhone?: string;
  cityRecipient?: string;
  recipientAddress?: string;
  warehouseRecipient?: string;
  warehouseRecipientNumber?: string;
  senderFullName?: string;
  senderFullNameEW?: string;
  senderPhone?: string;
  citySender?: string;
  senderAddress?: string;
  warehouseSender?: string;
  cost?: number;
  announcedPrice?: number;
  redeliverySum?: number;
  afterpaymentOnGoodsCost?: number;
  documentCost?: number;
  storagePrice?: number;
  estimatedDeliveryDate?: string;
  dateCreated?: string;
  dateLastModified?: string;
  recipientDateTime?: string;
  datePayedKeeping?: string;
  dateReturnCargo?: string;
  lastTransactionDateTimeGM?: string;
  cargoDescription?: string;
  weight?: number;
  seatsAmount?: number;
  payerType?: string;
  paymentMethod?: string;
  redelivery?: boolean;
  additionalInformationEW?: string;
  lastCreatedOnTheBasisNumber?: string;
  lastTransactionStatusGM?: string;
  isArchived?: boolean;
  createdAt: string;
  orderNumbers?: string[]; // Номери замовлень, до яких додано це відправлення
  responsibleUser?: { // Відповідальний користувач
    _id: string;
    name: string;
  };
  isReplacement?: boolean; // Чи використана накладна для замін
  additionalData?: Record<string, any>; // Сирі дані з API Нової Пошти
}

interface Stats {
  total: number;
  actual: number;
  notActual: number;
  statusStats: Array<{ _id: string; count: number }>;
  statusCodeStats: Array<{ _id: number; status: string; count: number }>;
  costStats: { totalCost: number; avgCost: number; minCost: number; maxCost: number };
  senderStats: Array<{ _id: string; senderName: string; count: number; actualCount: number }>;
}

// Єдині константи для анімацій в проєкті
const ANIMATIONS = {
  // Анімація обертання для іконок синхронізації
  spin: {
    animation: 'spin 1s linear infinite',
    '@keyframes spin': {
      from: {
        transform: 'rotate(0deg)',
      },
      to: {
        transform: 'rotate(360deg)',
      },
    },
  },
  // Анімація обертання в зворотному напрямку
  spinReverse: {
    animation: 'spinReverse 1s linear infinite',
    '@keyframes spinReverse': {
      from: {
        transform: 'rotate(0deg)',
      },
      to: {
        transform: 'rotate(-360deg)',
      },
    },
  },
  // Анімація пульсації
  pulse: {
    animation: 'pulse 2s ease-in-out infinite',
    '@keyframes pulse': {
      '0%': {
        opacity: 1,
      },
      '50%': {
        opacity: 0.5,
      },
      '100%': {
        opacity: 1,
      },
    },
  },
  // Анімація затухання
  fadeIn: {
    animation: 'fadeIn 0.3s ease-in-out',
    '@keyframes fadeIn': {
      from: {
        opacity: 0,
      },
      to: {
        opacity: 1,
      },
    },
  },
  // Анімація появи знизу
  slideUp: {
    animation: 'slideUp 0.3s ease-out',
    '@keyframes slideUp': {
      from: {
        transform: 'translateY(20px)',
        opacity: 0,
      },
      to: {
        transform: 'translateY(0)',
        opacity: 1,
      },
    },
  },
} as const;

export default function ShipmentsPage() {

  const { isAuthenticated, isLoading } = useAuth();
  const { showNotification } = useNotificationContext();
  const router = useRouter();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [senders, setSenders] = useState<Sender[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [selectedSender, setSelectedSender] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [filtersMenuOpen, setFiltersMenuOpen] = useState(false);
  const [filtersMenuAnchor, setFiltersMenuAnchor] = useState<null | HTMLElement>(null);
  const [sendersMenuOpen, setSendersMenuOpen] = useState(false);
  const [sendersMenuAnchor, setSendersMenuAnchor] = useState<null | HTMLElement>(null);
  const [recipientNameFilter, setRecipientNameFilter] = useState('');
  const [recipientPhoneFilter, setRecipientPhoneFilter] = useState('');
  const [recipientAddressFilter, setRecipientAddressFilter] = useState('');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage] = useState(100);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [userPermissions, setUserPermissions] = useState<any>(null);
  // Стан для зберігання статусів нових накладних (тільки статус, не повні дані)
  const [newShipmentsStatuses, setNewShipmentsStatuses] = useState<Map<string, { status: string; statusCode: number; recipientDateTime?: string }>>(new Map());
  // Повні дані прив'язаних (CreatedOnTheBasis) накладних для підстановки в картки при «Змінено адресу»
  const [linkedBasisShipmentsCache, setLinkedBasisShipmentsCache] = useState<Map<string, Shipment>>(new Map());
  // Ref для відстеження синхронізації, щоб уникнути подвійного завантаження через useEffect
  const isSyncingRef = useRef(false);
  const filtersHydratedRef = useRef(false);
  const loadRequestIdRef = useRef(0);
  const reloadAfterSyncTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const shipmentsRef = useRef<Shipment[]>([]);
  // Стан для вибору типу відправок: 'outgoing' - вихідні, 'incoming' - вхідні
  const [shipmentType, setShipmentType] = useState<'outgoing' | 'incoming'>('outgoing');
  // Стан для відображення повідомлення про необхідність вибрати відправника для вхідних відправок
  const [showIncomingMessage, setShowIncomingMessage] = useState(false);
  
  // Діалоги
  const [senderDialogOpen, setSenderDialogOpen] = useState(false);
  const [editingSender, setEditingSender] = useState<Sender | null>(null);
  const [senderForm, setSenderForm] = useState({ name: '', apiKey: '', phoneNumber: '', documentNumbers: [] as string[], isActive: true, syncIntervalMinutes: 30, useAutoFetch: false });
  const [documentNumbersInput, setDocumentNumbersInput] = useState('');
  const [shipmentDetailsOpen, setShipmentDetailsOpen] = useState(false);
  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null);
  
  // Діалог для додавання ЕН номерів
  const [addDocumentNumbersDialogOpen, setAddDocumentNumbersDialogOpen] = useState(false);
  const [addDocumentNumbersText, setAddDocumentNumbersText] = useState('');
  const [currentAddSenderId, setCurrentAddSenderId] = useState<string | null>(null);
  const [addingDocumentNumbers, setAddingDocumentNumbers] = useState(false);

  // Діалог для синхронізації за діапазоном дат
  const [dateRangeDialogOpen, setDateRangeDialogOpen] = useState(false);
  const [dateRangeSender, setDateRangeSender] = useState<Sender | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [useDateRange, setUseDateRange] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  
  // Діалоги підтвердження
  const [deleteShipmentDialogOpen, setDeleteShipmentDialogOpen] = useState(false);
  const [shipmentToDelete, setShipmentToDelete] = useState<string | null>(null);
  const [deleteSenderDialogOpen, setDeleteSenderDialogOpen] = useState(false);
  const [senderToDelete, setSenderToDelete] = useState<string | null>(null);
  const [archiveShipmentDialogOpen, setArchiveShipmentDialogOpen] = useState(false);
  const [shipmentToArchive, setShipmentToArchive] = useState<Shipment | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  // Зберігаємо розархівовані відправки, щоб додати їх до активних при переході
  const [unarchivedShipmentsCache, setUnarchivedShipmentsCache] = useState<Shipment[]>([]);
  
  // Діалог повернення
  const [returnDialogOpen, setReturnDialogOpen] = useState(false);
  const [shipmentForReturn, setShipmentForReturn] = useState<Shipment | null>(null);
  const [returnCheckData, setReturnCheckData] = useState<any>(null);
  const [checkingReturn, setCheckingReturn] = useState(false);
  const [creatingReturn, setCreatingReturn] = useState(false);
  
  // Діалог товарів замовлення
  const [orderItemsDialogOpen, setOrderItemsDialogOpen] = useState(false);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [loadingOrderItems, setLoadingOrderItems] = useState(false);
  // Товари накладної для діалогу деталей відправлення
  const [shipmentDetailItems, setShipmentDetailItems] = useState<any[]>([]);
  const [loadingShipmentDetailItems, setLoadingShipmentDetailItems] = useState(false);
  // Дані нових накладних (CreatedOnTheBasis) для діалогу деталей
  const [newBasisShipments, setNewBasisShipments] = useState<Record<string, Shipment | null>>({});
  const [loadingNewBasisShipments, setLoadingNewBasisShipments] = useState(false);
  const [linkedBasisNumber, setLinkedBasisNumber] = useState<string | null>(null);
  const basisResyncRef = useRef<string | null>(null);
  const basisMergeRef = useRef<string | null>(null);
  // Товари накладної для діалогу повернення
  const [returnOrderItems, setReturnOrderItems] = useState<any[]>([]);
  const [loadingReturnItems, setLoadingReturnItems] = useState(false);
  const [returnAddresses, setReturnAddresses] = useState<any[]>([]);
  const [selectedReturnAddress, setSelectedReturnAddress] = useState<string>('');
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [searchingAddresses, setSearchingAddresses] = useState(false);
  const [selectedCity, setSelectedCity] = useState<any>(null);
  const [cityOptions, setCityOptions] = useState<any[]>([]);
  const [warehouseOptions, setWarehouseOptions] = useState<any[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingWarehouses, setLoadingWarehouses] = useState(false);
  const [showAddressSelection, setShowAddressSelection] = useState(false);
  const [returnPrice, setReturnPrice] = useState<any>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  
  // Діалог звіту
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportData, setReportData] = useState<{ [date: string]: { [senderName: string]: { shipments: number; declaredValue: number; moneyTransfer: number; originalDate: Date } } }>({});
  const [availableYears, setAvailableYears] = useState<number[]>([new Date().getFullYear()]);
  const [loadingReport, setLoadingReport] = useState(false);
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set());
  
  // Діалог деталей відправок
  const [shipmentDetailsDialog, setShipmentDetailsDialog] = useState<{
    open: boolean;
    senderName: string;
    shipments: any[];
  }>({ open: false, senderName: '', shipments: [] });
  const [reportDateRange, setReportDateRange] = useState<{ start: string; end: string }>(() => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    // Використовуємо локальні методи форматування, щоб уникнути проблем з часовими зонами
    const formatDateLocal = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    
    return {
      start: formatDateLocal(firstDay),
      end: formatDateLocal(lastDay)
    };
  });
  const [filterMode, setFilterMode] = useState<'month' | 'range'>('month');

  // Завантаження фільтрів з localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedFilters = localStorage.getItem('shipmentsFilters');
      if (savedFilters) {
        try {
          const filters = JSON.parse(savedFilters);
          if (filters.selectedSender) setSelectedSender(filters.selectedSender);
          if (filters.statusFilter) setStatusFilter(filters.statusFilter);
          if (filters.searchTerm) {
            setSearchTerm(filters.searchTerm);
            setDebouncedSearchTerm(filters.searchTerm);
          }
          if (filters.recipientNameFilter) setRecipientNameFilter(filters.recipientNameFilter);
          if (filters.recipientPhoneFilter) setRecipientPhoneFilter(filters.recipientPhoneFilter);
          if (filters.recipientAddressFilter) setRecipientAddressFilter(filters.recipientAddressFilter);
          if (filters.dateFromFilter) setDateFromFilter(filters.dateFromFilter);
          if (filters.dateToFilter) setDateToFilter(filters.dateToFilter);
          if (filters.showArchive !== undefined) setShowArchive(filters.showArchive);
          if (filters.shipmentType) setShipmentType(filters.shipmentType);
        } catch (error) {
          // Помилка завантаження фільтрів з localStorage
        }
      }
    }
    filtersHydratedRef.current = true;
  }, []);

  // Debounce для пошуку за номером ЕН
  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 400);
    return () => clearTimeout(timeout);
  }, [searchTerm]);

  // Очищення debounced reload при розмонтуванні
  useEffect(() => {
    return () => {
      if (reloadAfterSyncTimeoutRef.current) {
        clearTimeout(reloadAfterSyncTimeoutRef.current);
      }
    };
  }, []);

  // Актуальний список відправлень для оновлення статусів після синхронізації
  useEffect(() => {
    shipmentsRef.current = shipments;
  }, [shipments]);

  // Збереження фільтрів в localStorage (лише після завантаження з localStorage)
  useEffect(() => {
    if (typeof window === 'undefined' || !filtersHydratedRef.current) {
      return;
    }
    const filters = {
      selectedSender,
      statusFilter,
      searchTerm,
      recipientNameFilter,
      recipientPhoneFilter,
      recipientAddressFilter,
      dateFromFilter,
      dateToFilter,
      showArchive,
      shipmentType
    };
    localStorage.setItem('shipmentsFilters', JSON.stringify(filters));
  }, [selectedSender, statusFilter, searchTerm, recipientNameFilter, recipientPhoneFilter, recipientAddressFilter, dateFromFilter, dateToFilter, showArchive, shipmentType]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
      return;
    }
    if (isAuthenticated) {
      // Перевіряємо дозволи
      fetch('/api/users/verify', {
        method: 'GET',
        credentials: 'include',
      })
        .then(res => {
          if (res.status === 401) {
            // Токен застарів або невалідний, перенаправляємо на сторінку входу
            router.push('/login');
            return null;
          }
          return res.json();
        })
        .then(data => {
          if (!data) return; // Якщо було перенаправлення, виходимо
          if (canViewShipments(data.user?.permissions)) {
            setUserPermissions(data.user?.permissions);
            // loadSenders() та loadShipments() викликаються в окремих useEffect
          } else {
            // Якщо немає дозволу, перенаправляємо
            router.push('/catalog');
          }
        })
        .catch(() => {
          router.push('/catalog');
        });
    }
  }, [isAuthenticated, isLoading]);
  
  // Автоматична синхронізація з індивідуальними інтервалами для кожного відправника
  useEffect(() => {
    if (!isAuthenticated || senders.length === 0) return;
    
    const timeouts: NodeJS.Timeout[] = [];
    
    // Створюємо окремий інтервал для кожного відправника
    senders.forEach(sender => {
      // Синхронізація працює для відправників з documentNumbers або з useAutoFetch
      const shouldSync = sender.isActive && (
        (sender.documentNumbers && sender.documentNumbers.length > 0) ||
        sender.useAutoFetch
      );

      if (shouldSync) {
        const intervalMinutes = sender.syncIntervalMinutes || 30; // За замовчуванням 30 хвилин
        const intervalMs = intervalMinutes * 60 * 1000;

        // Функція для запуску синхронізації та встановлення наступного інтервалу
        const scheduleNextSync = () => {
          handleSync(sender._id, undefined, true, true); // silent + skipUpdate — один reload після всіх sync

          // Встановлюємо наступну синхронізацію через інтервал
          const timeout = setTimeout(() => {
            scheduleNextSync();
          }, intervalMs);

          timeouts.push(timeout);
        };

        // Визначаємо, коли запустити наступну синхронізацію
        const now = new Date();
        const lastSync = sender.lastSyncAt ? new Date(sender.lastSyncAt) : null;

        if (!lastSync) {
          scheduleNextSync();
        } else {
          const timeSinceLastSync = now.getTime() - lastSync.getTime();

          if (timeSinceLastSync >= intervalMs * 2) {
            scheduleNextSync();
          } else if (timeSinceLastSync >= intervalMs) {
            scheduleNextSync();
          } else {
            const timeUntilNextSync = intervalMs - timeSinceLastSync;
            const timeout = setTimeout(() => {
              scheduleNextSync();
            }, timeUntilNextSync);

            timeouts.push(timeout);
          }
        }
      }
    });
    
    return () => {
      timeouts.forEach(timeout => clearTimeout(timeout));
    };
  }, [isAuthenticated, senders]);

  // Завантаження відправників при автентифікації
  useEffect(() => {
    if (isAuthenticated && userPermissions) {
      loadSenders();
    }
  }, [isAuthenticated, userPermissions]);

  // Скидання сторінки та завантаження при зміні фільтрів
  useEffect(() => {
    if (!filtersHydratedRef.current) {
      return;
    }
    if (isSyncingRef.current) {
      return;
    }
    if (!isAuthenticated || !userPermissions) {
      return;
    }

    // Скидаємо selectedSender при перемиканні на Вхідні
    if (shipmentType === 'incoming' && selectedSender) {
      setSelectedSender('');
      return; // Повертаємося, оскільки setSelectedSender викличе повторний рендер
    }

    setPage(0);
    setHasMore(true);
    setLoading(true);

    // Плавне оновлення даних при зміні фільтрів
    // Не очищаємо shipments одразу, щоб показати старі дані поки завантажуються нові
    loadShipments({ softRefresh: true });
    loadStats();
  }, [selectedSender, statusFilter, debouncedSearchTerm, recipientNameFilter, recipientPhoneFilter, recipientAddressFilter, dateFromFilter, dateToFilter, showArchive, shipmentType, isAuthenticated, userPermissions]);

  // Завантаження при зміні сторінки (для infinite scroll)
  useEffect(() => {
    if (isSyncingRef.current) {
      return;
    }
    if (!isAuthenticated || !userPermissions) {
      return;
    }
    // Завантажуємо тільки якщо сторінка > 0 (інакше завантажиться двічі)
    if (page > 0) {
      loadShipments();
    }
  }, [page, isAuthenticated, userPermissions]);

  const loadStats = async () => {
    try {
      const params = new URLSearchParams();
      if (selectedSender) {
        params.append('senderId', selectedSender);
      }
      // Додаємо параметр для архіву
      if (showArchive) {
        params.append('includeArchived', 'true');
      }
      const response = await fetch(`/api/shipments/stats?${params}`);
      if (response.status === 401) {
        // Токен застарів або невалідний, перенаправляємо на сторінку входу
        router.push('/login');
        return;
      }
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      // Критична помилка завантаження статистики
    }
  };

  const handleMonthYearChange = (year: number, month: number) => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    
    // Використовуємо локальні методи форматування
    const formatDateLocal = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    
    const newRange = {
      start: formatDateLocal(firstDay),
      end: formatDateLocal(lastDay)
    };
    
    setReportDateRange({
      start: formatDateLocal(firstDay),
      end: formatDateLocal(lastDay)
    });
    // useEffect автоматично завантажить дані
  };

  const loadReportData = async () => {
    setLoadingReport(true);
    try {
      
      // Використовуємо новий endpoint для звіту
      const params = new URLSearchParams({
        startDate: reportDateRange.start,
        endDate: reportDateRange.end
      });
      
      
      const response = await fetch(`/api/shipments/report?${params}`, {
        credentials: 'include'
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.success) {
        setReportData(data.data || {});
      } else {
        setReportData({});
      }
    } catch (error) {
      showNotification('Помилка завантаження даних звіту', 'error');
    } finally {
      setLoadingReport(false);
    }
  };

  // Парсинг ключа дати звіту формату "2 лютого 2026 р." у YYYY-MM-DD
  const parseReportDateKey = (dateKey: string): string | null => {
    const monthNames = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
                         'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
    const parts = dateKey.split(' ');
    if (parts.length < 3) return null;
    const day = parseInt(parts[0], 10);
    const month = monthNames.indexOf(parts[1]);
    const year = parseInt(parts[2], 10);
    if (Number.isNaN(day) || month < 0 || Number.isNaN(year)) return null;
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  // Завантаження деталей відправок для конкретного відправника
  const loadShipmentDetails = async (senderName: string, dateKey?: string) => {
    try {
      const params = new URLSearchParams();
      const senderId = senders.find(s => s.name === senderName)?._id;
      if (senderId) {
        params.append('senderId', senderId);
      }
      params.append('limit', '1000');
      params.append('sortBy', 'dateCreated');
      params.append('sortOrder', 'desc');
      params.append('includeAll', 'true');

      const singleDate = dateKey ? parseReportDateKey(dateKey) : null;
      if (singleDate) {
        params.append('dateFrom', singleDate);
        params.append('dateTo', singleDate);
      } else {
        if (reportDateRange.start) params.append('dateFrom', reportDateRange.start);
        if (reportDateRange.end) params.append('dateTo', reportDateRange.end);
      }
      
      const response = await fetch(`/api/shipments?${params}`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const result = await response.json();
        
        if (result.shipments && Array.isArray(result.shipments)) {
          setShipmentDetailsDialog({
            open: true,
            senderName,
            shipments: result.shipments
          });
        } else {
          showNotification('Помилка завантаження відправок', 'error');
        }
      } else {
        showNotification('Помилка завантаження відправок', 'error');
      }
    } catch (error) {
      showNotification('Помилка завантаження відправок', 'error');
    }
  };

  // Функція для перемикання видимості деталей відправок
  const toggleDateExpansion = (dateKey: string) => {
    setExpandedDates(prev => {
      const newSet = new Set(prev);
      if (newSet.has(dateKey)) {
        newSet.delete(dateKey);
      } else {
        newSet.add(dateKey);
      }
      return newSet;
    });
  };

  // Функція для завантаження доступних років з API
  const loadAvailableYears = async () => {
    try {
      const response = await fetch('/api/shipments/available-years', {
        credentials: 'include'
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.years) {
          setAvailableYears(data.years.sort((a: number, b: number) => b - a));
        }
      }
    } catch (error) {
      // Failed to load available years
    }
  };

  // Функція для отримання унікальних років
  const getAvailableYears = () => {
    return availableYears.length > 0 ? availableYears : [new Date().getFullYear()];
  };

  // Автоматичне завантаження звіту при зміні діапазону дат (але не при першому відкритті)
  useEffect(() => {
    if (reportDialogOpen && Object.keys(reportData).length > 0 && (reportDateRange.start || reportDateRange.end)) {
      // Завантажуємо дані з невеликою затримкою, щоб уникнути зайвих запитів
      const timeoutId = setTimeout(() => {
        loadReportData();
      }, 300);
      
      return () => clearTimeout(timeoutId);
    }
  }, [reportDateRange.start, reportDateRange.end]);

  // Завантаження даних при першому відкритті діалогу
  useEffect(() => {
    if (reportDialogOpen && Object.keys(reportData).length === 0) {
      loadAvailableYears(); // Завантажуємо доступні роки
      loadReportData();
    }
  }, [reportDialogOpen]);

  const loadSenders = async () => {
    try {
      const response = await fetch('/api/senders');
      if (response.status === 401) {
        // Токен застарів або невалідний, перенаправляємо на сторінку входу
        router.push('/login');
        return;
      }
      if (response.ok) {
        const data = await response.json();
        setSenders(data.senders || []);
      }
    } catch (error) {
      // Критична помилка завантаження відправників
    }
  };

  // Оновлення вже завантажених відправлень свіжими даними (як «Оновити дані накладної»)
  const mergeUpdatedShipments = (updatedList: Shipment[]) => {
    if (!updatedList.length) return;

    const updatedById = new Map(updatedList.map(s => [s._id, s]));
    const updatedByDoc = new Map(
      updatedList
        .filter(s => s.documentNumber)
        .map(s => [s.documentNumber, s])
    );

    setShipments(prev => {
      const next: Shipment[] = [];
      const seen = new Set<string>();

      for (const current of prev) {
        const fresh =
          updatedById.get(current._id) ||
          (current.documentNumber ? updatedByDoc.get(current.documentNumber) : undefined);

        if (fresh) {
          seen.add(fresh._id);
          if (!showArchive && fresh.isArchived) {
            continue; // прибрали з активного списку після архівування
          }
          next.push(fresh);
        } else {
          next.push(current);
        }
      }

      // Нові відправки, яких ще не було в списку
      for (const fresh of updatedList) {
        if (seen.has(fresh._id)) continue;
        if (!showArchive && fresh.isArchived) continue;
        next.unshift(fresh);
      }

      return next;
    });
  };

  const refreshLoadedShipmentsStatuses = async (senderId?: string) => {
    const loaded = shipmentsRef.current;
    const ids = loaded
      .filter(s => !senderId || s.senderId === senderId)
      .map(s => s._id)
      .filter(Boolean);

    if (ids.length === 0) {
      return;
    }

    // Завантажуємо пачками, щоб не перевищити ліміт URL
    const CHUNK = 100;
    const refreshed: Shipment[] = [];

    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const params = new URLSearchParams({
        ids: chunk.join(','),
        includeLastCreatedOnTheBasisNumber: 'true'
      });
      const response = await fetch(`/api/shipments?${params.toString()}`);
      if (response.status === 401) {
        router.push('/login');
        return;
      }
      if (response.ok) {
        const data = await response.json();
        refreshed.push(...(data.shipments || []));
      }
    }

    if (refreshed.length > 0) {
      mergeUpdatedShipments(refreshed);
      hydrateLinkedBasisForShipments(refreshed).catch(() => {});
    }
  };

  const loadShipments = async (options?: { softRefresh?: boolean; pageOverride?: number }) => {
    const softRefresh = options?.softRefresh ?? false;
    const currentPage = options?.pageOverride ?? page;
    const requestId = ++loadRequestIdRef.current;

    // Якщо це перша сторінка, встановлюємо loading
    if (currentPage === 0) {
      setLoading(true);
      // При softRefresh не очищаємо дані одразу, щоб показати старі поки завантажуються нові
      if (!softRefresh) {
        setShipments([]);
      }
    } else {
      setIsLoadingMore(true);
    }
    
    try {
      const params = new URLSearchParams({
        skip: (currentPage * rowsPerPage).toString(),
        limit: rowsPerPage.toString(),
        sortBy: 'dateCreated',
        sortOrder: 'desc'
      });
      
      // Для вхідних/вихідних відправок передаємо відповідні флаги
      if (!showArchive) {
        if (shipmentType === 'outgoing') {
          params.append('outgoingShipments', 'true');
        } else if (shipmentType === 'incoming') {
          params.append('incomingShipments', 'true');
        }
      }

      // Фільтр за відправником працює і в архіві, і в активних відправках
      if (selectedSender) {
        params.append('senderId', selectedSender);
      }
      
      // Якщо вибрано "У дорозі" (спеціальне значення для всіх "Відправлення прямує...", "Відправлення у..." та "Дата доставки перенесена"), передаємо regex-патерн
      if (statusFilter) {
        if (statusFilter === 'in_transit') {
          // Передаємо regex-патерн для пошуку всіх статусів, що починаються з "Відправлення прямує" або "Відправлення у", або точно "Дата доставки перенесена"
          params.append('status', '^(Відправлення прямує|Відправлення у|Дата доставки перенесена)');
        } else if (statusFilter) {
          params.append('status', statusFilter);
        }
      }
      
      if (debouncedSearchTerm) {
        params.append('documentNumber', debouncedSearchTerm);
      }
      
      if (recipientNameFilter) {
        params.append('recipientFullName', recipientNameFilter);
      }
      
      if (recipientPhoneFilter) {
        params.append('recipientPhone', recipientPhoneFilter);
      }
      
      if (recipientAddressFilter) {
        params.append('recipientAddress', recipientAddressFilter);
      }
      
      // Фільтрацію за датою передаємо в API
      if (dateFromFilter) {
        params.append('dateFrom', dateFromFilter);
      }
      if (dateToFilter) {
        params.append('dateTo', dateToFilter);
      }
      
      // Додаємо параметр для архіву
      if (showArchive) {
        params.append('includeArchived', 'true');
      }
      
      // Тимчасові CreatedOnTheBasis-накладні не включаємо в загальний список
      // (бекенд ховає їх, якщо немає includeLastCreatedOnTheBasisNumber=true)

      const response = await fetch(`/api/shipments?${params}`);
      if (response.status === 401) {
        // Токен застарів або невалідний, перенаправляємо на сторінку входу
        router.push('/login');
        return;
      }
      if (response.ok) {
        const data = await response.json();
        if (requestId !== loadRequestIdRef.current) {
          return;
        }
        let allLoadedShipments = data.shipments || [];

        // Для вхідних відправок фільтрація виконується через API за номерами телефонів всіх відправників
        // Тому тут просто обробляємо отримані дані без додаткової фільтрації
        
        let newShipments = allLoadedShipments;
        
        // Додаємо розархівовані відправки з кешу до списку активних
        if (!showArchive && unarchivedShipmentsCache.length > 0) {
          const existingIds = new Set(newShipments.map((s: Shipment) => s._id));
          const cachedToAdd = unarchivedShipmentsCache.filter((s: Shipment) => {
            // Перевіряємо, чи відправка відповідає поточним фільтрам
            let matchesSenderFilter = true;
            if (selectedSender) {
              if (shipmentType === 'outgoing') {
                matchesSenderFilter = s.senderId === selectedSender;
              } else if (shipmentType === 'incoming') {
                // Для вхідних відправок фільтрація виконується через API
                // Тут просто пропускаємо кешовані відправки, оскільки вони вже відфільтровані API
                matchesSenderFilter = true;
              }
            }
            
            const matchesFilters = 
              matchesSenderFilter &&
              (!statusFilter || 
                (statusFilter === 'in_transit' 
                  ? /^(Відправлення прямує|Відправлення у|Дата доставки перенесена)/.test(s.status || '')
                  : s.status === statusFilter)) &&
              (!debouncedSearchTerm || s.documentNumber?.includes(debouncedSearchTerm)) &&
              (!recipientNameFilter || (s.recipientFullName || '').toLowerCase().includes(recipientNameFilter.toLowerCase())) &&
              (!recipientPhoneFilter || (s.recipientPhone || '').includes(recipientPhoneFilter)) &&
              (!recipientAddressFilter || (s.recipientAddress || '').toLowerCase().includes(recipientAddressFilter.toLowerCase()));
            
            return !existingIds.has(s._id) && matchesFilters;
          });
          
          if (cachedToAdd.length > 0) {
            newShipments = [...cachedToAdd, ...newShipments];
            // Очищаємо тільки додані відправки з кешу
            setUnarchivedShipmentsCache(prev => prev.filter((s: Shipment) => !cachedToAdd.some((c: Shipment) => c._id === s._id)));
          }
        }
        
        if (currentPage === 0) {
          setShipments(newShipments);
        } else {
          setShipments(prev => {
            const existingIds = new Set(prev.map((s: Shipment) => s._id));
            const uniqueNew = newShipments.filter((s: Shipment) => !existingIds.has(s._id));
            return [...prev, ...uniqueNew];
          });
        }
        
        setTotal(data.pagination?.total || 0);
        setHasMore(newShipments.length === rowsPerPage && (currentPage + 1) * rowsPerPage < (data.pagination?.total || 0));
        setHasLoadedOnce(true);
        setLoading(false);
        
        // Підставляємо дані тимчасових CreatedOnTheBasis у картки (спочатку з БД, інакше NP)
        if (currentPage === 0) {
          hydrateLinkedBasisForShipments(newShipments).catch(() => {});
        }
      }
    } catch (error) {
      if (requestId === loadRequestIdRef.current) {
        setHasLoadedOnce(true);
      }
    } finally {
      if (requestId === loadRequestIdRef.current) {
        setLoading(false);
        setIsLoadingMore(false);
      }
    }
  };

  const scheduleReloadAfterSync = () => {
    if (reloadAfterSyncTimeoutRef.current) {
      clearTimeout(reloadAfterSyncTimeoutRef.current);
    }
    reloadAfterSyncTimeoutRef.current = setTimeout(async () => {
      if (document.visibilityState === 'hidden') {
        return;
      }
      isSyncingRef.current = true;
      try {
        // Оновлюємо статуси вже завантажених відправлень (як «Оновити дані накладної»)
        await refreshLoadedShipmentsStatuses().catch(() => {});
        await Promise.all([
          loadStats().catch(() => {}),
          loadSenders().catch(() => {})
        ]);
      } finally {
        isSyncingRef.current = false;
      }
    }, 1500);
  };

  const loadMore = () => {
    if (!isLoadingMore && hasMore) {
      setPage(prev => prev + 1);
    }
  };

  // Infinite scroll
  useEffect(() => {
    const handleScroll = () => {
      if (
        window.innerHeight + window.scrollY >= document.body.offsetHeight - 500 &&
        hasMore &&
        !isLoadingMore &&
        !loading
      ) {
        loadMore();
      }
    };
    
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [hasMore, isLoadingMore, loading]);

  const handleSync = async (
    senderId: string,
    documentNumbers?: string[],
    silent: boolean = false,
    skipUpdate: boolean = false,
    forceEvenIfHidden: boolean = false
  ) => {
    // Авто-синхронізація у фоні не ганяє API, якщо вкладка прихована.
    // Масова синхронізація за кнопкою завжди виконується (forceEvenIfHidden).
    if (silent && !forceEvenIfHidden && document.visibilityState === 'hidden') {
      return;
    }

    if (syncing === senderId) {
      return;
    }

    setSyncing(senderId);
    try {
      const requestBody: any = { senderId };

      // Якщо передано номери документів, додаємо їх до запиту
      if (documentNumbers && documentNumbers.length > 0) {
        requestBody.documentNumbers = documentNumbers;
      }

      let response: Response;
      try {
        response = await fetch('/api/np-shipments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(300000) // 5 хвилин timeout
        });
      } catch (fetchError: any) {
        // Обробка помилок мережі
        // Перевіряємо, чи це справжня помилка підключення
        if (fetchError.name === 'AbortError' || fetchError.name === 'TimeoutError') {
          throw new Error('Час очікування синхронізації вичерпано');
        }
        // "Failed to fetch" може виникати через різні причини, включаючи CORS або мережеві проблеми
        // Але якщо синхронізація насправді працює, це може бути помилка при обробці відповіді
        if (fetchError.message === 'Failed to fetch' || fetchError.message?.includes('fetch')) {
          // Перевіряємо, чи це не помилка після успішної синхронізації
          // Якщо синхронізація вже пройшла, не показуємо помилку
          throw new Error('Не вдалося підключитися до сервера');
        }
        throw fetchError;
      }

      if (response.status === 401) {
        // Токен застарів або невалідний, перенаправляємо на сторінку входу
        router.push('/login');
        return;
      }

      // Перевіряємо, чи запит успішний перед обробкою відповіді
      let syncSuccessful = false;
      let syncData: any = null;

      if (response.ok) {
        try {
          syncData = await response.json();
          syncSuccessful = true;
        } catch (jsonError) {
          // Помилка парсингу JSON - можливо, сервер повернув некоректну відповідь
          // Але якщо статус 200, синхронізація могла пройти успішно
          // Не показуємо помилку, якщо статус був успішним
          return;
        }
      }

      if (syncSuccessful && syncData) {
        const saved = syncData.saved || 0;
        const updated = syncData.updated || 0;
        const total = saved + updated;

        // Оновлюємо дані без повного перезавантаження (тільки якщо не пропущено)
        if (skipUpdate) {
          // Масова/авто-синхронізація: один відкладений refresh статусів після всіх sync
          scheduleReloadAfterSync();
        } else {
          // Як «Оновити дані накладної»: підтягуємо свіжі статуси вже завантажених відправлень
          try {
            await new Promise(resolve => setTimeout(resolve, 500));
            await refreshLoadedShipmentsStatuses(senderId);

            // Також підтягуємо нові відправки відправника (які з'явились після sync)
            const params = new URLSearchParams();
            params.append('senderId', senderId);
            params.append('limit', '100');
            if (!showArchive) {
              if (shipmentType === 'outgoing') {
                params.append('outgoingShipments', 'true');
              } else if (shipmentType === 'incoming') {
                params.append('incomingShipments', 'true');
              }
            }

            const shipmentsResponse = await fetch(`/api/shipments?${params.toString()}`);
            if (shipmentsResponse.ok) {
              const shipmentsData = await shipmentsResponse.json();
              mergeUpdatedShipments(shipmentsData.shipments || []);
            }

            await Promise.all([
              loadStats().catch(() => {}),
              loadSenders().catch(() => {})
            ]);
          } catch (updateError: any) {
            // Помилка оновлення даних не критична - синхронізація вже пройшла успішно
          }
        }

        if (!silent) {
          let message = 'Синхронізація завершена:';
          if (total > 0) {
            const parts = [];
            if (saved > 0) parts.push(`${saved} нових`);
            if (updated > 0) parts.push(`${updated} оновлено`);
            message += ` ${parts.join(', ')}`;
          } else {
            message += ' Відправлень не знайдено';
          }

          showNotification(
            message,
            'success',
            6000
          );
        }
      } else {
        let error: any;
        try {
          error = await response.json();
        } catch (jsonError) {
          error = { error: `Помилка сервера (${response.status})` };
        }
        const errorMessage = error.error || error.errors?.[0] || error.errorCodes?.[0] || 'Невідома помилка';
        let errorDetails = error.details ? ` (${error.details})` : '';

        // Додаємо troubleshooting інформацію, якщо є
        if (error.troubleshooting && Array.isArray(error.troubleshooting)) {
          errorDetails += '\n\n' + error.troubleshooting.join('\n');
        }

        if (!silent) {
          showNotification(
            `Помилка синхронізації: ${errorMessage}${errorDetails}`,
            'error',
            10000
          );
        }
      }
    } catch (error: any) {
      if (!silent) {
        showNotification(
          `Помилка: ${error.message || 'Мережева помилка'}`,
          'error',
          10000
        );
      }
    } finally {
      setSyncing(null);
    }
  };

  const handleSyncByDateRange = async () => {
    if (!dateRangeSender || !dateFrom) {
      showNotification('Будь ласка, заповніть дату', 'error');
      return;
    }

    if (useDateRange && !dateTo) {
      showNotification('Будь ласка, заповніть дату до', 'error');
      return;
    }

    setSyncing(dateRangeSender._id);
    try {
      const requestBody: any = {
        senderId: dateRangeSender._id,
        dateFrom,
        dateTo: useDateRange ? dateTo : dateFrom // Якщо діапазон вимкнено, використовуємо dateFrom як dateTo
      };

      const response = await fetch('/api/np-shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(300000) // 5 хвилин timeout
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      if (response.ok) {
        const syncData = await response.json();
        const saved = syncData.saved || 0;
        const updated = syncData.updated || 0;
        const total = saved + updated;

        setDateRangeDialogOpen(false);
        setDateFrom('');
        setDateTo('');
        setUseDateRange(false);

        // Плавне оновлення даних без повного перезавантаження
        try {
          const params = new URLSearchParams();
          params.append('limit', '200');

          // Застосовуємо поточні фільтри
          if (selectedSender) {
            params.append('senderId', selectedSender);
          }
          if (statusFilter) {
            if (statusFilter === 'in_transit') {
              params.append('status', '^(Відправлення прямує|Відправлення у|Дата доставки перенесена)');
            } else {
              params.append('status', statusFilter);
            }
          }
          if (debouncedSearchTerm) {
            params.append('documentNumber', debouncedSearchTerm);
          }
          if (recipientNameFilter) {
            params.append('recipientFullName', recipientNameFilter);
          }
          if (recipientPhoneFilter) {
            params.append('recipientPhone', recipientPhoneFilter);
          }
          if (recipientAddressFilter) {
            params.append('recipientAddress', recipientAddressFilter);
          }
          if (dateFromFilter) {
            params.append('dateFrom', dateFromFilter);
          }
          if (dateToFilter) {
            params.append('dateTo', dateToFilter);
          }
          if (showArchive) {
            params.append('includeArchived', 'true');
          }

          const updateResponse = await fetch(`/api/shipments?${params}`);
          if (updateResponse.ok) {
            const updateData = await updateResponse.json();
            const newShipments = updateData.shipments || [];

            // Оновлюємо стан додаванням нових відправок та оновленням існуючих
            setShipments(prevShipments => {
              const existingIds = new Set(prevShipments.map((s: Shipment) => s._id));
              const existingDocNumbers = new Set(prevShipments.map((s: Shipment) => s.documentNumber));
              const updatedShipments = [...prevShipments];

              // Оновлюємо існуючі відправки та додаємо нові
              newShipments.forEach((newShipment: Shipment) => {
                const existingIndex = updatedShipments.findIndex(
                  (s: Shipment) => s._id === newShipment._id
                );
                if (existingIndex >= 0) {
                  // Оновлюємо існуючу відправку
                  updatedShipments[existingIndex] = newShipment;
                } else if (!existingIds.has(newShipment._id) && !existingDocNumbers.has(newShipment.documentNumber)) {
                  // Додаємо тільки дійсно нову відправку (немає ні за ID, ні за номером документу)
                  updatedShipments.unshift(newShipment);
                }
              });

              return updatedShipments;
            });

            // Оновлюємо статистику та відправників без перезавантаження сторінки
            await Promise.all([
              loadStats().catch(() => {}),
              loadSenders().catch(() => {})
            ]);
          }
        } catch (updateError: any) {
          // Якщо плавне оновлення не вдалося, перезавантажуємо звичайним способом
          await loadShipments();
          await loadStats();
        }

        let message = 'Синхронізація завершена:';
        if (total > 0) {
          const parts = [];
          if (saved > 0) parts.push(`${saved} нових`);
          if (updated > 0) parts.push(`${updated} оновлено`);
          message += ` ${parts.join(', ')};`
        } else {
          message += ' Відправлень не знайдено';
        }

        showNotification(message, 'success', 6000);
      } else {
        const error = await response.json();
        showNotification(`Помилка: ${error.error || 'Невідома помилка'}`, 'error', 10000);
      }
    } catch (error: any) {
      showNotification(`Помилка: ${error.message || 'Мережева помилка'}`, 'error', 10000);
    } finally {
      setSyncing(null);
    }
  };

  const handleToggleActual = async (shipmentId: string, currentValue: boolean) => {
    try {
      const response = await fetch('/api/shipments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shipmentId, isActual: !currentValue })
      });
      
      if (response.status === 401) {
        router.push('/login');
        return;
      }
      
      if (response.ok) {
        // Плавне оновлення статусу актуальності без повного перезавантаження
        setShipments(prevShipments => 
          prevShipments.map(s => 
            s._id === shipmentId 
              ? { ...s, isActual: !currentValue }
              : s
          )
        );
      }
    } catch (error) {
    }
  };

  const handleUpdateShipment = async (shipmentId: string, documentNumber: string) => {
    setSyncing(shipmentId);
    try {
      const shipmentRecord = shipments.find(sh => sh._id === shipmentId);
      const senderId = shipmentRecord?.senderId || selectedSender;
      
      if (!senderId) {
        showNotification('Не вдалося визначити відправника', 'error');
        setSyncing(null);
        return;
      }
      
      // Спочатку синхронізуємо конкретну ЕН через API ключа відправника цієї відправки
      const response = await fetch('/api/np-shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId, documentNumbers: [documentNumber] })
      });

      if (response.status === 401) {
        router.push('/login');
        setSyncing(null);
        return;
      }

      if (response.ok) {
        await response.json();
        
        // Чекаємо трохи, щоб БД встигла оновитися
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Оновлюємо тільки конкретну відправку, а не всі
        try {
          // includeAll=true — знаходимо і архівовані відправки після оновлення статусу
          const updateResponse = await fetch(`/api/shipments/${shipmentId}?includeAll=true`);
          if (updateResponse.status === 401) {
            router.push('/login');
            setSyncing(null);
            return;
          }
          
          const applyUpdatedShipment = (updatedShipment: Shipment) => {
            if (!showArchive && updatedShipment.isArchived) {
              setShipments(prev => prev.filter(s =>
                s._id !== shipmentId && s.documentNumber !== documentNumber
              ));
              if (selectedShipment && (selectedShipment._id === shipmentId || selectedShipment.documentNumber === documentNumber)) {
                setSelectedShipment(updatedShipment);
              }
              showNotification(`Відправку оновлено: ${updatedShipment.status}`, 'info');
              hydrateLinkedBasisForShipments([updatedShipment]).catch(() => {});
              return;
            }

            setShipments(prev => prev.map(s => {
              if (s._id === shipmentId || s.documentNumber === documentNumber) {
                return updatedShipment;
              }
              return s;
            }));

            if (selectedShipment && (selectedShipment._id === shipmentId || selectedShipment.documentNumber === documentNumber)) {
              setSelectedShipment(updatedShipment);
            }
            showNotification(`Відправку оновлено: ${updatedShipment.status}`, 'success');
            // Після sync основної ЕН підтягуємо CreatedOnTheBasis у кеш картки
            hydrateLinkedBasisForShipments([updatedShipment]).catch(() => {});
          };

          if (updateResponse.ok) {
            const updatedShipment = await updateResponse.json();

            if (updatedShipment && updatedShipment._id) {
              applyUpdatedShipment(updatedShipment);
            } else {
              showNotification('Відправку синхронізовано, але не вдалося завантажити оновлені дані', 'warning');
            }
          } else if (updateResponse.status === 404) {
            // Якщо відправку не знайдено за ID, спробуємо знайти за documentNumber
            const params = new URLSearchParams({
              skip: '0',
              limit: '1',
              documentNumber: documentNumber,
              includeLastCreatedOnTheBasisNumber: 'true',
              includeArchived: 'true'
            });

            params.append('senderId', senderId);

            const fallbackResponse = await fetch(`/api/shipments?${params}`);
            if (fallbackResponse.ok) {
              const fallbackData = await fallbackResponse.json();
              const fallbackShipment = fallbackData.shipments?.[0];

              if (fallbackShipment) {
                applyUpdatedShipment(fallbackShipment);
              } else {
                showNotification('Відправку синхронізовано, але не вдалося завантажити оновлені дані', 'warning');
              }
            } else {
              showNotification('Відправку синхронізовано, але не вдалося завантажити оновлені дані', 'warning');
            }
          } else {
            showNotification('Відправку синхронізовано, але не вдалося завантажити оновлені дані', 'warning');
          }

          // Оновлюємо статистику
          await loadStats();
        } catch (updateError) {
          showNotification('Відправку синхронізовано, але не вдалося оновити дані на сторінці', 'warning');
        }
        
        // Старий код для сумісності (можна видалити пізніше)
        if (false && page === 0) {
          const params = new URLSearchParams({
            skip: '0',
            limit: rowsPerPage.toString(),
            sortBy: 'dateCreated',
            sortOrder: 'desc'
          });
          
          if (selectedSender) {
            params.append('senderId', selectedSender);
          }
          
          // Якщо вибрано "У дорозі" (спеціальне значення для всіх "Відправлення прямує..." та "Відправлення у..."), передаємо regex-патерн
          if (statusFilter) {
            if (statusFilter === 'in_transit') {
              // Передаємо regex-патерн для пошуку всіх статусів, що починаються з "Відправлення прямує" або "Відправлення у"
              params.append('status', '^(Відправлення прямує|Відправлення у)');
            } else {
              params.append('status', statusFilter as string);
            }
          }
          
          if (searchTerm) {
            params.append('documentNumber', searchTerm);
          }
          
          if (recipientNameFilter) {
            params.append('recipientFullName', recipientNameFilter);
          }
          
          if (recipientPhoneFilter) {
            params.append('recipientPhone', recipientPhoneFilter);
          }
          
          if (recipientAddressFilter) {
            params.append('recipientAddress', recipientAddressFilter);
          }
          
          // Фільтрацію за датою передаємо в API
          if (dateFromFilter) {
            params.append('dateFrom', dateFromFilter);
          }
          if (dateToFilter) {
            params.append('dateTo', dateToFilter);
          }
          
          const updateResponse = await fetch(`/api/shipments?${params}`);
          if (updateResponse.status === 401) {
            router.push('/login');
            return;
          }
          if (updateResponse.ok) {
            const updateData = await updateResponse.json();
            let newShipments = updateData.shipments || [];
            
            setShipments(newShipments);
            setTotal(updateData.pagination?.total || 0);
            setHasMore(newShipments.length === rowsPerPage && rowsPerPage < (updateData.pagination?.total || 0));
          }
        }
        
        // Оновлюємо selectedShipment, якщо він відкритий
        if (selectedShipment && selectedShipment._id === shipmentId) {
          try {
            const shipmentResponse = await fetch(`/api/shipments/${shipmentId}`);
            if (shipmentResponse.status === 401) {
              router.push('/login');
              return;
            }
            if (shipmentResponse.ok) {
              const updatedShipment = await shipmentResponse.json();
              setSelectedShipment(updatedShipment);
            }
          } catch (fetchError) {
            // Якщо не вдалося отримати оновлене відправлення, це не критично
          }
        }
      } else {
        const error = await response.json();
        showNotification(
          `Помилка оновлення накладної ${documentNumber}: ${error.error || 'Невідома помилка'}`,
          'error',
          10000
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка оновлення накладної ${documentNumber}: ${error.message || 'Мережева помилка'}`,
        'error',
        10000
      );
    } finally {
      setSyncing(null);
    }
  };

  const handleDeleteShipmentClick = (shipmentId: string) => {
    setShipmentToDelete(shipmentId);
    setDeleteShipmentDialogOpen(true);
  };

  const handleDeleteShipmentConfirm = async () => {
    if (!shipmentToDelete) return;
    
    try {
      const response = await fetch(`/api/shipments/${shipmentToDelete}`, {
        method: 'DELETE',
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      if (response.ok) {
        // Знаходимо видалене відправлення, щоб отримати documentNumber
        const deletedShipment = shipments.find(s => s._id === shipmentToDelete);
        const documentNumber = deletedShipment?.documentNumber;
        
        // Видаляємо з локального стану без перезавантаження всієї таблиці
        setShipments(prevShipments => prevShipments.filter(s => s._id !== shipmentToDelete));
        setTotal(prevTotal => Math.max(0, prevTotal - 1));
        
        // Оновлюємо список відправників, щоб відобразити зміни в кількості ЕН номерів
        if (deletedShipment && documentNumber) {
          setSenders(prevSenders => 
            prevSenders.map(sender => {
              if (sender._id === deletedShipment.senderId && sender.documentNumbers?.includes(documentNumber)) {
                return {
                  ...sender,
                  documentNumbers: sender.documentNumbers.filter(num => num !== documentNumber)
                };
              }
              return sender;
            })
          );
        }
        
        // Закриваємо діалог деталей, якщо видаляємо відкрите відправлення
        if (selectedShipment && selectedShipment._id === shipmentToDelete) {
          setShipmentDetailsOpen(false);
          setSelectedShipment(null);
        }
        
        showNotification('Відправлення успішно видалено. Номер ЕН видалено зі списку синхронізації.', 'success');
      } else {
        const error = await response.json();
        showNotification(
          `Помилка видалення відправлення: ${error.error || 'Невідома помилка'}`,
          'error',
          10000
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка видалення відправлення: ${error.message || 'Мережева помилка'}`,
        'error',
        10000
      );
    } finally {
      setDeleteShipmentDialogOpen(false);
      setShipmentToDelete(null);
    }
  };

  // Функція для перевірки, чи можна автоматично архівувати відправлення
  // Використовуємо точне співпадіння статусу (тільки "Відправлення отримано" або "Відмова від отримання")
  const canAutoArchive = (shipment: Shipment): boolean => {
    const status = (shipment.status || '').trim().toLowerCase();
    // Автоматично архівуємо "Відправлення отримано" (точне співпадіння)
    if (status === 'відправлення отримано') {
      return true;
    }
    // Автоматично архівуємо "Відмова від отримання" з датою отримання (точне співпадіння)
    if (status === 'відмова від отримання' && shipment.recipientDateTime) {
      return true;
    }
    return false;
  };

  // Функція для архівування відправлення
  const handleArchiveShipment = async (shipment: Shipment, requireConfirmation: boolean = false) => {
    // Якщо потрібне підтвердження, показуємо діалог
    if (requireConfirmation) {
      setShipmentToArchive(shipment);
      setArchiveShipmentDialogOpen(true);
      return;
    }

    // Автоматичне архівування
    try {
      const response = await fetch('/api/shipments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shipmentId: shipment._id, isArchived: true })
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      if (response.ok) {
        // Оновлюємо локальний стан без перезавантаження
        setShipments(prev => prev.filter(s => s._id !== shipment._id));
        // Оновлюємо total
        setTotal(prev => Math.max(0, prev - 1));
        // Оновлюємо статистику
        loadStats();
        showNotification('Відправлення успішно архівовано', 'success');
      } else {
        const error = await response.json();
        showNotification(
          `Помилка архівування: ${error.error || 'Невідома помилка'}`,
          'error'
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка архівування: ${error.message || 'Мережева помилка'}`,
        'error'
      );
    }
  };

  // Підтвердження архівування
  const handleArchiveConfirm = async () => {
    if (!shipmentToArchive) return;

    try {
      const response = await fetch('/api/shipments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shipmentId: shipmentToArchive._id, isArchived: true })
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      if (response.ok) {
        // Оновлюємо локальний стан без перезавантаження
        setShipments(prev => prev.filter(s => s._id !== shipmentToArchive._id));
        // Оновлюємо total
        setTotal(prev => Math.max(0, prev - 1));
        // Оновлюємо статистику
        loadStats();
        showNotification('Відправлення успішно архівовано', 'success');
      } else {
        const error = await response.json();
        showNotification(
          `Помилка архівування: ${error.error || 'Невідома помилка'}`,
          'error'
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка архівування: ${error.message || 'Мережева помилка'}`,
        'error'
      );
    } finally {
      setArchiveShipmentDialogOpen(false);
      setShipmentToArchive(null);
    }
  };

  // Функція для розархівування відправлення
  const handleUnarchiveShipment = async (shipment: Shipment) => {
    try {
      const response = await fetch('/api/shipments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shipmentId: shipment._id, isArchived: false })
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      if (response.ok) {
        const updatedShipment = await response.json();
        
        if (showArchive) {
          // Якщо переглядаємо архів - видаляємо відправку зі списку
          setShipments(prev => prev.filter(s => s._id !== shipment._id));
          setTotal(prev => Math.max(0, prev - 1));
          
          // Зберігаємо розархівовану відправку в кеші для додавання до активних
          setUnarchivedShipmentsCache(prev => {
            const exists = prev.some(s => s._id === updatedShipment._id);
            if (!exists) {
              return [updatedShipment, ...prev];
            }
            return prev;
          });
        } else {
          // Якщо переглядаємо активні - додаємо розархівовану відправку до списку
          setShipments(prev => {
            // Перевіряємо, чи вже є така відправка в списку
            const exists = prev.some(s => s._id === updatedShipment._id);
            if (exists) {
              // Якщо вже є - оновлюємо її
              return prev.map(s => s._id === updatedShipment._id ? updatedShipment : s);
            } else {
              // Якщо немає - додаємо на початок списку (найновіші зверху)
              return [updatedShipment, ...prev];
            }
          });
          setTotal(prev => prev + 1);
        }
        
        // Оновлюємо статистику
        loadStats();
        showNotification('Відправлення успішно розархівовано', 'success');
      } else {
        const error = await response.json();
        showNotification(
          `Помилка розархівування: ${error.error || 'Невідома помилка'}`,
          'error'
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка розархівування: ${error.message || 'Мережева помилка'}`,
        'error'
      );
    }
  };

  // Функція для розархівування всіх відправок за дату
  const handleUnarchiveByDate = async (shipments: Shipment[], date: string) => {
    // Фільтруємо архівовані відправки
    const shipmentsToUnarchive = shipments.filter(s => s.isArchived);

    if (shipmentsToUnarchive.length === 0) {
      showNotification('Немає архівованих відправок для розархівування', 'info');
      return;
    }

    try {
      // Розархівуємо всі відправки
      const unarchivePromises = shipmentsToUnarchive.map(shipment =>
        fetch('/api/shipments', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shipmentId: shipment._id, isArchived: false })
        })
      );

      const results = await Promise.allSettled(unarchivePromises);
      
      // Перевіряємо результати
      let successCount = 0;
      let errorCount = 0;
      let has401 = false;

      results.forEach((result) => {
        if (result.status === 'fulfilled') {
          if (result.value.status === 401) {
            has401 = true;
            return;
          }
          if (result.value.ok) {
            successCount++;
          } else {
            errorCount++;
          }
        } else {
          errorCount++;
        }
      });

      if (has401) {
        router.push('/login');
        return;
      }

      if (successCount > 0) {
        // Отримуємо оновлені відправки з успішних відповідей
        // Зберігаємо оригінальний індекс з results, який відповідає індексу в shipmentsToUnarchive
        const successfulResponses = results
          .map((result, originalIndex) => ({ result, originalIndex }))
          .filter(({ result }) => result.status === 'fulfilled' && result.value.ok);
        
        const unarchivedShipmentsPromises = successfulResponses.map(({ result, originalIndex }) => {
          const response = (result as PromiseFulfilledResult<Response>).value;
          return response.json().then((updatedShipment: Shipment) => ({
            updatedShipment,
            originalId: shipmentsToUnarchive[originalIndex]._id
          }));
        });
        
        try {
          const unarchivedData = await Promise.all(unarchivedShipmentsPromises);
          const unarchivedShipments = unarchivedData.map(d => d.updatedShipment);
          const unarchivedIds = new Set(unarchivedData.map(d => d.originalId));
          
          if (showArchive) {
            // Якщо переглядаємо архів - видаляємо відправки зі списку
            setShipments(prev => prev.filter(s => !unarchivedIds.has(s._id)));
            setTotal(prev => Math.max(0, prev - successCount));
          } else {
            // Якщо переглядаємо активні - додаємо розархівовані відправки до списку
            setShipments(prev => {
              const existingIds = new Set(prev.map((s: Shipment) => s._id));
              const newShipments = unarchivedShipments.filter((s: Shipment) => !existingIds.has(s._id));
              // Додаємо нові відправки на початок списку (найновіші зверху)
              return [...newShipments, ...prev];
            });
            setTotal(prev => prev + successCount);
          }
        } catch (jsonError) {
          // Якщо не вдалося отримати JSON, просто видаляємо зі списку (якщо архів)
          if (showArchive) {
            const unarchivedIds = new Set(
              successfulResponses.map(({ originalIndex }) => shipmentsToUnarchive[originalIndex]._id)
            );
            setShipments(prev => prev.filter(s => !unarchivedIds.has(s._id)));
            setTotal(prev => Math.max(0, prev - successCount));
          }
        }
        
        // Оновлюємо статистику
        loadStats();
        showNotification(
          `Успішно розархівовано ${successCount} ${successCount === 1 ? 'відправлення' : 'відправлень'}${errorCount > 0 ? `. Помилок: ${errorCount}` : ''}`,
          successCount === shipmentsToUnarchive.length ? 'success' : 'warning'
        );
      } else {
        showNotification('Помилка розархівування відправлень', 'error');
      }
    } catch (error: any) {
      showNotification(
        `Помилка розархівування: ${error.message || 'Мережева помилка'}`,
        'error'
      );
    }
  };

  // Функція для архівування всіх відправок за дату зі статусом "Відправлення отримано"
  const handleArchiveByDate = async (shipments: Shipment[], date: string) => {
    // Фільтруємо відправки зі статусом "Відправлення отримано", які ще не архівовані
    const shipmentsToArchive = shipments.filter(s => {
      const status = (s.status || '').toLowerCase();
      return status.includes('відправлення отримано') && !s.isArchived;
    });

    if (shipmentsToArchive.length === 0) {
      showNotification('Немає відправок зі статусом "Відправлення отримано" для архівування', 'info');
      return;
    }

    try {
      // Архівуємо всі відправки
      const archivePromises = shipmentsToArchive.map(shipment =>
        fetch('/api/shipments', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shipmentId: shipment._id, isArchived: true })
        })
      );

      const results = await Promise.allSettled(archivePromises);
      
      // Перевіряємо результати
      let successCount = 0;
      let errorCount = 0;
      let has401 = false;

      results.forEach((result) => {
        if (result.status === 'fulfilled') {
          if (result.value.status === 401) {
            has401 = true;
            return;
          }
          if (result.value.ok) {
            successCount++;
          } else {
            errorCount++;
          }
        } else {
          errorCount++;
        }
      });

      if (has401) {
        router.push('/login');
        return;
      }

      if (successCount > 0) {
        // Оновлюємо локальний стан без перезавантаження
        const archivedIds = new Set(shipmentsToArchive.slice(0, successCount).map((s: Shipment) => s._id));
        setShipments(prev => prev.filter((s: Shipment) => !archivedIds.has(s._id)));
        // Оновлюємо total
        setTotal(prev => Math.max(0, prev - successCount));
        // Оновлюємо статистику
        loadStats();
        showNotification(
          `Успішно архівовано ${successCount} ${successCount === 1 ? 'відправлення' : 'відправлень'}${errorCount > 0 ? `. Помилок: ${errorCount}` : ''}`,
          successCount === shipmentsToArchive.length ? 'success' : 'warning'
        );
      } else {
        showNotification('Помилка архівування відправлень', 'error');
      }
    } catch (error: any) {
      showNotification(
        `Помилка архівування: ${error.message || 'Мережева помилка'}`,
        'error'
      );
    }
  };

  const handleTestApiKey = async (apiKey: string) => {
    try {
      const response = await fetch('/api/np-test-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey })
      });
      
      const data = await response.json();
      
      if (data.success) {
        if (data.getDocumentList?.works) {
          showNotification(
            'API ключ валідний і метод getDocumentList працює',
            'success',
            5000
          );
        } else {
          showNotification(
            `API ключ валідний, але getDocumentList не працює: ${data.getDocumentList?.error || 'невідома помилка'}`,
            'warning',
            10000
          );
        }
      } else {
        showNotification(
          `Помилка перевірки API ключа: ${data.error || 'невідома помилка'}`,
          'error',
          10000
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка перевірки: ${error.message || 'Мережева помилка'}`,
        'error',
        8000
      );
    }
  };

  // Завантаження товарів накладної для діалогу деталей відправлення
  useEffect(() => {
    if (!shipmentDetailsOpen || !selectedShipment) {
      setShipmentDetailItems([]);
      setLoadingShipmentDetailItems(false);
      return;
    }

    const orderNumbers = selectedShipment.orderNumbers || [];
    if (orderNumbers.length === 0) {
      setShipmentDetailItems([]);
      setLoadingShipmentDetailItems(false);
      return;
    }

    let cancelled = false;
    setLoadingShipmentDetailItems(true);

    (async () => {
      try {
        const responses = await Promise.all(
          orderNumbers.map((orderNumber) =>
            fetch(`/api/shipments/order-items?saleNumber=${encodeURIComponent(orderNumber)}`, {
              credentials: 'include',
            })
          )
        );

        const mergedItems: any[] = [];
        const seenKeys = new Set<string>();

        for (const response of responses) {
          if (!response.ok) continue;
          const data = await response.json();
          (data.items || []).forEach((item: any) => {
            const key = item.itemNumber || `${item.name || ''}-${mergedItems.length}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              mergedItems.push(item);
            }
          });
        }

        if (!cancelled) {
          setShipmentDetailItems(mergedItems);
        }
      } catch (error) {
        if (!cancelled) {
          setShipmentDetailItems([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingShipmentDetailItems(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shipmentDetailsOpen, selectedShipment]);

  // Отримання списку нових накладних (CreatedOnTheBasis + lastCreatedOnTheBasisNumber)
  const getCreatedOnTheBasisEntries = (shipment: Shipment | null): { Number?: string; DateTime?: string }[] => {
    if (!shipment) return [];
    const entries: { Number?: string; DateTime?: string }[] = [];
    const seen = new Set<string>();

    const raw = shipment.additionalData?.CreatedOnTheBasis;
    if (Array.isArray(raw)) {
      raw.forEach((entry: any) => {
        if (entry?.Number && !seen.has(entry.Number)) {
          seen.add(entry.Number);
          entries.push(entry);
        }
      });
    }

    const fallbackNumbers = [
      shipment.lastCreatedOnTheBasisNumber,
      shipment.additionalData?.LastCreatedOnTheBasisNumber
    ];
    fallbackNumbers.forEach((number: any) => {
      if (number && !seen.has(number)) {
        seen.add(number);
        entries.push({ Number: number });
      }
    });

    return entries;
  };

  const isAddressChangedStatus = (status?: string): boolean => {
    const statusLower = (status || '').toLowerCase();
    return statusLower.includes('змінено адресу') || statusLower.includes('переадрес');
  };

  const getLinkedBasisDocumentNumber = (shipment: Shipment | null): string | null => {
    if (!shipment) return null;
    const fromEntries = getCreatedOnTheBasisEntries(shipment)[0]?.Number;
    return (
      shipment.lastCreatedOnTheBasisNumber ||
      shipment.additionalData?.LastCreatedOnTheBasisNumber ||
      fromEntries ||
      null
    );
  };

  // Поля ідентичності / суми основної накладної — не підміняємо з прив'язаної
  const REDIRECT_DISPLAY_PRESERVE_KEYS = new Set([
    '_id', 'documentNumber', 'documentRef', 'senderId', 'senderName',
    'createdAt', 'updatedAt', 'orderNumbers', 'responsibleUser',
    'isArchived', 'manuallyUnarchivedAt', 'lastCreatedOnTheBasisNumber',
    'isReplacement', 'additionalData', 'dateCreated',
    // У тимчасової ЕН часто 0 — залишаємо оголошену вартість з основної
    'announcedPrice'
  ]);

  const isShipmentFieldEmpty = (value: unknown): boolean =>
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0);

  const mergeShipmentWithBasisDisplay = (primary: Shipment, basis: Shipment): Shipment => {
    const merged: Record<string, unknown> = { ...primary };
    Object.entries(basis).forEach(([key, value]) => {
      if (REDIRECT_DISPLAY_PRESERVE_KEYS.has(key)) return;
      if (!isShipmentFieldEmpty(value)) {
        merged[key] = value;
      }
    });
    merged.documentNumber = primary.documentNumber;
    return merged as unknown as Shipment;
  };

  const getLinkedBasisShipment = (shipment: Shipment): Shipment | null => {
    const number = getLinkedBasisDocumentNumber(shipment);
    if (!number) return null;

    const fromList = shipments.find((s: Shipment) => s.documentNumber === number);
    if (fromList) return fromList;

    const fromDialog = newBasisShipments[number];
    if (fromDialog) return fromDialog;

    return linkedBasisShipmentsCache.get(number) || null;
  };

  // Для статусу «Змінено адресу» підставляємо непорожні поля з прив'язаної накладної (відображення)
  const getCardDisplayShipment = (shipment: Shipment): Shipment => {
    if (!isAddressChangedStatus(shipment.status)) return shipment;

    const basis = getLinkedBasisShipment(shipment);
    if (basis) {
      return mergeShipmentWithBasisDisplay(shipment, basis);
    }

    const number = getLinkedBasisDocumentNumber(shipment);
    if (!number) return shipment;

    const syncedStatus = newShipmentsStatuses.get(number);
    if (!syncedStatus) return shipment;

    return {
      ...shipment,
      status: syncedStatus.status,
      statusCode: syncedStatus.statusCode,
      recipientDateTime: syncedStatus.recipientDateTime || shipment.recipientDateTime
    };
  };

  const cacheLinkedBasisShipment = (shipment: Shipment | null | undefined) => {
    if (!shipment?.documentNumber) return;
    setLinkedBasisShipmentsCache((prev) => {
      if (prev.get(shipment.documentNumber) === shipment) return prev;
      const updated = new Map(prev);
      updated.set(shipment.documentNumber, shipment);
      return updated;
    });
  };

  // Завантаження даних нових накладних (CreatedOnTheBasis) для діалогу деталей
  useEffect(() => {
    const entries = getCreatedOnTheBasisEntries(selectedShipment);
    const numbers = entries.map((entry) => entry.Number).filter(Boolean) as string[];

    if (!shipmentDetailsOpen || !selectedShipment) {
      setNewBasisShipments({});
      setLoadingNewBasisShipments(false);
      return;
    }

    // Якщо статус вказує на переадресацію, але зв'язок із новою накладною ще не
    // збережено в additionalData — один раз оновлюємо відправку з NP і перечитуємо її
    const statusLower = (selectedShipment.status || '').toLowerCase();
    const isRedirectStatus = statusLower.includes('змінено адресу') || statusLower.includes('переадрес');
    if (numbers.length === 0 && isRedirectStatus && basisResyncRef.current !== selectedShipment._id) {
      basisResyncRef.current = selectedShipment._id;
      setLoadingNewBasisShipments(true);
      (async () => {
        try {
          if (selectedShipment.senderId) {
            await fetch('/api/np-shipments', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                senderId: selectedShipment.senderId,
                documentNumbers: [selectedShipment.documentNumber]
              })
            });
          }
          const freshResponse = await fetch(`/api/shipments/${selectedShipment._id}?includeAll=true`, {
            credentials: 'include'
          });
          if (freshResponse.ok) {
            const freshShipment = await freshResponse.json();
            if (freshShipment?._id) {
              setSelectedShipment(freshShipment);
            }
          }
        } catch (error) {
          // ігноруємо — нижче покажемо що є
        } finally {
          setLoadingNewBasisShipments(false);
        }
      })();
      return;
    }

    if (numbers.length === 0) {
      // Fallback: шукаємо прив'язані накладні через additionalData.OwnerDocumentNumber
      // (працює навіть якщо CreatedOnTheBasis не повертається API)
      if (isRedirectStatus) {
        let cancelledFallback = false;
        setLoadingNewBasisShipments(true);
        (async () => {
          try {
            const childResponse = await fetch(
              `/api/shipments?ownerDocumentNumber=${encodeURIComponent(selectedShipment.documentNumber)}&limit=50&includeAll=true`,
              { credentials: 'include' }
            );
            if (childResponse.ok) {
              const childData = await childResponse.json();
              const children = (childData.shipments || []).filter(
                (s: Shipment) => s.documentNumber && s.documentNumber !== selectedShipment.documentNumber
              );
              if (!cancelledFallback) {
                if (children.length > 0) {
                  const map: Record<string, Shipment | null> = {};
                  children.forEach((s: Shipment) => { map[s.documentNumber] = s; });
                  setNewBasisShipments(map);
                } else {
                  setNewBasisShipments({});
                }
                setLoadingNewBasisShipments(false);
              }
              return;
            }
          } catch (error) {
            // ігноруємо
          }
          if (!cancelledFallback) {
            setNewBasisShipments({});
            setLoadingNewBasisShipments(false);
          }
        })();
        return () => {
          cancelledFallback = true;
        };
      }
      setNewBasisShipments({});
      setLoadingNewBasisShipments(false);
      return;
    }

    let cancelled = false;
    setLoadingNewBasisShipments(true);

    const fetchBasisShipment = async (number: string): Promise<Shipment | null> => {
      try {
        const response = await fetch(
          `/api/shipments?documentNumber=${encodeURIComponent(number)}&limit=1&includeAll=true`,
          { credentials: 'include' }
        );
        if (response.ok) {
          const data = await response.json();
          return data.shipments?.[0] || null;
        }
      } catch (error) {
        // ігноруємо
      }
      return null;
    };

    (async () => {
      const results: Record<string, Shipment | null> = {};
      await Promise.all(numbers.map(async (number) => {
        results[number] = await fetchBasisShipment(number);
      }));

      // Якщо нова накладна ще не синхронізована в БД — дозавантажуємо її з NP
      const missing = numbers.filter((number) => !results[number]);
      if (missing.length > 0 && selectedShipment.senderId) {
        await Promise.all(
          missing.map((number) =>
            fetch('/api/np-shipments', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                senderId: selectedShipment.senderId,
                documentNumbers: [number]
              })
            }).catch(() => {})
          )
        );
        await Promise.all(
          missing.map(async (number) => {
            results[number] = await fetchBasisShipment(number);
          })
        );
      }

      if (!cancelled) {
        setNewBasisShipments(results);
        setLoadingNewBasisShipments(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shipmentDetailsOpen, selectedShipment]);

  // Кешуємо завантажені basis-накладні з діалогу — щоб картки в списку теж їх бачили
  useEffect(() => {
    Object.values(newBasisShipments).forEach((basis) => {
      if (basis) cacheLinkedBasisShipment(basis);
    });
  }, [newBasisShipments]);

  // Для накладних зі статусом "Змінено адресу" підставляємо непорожні поля
  // з прив'язаної (redirected) накладної — тільки на рівні відображення в діалозі
  useEffect(() => {
    if (!shipmentDetailsOpen) {
      setLinkedBasisNumber(null);
      basisMergeRef.current = null;
      return;
    }

    if (!selectedShipment || !isAddressChangedStatus(selectedShipment.status)) return;

    const basis =
      Object.values(newBasisShipments).find((s): s is Shipment => s !== null) ??
      getLinkedBasisShipment(selectedShipment);

    if (!basis) return;

    const mergeKey = `${selectedShipment.documentNumber}:${basis.documentNumber}`;
    if (basisMergeRef.current === mergeKey) return;
    basisMergeRef.current = mergeKey;

    setLinkedBasisNumber(basis.documentNumber);
    setSelectedShipment(mergeShipmentWithBasisDisplay(selectedShipment, basis));
  }, [newBasisShipments, shipmentDetailsOpen, selectedShipment, linkedBasisShipmentsCache]);

  // Функція для відкриття діалогу повернення
  const handleOpenReturnDialog = (shipment: Shipment) => {
    setShipmentForReturn(shipment);
    setReturnCheckData(null);
    setReturnDialogOpen(true);
    setReturnOrderItems([]);
    handleLoadReturnItems(shipment);
    // Автоматично перевіряємо можливість повернення
    handleCheckReturnPossibility(shipment);
  };

  // Завантаження товарів накладної для діалогу повернення
  const handleLoadReturnItems = async (shipment: Shipment) => {
    const orderNumbers = shipment.orderNumbers || [];
    if (orderNumbers.length === 0) {
      setReturnOrderItems([]);
      return;
    }

    setLoadingReturnItems(true);
    try {
      const responses = await Promise.all(
        orderNumbers.map((orderNumber) =>
          fetch(`/api/shipments/order-items?saleNumber=${encodeURIComponent(orderNumber)}`, {
            credentials: 'include',
          })
        )
      );

      const mergedItems: any[] = [];
      const seenKeys = new Set<string>();

      for (const response of responses) {
        if (!response.ok) continue;
        const data = await response.json();
        (data.items || []).forEach((item: any) => {
          const key = item.itemNumber || `${item.name || ''}-${mergedItems.length}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            mergedItems.push(item);
          }
        });
      }

      setReturnOrderItems(mergedItems);
    } catch (error) {
      setReturnOrderItems([]);
    } finally {
      setLoadingReturnItems(false);
    }
  };

  // Функція для перевірки можливості повернення
  const handleCheckReturnPossibility = async (shipment: Shipment) => {
    setCheckingReturn(true);
    try {
      const response = await fetch('/api/np-return/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentNumber: shipment.documentNumber,
          senderId: shipment.senderId
        })
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      const data = await response.json();

      if (data.success && data.data) {
        setReturnCheckData(data.data);
        // Завантажуємо адреси контрагента, якщо є CounterpartyRef
        if (data.data.CounterpartyRef) {
          // Викликаємо з адресою за замовчуванням
          loadReturnAddresses(shipment.senderId, data.data.CounterpartyRef, data.data.Ref);
        } else {
          // Якщо немає CounterpartyRef, використовуємо адресу за замовчуванням
          setSelectedReturnAddress(data.data.Ref || '');
        }
      } else {
        showNotification(
          data.error || 'Помилка перевірки можливості повернення',
          'error'
        );
        setReturnCheckData(null);
      }
    } catch (error: any) {
      showNotification(
        `Помилка перевірки: ${error.message || 'Мережева помилка'}`,
        'error'
      );
      setReturnCheckData(null);
    } finally {
      setCheckingReturn(false);
    }
  };

  // Функція для завантаження відділень
  const loadWarehouses = async (senderId: string, cityRef: string, searchQuery: string) => {
    setLoadingWarehouses(true);
    try {
      const response = await fetch('/api/np-return/search-warehouses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId,
          cityRef,
          searchQuery
        })
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      const data = await response.json();

      if (data.success && data.data) {
        setWarehouseOptions(data.data);
      }
    } catch (error: any) {
      // Помилка завантаження відділень
    } finally {
      setLoadingWarehouses(false);
    }
  };

  // Функція для завантаження адрес контрагента
  const loadReturnAddresses = async (senderId: string, counterpartyRef: string, defaultRef?: string) => {
    setLoadingAddresses(true);
    try {
      const response = await fetch('/api/np-return/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId,
          counterpartyRef
        })
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      const data = await response.json();

      if (data.success && data.data) {
        if (data.data.length > 0) {
          setReturnAddresses(data.data);
          // Якщо є адреса за замовчуванням, встановлюємо її
          if (defaultRef) {
            const defaultAddress = data.data.find((addr: any) => addr.Ref === defaultRef);
            if (defaultAddress) {
              setSelectedReturnAddress(defaultRef);
            } else {
              // Якщо адреси за замовчуванням немає в списку, вибираємо першу
              setSelectedReturnAddress(data.data[0].Ref);
            }
          } else {
            setSelectedReturnAddress(data.data[0].Ref);
          }
        } else {
          // Якщо API повернув порожній масив, залишаємо адресу за замовчуванням
          setReturnAddresses([]);
          if (defaultRef) {
            setSelectedReturnAddress(defaultRef);
          }
        }
      } else {
        // Якщо адреси не завантажилися, використовуємо адресу за замовчуванням
        setReturnAddresses([]);
        if (defaultRef) {
          setSelectedReturnAddress(defaultRef);
        }
      }
    } catch (error: any) {
      // Якщо не вдалося завантажити адреси, використовуємо адресу за замовчуванням
      if (defaultRef) {
        setSelectedReturnAddress(defaultRef);
      }
    } finally {
      setLoadingAddresses(false);
    }
  };

  // Функція для розрахунку вартості повернення
  const handleCalculateReturnPrice = async () => {
    const addressRef = selectedReturnAddress || returnCheckData?.Ref;
    if (!shipmentForReturn || !addressRef) {
      showNotification('Відсутні дані для розрахунку вартості. Оберіть адресу повернення.', 'error');
      return;
    }

    // Визначаємо тип повернення
    // Якщо обрана адреса збігається з адресою за замовчуванням - повернення на адресу відправника
    // Якщо обрана адреса є в списку відділень - повернення на нове відділення
    const isDefaultAddress = addressRef === returnCheckData?.Ref;
    const selectedWarehouse = warehouseOptions.find((w: any) => w.Ref === addressRef);
    const returnType = isDefaultAddress ? 'address' : selectedWarehouse ? 'warehouse' : 'address';

    setLoadingPrice(true);
    setReturnPrice(null);
    try {
      const requestBody: any = {
        documentNumber: shipmentForReturn.documentNumber,
        senderId: shipmentForReturn.senderId,
        returnType
      };

      // Додаємо правильні параметри залежно від типу повернення
      if (returnType === 'address') {
        requestBody.returnAddressRef = addressRef;
      } else if (returnType === 'warehouse') {
        requestBody.recipientWarehouse = addressRef;
      }

      const response = await fetch('/api/np-return/calculate-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      const data = await response.json();

      if (data.success && data.data) {
        setReturnPrice(data.data);
        showNotification('Вартість повернення розраховано', 'success');
      } else {
        showNotification(
          data.error || 'Помилка розрахунку вартості повернення',
          'error'
        );
        setReturnPrice(null);
      }
    } catch (error: any) {
      showNotification(
        `Помилка розрахунку: ${error.message || 'Мережева помилка'}`,
        'error'
      );
      setReturnPrice(null);
    } finally {
      setLoadingPrice(false);
    }
  };

  // Функція для закриття діалогу повернення
  const handleCloseReturnDialog = () => {
    setReturnDialogOpen(false);
    setShipmentForReturn(null);
    setReturnCheckData(null);
    setReturnAddresses([]);
    setSelectedReturnAddress('');
    setSelectedCity(null);
    setCityOptions([]);
    setWarehouseOptions([]);
    setShowAddressSelection(false);
    setReturnPrice(null);
    setReturnOrderItems([]);
    setLoadingReturnItems(false);
  };

  // Функція для створення заявки на повернення
  const handleCreateReturn = async () => {
    const addressRef = selectedReturnAddress || returnCheckData?.Ref;
    if (!shipmentForReturn || !addressRef) {
      showNotification('Відсутні дані для створення повернення. Оберіть адресу повернення.', 'error');
      return;
    }

    // Визначаємо тип повернення
    // Якщо обрана адреса збігається з адресою за замовчуванням - повернення на адресу відправника
    // Якщо обрана адреса є в списку відділень - повернення на нове відділення
    const isDefaultAddress = addressRef === returnCheckData?.Ref;
    const selectedWarehouse = warehouseOptions.find((w: any) => w.Ref === addressRef);
    const returnType = isDefaultAddress ? 'address' : selectedWarehouse ? 'warehouse' : 'address';

    setCreatingReturn(true);
    try {
      const requestBody: any = {
        documentNumber: shipmentForReturn.documentNumber,
        senderId: shipmentForReturn.senderId,
        returnType
      };

      // Додаємо правильні параметри залежно від типу повернення
      if (returnType === 'address') {
        requestBody.returnAddressRef = addressRef;
      } else if (returnType === 'warehouse') {
        requestBody.recipientWarehouse = addressRef;
      }

      const response = await fetch('/api/np-return/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      const data = await response.json();

      if (data.success && data.data) {
        const returnNumber = data.data.Number;
        const pricing = data.data.Pricing;
        
        // Формуємо повідомлення з інформацією про вартість, якщо вона є
        let message = `Заявку на повернення успішно створено! Номер: ${returnNumber || 'N/A'}`;
        if (pricing) {
          const totalCost = pricing.TCost || pricing.AssessedCost || pricing.Cost;
          if (totalCost) {
            message += `\nВартість повернення: ${formatNumber(totalCost)} грн`;
          }
        }
        
        showNotification(
          message,
          'success',
          10000
        );
        
        const returnShipmentId = shipmentForReturn?._id;
        const returnDocumentNumber = shipmentForReturn?.documentNumber;
        
        // Закриваємо діалог
        handleCloseReturnDialog();
        
        // Оновлюємо дані відправки, щоб отримати lastCreatedOnTheBasisNumber
        if (returnShipmentId && returnDocumentNumber) {
          // Оновлюємо локальний стан відправки одразу, щоб іконка зникла
          setShipments(prev => prev.map(s => {
            if (s._id === returnShipmentId) {
              // Встановлюємо тимчасово номер заявки на повернення
              // Після оновлення через API він заміниться на правильний номер нової накладної
              return { ...s, lastCreatedOnTheBasisNumber: returnNumber || s.lastCreatedOnTheBasisNumber };
            }
            return s;
          }));
          // Оновлюємо відправку через API, щоб отримати актуальні дані
          handleUpdateShipment(returnShipmentId, returnDocumentNumber);
        }
      } else {
        showNotification(
          data.error || 'Помилка створення заявки на повернення',
          'error'
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка створення: ${error.message || 'Мережева помилка'}`,
        'error'
      );
    } finally {
      setCreatingReturn(false);
    }
  };

  // Функція для перевірки дублікатів номерів накладних
  const checkForDuplicates = async (documentNumbers: string[], currentSenderId?: string) => {
    try {
      const response = await fetch('/api/shipments/check-duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentNumbers,
          currentSenderId
        })
      });
      
      if (response.ok) {
        const data = await response.json();
        return data;
      }
      
      return { hasDuplicates: false, duplicates: [] };
    } catch (error) {
      return { hasDuplicates: false, duplicates: [] };
    }
  };

  const handleOpenSenderDialog = async (sender?: Sender) => {
    if (sender) {
      // Отримуємо свіжі дані відправника з API
      try {
        const response = await fetch(`/api/senders/${sender._id}`);
        if (response.ok) {
          const freshSender = await response.json();
          setEditingSender(freshSender);
          setSenderForm({
            name: freshSender.name,
            apiKey: freshSender.apiKey,
            phoneNumber: freshSender.phoneNumber || '',
            documentNumbers: freshSender.documentNumbers || [],
            isActive: freshSender.isActive,
            syncIntervalMinutes: freshSender.syncIntervalMinutes || 30,
            useAutoFetch: freshSender.useAutoFetch || false
          });
          setDocumentNumbersInput((freshSender.documentNumbers || []).join('\n'));
        } else {
          // Якщо не вдалося отримати свіжі дані, використовуємо переданий об'єкт
          setEditingSender(sender);
          setSenderForm({
            name: sender.name,
            apiKey: sender.apiKey,
            phoneNumber: sender.phoneNumber || '',
            documentNumbers: sender.documentNumbers || [],
            isActive: sender.isActive,
            syncIntervalMinutes: sender.syncIntervalMinutes || 30,
            useAutoFetch: sender.useAutoFetch || false
          });
          setDocumentNumbersInput((sender.documentNumbers || []).join('\n'));
        }
      } catch (error) {
        // При помилці використовуємо переданий об'єкт
        setEditingSender(sender);
        setSenderForm({
          name: sender.name,
          apiKey: sender.apiKey,
          phoneNumber: sender.phoneNumber || '',
          documentNumbers: sender.documentNumbers || [],
          isActive: sender.isActive,
          syncIntervalMinutes: sender.syncIntervalMinutes || 30,
          useAutoFetch: sender.useAutoFetch || false
        });
        setDocumentNumbersInput((sender.documentNumbers || []).join('\n'));
      }
    } else {
      setEditingSender(null);
      setSenderForm({ name: '', apiKey: '', phoneNumber: '', documentNumbers: [], isActive: true, syncIntervalMinutes: 30, useAutoFetch: false });
      setDocumentNumbersInput('');
    }
    setSenderDialogOpen(true);
  };
  
  // Додавання нового ЕН номера до списку
  const handleAddDocumentNumber = async () => {
    const newNumber = documentNumbersInput.trim();
    if (!newNumber) return;
    
    const numbers = documentNumbersInput
      .split(/[,\n\r]+/)
      .map(n => n.trim())
      .filter(n => n.length > 0);
    
    // Перевіряємо дублікати перед додаванням
    const currentSenderId = editingSender?._id;
    const duplicateCheck = await checkForDuplicates(numbers, currentSenderId);

    if (duplicateCheck.hasDuplicates) {
      const duplicateCount = duplicateCheck.duplicates.length;
      showNotification(
        `ℹ️ Знайдено ${duplicateCount} номерів, які вже існують. Вони будуть оновлені при синхронізації.`,
        'info',
        5000
      );
    }

    // Оновлюємо список у формі (додаємо тільки нові номери)
    const updatedList = [...new Set([...senderForm.documentNumbers, ...numbers])];
    setSenderForm({
      ...senderForm,
      documentNumbers: updatedList
    });
    
    // Оновлюємо текстовий ввід з оновленим списком
    setDocumentNumbersInput(updatedList.join('\n'));
  };
  
  // Видалення ЕН номера зі списку
  const handleRemoveDocumentNumber = (numberToRemove: string) => {
    const updatedNumbers = senderForm.documentNumbers.filter(num => num !== numberToRemove);
    setSenderForm({
      ...senderForm,
      documentNumbers: updatedNumbers
    });
    setDocumentNumbersInput(updatedNumbers.join('\n'));
  };

  // Обробник кліку на номер замовлення
  const handleOrderNumberClick = async (orderNumber: string) => {
    setSelectedOrderNumber(orderNumber);
    setOrderItemsDialogOpen(true);
    setLoadingOrderItems(true);
    setOrderItems([]);

    try {
      const response = await fetch(`/api/shipments/order-items?saleNumber=${encodeURIComponent(orderNumber)}`, {
        credentials: 'include',
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      if (response.ok) {
        const data = await response.json();
        if (data.items && Array.isArray(data.items) && data.items.length > 0) {
          setOrderItems(data.items);
        } else {
          showNotification('Товари замовлення не знайдено', 'warning');
          setOrderItemsDialogOpen(false);
        }
      } else {
        showNotification('Помилка завантаження замовлення', 'error');
        setOrderItemsDialogOpen(false);
      }
    } catch (error) {
      showNotification('Помилка завантаження товарів замовлення', 'error');
      setOrderItemsDialogOpen(false);
    } finally {
      setLoadingOrderItems(false);
    }
  };

  const handleOpenAddDocumentNumbersDialog = (senderId: string) => {
    setCurrentAddSenderId(senderId);
    setAddDocumentNumbersText('');
    setAddDocumentNumbersDialogOpen(true);
  };

  const handleAddDocumentNumbers = async () => {
    if (!currentAddSenderId) return;
    if (addingDocumentNumbers) return; // Запобігаємо повторним натисканням

    const numbers = addDocumentNumbersText
      .split(/[,\n\r]+/)
      .map(n => n.trim())
      .filter(n => n.length > 0);

    if (numbers.length === 0) {
      showNotification('Введіть хоча б один номер ЕН', 'warning');
      return;
    }

    setAddingDocumentNumbers(true);

    try {
      const sender = senders.find(s => s._id === currentAddSenderId);
      if (!sender) {
        showNotification('Відправника не знайдено', 'error');
        return;
      }

      // Додаємо нові номери до існуючих
      const updatedNumbers = [...new Set([...(sender.documentNumbers || []), ...numbers])];

      const response = await fetch(`/api/senders/${currentAddSenderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: sender.name,
          apiKey: sender.apiKey,
          phoneNumber: sender.phoneNumber || '',
          documentNumbers: updatedNumbers,
          isActive: sender.isActive,
          syncIntervalMinutes: sender.syncIntervalMinutes || 30,
          useAutoFetch: sender.useAutoFetch || false,
          autoFetchDays: sender.autoFetchDays || 7
        })
      });

      if (response.status === 401) {
        router.push('/login');
        return;
      }

      if (response.ok) {
        const updatedSender = await response.json();
        setAddDocumentNumbersDialogOpen(false);
        setAddDocumentNumbersText('');

        // Оновлюємо локальний стан відправників
        setSenders(prevSenders =>
          prevSenders.map(s =>
            s._id === currentAddSenderId
              ? { ...s, documentNumbers: updatedSender.documentNumbers || [] }
              : s
          )
        );

        // Автоматично синхронізуємо додані номери ЕН
        showNotification(
          `Додано ${numbers.length} номерів ЕН до відправника ${sender.name}. Починаємо синхронізацію...`,
          'info',
          3000
        );

        // Запускаємо синхронізацію для доданих номерів
        try {
          const syncResponse = await fetch('/api/np-shipments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              senderId: currentAddSenderId,
              documentNumbers: numbers // Синхронізуємо тільки додані номери
            })
          });

          if (syncResponse.status === 401) {
            router.push('/login');
            return;
          }

          if (syncResponse.ok) {
            const syncData = await syncResponse.json();
            const saved = syncData.saved || 0;
            const updated = syncData.updated || 0;
            const total = saved + updated;

            let message = 'Синхронізація завершена.';
            if (total > 0) {
              const parts = [];
              if (saved > 0) parts.push(`${saved} нових`);
              if (updated > 0) parts.push(`${updated} оновлено`);
              message += ` ${parts.join(', ')}`;
            } else {
              message += ' Відправлень не знайдено';
            }

            showNotification(
              message,
              'success',
              6000
            );

            // Плавне оновлення даних після синхронізації
            try {
              // Невелика затримка, щоб БД встигла оновитися
              await new Promise(resolve => setTimeout(resolve, 500));

              // Отримуємо оновлені відправки для конкретного відправника
              const params = new URLSearchParams();
              params.append('senderId', currentAddSenderId);
              params.append('limit', '100');

              // Застосовуємо поточні фільтри
              if (selectedSender) {
                params.append('senderId', selectedSender);
              }
              if (statusFilter) {
                if (statusFilter === 'in_transit') {
                  params.append('status', '^(Відправлення прямує|Відправлення у|Дата доставки перенесена)');
                } else {
                  params.append('status', statusFilter);
                }
              }
              if (debouncedSearchTerm) {
                params.append('documentNumber', debouncedSearchTerm);
              }
              if (recipientNameFilter) {
                params.append('recipientFullName', recipientNameFilter);
              }
              if (recipientPhoneFilter) {
                params.append('recipientPhone', recipientPhoneFilter);
              }
              if (recipientAddressFilter) {
                params.append('recipientAddress', recipientAddressFilter);
              }
              if (dateFromFilter) {
                params.append('dateFrom', dateFromFilter);
              }
              if (dateToFilter) {
                params.append('dateTo', dateToFilter);
              }
              if (showArchive) {
                params.append('includeArchived', 'true');
              }
              
              const updateResponse = await fetch(`/api/shipments?${params}`);
              if (updateResponse.ok) {
                const updateData = await updateResponse.json();
                const newShipments = updateData.shipments || [];
                
                // Оновлюємо стан додаванням нових відправок та оновленням існуючих
                setShipments(prevShipments => {
                  const existingIds = new Set(prevShipments.map((s: Shipment) => s._id));
                  const existingDocNumbers = new Set(prevShipments.map((s: Shipment) => s.documentNumber));
                  const updatedShipments = [...prevShipments];

                  // Оновлюємо існуючі відправки та додаємо нові
                  newShipments.forEach((newShipment: Shipment) => {
                    const existingIndex = updatedShipments.findIndex(
                      (s: Shipment) => s._id === newShipment._id
                    );
                    if (existingIndex >= 0) {
                      // Оновлюємо існуючу відправку
                      updatedShipments[existingIndex] = newShipment;
                    } else if (!existingIds.has(newShipment._id) && !existingDocNumbers.has(newShipment.documentNumber)) {
                      // Додаємо тільки дійсно нову відправку (немає ні за ID, ні за номером документу)
                      updatedShipments.unshift(newShipment);
                    }
                  });

                  return updatedShipments;
                });
                
                // Оновлюємо статистику без перезавантаження сторінки
                await loadStats().catch(() => {});
              }
            } catch (updateError) {
              // Помилка оновлення даних не критична
            }
          } else {
            const syncError = await syncResponse.json();
            showNotification(
              `Помилка синхронізації: ${syncError.error || 'Невідома помилка'}`,
              'error',
              10000
            );
          }
        } catch (syncError: any) {
          showNotification(
            `Помилка синхронізації: ${syncError.message || 'Мережева помилка'}`,
            'error',
            10000
          );
        }
      } else {
        const error = await response.json();
        showNotification(
          `Помилка: ${error.error || 'Невідома помилка'}`,
          'error'
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка: ${error.message || 'Мережева помилка'}`,
        'error'
      );
    } finally {
      setAddingDocumentNumbers(false);
    }
  };

  const handleSaveSender = async () => {
    try {
      // Використовуємо documentNumbers з форми (які можуть бути оновлені через додавання/видалення)
      // Якщо список порожній, але є текст у полі вводу, парсимо його
      let documentNumbers = senderForm.documentNumbers || [];

      // Якщо список порожній, але є текст у полі вводу, парсимо його
      if (documentNumbers.length === 0 && documentNumbersInput.trim()) {
        documentNumbers = documentNumbersInput
          .split(/[,\n\r]+/)
          .map(n => n.trim())
          .filter(n => n.length > 0);
      }

      // Перевіряємо, чи змінився список номерів накладних
      let documentNumbersChanged = false;
      if (editingSender) {
        const oldNumbers = editingSender.documentNumbers || [];
        // Порівнюємо масиви як рядки для простого порівняння
        documentNumbersChanged = JSON.stringify(oldNumbers.sort()) !== JSON.stringify(documentNumbers.sort());
      } else {
        // Для нового відправника вважаємо, що номери змінилися
        documentNumbersChanged = documentNumbers.length > 0;
      }

      // Перевіряємо дублікати тільки при зміні номерів накладних
      if (documentNumbersChanged) {
        const duplicateCheck = await checkForDuplicates(documentNumbers, editingSender?._id);

        if (duplicateCheck.hasDuplicates) {
          const duplicateCount = duplicateCheck.duplicates.length;
          showNotification(
            `ℹ️ Знайдено ${duplicateCount} номерів, які вже існують. Вони будуть оновлені при синхронізації.`,
            'info',
            5000
          );
        }
      }

      // Визначаємо нові номери (які додані під час редагування)
      let newNumbers: string[] = [];
      if (documentNumbersChanged && editingSender) {
        const oldNumbers = editingSender.documentNumbers || [];
        newNumbers = documentNumbers.filter(num => !oldNumbers.includes(num));
      } else if (!editingSender && documentNumbersChanged) {
        // Якщо це новий відправник і номери змінилися, всі номери вважаються новими
        newNumbers = documentNumbers;
      }
      
      const url = editingSender ? `/api/senders/${editingSender._id}` : '/api/senders';
      const method = editingSender ? 'PUT' : 'POST';

      // Формуємо тіло запиту з усіма необхідними полями
      const requestBody = {
        name: senderForm.name,
        apiKey: senderForm.apiKey,
        phoneNumber: senderForm.phoneNumber,
        documentNumbers: documentNumbers,
        isActive: senderForm.isActive,
        syncIntervalMinutes: senderForm.syncIntervalMinutes,
        useAutoFetch: senderForm.useAutoFetch
      };

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      if (response.status === 401) {
        router.push('/login');
        return;
      }
      
      if (response.ok) {
        const updatedSender = await response.json();
        setSenderDialogOpen(false);

        // Оновлюємо локальний стан відправників
        setSenders(prevSenders => {
          if (editingSender) {
            return prevSenders.map(s =>
              s._id === editingSender._id
                ? { ...s, ...updatedSender }
                : s
            );
          } else {
            return [...prevSenders, updatedSender];
          }
        });
        
        // Якщо є нові номери ЕН, автоматично синхронізуємо їх
        if (newNumbers && newNumbers.length > 0) {
          const senderId = editingSender?._id || updatedSender._id;
          
          showNotification(
            `${editingSender ? 'Відправника оновлено' : 'Відправника додано'}. Починаємо синхронізацію ${newNumbers.length} нових номерів ЕН...`,
            'info',
            3000
          );
          
          // Запускаємо синхронізацію тільки для нових номерів
          try {
            const syncResponse = await fetch('/api/np-shipments', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ 
                senderId: senderId,
                documentNumbers: newNumbers // Синхронізуємо тільки нові номери
              })
            });
            
            if (syncResponse.status === 401) {
              router.push('/login');
              return;
            }
            
            if (syncResponse.ok) {
              const syncData = await syncResponse.json();
              const saved = syncData.saved || 0;
              const updated = syncData.updated || 0;
              const total = saved + updated;
              
              let message = 'Синхронізація завершена:';
              if (total > 0) {
                const parts = [];
                if (saved > 0) parts.push(`${saved} нових`);
                if (updated > 0) parts.push(`${updated} оновлено`);
                message += ` ${parts.join(', ')}`;
              } else {
                message += ' Відправлень не знайдено';
              }
              
              showNotification(
                message,
                'success',
                6000
              );
              
              // Плавне оновлення даних після синхронізації нових номерів
              try {
                // Невелика затримка, щоб БД встигла оновитися
                await new Promise(resolve => setTimeout(resolve, 500));
                
                // Отримуємо оновлені відправки для конкретного відправника
                const params = new URLSearchParams();
                params.append('senderId', senderId);
                params.append('limit', '100');
                
                // Застосовуємо поточні фільтри
                if (selectedSender) {
                  params.append('senderId', selectedSender);
                }
                if (statusFilter) {
                  if (statusFilter === 'in_transit') {
                    params.append('status', '^(Відправлення прямує|Відправлення у|Дата доставки перенесена)');
                  } else {
                    params.append('status', statusFilter);
                  }
                }
                if (debouncedSearchTerm) {
                  params.append('documentNumber', debouncedSearchTerm);
                }
                if (recipientNameFilter) {
                  params.append('recipientFullName', recipientNameFilter);
                }
                if (recipientPhoneFilter) {
                  params.append('recipientPhone', recipientPhoneFilter);
                }
                if (recipientAddressFilter) {
                  params.append('recipientAddress', recipientAddressFilter);
                }
                if (dateFromFilter) {
                  params.append('dateFrom', dateFromFilter);
                }
                if (dateToFilter) {
                  params.append('dateTo', dateToFilter);
                }
                if (showArchive) {
                  params.append('includeArchived', 'true');
                }
                
                const updateResponse = await fetch(`/api/shipments?${params}`);
                if (updateResponse.ok) {
                  const updateData = await updateResponse.json();
                  const newShipments = updateData.shipments || [];
                  
                  // Оновлюємо стан додаванням нових відправок та оновленням існуючих
                  setShipments(prevShipments => {
                    const existingIds = new Set(prevShipments.map((s: Shipment) => s._id));
                    const existingDocNumbers = new Set(prevShipments.map((s: Shipment) => s.documentNumber));
                    const updatedShipments = [...prevShipments];

                    // Оновлюємо існуючі відправки та додаємо нові
                    newShipments.forEach((newShipment: Shipment) => {
                      const existingIndex = updatedShipments.findIndex(
                        (s: Shipment) => s._id === newShipment._id
                      );
                      if (existingIndex >= 0) {
                        // Оновлюємо існуючу відправку
                        updatedShipments[existingIndex] = newShipment;
                      } else if (!existingIds.has(newShipment._id) && !existingDocNumbers.has(newShipment.documentNumber)) {
                        // Додаємо тільки дійсно нову відправку (немає ні за ID, ні за номером документу)
                        updatedShipments.unshift(newShipment);
                      }
                    });

                    return updatedShipments;
                  });
                  
                  // Оновлюємо статистику без перезавантаження сторінки
                  await loadStats().catch(() => {});
                }
              } catch (updateError) {
                // Помилка оновлення даних не критична
              }
            } else {
              const syncError = await syncResponse.json();
              showNotification(
                `Помилка синхронізації: ${syncError.error || 'Невідома помилка'}`,
                'error',
                10000
              );
            }
          } catch (syncError: any) {
            showNotification(
              `Помилка синхронізації: ${syncError.message || 'Мережева помилка'}`,
              'error',
              10000
            );
          }
        } else {
          showNotification(
            editingSender ? 'Відправника успішно оновлено' : 'Відправника успішно додано',
            'success'
          );
        }
      } else {
        const error = await response.json();
        showNotification(
          `Помилка: ${error.error || 'Невідома помилка'}`,
          'error'
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка: ${error.message || 'Мережева помилка'}`,
        'error'
      );
    }
  };

  const handleDeleteSenderClick = (senderId: string) => {
    setSenderToDelete(senderId);
    setDeleteSenderDialogOpen(true);
  };

  const handleDeleteSenderConfirm = async () => {
    if (!senderToDelete) return;
    
    try {
      const response = await fetch(`/api/senders/${senderToDelete}`, {
        method: 'DELETE'
      });
      
      if (response.status === 401) {
        router.push('/login');
        return;
      }
      
      if (response.ok) {
        showNotification('Відправника успішно видалено', 'success');
        loadSenders();
        if (selectedSender === senderToDelete) {
          setSelectedSender('');
        }
      } else {
        const error = await response.json();
        showNotification(
          `Помилка видалення відправника: ${error.error || 'Невідома помилка'}`,
          'error',
          10000
        );
      }
    } catch (error: any) {
      showNotification(
        `Помилка видалення відправника: ${error.message || 'Мережева помилка'}`,
        'error',
        10000
      );
    } finally {
      setDeleteSenderDialogOpen(false);
      setSenderToDelete(null);
    }
  };

  // Функція для відображення статусу у фільтрі (маппінг назв)
  const getStatusDisplayName = (status: string): string => {
    // Обробляємо всі варіанти "Відправлення прямує...", "Відправлення у..." та "Дата доставки перенесена"
    const statusTrimmed = status.trim();
    if (statusTrimmed.startsWith('Відправлення прямує') || 
        statusTrimmed.startsWith('Відправлення у') || 
        statusTrimmed.includes('Дата доставки перенесена')) {
      return 'У дорозі';
    }
    return status;
  };

  const getStatusColor = (statusCode: number, status?: string) => {
    const statusLower = status?.toLowerCase() || '';
    
    // Визначаємо колір на основі тексту статусу (пріоритет)
    if (statusLower.includes('відмова від отримання') || statusLower.includes('відмова')) {
      return 'error'; // Червоний - відмова від отримання
    }
    if (statusLower.includes('повернено') || statusLower.includes('відміна')) {
      return 'error'; // Червоний - повернено/відмінено
    }
    if (statusLower.includes('прибув') || statusLower.includes('у відділенні') || statusLower.includes('на відділенні')) {
      return 'warning'; // Помаранчевий - прибув у відділення
    }
    if (statusLower.includes('отримано') || statusLower.includes('доставлено') || statusLower.includes('видано')) {
      return 'success'; // Зелений - успішно доставлено/отримано
    }
    if (statusLower.includes('в дорозі') || statusLower.includes('прямує') || statusLower.includes('очікуйте') || statusLower.includes('у м.')) {
      return 'info'; // Синій - в дорозі
    }
    
    // Fallback на statusCode, якщо текст не визначено
    if (statusCode === 7 || statusCode === 8) return 'success'; // Доставлено
    if (statusCode === 9) return 'error'; // Повернено
    if (statusCode >= 2 && statusCode <= 6) return 'info'; // В дорозі
    
    return 'default';
  };

  // Функція для обчислення кількості днів до платного зберігання
  const getDaysUntilPaidStorage = (datePayedKeeping?: string): number | null => {
    if (!datePayedKeeping) return null;
    
    try {
      const storageDate = new Date(datePayedKeeping);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      storageDate.setHours(0, 0, 0, 0);
      
      const diffTime = storageDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      // Повертаємо тільки якщо дата в майбутньому
      return diffDays >= 0 ? diffDays : null;
    } catch (error) {
      return null;
    }
  };

  // Функція для визначення, чи відправлення зараз на платному зберіганні
  const isPaidStorageActive = (shipment: Shipment): boolean => {
    if (shipment.storagePrice !== undefined && shipment.storagePrice !== null && shipment.storagePrice > 0) {
      return true;
    }
    if (!shipment.datePayedKeeping) return false;

    try {
      const storageDate = new Date(shipment.datePayedKeeping);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      storageDate.setHours(0, 0, 0, 0);
      // Платне зберігання йде лише коли дата вже минула (сьогодні покривають error/warning)
      return storageDate.getTime() < today.getTime();
    } catch (error) {
      return false;
    }
  };

  // Функція для визначення, чи відправка наближається до дати платного зберігання, співпадає з нею або перетинає її
  const isNearOrPastPaidStorageDate = (datePayedKeeping?: string): boolean => {
    if (!datePayedKeeping) return false;
    
    try {
      const storageDate = new Date(datePayedKeeping);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      storageDate.setHours(0, 0, 0, 0);
      
      const diffTime = storageDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      // Повертаємо true, якщо до дати залишилось 3 дні або менше, або якщо дата вже минула
      return diffDays <= 3;
    } catch (error) {
      return false;
    }
  };

  // Функція для визначення, чи відправлення отримане
  const isShipmentReceived = (shipment: Shipment): boolean => {
    const statusLower = shipment.status?.toLowerCase() || '';
    
    // Перевіряємо статус
    if (statusLower.includes('отримано') || statusLower.includes('доставлено') || statusLower.includes('видано')) {
      return true;
    }
    
    // Перевіряємо statusCode (7 або 8 означає доставлено)
    if (shipment.statusCode === 7 || shipment.statusCode === 8) {
      return true;
    }
    
    // Перевіряємо наявність дати отримання
    if (shipment.recipientDateTime) {
      return true;
    }
    
    return false;
  };

  const rememberLinkedBasisShipment = (shipment: Shipment) => {
    setNewShipmentsStatuses((prev) => {
      const updated = new Map(prev);
      updated.set(shipment.documentNumber, {
        status: shipment.status,
        statusCode: shipment.statusCode,
        recipientDateTime: shipment.recipientDateTime
      });
      return updated;
    });
    cacheLinkedBasisShipment(shipment);
  };

  const fetchLinkedBasisFromDb = async (documentNumber: string): Promise<Shipment | null> => {
    try {
      const response = await fetch(
        `/api/shipments?documentNumber=${encodeURIComponent(documentNumber)}&limit=1&includeLastCreatedOnTheBasisNumber=true&includeAll=true`,
        { credentials: 'include' }
      );
      if (!response.ok) return null;
      const data = await response.json();
      return data.shipments?.[0] || null;
    } catch {
      return null;
    }
  };

  // Синхронізація прив'язаних накладних (статус + повні дані для карток переадресації)
  const syncNewShipmentStatus = async (newShipmentNumber: string, senderId: string): Promise<void> => {
    if (newShipmentsStatuses.has(newShipmentNumber) && linkedBasisShipmentsCache.has(newShipmentNumber)) {
      return;
    }

    const existingInList = shipments.find((s: Shipment) => s.documentNumber === newShipmentNumber);
    if (existingInList) {
      rememberLinkedBasisShipment(existingInList);
      return;
    }

    // Спочатку пробуємо вже збережений у БД запис (після sync основної ЕН)
    const fromDb = await fetchLinkedBasisFromDb(newShipmentNumber);
    if (fromDb) {
      rememberLinkedBasisShipment(fromDb);
      return;
    }

    try {
      const syncResponse = await fetch('/api/np-shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId,
          documentNumbers: [newShipmentNumber]
        })
      });

      if (syncResponse.ok) {
        const synced = await fetchLinkedBasisFromDb(newShipmentNumber);
        if (synced) {
          rememberLinkedBasisShipment(synced);
        }
      }
    } catch (error: any) {
      // Ігноруємо помилки синхронізації нових накладних (не критично)
    }
  };

  // Для карток: підтягнути CreatedOnTheBasis з БД одразу, без відкриття «Детальніше»
  const hydrateLinkedBasisForShipments = async (shipmentsList: Shipment[]) => {
    const pending = new Map<string, string>(); // linkedNumber -> senderId

    shipmentsList.forEach((shipment) => {
      const linkedNumber = getLinkedBasisDocumentNumber(shipment);
      if (!linkedNumber || !shipment.senderId) return;
      if (!isAddressChangedStatus(shipment.status) && !shipment.lastCreatedOnTheBasisNumber) return;
      if (linkedBasisShipmentsCache.has(linkedNumber) && newShipmentsStatuses.has(linkedNumber)) return;
      pending.set(linkedNumber, shipment.senderId);
    });

    if (pending.size === 0) return;

    await Promise.all(
      Array.from(pending.keys()).map(async (linkedNumber) => {
        const fromDb = await fetchLinkedBasisFromDb(linkedNumber);
        if (fromDb) {
          rememberLinkedBasisShipment(fromDb);
          pending.delete(linkedNumber);
        }
      })
    );

    // Чого немає в БД — дотягуємо з NP (під час sync основної ЕН вони теж зберігаються)
    for (const [linkedNumber, senderId] of pending) {
      await syncNewShipmentStatus(linkedNumber, senderId);
    }
  };

  // Функція для отримання статусу нової накладної
  const getNewShipmentStatus = (lastCreatedOnTheBasisNumber: string): { status: string; statusCode: number; recipientDateTime?: string } | null => {
    if (!lastCreatedOnTheBasisNumber) return null;
    
    // Спочатку шукаємо в поточному списку відправлень
    const newShipment = shipments.find((s: Shipment) => s.documentNumber === lastCreatedOnTheBasisNumber);
    if (newShipment) {
      return {
        status: newShipment.status,
        statusCode: newShipment.statusCode,
        recipientDateTime: newShipment.recipientDateTime
      };
    }
    
    // Якщо не знайдено в списку, перевіряємо синхронізовані статуси
    const syncedStatus = newShipmentsStatuses.get(lastCreatedOnTheBasisNumber);
    if (syncedStatus) {
      return syncedStatus;
    }
    
    return null;
  };

  // Функція для перевірки, чи нова накладка отримана
  const isNewShipmentReceived = (lastCreatedOnTheBasisNumber: string): boolean => {
    const status = getNewShipmentStatus(lastCreatedOnTheBasisNumber);
    if (!status) return false;
    
    // Створюємо тимчасовий об'єкт для перевірки
    const tempShipment: Shipment = {
      _id: '',
      senderId: '',
      senderName: '',
      documentNumber: lastCreatedOnTheBasisNumber,
      documentRef: '',
      status: status.status,
      statusCode: status.statusCode,
      isActual: true,
      recipientDateTime: status.recipientDateTime,
      createdAt: ''
    };
    return isShipmentReceived(tempShipment);
  };

  // Функція для визначення кольору підсвічування блоку
  const getCardHighlightColor = (shipment: Shipment): string | undefined => {
    const statusLower = shipment.status?.toLowerCase() || '';
    const isAtBranch = statusLower.includes('прибув') || statusLower.includes('у відділенні') || statusLower.includes('на відділенні');
    // Отримання визначаємо за текстом статусу — statusCode/recipientDateTime можуть бути заповнені передчасно
    const isReceivedStatus = statusLower.includes('отримано') || statusLower.includes('доставлено') || statusLower.includes('видано');

    // Перевіряємо, чи це платне зберігання (storagePrice > 0 або дата платного зберігання вже минула)
    // Показуємо лише для статусу "Прибув у відділення" — отримані відправлення
    // та інші статуси не підсвічуємо
    if (isAtBranch && !isReceivedStatus && isPaidStorageActive(shipment)) {
      return 'storage'; // Червоний для платного зберігання
    }

    // Перевіряємо, чи це створення на основі іншої накладної (LastCreatedOnTheBasisNumber)
    // ПРІОРИТЕТ: перевіряється першим, щоб нова відправка завжди підсвічувалась
    // Для переадресації ("Змінено адресу") це НЕ повернення — окремий тон
    // Переадресація: навіть якщо lastCreatedOnTheBasisNumber ще не збережено, але є CreatedOnTheBasis
    if (isAddressChangedStatus(shipment.status) && getLinkedBasisDocumentNumber(shipment)) {
      return 'redirect';
    }
    if (shipment.lastCreatedOnTheBasisNumber) {
      return 'return'; // Зелений для повернень
    }

    // Перевіряємо, чи це відмова від отримання
    // Підсвічуємо відмови незалежно від архівного статусу
    if (statusLower.includes('відмова від отримання') || statusLower.includes('відмова')) {
      return 'refusal'; // Помаранчевий для відмов
    }
    
    // Перевіряємо, чи це відправлення, створене на основі відмови (перевіряємо за номером)
    // Шукаємо в основних відправках чи є відмова, яка створила цю відправку
    const relatedRefusal = shipments.find(s => 
      s.lastCreatedOnTheBasisNumber === shipment.documentNumber &&
      (s.status?.toLowerCase().includes('відмова від отримання') || s.status?.toLowerCase().includes('відмова'))
    );
    if (relatedRefusal) {
      return 'return'; // Світло-зелений для відправки, створеної на основі відмови
    }
    
    // Перевіряємо, чи це відмова, яка має пов'язане повернення
    // Шукаємо в основних відправках чи є повернення, створене на основі цієї відмови
    const relatedReturn = shipments.find(s => 
      s.lastCreatedOnTheBasisNumber === shipment.documentNumber
    );
    if (relatedReturn && (statusLower.includes('відмова від отримання') || statusLower.includes('відмова'))) {
      return 'refusal'; // Помаранчевий для відмови з поверненням
    }
    
    // Перевіряємо, чи статус "Прибув у відділення" (отримані відправлення ігноруємо)
    if (!isAtBranch || isReceivedStatus) {
      return undefined;
    }
    
    // Обчислюємо кількість днів до платного зберігання
    const daysUntil = getDaysUntilPaidStorage(shipment.datePayedKeeping);
    
    if (daysUntil === null) return undefined;
    
    if (daysUntil <= 1) {
      return 'error'; // Червоний - 1 день або менше
    }
    
    if (daysUntil <= 3) {
      return 'warning'; // Жовтий - 3 дні або менше
    }
    
    return undefined;
  };

  // Мапа кольорів для тонкої акцентної смужки на картці
  const getHighlightToneColor = (tone: string): string => {
    switch (tone) {
      case 'error':
        return 'error.main';
      case 'warning':
        return '#f57f17';
      case 'return':
        return 'success.main';
      case 'redirect':
        return 'info.main';
      case 'refusal':
        return '#ff9800';
      case 'storage':
        return 'error.main';
      default:
        return 'transparent';
    }
  };

  // Формує дані для бейджа-індикатора на картці
  const getCardBadge = (shipment: Shipment): { label: string; color: 'error' | 'warning' | 'success' | 'info' | 'default' } | null => {
    const tone = getCardHighlightColor(shipment);
    if (!tone) return null;

    if (tone === 'error' || tone === 'warning') {
      const daysUntil = getDaysUntilPaidStorage(shipment.datePayedKeeping);
      if (tone === 'error') {
        return {
          label: daysUntil === 0 ? 'Платне зберігання сьогодні' : daysUntil === 1 ? 'Платне зберігання завтра' : 'Платне зберігання',
          color: 'error',
        };
      }
      return {
        label: daysUntil !== null ? `Платне зберігання через ${daysUntil} дн.` : 'Платне зберігання',
        color: 'warning',
      };
    }
    if (tone === 'redirect') return { label: 'Переадресація', color: 'info' };
    if (tone === 'storage') return { label: 'Платне зберігання', color: 'error' };
    if (tone === 'return') return { label: 'Повернення', color: 'success' };
    return { label: 'Відмова', color: 'warning' };
  };

  // Функція для форматування чисел з пробілами для відображення
  const formatNumber = (num: number | null | undefined): string => {
    if (num === undefined || num === null || !Number.isFinite(num)) return '0';
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  };

  // Функція для форматування номера ЕН у формат XX XXXX XXXX XXXX
  const formatDocumentNumber = (docNumber: string): string => {
    if (!docNumber) return '';
    // Видаляємо всі пробіли та нецифрові символи
    const cleaned = docNumber.replace(/\D/g, '');
    // Форматуємо: XX XXXX XXXX XXXX
    if (cleaned.length <= 2) {
      return cleaned;
    } else if (cleaned.length <= 6) {
      return `${cleaned.slice(0, 2)} ${cleaned.slice(2)}`;
    } else if (cleaned.length <= 10) {
      return `${cleaned.slice(0, 2)} ${cleaned.slice(2, 6)} ${cleaned.slice(6)}`;
    } else {
      return `${cleaned.slice(0, 2)} ${cleaned.slice(2, 6)} ${cleaned.slice(6, 10)} ${cleaned.slice(10, 14)}`;
    }
  };

  // Функція для форматування номера телефону у формат XX XXX XXX XXXX
  const formatPhoneNumber = (phone: string): string => {
    if (!phone) return '';
    // Видаляємо всі пробіли та нецифрові символи (крім + на початку)
    const cleaned = phone.replace(/\s/g, '').replace(/^\+/, '');
    const digits = cleaned.replace(/\D/g, '');
    // Форматуємо: XX XXX XXX XXXX
    if (digits.length <= 2) {
      return digits;
    } else if (digits.length <= 5) {
      return `${digits.slice(0, 2)} ${digits.slice(2)}`;
    } else if (digits.length <= 8) {
      return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
    } else {
      return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 12)}`;
    }
  };

  // Нормалізація телефону до формату +XXXXXXXXXXX
  const normalizePhone = (phone: string): string => {
    return `+${phone.replace(/\s/g, '').replace(/^\+/, '')}`;
  };

  // Копіювання номера телефону
  const handleCopyPhone = async (phone: string) => {
    const normalized = normalizePhone(phone);
    try {
      await navigator.clipboard.writeText(normalized);
      showNotification(`Номер ${normalized} скопійовано`, 'success');
    } catch (error) {
      const textArea = document.createElement('textarea');
      textArea.value = normalized;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      showNotification(`Номер ${normalized} скопійовано`, 'success');
    }
  };

  // Іконки Viber / Telegram для номера телефону
  const renderPhoneMessengerButtons = (phone: string, iconSize: number = 18) => {
    const normalized = normalizePhone(phone);
    const telegramPhone = normalized.replace(/^\+/, '');
    return (
      <>
        <IconButton
          size="small"
          component="a"
          href={`viber://chat?number=${encodeURIComponent(normalized)}`}
          title="Viber"
          sx={{ p: 0.25 }}
        >
          <ViberIcon sx={{ fontSize: iconSize }} />
        </IconButton>
        <IconButton
          size="small"
          component="a"
          href={`tg://resolve?phone=${encodeURIComponent(telegramPhone)}`}
          title="Telegram"
          sx={{ p: 0.25 }}
        >
          <TelegramIcon sx={{ fontSize: iconSize }} />
        </IconButton>
      </>
    );
  };

  // Функція для отримання дати відправлення (така ж логіка, як у роздільниках)
  const getShipmentDate = (shipment: Shipment): Date | null => {
    if (shipment.dateCreated && shipment.dateCreated !== null) {
      const date = new Date(shipment.dateCreated);
      return isValidDate(date) ? date : null;
    }
    if (shipment.createdAt) {
      const date = new Date(shipment.createdAt);
      return isValidDate(date) ? date : null;
    }
    return null;
  };

  // Функція для перевірки валідності дати
  const isValidDate = (date: Date): boolean => {
    return date instanceof Date && !isNaN(date.getTime());
  };

  // Функція для форматування дати в YYYY-MM-DD (використовуємо UTC для коректного порівняння з датами з БД)
  const formatDateToYYYYMMDD = (date: Date): string => {
    // Використовуємо UTC методи, щоб отримати дату без урахування локального часового поясу
    // Це важливо, бо дати в БД зберігаються в UTC, і ми хочемо порівнювати саме дату, а не час
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Функція для групування відправлень по датах
  const groupShipmentsByDate = (shipments: Shipment[]) => {
    // Використовуємо Map для групування по даті (ключ - нормалізована дата як рядок)
    const dateGroups = new Map<string, { date: string; dateValue: Date; shipments: Shipment[] }>();

    shipments.forEach((shipment) => {
      // Отримуємо дату відправлення
      const shipmentDateObj = shipment.dateCreated && shipment.dateCreated !== null
        ? new Date(shipment.dateCreated)
        : shipment.createdAt
          ? new Date(shipment.createdAt)
          : null;

      const shipmentDate = shipmentDateObj
        ? formatDate(shipmentDateObj, { year: 'numeric', month: 'long', day: 'numeric' })
        : 'Без дати';

      // Нормалізуємо дату для порівняння (встановлюємо час на початок дня)
      const normalizedDate = shipmentDateObj ? new Date(shipmentDateObj.getFullYear(), shipmentDateObj.getMonth(), shipmentDateObj.getDate()) : null;
      const dateKey = normalizedDate ? normalizedDate.getTime().toString() : 'no-date';

      // Якщо групи ще немає, створюємо її
      if (!dateGroups.has(dateKey)) {
        dateGroups.set(dateKey, {
          date: shipmentDate,
          dateValue: normalizedDate || new Date(0),
          shipments: []
        });
      }

      // Додаємо відправку до відповідної групи
      dateGroups.get(dateKey)!.shipments.push(shipment);
    });

    // Перетворюємо Map в масив і сортуємо за датою (від новіших до старіших)
    const groups = Array.from(dateGroups.values()).sort((a, b) => {
      // "Без дати" завжди в кінці
      if (a.date === 'Без дати' && b.date !== 'Без дати') return 1;
      if (a.date !== 'Без дати' && b.date === 'Без дати') return -1;
      if (a.date === 'Без дати' && b.date === 'Без дати') return 0;
      
      // Сортуємо за датою (від новіших до старіших)
      return b.dateValue.getTime() - a.dateValue.getTime();
    });

    // Повертаємо тільки необхідні поля
    return groups.map(({ date, shipments }) => ({ date, shipments }));
  };

  return (
    <ErrorBoundary>
    <>
      <Box 
        sx={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          position: 'fixed',
          top: 64,
          left: 0,
          right: 0,
          zIndex: 1100,
          bgcolor: 'background.paper',
          py: 2,
          px: 2,
          boxShadow: 2,
          width: '100%'
        }}
      >
        <Container maxWidth="xl" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          {/* Вкладки для вибору типу відправок */}
          <Tooltip title="Вихідні відправки">
            <IconButton
              onClick={() => {
                setShipmentType('outgoing');
              }}
              color={shipmentType === 'outgoing' ? 'primary' : 'default'}
            >
              <ShippingIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Вхідні відправки">
            <IconButton
              onClick={() => {
                setShipmentType('incoming');
              }}
              color={shipmentType === 'incoming' ? 'primary' : 'default'}
            >
              <CallReceivedIcon />
            </IconButton>
          </Tooltip>

          {(selectedSender || statusFilter || searchTerm || recipientNameFilter || recipientPhoneFilter || recipientAddressFilter || dateFromFilter || dateToFilter) && (
            <Tooltip title="Очистити фільтри">
              <IconButton
                onClick={() => {
                  setSelectedSender('');
                  setStatusFilter(null);
                  setSearchTerm('');
                  setRecipientNameFilter('');
                  setRecipientPhoneFilter('');
                  setRecipientAddressFilter('');
                  setDateFromFilter('');
                  setDateToFilter('');
                  setPage(0);
                  setHasMore(true);
                  // Очищаємо localStorage
                  if (typeof window !== 'undefined') {
                    localStorage.removeItem('shipmentsFilters');
                  }
                  // Плавне оновлення даних при очищенні фільтрів
                  loadShipments({ softRefresh: true });
                  loadStats();
                }}
                color="warning"
              >
                <ClearIcon />
              </IconButton>
            </Tooltip>
          )}
        </Box>

        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Tooltip title="Звіт по відправках">
            <IconButton
              onClick={() => {
                setReportDialogOpen(true);
              }}
              color="primary"
            >
              <ReportIcon />
            </IconButton>
          </Tooltip>
          {(userPermissions?.shipmentsView || userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
            <Tooltip title="Синхронізувати всіх активних відправників">
              <span>
                <IconButton
                  onClick={async () => {
                    const activeSenders = senders.filter(s =>
                      s.isActive && (
                        (s.documentNumbers && s.documentNumbers.length > 0) ||
                        s.useAutoFetch
                      )
                    );
                    if (activeSenders.length === 0) {
                      showNotification('Немає активних відправників для синхронізації', 'info');
                      return;
                    }
                    
                    setSyncingAll(true);
                    isSyncingRef.current = true; // Встановлюємо прапорець синхронізації
                    try {
                      // Скасовуємо відкладений refresh під час масової синхронізації
                      if (reloadAfterSyncTimeoutRef.current) {
                        clearTimeout(reloadAfterSyncTimeoutRef.current);
                        reloadAfterSyncTimeoutRef.current = null;
                      }

                      // Синхронізуємо всіх відправників без оновлення UI після кожної синхронізації
                      for (const sender of activeSenders) {
                        try {
                          // forceEvenIfHidden — не пропускати, якщо вкладка в фоні
                          await handleSync(sender._id, undefined, true, true, true);
                          await new Promise(resolve => setTimeout(resolve, 500));
                        } catch (error) {
                          // Помилка синхронізації відправника
                        }
                      }

                      // Скасовуємо scheduleReloadAfterSync з окремих handleSync —
                      // зробимо один коректний refresh статусів як «Оновити дані накладної»
                      if (reloadAfterSyncTimeoutRef.current) {
                        clearTimeout(reloadAfterSyncTimeoutRef.current);
                        reloadAfterSyncTimeoutRef.current = null;
                      }

                      await new Promise(resolve => setTimeout(resolve, 500));
                      await refreshLoadedShipmentsStatuses().catch(() => {});

                      setPage(0);
                      setHasMore(true);
                      await loadShipments({ softRefresh: true, pageOverride: 0 });
                      await loadStats();
                      await loadSenders();

                      showNotification(
                        `Синхронізація завершена для ${activeSenders.length} відправників`,
                        'success'
                      );
                    } catch (error) {
                      showNotification('Помилка синхронізації', 'error');
                    } finally {
                      isSyncingRef.current = false;
                      setSyncingAll(false);
                    }
                  }}
                  color="primary"
                  disabled={syncingAll || syncing !== null || senders.filter(s =>
                    s.isActive && (
                      (s.documentNumbers && s.documentNumbers.length > 0) ||
                      s.useAutoFetch
                    )
                  ).length === 0}
                >
                  <SyncIcon 
                    sx={syncingAll ? ANIMATIONS.spinReverse : {}}
                  />
                </IconButton>
              </span>
            </Tooltip>
          )}
          <Tooltip title={showArchive ? "Показати активні відправки" : "Показати архів"}>
            <IconButton
              onClick={() => {
                // Змінюємо showArchive - useEffect автоматично завантажить дані
                setShowArchive(!showArchive);
              }}
              color={showArchive ? "warning" : "primary"}
            >
              <ArchiveIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Фільтри">
            <IconButton
              onClick={(e) => {
                setFiltersMenuAnchor(e.currentTarget);
                setFiltersMenuOpen(true);
              }}
              color={selectedSender || statusFilter || searchTerm || recipientNameFilter || recipientPhoneFilter || recipientAddressFilter || dateFromFilter || dateToFilter ? "warning" : "primary"}
            >
              <TuneIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Відправники">
            <IconButton
              onClick={(e) => {
                setSendersMenuAnchor(e.currentTarget);
                setSendersMenuOpen(true);
              }}
              color="primary"
            >
              <PeopleIcon />
            </IconButton>
          </Tooltip>
        </Box>
        </Container>
      </Box>

      <Container maxWidth="xl" sx={{ py: 4, mt: 10 }}>
      {/* Випадаюче меню фільтрів */}
      <Menu
        anchorEl={filtersMenuAnchor}
        open={filtersMenuOpen}
        onClose={() => setFiltersMenuOpen(false)}
        PaperProps={{
          sx: { width: 400, maxWidth: '90vw', p: 2 }
        }}
      >
        <Stack spacing={2}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6">Фільтри</Typography>
            <IconButton
              size="small"
              onClick={() => setFiltersMenuOpen(false)}
            >
              <CloseIcon />
            </IconButton>
          </Box>
          
          <Divider />
          
          <FormControl fullWidth size="small">
            <InputLabel>Відправник</InputLabel>
            <Select
              value={selectedSender}
              onChange={(e) => setSelectedSender(e.target.value)}
              label="Відправник"
            >
              <MenuItem value="">Всі відправники</MenuItem>
              {senders.map((sender) => (
                <MenuItem key={sender._id} value={sender._id}>
                  {sender.name}
                  {sender.isActive ? (
                    <Chip size="small" label="Активний" color="success" sx={{ ml: 1 }} />
                  ) : (
                    <Chip size="small" label="Неактивний" color="default" sx={{ ml: 1 }} />
                  )}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          
          <FormControl fullWidth size="small">
            <InputLabel>Статус</InputLabel>
            <Select
              value={statusFilter || 'all'}
              onChange={(e) => {
                const value = e.target.value;
                setStatusFilter(value === 'all' ? null : value);
              }}
              label="Статус"
              renderValue={(value) => {
                if (value === 'all') return 'Всі';
                if (value === 'in_transit') return 'У дорозі';
                return getStatusDisplayName(value);
              }}
            >
              <MenuItem value="all">Всі</MenuItem>
              {stats?.statusStats && stats.statusStats.length > 0 ? (() => {
                // Групуємо всі статуси "Відправлення прямує...", "Відправлення у..." та "Дата доставки перенесена" в один пункт "У дорозі"
                const inTransitStats = stats.statusStats.filter(stat => {
                  const statusId = stat._id.trim();
                  return statusId.startsWith('Відправлення прямує') || 
                         statusId.startsWith('Відправлення у') || 
                         statusId.includes('Дата доставки перенесена');
                });
                const otherStats = stats.statusStats.filter(stat => {
                  const statusId = stat._id.trim();
                  return !statusId.startsWith('Відправлення прямує') && 
                         !statusId.startsWith('Відправлення у') && 
                         !statusId.includes('Дата доставки перенесена');
                });
                const inTransitCount = inTransitStats.reduce((sum, stat) => sum + stat.count, 0);
                
                const menuItems = [];
                if (inTransitStats.length > 0) {
                  menuItems.push(
                    <MenuItem key="in_transit" value="in_transit">
                      У дорозі ({inTransitCount})
                    </MenuItem>
                  );
                }
                otherStats.forEach((stat) => {
                  menuItems.push(
                    <MenuItem key={stat._id} value={stat._id}>
                      {stat._id} ({stat.count})
                    </MenuItem>
                  );
                });
                return menuItems;
              })() : (() => {
                // Якщо немає stats, використовуємо shipments
                const allStatuses = Array.from(new Set(shipments.map((s: Shipment) => s.status).filter(Boolean)));
                const inTransitStatuses = allStatuses.filter((s: string) => {
                  const status = s.trim();
                  return status.startsWith('Відправлення прямує') || 
                         status.startsWith('Відправлення у') || 
                         status.includes('Дата доставки перенесена');
                });
                const otherStatuses = allStatuses.filter((s: string) => {
                  const status = s.trim();
                  return !status.startsWith('Відправлення прямує') && 
                         !status.startsWith('Відправлення у') && 
                         !status.includes('Дата доставки перенесена');
                });
                
                const menuItems = [];
                if (inTransitStatuses.length > 0) {
                  menuItems.push(
                    <MenuItem key="in_transit" value="in_transit">
                      У дорозі
                    </MenuItem>
                  );
                }
                otherStatuses.forEach((status) => {
                  menuItems.push(
                    <MenuItem key={status} value={status}>
                      {status}
                    </MenuItem>
                  );
                });
                return menuItems;
              })()}
            </Select>
          </FormControl>
          
          <TextField
            fullWidth
            label="Пошук по номеру ЕН"
            value={searchTerm}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, '');
              setSearchTerm(value);
            }}
            placeholder="Введіть номер ЕН"
            inputProps={{ inputMode: 'numeric', pattern: '[0-9]*' }}
            size="small"
          />
          
          <Divider />
          
          <TextField
            label="ПІП отримувача"
            fullWidth
            value={recipientNameFilter}
            onChange={(e) => setRecipientNameFilter(e.target.value)}
            placeholder="Введіть ПІП отримувача"
            size="small"
          />
          
          <TextField
            label="Номер телефону"
            fullWidth
            value={recipientPhoneFilter}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, '');
              setRecipientPhoneFilter(value);
            }}
            placeholder="Введіть номер телефону"
            inputProps={{ inputMode: 'numeric', pattern: '[0-9]*' }}
            size="small"
          />
          
          <TextField
            label="Місце доставки"
            fullWidth
            value={recipientAddressFilter}
            onChange={(e) => setRecipientAddressFilter(e.target.value)}
            placeholder="Введіть місце доставки"
            size="small"
          />
          
          <Divider />
          
          <Box sx={{ display: 'flex', gap: 2 }}>
          <TextField
            label="Дата створення від"
            fullWidth
            type="date"
            value={dateFromFilter}
            onChange={(e) => setDateFromFilter(e.target.value)}
            InputLabelProps={{
              shrink: true,
            }}
            InputProps={{
              endAdornment: (
                <InputAdornment 
                  position="end"
                  sx={{
                    display: { xs: 'none', sm: 'flex' }
                  }}
                >
                  <CalendarTodayIcon sx={{ color: 'action.active', cursor: 'pointer' }} />
                </InputAdornment>
              ),
            }}
            sx={{
              '& input[type="date"]::-webkit-calendar-picker-indicator': {
                display: 'none',
                WebkitAppearance: 'none',
                appearance: 'none',
              },
              '& input[type="date"]::-webkit-inner-spin-button': {
                display: 'none',
              },
              '& input[type="date"]::-webkit-clear-button': {
                display: 'none',
              },
              '& input[type="date"]': {
                WebkitAppearance: 'none',
                appearance: 'none',
                '&::-webkit-calendar-picker-indicator': {
                  display: 'none !important',
                  opacity: 0,
                  width: 0,
                  height: 0,
                  position: 'absolute',
                  pointerEvents: 'none',
                },
              },
            }}
            size="small"
          />
          
          <TextField
            label="Дата створення до"
            fullWidth
            type="date"
            value={dateToFilter}
            onChange={(e) => setDateToFilter(e.target.value)}
            InputLabelProps={{
              shrink: true,
            }}
            InputProps={{
              endAdornment: (
                <InputAdornment 
                  position="end"
                  sx={{
                    display: { xs: 'none', sm: 'flex' }
                  }}
                >
                  <CalendarTodayIcon sx={{ color: 'action.active', cursor: 'pointer' }} />
                </InputAdornment>
              ),
            }}
            sx={{
              '& input[type="date"]::-webkit-calendar-picker-indicator': {
                display: 'none',
                WebkitAppearance: 'none',
                appearance: 'none',
              },
              '& input[type="date"]::-webkit-inner-spin-button': {
                display: 'none',
              },
              '& input[type="date"]::-webkit-clear-button': {
                display: 'none',
              },
              '& input[type="date"]': {
                WebkitAppearance: 'none',
                appearance: 'none',
                '&::-webkit-calendar-picker-indicator': {
                  display: 'none !important',
                  opacity: 0,
                  width: 0,
                  height: 0,
                  position: 'absolute',
                  pointerEvents: 'none',
                },
              },
            }}
            size="small"
          />
          </Box>
          
          <Divider />
          
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
            <Button
              onClick={() => {
                setSelectedSender('');
                setStatusFilter(null);
                setSearchTerm('');
                setRecipientNameFilter('');
                setRecipientPhoneFilter('');
                setRecipientAddressFilter('');
                setDateFromFilter('');
                setDateToFilter('');
                setPage(0);
                setHasMore(true);
                // Плавне оновлення даних при очищенні фільтрів
                loadShipments({ softRefresh: true });
                loadStats();
              }}
              disabled={!selectedSender && !statusFilter && !searchTerm && !recipientNameFilter && !recipientPhoneFilter && !recipientAddressFilter && !dateFromFilter && !dateToFilter}
              startIcon={<ClearIcon />}
            >
              Очистити
            </Button>
            <Button
              onClick={() => {
                // Фільтрація працює "жива" через useEffect, тому просто закриваємо вікно
                setFiltersMenuOpen(false);
              }}
              variant="contained"
              color="primary"
            >
              ОК
            </Button>
          </Box>
        </Stack>
      </Menu>

      {/* Меню відправників */}
      <Menu
        anchorEl={sendersMenuAnchor}
        open={sendersMenuOpen}
        onClose={() => setSendersMenuOpen(false)}
        PaperProps={{
          sx: { width: 500, maxWidth: '90vw', maxHeight: '80vh', p: 2 }
        }}
      >
        <Stack spacing={2}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6">Відправники</Typography>
            <IconButton
              size="small"
              onClick={() => setSendersMenuOpen(false)}
            >
              <CloseIcon />
            </IconButton>
          </Box>
          
          <Divider />
          
          {(userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                handleOpenSenderDialog();
                setSendersMenuOpen(false);
              }}
              fullWidth
            >
              Додати відправника
            </Button>
          )}
          
          {senders.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
              Відправників не знайдено
            </Typography>
          ) : (
            <Box sx={{ maxHeight: '60vh', overflowY: 'auto' }}>
              <Stack spacing={1}>
                {senders.map((sender) => (
                  <Paper key={sender._id} sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="subtitle1">{sender.name}</Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          ЕН номерів: {sender.documentNumbers?.length || 0}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          Остання синхронізація: {sender.lastSyncAt 
                            ? formatDateTime(sender.lastSyncAt)
                            : 'Ніколи'}
                        </Typography>
                        {sender.isActive ? (
                          <Chip size="small" label="Активний" color="success" sx={{ mt: 0.5 }} />
                        ) : (
                          <Chip size="small" label="Неактивний" color="default" sx={{ mt: 0.5 }} />
                        )}
                      </Box>
                      <Box sx={{ display: 'flex', gap: 0.5, ml: 1 }}>
                        {(userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                          <Tooltip title="Додати ЕН номери">
                            <IconButton
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenAddDocumentNumbersDialog(sender._id);
                                setSendersMenuOpen(false);
                              }}
                              color="primary"
                              size="small"
                            >
                              <AddIcon />
                            </IconButton>
                          </Tooltip>
                        )}
                        {(userPermissions?.shipmentsView || userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                          <Tooltip title="Синхронізувати всі ЕН">
                            <span>
                              <IconButton
                                onClick={() => {
                                  handleSync(sender._id);
                                }}
                                disabled={syncingAll || syncing === sender._id || !sender.isActive || !sender.documentNumbers || sender.documentNumbers.length === 0}
                                color="primary"
                                size="small"
                              >
                                <SyncIcon
                                  fontSize="small"
                                  sx={syncing === sender._id ? ANIMATIONS.spinReverse : {}}
                                />
                              </IconButton>
                            </span>
                          </Tooltip>
                        )}
                        {(userPermissions?.shipmentsView || userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                          <Tooltip title="Завантажити ЕН за датою">
                            <span>
                              <IconButton
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const today = new Date();
                                  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                                  setDateFrom(todayStr);
                                  setDateTo(todayStr);
                                  setDateRangeSender(sender);
                                  setDateRangeDialogOpen(true);
                                  setSendersMenuOpen(false);
                                }}
                                disabled={syncing === sender._id}
                                color="info"
                                size="small"
                              >
                                <CalendarMonthIcon fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        )}
                        {(userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                          <>
                            <Tooltip title="Редагувати">
                              <IconButton 
                                onClick={() => {
                                  handleOpenSenderDialog(sender);
                                  setSendersMenuOpen(false);
                                }}
                                size="small"
                              >
                                <EditIcon />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Видалити">
                              <IconButton 
                                onClick={() => {
                                  handleDeleteSenderClick(sender._id);
                                  setSendersMenuOpen(false);
                                }}
                                color="error"
                                size="small"
                              >
                                <DeleteIcon />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}
                      </Box>
                    </Box>
                  </Paper>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
      </Menu>

      {/* Плитки відправлень */}
      <Card>
        <CardContent>
          {!hasLoadedOnce || (loading && shipments.length === 0) ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress sx={ANIMATIONS.fadeIn} />
            </Box>
          ) : shipments.length === 0 ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <Typography color="text.secondary">
                {showIncomingMessage ? 'Для перегляду вхідних відправок виберіть відправника' : 'Відправлень не знайдено'}
              </Typography>
            </Box>
          ) : (
            <>
              <Grid container spacing={2}>
                {groupShipmentsByDate(shipments).map((group, groupIndex) => (
                  <React.Fragment key={group.date + groupIndex}>
                    {/* Роздільник з датою */}
                    <Grid item xs={12} sx={{ mt: groupIndex > 0 ? 3 : 0, mb: 1 }}>
                      <Box
                        sx={{
                          py: 1,
                          borderBottom: '2px solid',
                          borderColor: 'divider',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <Box>
                          <Typography variant="h6" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                            {group.date}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                            {group.shipments.length} {group.shipments.length === 1 ? 'відправлення' : 'відправлень'}
                          </Typography>
                        </Box>
                        {!showArchive && (userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                          <Tooltip title="Архівувати всі отримані відправки за цю дату">
                            <IconButton
                              size="small"
                              onClick={() => handleArchiveByDate(group.shipments, group.date)}
                              color="warning"
                            >
                              <ArchiveIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {showArchive && (userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                          <Tooltip title="Розархівувати всі відправки за цю дату">
                            <IconButton
                              size="small"
                              onClick={() => handleUnarchiveByDate(group.shipments, group.date)}
                              color="primary"
                            >
                              <UnarchiveIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
                    </Grid>
                    
                    {/* Відправлення для цієї дати */}
                    {group.shipments.map((shipment) => {
                      const highlightTone = getCardHighlightColor(shipment);
                      const cardBadge = getCardBadge(shipment);
                      // Поки основна ЕН у статусі «Змінено адресу» — показуємо непорожні поля з прив'язаної
                      const display = getCardDisplayShipment(shipment);
                      const linkedBasisNumberForCard = getLinkedBasisDocumentNumber(shipment);
                      const showLinkedBasisNumber = Boolean(
                        linkedBasisNumberForCard &&
                        (isAddressChangedStatus(shipment.status) ||
                          (shipment.status || '').toLowerCase().includes('відмова від отримання'))
                      );
                      return (
                      <Grid item xs={12} sm={6} md={4} lg={3} key={shipment._id}>
                        <Card 
                          sx={{ 
                            height: '100%', 
                            display: 'flex', 
                            flexDirection: 'column',
                            transition: 'transform 0.2s, box-shadow 0.2s',
                            borderLeft: highlightTone ? '3px solid' : 'none',
                            borderLeftColor: highlightTone ? getHighlightToneColor(highlightTone) : 'transparent',
                            bgcolor: 'background.paper',
                            '&:hover': {
                              transform: 'translateY(-4px)',
                              boxShadow: 4
                            }
                          }}
                        >
                          <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                            {/* Номер ЕН */}
                            <Box sx={{ mb: 1.5 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                  <Typography
                                    variant="h6"
                                    fontWeight="bold"
                                    sx={{
                                      wordBreak: 'break-word',
                                      cursor: 'pointer'
                                    }}
                                    onClick={async () => {
                                      try {
                                        await navigator.clipboard.writeText(shipment.documentNumber);
                                        showNotification('Номер ЕН скопійовано!', 'success');
                                      } catch (error) {
                                        const textArea = document.createElement('textarea');
                                        textArea.value = shipment.documentNumber;
                                        document.body.appendChild(textArea);
                                        textArea.select();
                                        document.execCommand('copy');
                                        document.body.removeChild(textArea);
                                        showNotification('Номер ЕН скопійовано!', 'success');
                                      }
                                    }}
                                  >
                                    {formatDocumentNumber(shipment.documentNumber)}
                                  </Typography>
                                  {shipment.isReplacement && (
                                    <Chip
                                      label="заміна"
                                      size="small"
                                      variant="filled"
                                      color="info"
                                      sx={{
                                        height: 18,
                                        fontSize: '0.65rem',
                                        fontWeight: 500
                                      }}
                                    />
                                  )}
                                  {cardBadge && (
                                    <Chip
                                      size="small"
                                      color={cardBadge.color}
                                      label={cardBadge.label}
                                      sx={{ fontWeight: 600, fontSize: '0.7rem', height: 20, ml: 1.5 }}
                                    />
                                  )}
                                </Box>
                                <IconButton
                                  size="small"
                                  onClick={() => {
                                    setSelectedShipment(shipment);
                                    setShipmentDetailsOpen(true);
                                  }}
                                >
                                  <InfoIcon fontSize="small" />
                                </IconButton>
                              </Box>
                              
                              {/* Прив'язана накладка (відмова / переадресація) */}
                              {showLinkedBasisNumber && linkedBasisNumberForCard && (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                                  <ImportExportIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                                  <Typography 
                                    variant="body2" 
                                    sx={{ 
                                      cursor: 'pointer',
                                      color: 'inherit'
                                    }}
                                    onClick={async () => {
                                      try {
                                        await navigator.clipboard.writeText(linkedBasisNumberForCard);
                                        showNotification('Номер нової накладної скопійовано!', 'success');
                                      } catch (error) {
                                        const textArea = document.createElement('textarea');
                                        textArea.value = linkedBasisNumberForCard;
                                        document.body.appendChild(textArea);
                                        textArea.select();
                                        document.execCommand('copy');
                                        document.body.removeChild(textArea);
                                        showNotification('Номер нової накладної скопійовано!', 'success');
                                      }
                                    }}
                                  >
                                    {formatDocumentNumber(linkedBasisNumberForCard)}
                                  </Typography>
                                  {/* Індикатор статусу нової накладної */}
                                  {(() => {
                                    const newShipmentStatus = getNewShipmentStatus(linkedBasisNumberForCard);
                                    const statusColor = newShipmentStatus 
                                      ? getStatusColor(newShipmentStatus.statusCode, newShipmentStatus.status)
                                      : 'default';
                                    return (
                                      <Box
                                        sx={{
                                          width: 10,
                                          height: 10,
                                          borderRadius: '50%',
                                          bgcolor: (theme) => {
                                            if (statusColor === 'error') return theme.palette.error.main;
                                            if (statusColor === 'warning') return theme.palette.warning.main;
                                            if (statusColor === 'success') return theme.palette.success.main;
                                            if (statusColor === 'info') return theme.palette.info.main;
                                            return theme.palette.grey[400];
                                          },
                                          flexShrink: 0,
                                          ml: 0.75
                                        }}
                                      />
                                    );
                                  })()}
                                </Box>
                              )}
                            </Box>

                            {/* Статус */}
                            <Box sx={{ mb: 1.5 }}>
                              <Chip
                                label={display.status}
                                color={getStatusColor(display.statusCode, display.status)}
                                size="small"
                              />
                            </Box>

                            {/* Відправник */}
                            <Typography variant="body2" sx={{ mb: 1 }}>
                              <strong>Відправник:</strong> <span style={{ color: 'inherit' }}>{display.senderName || '-'}</span>
                            </Typography>

                            {/* Отримувач */}
                            <Typography variant="body2" sx={{ mb: 1 }}>
                              <strong>Отримувач:</strong> <span style={{ color: 'inherit' }}>{display.recipientFullName || '-'}</span>
                            </Typography>

                            {/* Телефон */}
                            {display.recipientPhone && (
                              <Typography variant="body2" component="div" sx={{ mb: 1 }}>
                                <strong>Телефон:</strong>{' '}
                                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                                  <Box
                                    component="a"
                                    href={`tel:+${display.recipientPhone.replace(/\s/g, '').replace(/^\+/, '')}`}
                                    onClick={(e) => e.stopPropagation()}
                                    sx={{
                                      color: 'inherit',
                                      textDecoration: 'none'
                                    }}
                                  >
                                    {formatPhoneNumber(display.recipientPhone)}
                                  </Box>
                                  <IconButton
                                    size="small"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopyPhone(display.recipientPhone!);
                                    }}
                                    title="Скопіювати номер телефону"
                                    sx={{ p: 0.25 }}
                                  >
                                    <ContentCopyIcon sx={{ fontSize: 16 }} />
                                  </IconButton>
                                  {renderPhoneMessengerButtons(display.recipientPhone!, 16)}
                                </Box>
                              </Typography>
                            )}

                            {/* Місто та номер відділення */}
                            <Typography variant="body2" sx={{ mb: 1 }}>
                              <strong>Місто та відділення:</strong>{' '}
                              <span style={{ color: 'inherit' }}>
                                {display.cityRecipient || '-'}
                                {display.warehouseRecipientNumber && `, ${display.warehouseRecipientNumber}`}
                              </span>
                            </Typography>

                            {/* Оголошена вартість */}
                            {display.announcedPrice !== undefined && display.announcedPrice !== null && (
                              <Typography variant="body2" sx={{ mb: 1 }}>
                                <strong>Оголошена вартість:</strong>{' '}
                                <span 
                                  style={{ color: 'inherit' }}
                                  data-original-value={display.announcedPrice}
                                  onCopy={(e) => {
                                    const originalValue = e.currentTarget.getAttribute('data-original-value');
                                    if (originalValue) {
                                      e.clipboardData.setData('text/plain', `${originalValue} грн`);
                                      e.preventDefault();
                                    }
                                  }}
                                >
                                  {formatNumber(display.announcedPrice)} грн
                                </span>
                              </Typography>
                            )}

                            {/* Грошовий переказ */}
                            <Typography variant="body2" sx={{ mb: 1 }}>
                              <strong>Грошовий переказ:</strong>{' '}
                              <span 
                                style={{ color: 'inherit' }}
                                data-original-value={
                                  display.redeliverySum !== undefined && display.redeliverySum !== null && display.redeliverySum !== 0
                                    ? display.redeliverySum
                                    : display.afterpaymentOnGoodsCost !== undefined && display.afterpaymentOnGoodsCost !== null && display.afterpaymentOnGoodsCost !== 0
                                      ? display.afterpaymentOnGoodsCost
                                      : 0
                                }
                                onCopy={(e) => {
                                  const originalValue = e.currentTarget.getAttribute('data-original-value');
                                  if (originalValue) {
                                    e.clipboardData.setData('text/plain', `${originalValue} грн`);
                                    e.preventDefault();
                                  }
                                }}
                              >
                                {display.redeliverySum !== undefined && display.redeliverySum !== null && display.redeliverySum !== 0
                                  ? `${formatNumber(display.redeliverySum)} грн`
                                  : display.afterpaymentOnGoodsCost !== undefined && display.afterpaymentOnGoodsCost !== null && display.afterpaymentOnGoodsCost !== 0
                                    ? `${formatNumber(display.afterpaymentOnGoodsCost)} грн`
                                    : '0 грн'}
                              </span>
                            </Typography>

                            {/* Вартість доставки */}
                            {display.documentCost !== undefined && display.documentCost !== null && display.documentCost > 0 && (
                              <Typography variant="body2" sx={{ mb: 1 }}>
                                <strong>Вартість доставки:</strong>{' '}
                                <span 
                                  style={{ color: 'inherit' }}
                                  data-original-value={display.documentCost}
                                  onCopy={(e) => {
                                    const originalValue = e.currentTarget.getAttribute('data-original-value');
                                    if (originalValue) {
                                      e.clipboardData.setData('text/plain', `${originalValue} грн`);
                                      e.preventDefault();
                                    }
                                  }}
                                >
                                  {formatNumber(display.documentCost)} грн
                                </span>
                              </Typography>
                            )}

                            {/* Дата створення */}
                            <Typography variant="body2" sx={{ mb: 1 }}>
                              <strong>Дата створення:</strong>{' '}
                              <span style={{ color: 'inherit' }}>
                                {display.dateCreated && display.dateCreated !== null
                                  ? formatDate(display.dateCreated)
                                  : display.createdAt
                                    ? formatDate(display.createdAt)
                                    : '-'}
                              </span>
                            </Typography>

                            {/* Дата отримання */}
                            {display.recipientDateTime && (
                              <Typography variant="body2" sx={{ mb: 1 }}>
                                <strong>Дата отримання:</strong>{' '}
                                <span style={{ color: 'inherit' }}>
                                  {formatDate(display.recipientDateTime)}
                                </span>
                              </Typography>
                            )}

                            {/* Платне зберігання з */}
                            {display.datePayedKeeping && (
                              <Typography variant="body2" sx={{ mb: 1 }}>
                                <strong>Платне зберігання з:</strong>{' '}
                                <span style={{ color: 'inherit' }}>
                                  {formatDate(display.datePayedKeeping)}
                                </span>
                              </Typography>
                            )}

                            {/* Вартість зберігання */}
                            {display.storagePrice !== undefined && display.storagePrice !== null && display.storagePrice > 0 && (
                              <Typography variant="body2" sx={{ mb: 1 }}>
                                <strong>Вартість зберігання:</strong>{' '}
                                <span 
                                  style={{ color: 'inherit' }}
                                  data-original-value={display.storagePrice}
                                  onCopy={(e) => {
                                    const originalValue = e.currentTarget.getAttribute('data-original-value');
                                    if (originalValue) {
                                      e.clipboardData.setData('text/plain', `${originalValue} грн`);
                                      e.preventDefault();
                                    }
                                  }}
                                >
                                  {formatNumber(display.storagePrice)} грн
                                </span>
                              </Typography>
                            )}

                            {/* Автоповернення */}
                            {display.redelivery !== undefined && (
                              <Typography variant="body2" sx={{ mb: 1 }}>
                                <strong>Автоповернення:</strong> <span style={{ color: 'inherit' }}>{display.redelivery ? 'Так' : 'Ні'}</span>
                              </Typography>
                            )}

                            {/* Номери замовлень та відповідальний - в кінці під підкресленням */}
                            {(shipment.orderNumbers && shipment.orderNumbers.length > 0) || shipment.responsibleUser ? (
                              <>
                                <Divider sx={{ my: 1.5 }} />
                                {shipment.orderNumbers && shipment.orderNumbers.length > 0 && (
                                  <Typography variant="body2" sx={{ mb: 1 }}>
                                    <strong>Замовлення:</strong>{' '}
                                    <Box component="span" sx={{ display: 'inline-flex', flexWrap: 'wrap', gap: 0.5 }}>
                                      {shipment.orderNumbers.map((orderNumber, index) => (
                                        <Box
                                          key={index}
                                          component="span"
                                          onClick={() => handleOrderNumberClick(orderNumber)}
                                          sx={{
                                            color: 'inherit',
                                            cursor: 'pointer',
                                            '&:hover': {
                                              opacity: 0.7,
                                            }
                                          }}
                                        >
                                          {orderNumber}
                                          {index < shipment.orderNumbers!.length - 1 && <span>,</span>}
                                        </Box>
                                      ))}
                                    </Box>
                                  </Typography>
                                )}
                                {shipment.responsibleUser && (
                                  <Typography variant="body2" sx={{ mb: 1 }}>
                                    <strong>Відповідальний:</strong>{' '}
                                    <span style={{ color: 'inherit' }}>
                                      {shipment.responsibleUser.name}
                                    </span>
                                  </Typography>
                                )}
                              </>
                            ) : null}

                            {/* Дії */}
                            <Box sx={{ mt: 'auto', pt: 2, display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                              {showArchive ? (
                                // В архіві показуємо тільки кнопку розархівування
                                (userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                                  <Tooltip title="Розархівувати">
                                    <IconButton
                                      size="small"
                                      onClick={() => handleUnarchiveShipment(shipment)}
                                      color="primary"
                                    >
                                      <UnarchiveIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                )
                              ) : (
                                // Не в архіві - показуємо звичайні кнопки
                                <>
                                  {/* Кнопка повернення для статусу "Відмова від отримання" або наближення до дати платного зберігання */}
                                  {((shipment.status && shipment.status.toLowerCase().includes('відмова від отримання')) ||
                                    isNearOrPastPaidStorageDate(shipment.datePayedKeeping)) && 
                                   !shipment.lastCreatedOnTheBasisNumber && 
                                   (userPermissions?.shipmentsEdit || userPermissions?.shipments) && 
                                   // Приховуємо іконку, якщо відправник і отримувач збігаються
                                   !(shipment.senderPhone && shipment.recipientPhone && 
                                     shipment.senderPhone.trim() === shipment.recipientPhone.trim()) &&
                                   !(shipment.senderFullNameEW && shipment.recipientFullNameEW && 
                                     shipment.senderFullNameEW.trim().toLowerCase() === shipment.recipientFullNameEW.trim().toLowerCase()) && (
                                    <Tooltip title="Створити заявку на повернення">
                                      <IconButton
                                        size="small"
                                        onClick={() => handleOpenReturnDialog(shipment)}
                                        color="primary"
                                      >
                                        <KeyboardReturnIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                  )}
                                  {(userPermissions?.shipmentsView || userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                                    <Tooltip title="Оновити дані накладної">
                                      <span>
                                        <IconButton
                                          size="small"
                                          onClick={() => handleUpdateShipment(shipment._id, shipment.documentNumber)}
                                          color="primary"
                                          disabled={syncingAll || syncing === shipment._id}
                                        >
                                          <SyncIcon 
                                            fontSize="small" 
                                            sx={syncing === shipment._id ? ANIMATIONS.spinReverse : {}}
                                          />
                                        </IconButton>
                                      </span>
                                    </Tooltip>
                                  )}
                                  {(userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                                    <Tooltip title="Архівувати">
                                      <IconButton
                                        size="small"
                                        onClick={() => {
                                          const requiresConfirmation = !canAutoArchive(shipment);
                                          handleArchiveShipment(shipment, requiresConfirmation);
                                        }}
                                        color="warning"
                                      >
                                        <ArchiveIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                  )}
                                  {(userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
                                    <Tooltip title="Видалити">
                                      <IconButton
                                        size="small"
                                        onClick={() => handleDeleteShipmentClick(shipment._id)}
                                        color="error"
                                      >
                                        <DeleteIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                  )}
                                </>
                              )}
                            </Box>
                          </CardContent>
                        </Card>
                      </Grid>
                      );
                    })}
                  </React.Fragment>
                ))}
              </Grid>
              
              {/* Індикатор завантаження більше даних */}
              {isLoadingMore && (
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 3, gap: 2 }}>
                  <CircularProgress size={24} sx={ANIMATIONS.fadeIn} />
                  <Typography color="text.secondary">Завантаження...</Typography>
                </Box>
              )}
              
              {!hasMore && shipments.length > 0 && (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                  <Typography color="text.secondary" variant="body2">
                    {`Всі відправлення завантажено (${shipments.length} ${shipments.length === 1 ? 'відправлення' : 'відправлень'})`}
                  </Typography>
                </Box>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Діалог детальної інформації про відправлення */}
      <Dialog 
        open={shipmentDetailsOpen} 
        onClose={(event, reason) => {
          if (reason === 'backdropClick') {
            return; // Не закривати при кліку поза межами
          }
        }}
        maxWidth="md"
        PaperProps={{
          sx: {
            width: { xs: '95vw', sm: '700px' },
            maxWidth: { xs: '95vw', sm: '800px' },
            borderRadius: 2,
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
            mx: { xs: 2, sm: 'auto' }
          }
        }}
      >
        <DialogTitle sx={{ 
          display: 'flex', 
          flexDirection: 'column', 
          gap: 1.5,
          pb: 2,
          borderBottom: '1px solid',
          borderColor: 'divider'
        }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <Typography variant="h5" component="div" sx={{ fontWeight: 600 }}>
              Детальніше
            </Typography>
            <IconButton
              size="small"
              onClick={() => setShipmentDetailsOpen(false)}
              sx={{
                bgcolor: 'action.disabledBackground',
                '&:hover': {
                  bgcolor: 'action.hover'
                }
              }}
            >
              <CloseIcon />
            </IconButton>
          </Box>
          {selectedShipment && (
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography 
                  variant="h6" 
                  sx={{ 
                    fontWeight: 500,
                    cursor: 'pointer'
                  }}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(selectedShipment.documentNumber);
                      showNotification('Номер ЕН скопійовано!', 'success');
                    } catch (error) {
                      const textArea = document.createElement('textarea');
                      textArea.value = selectedShipment.documentNumber;
                      document.body.appendChild(textArea);
                      textArea.select();
                      document.execCommand('copy');
                      document.body.removeChild(textArea);
                      showNotification('Номер ЕН скопійовано!', 'success');
                    }
                  }}
                >
                  {formatDocumentNumber(selectedShipment.documentNumber)}
                </Typography>
                {/* Індикатор статусу */}
                <Box
                  sx={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    bgcolor: (theme) => {
                      const statusColor = getStatusColor(selectedShipment.statusCode, selectedShipment.status);
                      if (statusColor === 'error') return theme.palette.error.main;
                      if (statusColor === 'warning') return theme.palette.warning.main;
                      if (statusColor === 'success') return theme.palette.success.main;
                      if (statusColor === 'info') return theme.palette.info.main;
                      return theme.palette.grey[500];
                    }
                  }}
                />
              </Box>
              
              {/* Прив'язана накладка (відмова / переадресація) */}
              {(() => {
                const detailsLinkedNumber =
                  linkedBasisNumber ||
                  getLinkedBasisDocumentNumber(selectedShipment);
                const showLinked =
                  detailsLinkedNumber &&
                  (isAddressChangedStatus(selectedShipment.status) ||
                    Boolean(linkedBasisNumber) ||
                    (selectedShipment.status || '').toLowerCase().includes('відмова від отримання'));
                if (!showLinked || !detailsLinkedNumber) return null;
                return (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                    <ImportExportIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                    <Typography 
                      variant="body2" 
                      sx={{ 
                        cursor: 'pointer',
                        color: 'inherit'
                      }}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(detailsLinkedNumber);
                          showNotification('Номер нової накладної скопійовано!', 'success');
                        } catch (error) {
                          const textArea = document.createElement('textarea');
                          textArea.value = detailsLinkedNumber;
                          document.body.appendChild(textArea);
                          textArea.select();
                          document.execCommand('copy');
                          document.body.removeChild(textArea);
                          showNotification('Номер нової накладної скопійовано!', 'success');
                        }
                      }}
                    >
                      {formatDocumentNumber(detailsLinkedNumber)}
                    </Typography>
                    {(() => {
                      const newShipmentStatus = getNewShipmentStatus(detailsLinkedNumber);
                      const statusColor = newShipmentStatus 
                        ? getStatusColor(newShipmentStatus.statusCode, newShipmentStatus.status)
                        : 'default';
                      return (
                        <Box
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            bgcolor: (theme) => {
                              if (statusColor === 'error') return theme.palette.error.main;
                              if (statusColor === 'warning') return theme.palette.warning.main;
                              if (statusColor === 'success') return theme.palette.success.main;
                              if (statusColor === 'info') return theme.palette.info.main;
                              return theme.palette.grey[400];
                            },
                            flexShrink: 0
                          }}
                        />
                      );
                    })()}
                  </Box>
                );
              })()}
              {linkedBasisNumber && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  Переадресовано на накладну {formatDocumentNumber(linkedBasisNumber)}
                </Typography>
              )}
            </Box>
          )}
        </DialogTitle>
        <DialogContent sx={{ pt: 3, pb: 3, px: { xs: 2, sm: 3 } }}>
          {selectedShipment && (
            <Box>
              {/* Товари накладної */}
              {(selectedShipment.orderNumbers?.length ?? 0) > 0 && (
                <Box sx={{ mb: 3 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
                    Товари накладної
                  </Typography>
                  {loadingShipmentDetailItems ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                      <CircularProgress size={24} />
                    </Box>
                  ) : shipmentDetailItems.length > 0 ? (
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ bgcolor: 'action.disabledBackground' }}>
                          <TableCell sx={{ fontWeight: 'bold' }}>Назва</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 'bold' }}>Сума</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {shipmentDetailItems.map((item, index) => {
                          const itemPrice = (item.price1 ?? item.price ?? 0) + (item.price2 ?? 0);
                          const itemTotal = itemPrice * (item.quantity || 0);
                          const itemName = item.itemNumber
                            ? `${item.itemNumber} ${item.name || ''}`.trim()
                            : (item.name || '-');

                          return (
                            <TableRow
                              key={index}
                              hover
                              sx={{ '&:last-child td': { borderBottom: 0 } }}
                            >
                              <TableCell>
                                <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                                  {itemName}
                                </Typography>
                                {item.brandModel && (
                                  <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                                    {item.brandModel}
                                  </Typography>
                                )}
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                                {formatNumber(itemTotal)} $
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Товари не знайдено
                    </Typography>
                  )}
                </Box>
              )}

              {/* Нова накладка (створена на основі) */}
              {(() => {
                const createdOnTheBasis = getCreatedOnTheBasisEntries(selectedShipment);
                if (createdOnTheBasis.length === 0) return null;
                return (
                  <Box sx={{
                    mb: 3,
                    p: 2,
                    border: '1px solid',
                    borderColor: 'warning.main',
                    borderRadius: 1,
                    bgcolor: 'warning.50'
                  }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1, color: 'warning.dark' }}>
                      Нова накладка
                    </Typography>
                    {createdOnTheBasis.map((entry: any, index: number) => {
                      const basisShipment = entry.Number ? newBasisShipments[entry.Number] : null;
                      const basisStatus = basisShipment
                        ? { status: basisShipment.status, statusCode: basisShipment.statusCode }
                        : getNewShipmentStatus(entry.Number);
                      const basisAddress = basisShipment
                        ? [basisShipment.cityRecipient, basisShipment.recipientAddress || basisShipment.warehouseRecipient]
                            .filter(Boolean)
                            .join(', ')
                        : '';
                      const basisWeight = basisShipment?.additionalData
                        ? (() => {
                            const factual = basisShipment.additionalData.FactualWeight ?? basisShipment.weight;
                            const volumetric = basisShipment.additionalData.VolumeWeight;
                            const formatW = (v: any) => (v === undefined || v === null ? '-' : `${v} кг`);
                            return factual === undefined && volumetric === undefined
                              ? ''
                              : `${formatW(factual)} / ${formatW(volumetric)}`;
                          })()
                        : '';

                      return (
                        <Box key={index} sx={{ mb: 1.5 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                            {entry.Number && (
                              <Typography
                                variant="body2"
                                sx={{ fontWeight: 600, cursor: 'pointer' }}
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(entry.Number);
                                    showNotification('Номер накладної скопійовано!', 'success');
                                  } catch (error) {
                                    const textArea = document.createElement('textarea');
                                    textArea.value = entry.Number;
                                    document.body.appendChild(textArea);
                                    textArea.select();
                                    document.execCommand('copy');
                                    document.body.removeChild(textArea);
                                    showNotification('Номер накладної скопійовано!', 'success');
                                  }
                                }}
                              >
                                {formatDocumentNumber(entry.Number)}
                              </Typography>
                            )}
                            {entry.Number && (() => {
                              const statusColor = basisStatus
                                ? getStatusColor(basisStatus.statusCode, basisStatus.status)
                                : 'default';
                              return (
                                <Box
                                  sx={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: '50%',
                                    bgcolor: (theme) => {
                                      if (statusColor === 'error') return theme.palette.error.main;
                                      if (statusColor === 'warning') return theme.palette.warning.main;
                                      if (statusColor === 'success') return theme.palette.success.main;
                                      if (statusColor === 'info') return theme.palette.info.main;
                                      return theme.palette.grey[400];
                                    },
                                    flexShrink: 0
                                  }}
                                />
                              );
                            })()}
                            {entry.DateTime && (
                              <Typography variant="body2" color="text.secondary">
                                {formatDate(new Date(String(entry.DateTime).replace(' ', 'T')))}
                              </Typography>
                            )}
                          </Box>

                          {loadingNewBasisShipments ? (
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, pl: 1 }}>
                              Завантаження даних накладної...
                            </Typography>
                          ) : basisShipment ? (
                            <Box sx={{ mt: 0.5, pl: 1.5, borderLeft: '2px solid', borderColor: 'warning.main' }}>
                              {basisShipment.status && (
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                  {basisShipment.status}
                                </Typography>
                              )}
                              {(basisShipment.recipientFullName || basisShipment.recipientPhone) && (
                                <Typography variant="body2" color="text.secondary">
                                  Отримувач: {basisShipment.recipientFullName || '-'}
                                  {basisShipment.recipientPhone ? ` • ${formatPhoneNumber(basisShipment.recipientPhone)}` : ''}
                                </Typography>
                              )}
                              {basisAddress && (
                                <Typography variant="body2" color="text.secondary">
                                  {basisAddress}
                                </Typography>
                              )}
                              <Typography variant="body2" color="text.secondary">
                                {basisShipment.dateCreated ? `Створено: ${formatDate(basisShipment.dateCreated)}` : ''}
                                {basisShipment.estimatedDeliveryDate ? ` • Доставка: ${formatDate(basisShipment.estimatedDeliveryDate)}` : ''}
                              </Typography>
                              {((basisShipment.announcedPrice ?? 0) > 0 || basisWeight) && (
                                <Typography variant="body2" color="text.secondary">
                                  {(basisShipment.announcedPrice ?? 0) > 0 ? `Оголошена вартість: ${formatNumber(basisShipment.announcedPrice)} грн` : ''}
                                  {basisWeight ? `${(basisShipment.announcedPrice ?? 0) > 0 ? ' • ' : ''}Вага: ${basisWeight}` : ''}
                                </Typography>
                              )}
                            </Box>
                          ) : null}
                        </Box>
                      );
                    })}
                  </Box>
                );
              })()}

              {/* Основна інформація */}
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
                  Основна інформація
                </Typography>
                <Box sx={{ 
                  display: 'grid', 
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, 
                  gap: 2 
                }}>
                  {/* Статус */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Статус
                    </Typography>
                    <Chip
                      label={selectedShipment.status}
                      color={getStatusColor(selectedShipment.statusCode, selectedShipment.status)}
                      size="small"
                    />
                  </Box>
                  
                  {/* Дата створення */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Дата створення
                    </Typography>
                    <Typography variant="body2">
                      {selectedShipment.dateCreated && selectedShipment.dateCreated !== null
                        ? formatDate(selectedShipment.dateCreated)
                        : selectedShipment.createdAt
                          ? formatDate(selectedShipment.createdAt)
                          : '-'}
                    </Typography>
                  </Box>
                  
                  {/* Оголошена вартість */}
                  {selectedShipment.announcedPrice !== undefined && selectedShipment.announcedPrice !== null && (
                    <Box>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                        Оголошена вартість
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        <span
                          data-original-value={selectedShipment.announcedPrice}
                          onCopy={(e) => {
                            const originalValue = e.currentTarget.getAttribute('data-original-value');
                            if (originalValue) {
                              e.clipboardData.setData('text/plain', `${originalValue} грн`);
                              e.preventDefault();
                            }
                          }}
                        >
                          {formatNumber(selectedShipment.announcedPrice)} грн
                        </span>
                      </Typography>
                    </Box>
                  )}
                  
                  {/* Грошовий переказ */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Грошовий переказ
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      <span
                        data-original-value={
                          selectedShipment.redeliverySum !== undefined && selectedShipment.redeliverySum !== null && selectedShipment.redeliverySum !== 0
                            ? selectedShipment.redeliverySum
                            : selectedShipment.afterpaymentOnGoodsCost !== undefined && selectedShipment.afterpaymentOnGoodsCost !== null && selectedShipment.afterpaymentOnGoodsCost !== 0
                              ? selectedShipment.afterpaymentOnGoodsCost
                              : 0
                        }
                        onCopy={(e) => {
                          const originalValue = e.currentTarget.getAttribute('data-original-value');
                          if (originalValue) {
                            e.clipboardData.setData('text/plain', `${originalValue} грн`);
                            e.preventDefault();
                          }
                        }}
                      >
                        {selectedShipment.redeliverySum !== undefined && selectedShipment.redeliverySum !== null && selectedShipment.redeliverySum !== 0
                          ? `${formatNumber(selectedShipment.redeliverySum)} грн`
                          : selectedShipment.afterpaymentOnGoodsCost !== undefined && selectedShipment.afterpaymentOnGoodsCost !== null && selectedShipment.afterpaymentOnGoodsCost !== 0
                            ? `${formatNumber(selectedShipment.afterpaymentOnGoodsCost)} грн`
                            : '0 грн'}
                      </span>
                    </Typography>
                  </Box>
                  
                  {/* Вартість доставки */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Вартість доставки
                    </Typography>
                    <Typography variant="body2">
                      {selectedShipment.documentCost !== undefined && selectedShipment.documentCost !== null ? (
                        <span
                          data-original-value={selectedShipment.documentCost}
                          onCopy={(e) => {
                            const originalValue = e.currentTarget.getAttribute('data-original-value');
                            if (originalValue) {
                              e.clipboardData.setData('text/plain', `${originalValue} грн`);
                              e.preventDefault();
                            }
                          }}
                        >
                          {formatNumber(selectedShipment.documentCost)} грн
                        </span>
                      ) : '0 грн'}
                    </Typography>
                  </Box>
                  
                  {/* Платне зберігання з */}
                  {selectedShipment.datePayedKeeping && (
                    <Box>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                        Платне зберігання з
                      </Typography>
                      <Typography variant="body2">
                        {formatDate(selectedShipment.datePayedKeeping)}
                      </Typography>
                    </Box>
                  )}

                  {/* Опис вантажу */}
                  <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Опис вантажу
                    </Typography>
                    <Typography variant="body2">
                      {selectedShipment.cargoDescription || selectedShipment.additionalData?.CargoDescriptionString || '-'}
                    </Typography>
                  </Box>

                  {/* Вага (фактична/об'ємна) */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Вага (фактична/об'ємна)
                    </Typography>
                    <Typography variant="body2">
                      {(() => {
                        const factual = selectedShipment.additionalData?.FactualWeight
                          ?? (selectedShipment.weight !== undefined && selectedShipment.weight !== null && selectedShipment.weight !== 0
                            ? selectedShipment.weight
                            : undefined);
                        const volumetric = selectedShipment.additionalData?.VolumeWeight;
                        if (factual === undefined && volumetric === undefined) return '-';
                        const formatWeight = (v: any) => v === undefined || v === null ? '-' : `${v} кг`;
                        return `${formatWeight(factual)} / ${formatWeight(volumetric)}`;
                      })()}
                    </Typography>
                  </Box>
                </Box>
              </Box>
                {/* Інформація про отримувача та відправника */}
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
                  Інформація про отримувача та відправника
                </Typography>
                <Box sx={{ 
                  display: 'grid', 
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, 
                  gap: { xs: 2, sm: 3 } 
                }}>
                  {/* Отримувач */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                      Отримувач
                    </Typography>
                    <Box sx={{ bgcolor: 'action.disabledBackground', p: 1.5, borderRadius: 1 }}>
                      <Typography variant="body2" sx={{ mb: 0.5 }}>
                        {selectedShipment.recipientFullName || '-'}
                      </Typography>
                      {selectedShipment.recipientPhone && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Box
                            component="a"
                            href={`tel:+${selectedShipment.recipientPhone.replace(/\s/g, '').replace(/^\+/, '')}`}
                            onClick={(e) => e.stopPropagation()}
                            sx={{
                              color: 'inherit',
                              textDecoration: 'none',
                              fontSize: '0.875rem'
                            }}
                          >
                            {formatPhoneNumber(selectedShipment.recipientPhone)}
                          </Box>
                          <IconButton
                            size="small"
                            onClick={() => handleCopyPhone(selectedShipment.recipientPhone!)}
                            title="Скопіювати номер телефону"
                            sx={{ p: 0.25 }}
                          >
                            <ContentCopyIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                          {renderPhoneMessengerButtons(selectedShipment.recipientPhone!, 16)}
                        </Box>
                      )}
                    </Box>
                  </Box>
                  
                  {/* Відправник */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                      Відправник
                    </Typography>
                    <Box sx={{ bgcolor: 'action.disabledBackground', p: 1.5, borderRadius: 1 }}>
                      <Typography variant="body2" sx={{ mb: 0.5 }}>
                        {selectedShipment.senderName || '-'}
                      </Typography>
                      {selectedShipment.senderAddress && (
                        <Typography variant="body2" color="text.secondary">
                          {selectedShipment.senderAddress}
                        </Typography>
                      )}
                    </Box>
                  </Box>
                </Box>
                
                {/* Місце доставки */}
                {selectedShipment.recipientAddress && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Місце доставки
                    </Typography>
                    <Box sx={{ bgcolor: 'action.disabledBackground', p: 1.5, borderRadius: 1 }}>
                      <Typography variant="body2">
                        {selectedShipment.recipientAddress}
                      </Typography>
                    </Box>
                  </Box>
                )}
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 3, pt: 0 }}>
          {selectedShipment && (userPermissions?.shipmentsView || userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
            <Button
              onClick={() => {
                handleUpdateShipment(selectedShipment._id, selectedShipment.documentNumber);
              }}
              variant="outlined"
              startIcon={
                <SyncIcon 
                  sx={syncing === selectedShipment._id ? ANIMATIONS.spinReverse : {}}
                />
              }
              disabled={syncing === selectedShipment._id}
              sx={{ 
                minWidth: { xs: '100%', sm: 120 },
                py: { xs: 1.5, sm: 1 },
                width: { xs: '100%', sm: 'auto' }
              }}
            >
              {syncing === selectedShipment._id ? 'Оновлення...' : 'Оновити дані'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Діалог додавання/редагування відправника */}
      <Dialog open={senderDialogOpen} onClose={() => setSenderDialogOpen(false)} maxWidth="sm">
        <DialogTitle>
          {editingSender ? 'Редагувати відправника' : 'Додати відправника'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Назва відправника"
              value={senderForm.name}
              onChange={(e) => setSenderForm({ ...senderForm, name: e.target.value })}
              fullWidth
              required
            />
            <Box>
              <TextField
                label="API ключ Nova Poshta"
                value={senderForm.apiKey}
                onChange={(e) => setSenderForm({ ...senderForm, apiKey: e.target.value })}
                fullWidth
                required
                type="password"
                helperText="API ключ з бізнес-кабінету Nova Poshta"
              />
              {senderForm.apiKey && (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => handleTestApiKey(senderForm.apiKey)}
                  sx={{ mt: 1 }}
                  startIcon={<SyncIcon />}
                >
                  Перевірити API ключ
                </Button>
              )}
            </Box>
            <TextField
              label="Номер телефону"
              value={senderForm.phoneNumber}
              onChange={(e) => setSenderForm({ ...senderForm, phoneNumber: e.target.value })}
              fullWidth
              helperText="Номер телефону для TrackingDocument API (необов'язково)"
              placeholder="380YYXXXXXXX"
            />
            <TextField
              label="Інтервал автоматичної синхронізації (хвилин)"
              type="number"
              value={senderForm.syncIntervalMinutes}
              onChange={(e) => {
                const value = parseInt(e.target.value, 10);
                if (!isNaN(value) && value >= 1 && value <= 1440) {
                  setSenderForm({ ...senderForm, syncIntervalMinutes: value });
                }
              }}
              fullWidth
              inputProps={{ min: 1, max: 1440 }}
              helperText="Інтервал автоматичної синхронізації в хвилинах (1-1440). За замовчуванням: 30 хвилин"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={senderForm.useAutoFetch}
                  onChange={(e) => setSenderForm({ ...senderForm, useAutoFetch: e.target.checked })}
                />
              }
              label="Автоматичне отримання відправок через API"
              sx={{ mt: 1 }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={senderForm.isActive}
                  onChange={(e) => setSenderForm({ ...senderForm, isActive: e.target.checked })}
                />
              }
              label="Активний"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSenderDialogOpen(false)}>Скасувати</Button>
          {(userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
            <Button onClick={handleSaveSender} variant="contained">
              Зберегти
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Діалог для синхронізації за діапазоном дат */}
      <Dialog
        open={dateRangeDialogOpen}
        onClose={() => {
          setDateRangeDialogOpen(false);
          setDateRangeSender(null);
          setDateFrom('');
          setDateTo('');
          setUseDateRange(false);
        }}
        maxWidth="sm"
      >
        <DialogTitle>
          Завантажити ЕН за датою
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Відправник: {dateRangeSender?.name}
            </Typography>
            <FormControlLabel
              control={
                <Switch
                  checked={useDateRange}
                  onChange={(e) => setUseDateRange(e.target.checked)}
                />
              }
              label="Використовувати діапазон дат"
            />
            <TextField
              label={useDateRange ? "Дата від" : "Дата"}
              type="date"
              fullWidth
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
            {useDateRange && (
              <TextField
                label="Дата до"
                type="date"
                fullWidth
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setDateRangeDialogOpen(false);
            setDateRangeSender(null);
            setDateFrom('');
            setDateTo('');
            setUseDateRange(false);
          }}>
            Скасувати
          </Button>
          <Button onClick={handleSyncByDateRange} variant="contained" disabled={syncing === dateRangeSender?._id || !dateFrom || (useDateRange && !dateTo)}>
            {syncing === dateRangeSender?._id ? 'Завантаження...' : 'Завантажити'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог для додавання ЕН номерів */}
      <Dialog 
        open={addDocumentNumbersDialogOpen} 
        onClose={() => {
          setAddDocumentNumbersDialogOpen(false);
          setAddDocumentNumbersText('');
          setCurrentAddSenderId(null);
        }}
        maxWidth="sm"
      >
        <DialogTitle>
          Додати ЕН номери
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
             <TextField
               label="Номери ЕН"
               multiline
               rows={8}
               fullWidth
               value={addDocumentNumbersText}
               onChange={(e) => setAddDocumentNumbersText(e.target.value)}
               placeholder={`Введіть номери ЕН, розділені комою або новим рядком
Наприклад:
59001500599822
59001500593093
59001501119992`}
               helperText="Введіть номери ЕН, розділені комою або новим рядком. Ці номери будуть додані до списку відправника."
             />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setAddDocumentNumbersDialogOpen(false);
            setAddDocumentNumbersText('');
            setCurrentAddSenderId(null);
          }} disabled={addingDocumentNumbers}>
            Скасувати
          </Button>
          <Button onClick={handleAddDocumentNumbers} variant="contained" disabled={addingDocumentNumbers}>
            {addingDocumentNumbers ? 'Додавання...' : 'Додати'}
          </Button>
        </DialogActions>
      </Dialog>
      
      {/* Діалог підтвердження архівування відправлення */}
      <Dialog
        open={archiveShipmentDialogOpen}
        onClose={() => {
          setArchiveShipmentDialogOpen(false);
          setShipmentToArchive(null);
        }}
      >
        <DialogTitle>Підтвердження архівування</DialogTitle>
        <DialogContent>
          <Typography>
            Ви впевнені, що хочете архівувати це відправлення? Архівовані відправлення не будуть оновлюватися при синхронізації.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setArchiveShipmentDialogOpen(false);
            setShipmentToArchive(null);
          }}>
            Скасувати
          </Button>
          <Button onClick={handleArchiveConfirm} color="warning" variant="contained">
            Архівувати
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог підтвердження видалення відправлення */}
      <Dialog
          open={deleteShipmentDialogOpen}
          onClose={() => {
            setDeleteShipmentDialogOpen(false);
            setShipmentToDelete(null);
          }}
        >
          <DialogTitle>Підтвердження видалення</DialogTitle>
          <DialogContent>
            <Typography>
              Ви впевнені, що хочете видалити це відправлення? Цю дію неможливо скасувати.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => {
              setDeleteShipmentDialogOpen(false);
              setShipmentToDelete(null);
            }}>
              Скасувати
            </Button>
            <Button onClick={handleDeleteShipmentConfirm} color="error" variant="contained">
              Видалити
            </Button>
          </DialogActions>
        </Dialog>
        
        {/* Діалог підтвердження видалення відправника */}
        <Dialog
          open={deleteSenderDialogOpen}
          onClose={() => {
            setDeleteSenderDialogOpen(false);
            setSenderToDelete(null);
          }}
        >
          <DialogTitle>Підтвердження видалення</DialogTitle>
          <DialogContent>
            <Typography>
              Ви впевнені, що хочете видалити цього відправника? Цю дію неможливо скасувати.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => {
              setDeleteSenderDialogOpen(false);
              setSenderToDelete(null);
            }}>
              Скасувати
            </Button>
            <Button onClick={handleDeleteSenderConfirm} color="error" variant="contained">
              Видалити
            </Button>
          </DialogActions>
        </Dialog>

      {/* Діалог повернення відправки */}
      <Dialog 
        open={returnDialogOpen} 
        onClose={(event, reason) => {
          // Не закривати при кліку поза межами вікна
          if (reason === 'backdropClick') {
            return;
          }
          handleCloseReturnDialog();
        }}
        maxWidth="md"
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          Створення заявки на повернення
          <IconButton
            size="small"
            onClick={handleCloseReturnDialog}
            sx={{ ml: 'auto' }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {shipmentForReturn && (
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Typography variant="body2" color="text.secondary">
                <strong>Номер ЕН:</strong> {shipmentForReturn.documentNumber}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <strong>Відправник:</strong> {shipmentForReturn.senderName}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <strong>Отримувач:</strong> {shipmentForReturn.recipientFullName || '-'}
              </Typography>

              {/* Товари в накладній */}
              <Box sx={{ mt: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 0.5 }}>
                  Товари в накладній:
                </Typography>
                {loadingReturnItems ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1 }}>
                    <CircularProgress size={16} sx={ANIMATIONS.fadeIn} />
                    <Typography variant="body2" color="text.secondary">
                      Завантаження товарів...
                    </Typography>
                  </Box>
                ) : returnOrderItems.length > 0 ? (
                  <TableContainer sx={{ maxHeight: 260 }}>
                    <Table size="small" stickyHeader>
                      <TableHead>
                        <TableRow sx={{ bgcolor: 'action.disabledBackground' }}>
                          <TableCell sx={{ fontWeight: 'bold' }}>Товар</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 'bold' }}>К-сть</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 'bold' }}>Ціна</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 'bold' }}>Сума</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {returnOrderItems.map((item, index) => {
                          const itemPrice = (item.price1 ?? item.price ?? 0) + (item.price2 ?? 0);
                          const itemQuantity = item.quantity || 0;
                          const itemTotal = itemPrice * itemQuantity;
                          const itemName = item.itemNumber
                            ? `${item.itemNumber} ${item.name || ''}`.trim()
                            : (item.name || '-');

                          return (
                            <TableRow key={index}>
                              <TableCell>
                                <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                                  {itemName}
                                </Typography>
                                {item.brandModel && (
                                  <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                                    {item.brandModel}
                                  </Typography>
                                )}
                              </TableCell>
                              <TableCell align="right">{itemQuantity}</TableCell>
                              <TableCell align="right">{formatNumber(itemPrice)} $</TableCell>
                              <TableCell align="right" sx={{ fontWeight: 'bold' }}>{formatNumber(itemTotal)} $</TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    {shipmentForReturn.cargoDescription || 'Інформація про товари відсутня'}
                  </Typography>
                )}
              </Box>

              <Divider sx={{ my: 2 }} />
              
              {checkingReturn ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2 }}>
                  <CircularProgress size={24} sx={ANIMATIONS.fadeIn} />
                  <Typography>Перевірка можливості повернення...</Typography>
                </Box>
              ) : returnCheckData ? (
                <>
                  <Typography variant="h6" sx={{ mb: 1 }}>
                    Дані для повернення:
                  </Typography>
                  <Box sx={{ bgcolor: 'background.default', p: 2, borderRadius: 1 }}>
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      <strong>Місто:</strong> {returnCheckData.City || '-'}
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      <strong>Контрагент:</strong> {returnCheckData.Counterparty || '-'}
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      <strong>Контактна особа:</strong> {returnCheckData.ContactPerson || '-'}
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      <strong>Телефон:</strong> {returnCheckData.Phone || '-'}
                    </Typography>
                  </Box>
                  
                  {/* Вибір адреси повернення */}
                  {returnCheckData.Ref ? (
                    <Box sx={{ mt: 2 }}>
                      <Stack spacing={2}>
                        {/* Використання адреси за замовчуванням */}
                        <Box sx={{ bgcolor: 'background.default', p: 2, borderRadius: 1, position: 'relative' }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <Box sx={{ flex: 1 }}>
                              <Typography variant="body2" sx={{ mb: 0.5 }}>
                                <strong>Адреса повернення:</strong>
                              </Typography>
                              <Typography variant="body2">
                                {showAddressSelection && selectedReturnAddress && selectedReturnAddress !== returnCheckData.Ref
                                  ? (warehouseOptions.find((w: any) => w.Ref === selectedReturnAddress)?.Description || selectedReturnAddress)
                                  : returnCheckData.Address || '-'}
                              </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', gap: 0.5, ml: 1 }}>
                              {/* Іконка скидання - показується після натискання на редагування, завжди активна */}
                              {showAddressSelection && (
                                <Tooltip title="Скинути до адреси за замовчуванням">
                                  <IconButton
                                    size="small"
                                    onClick={() => {
                                      setSelectedReturnAddress(returnCheckData.Ref);
                                      setSelectedCity(null);
                                      setWarehouseOptions([]);
                                      setShowAddressSelection(false); // Закриваємо режим редагування
                                    }}
                                    color="default"
                                  >
                                    <UndoIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              <Tooltip title={showAddressSelection ? "Закрити вибір адреси" : "Змінити адресу"}>
                                <IconButton
                                  size="small"
                                  onClick={() => {
                                    setShowAddressSelection(!showAddressSelection);
                                    if (!showAddressSelection) {
                                      setSelectedCity(null);
                                      setWarehouseOptions([]);
                                      setSelectedReturnAddress('');
                                    } else {
                                      setSelectedReturnAddress(returnCheckData.Ref);
                                    }
                                  }}
                                  color={showAddressSelection ? 'primary' : 'default'}
                                >
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Box>
                          </Box>
                        </Box>
                        
                        {/* Вибір міста та відділення */}
                        {showAddressSelection && (
                          <>
                            <Autocomplete
                              freeSolo
                              fullWidth
                              options={cityOptions}
                              value={selectedCity}
                              onChange={(_, newValue) => {
                                setSelectedCity(newValue);
                                setWarehouseOptions([]);
                                setSelectedReturnAddress('');
                                // Завантажуємо відділення для вибраного міста
                                if (newValue && typeof newValue === 'object' && 'Ref' in newValue && shipmentForReturn) {
                                  loadWarehouses(shipmentForReturn.senderId, newValue.Ref, '');
                                }
                              }}
                              onInputChange={async (_, newInputValue) => {
                                if (newInputValue && newInputValue.length >= 2 && shipmentForReturn) {
                                  setLoadingCities(true);
                                  try {
                                    const response = await fetch('/api/np-return/search-cities', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({
                                        senderId: shipmentForReturn.senderId,
                                        searchQuery: newInputValue
                                      })
                                    });
                                    
                                    if (response.ok) {
                                      const data = await response.json();
                                      if (data.success && data.data) {
                                        setCityOptions(data.data);
                                      }
                                    }
                                  } catch (error) {
                                    // Помилка пошуку міст
                                  } finally {
                                    setLoadingCities(false);
                                  }
                                }
                              }}
                              getOptionLabel={(option) => {
                                if (typeof option === 'string') return option;
                                return option.Description || option.DescriptionRu || option.DescriptionEn || '';
                              }}
                              isOptionEqualToValue={(option, value) => {
                                if (typeof option === 'string' || typeof value === 'string') return option === value;
                                return option.Ref === value.Ref;
                              }}
                              renderInput={(params) => (
                                <TextField
                                  {...params}
                                  label="Місто"
                                  placeholder="Введіть назву міста..."
                                />
                              )}
                              loading={loadingCities}
                              loadingText="Пошук міст..."
                              noOptionsText="Міста не знайдено"
                            />
                            
                            {/* Вибір відділення */}
                            {selectedCity && typeof selectedCity === 'object' && 'Ref' in selectedCity && (
                              <Autocomplete
                                freeSolo
                                fullWidth
                                options={warehouseOptions}
                                value={warehouseOptions.find((w: any) => w.Ref === selectedReturnAddress) || null}
                                onChange={(_, newValue) => {
                                  if (newValue && typeof newValue === 'object' && 'Ref' in newValue) {
                                    setSelectedReturnAddress(newValue.Ref);
                                  } else if (typeof newValue === 'string' && newValue.length === 36) {
                                    // Якщо введено Ref відділення вручну
                                    setSelectedReturnAddress(newValue);
                                  }
                                }}
                                onInputChange={async (_, newInputValue) => {
                                  if (newInputValue && newInputValue.length >= 1 && selectedCity && typeof selectedCity === 'object' && 'Ref' in selectedCity && shipmentForReturn) {
                                    loadWarehouses(shipmentForReturn.senderId, selectedCity.Ref, newInputValue);
                                  }
                                }}
                                getOptionLabel={(option) => {
                                  if (typeof option === 'string') return option;
                                  return option.Description || option.DescriptionRu || option.DescriptionEn || '';
                                }}
                                isOptionEqualToValue={(option, value) => {
                                  if (typeof option === 'string' || typeof value === 'string') return option === value;
                                  return option.Ref === value.Ref;
                                }}
                                renderInput={(params) => (
                                  <TextField
                                    {...params}
                                    label="Відділення"
                                    placeholder="Оберіть відділення"                                
                                  />
                                )}
                                loading={loadingWarehouses}
                                loadingText="Пошук відділень..."
                                noOptionsText="Відділення не знайдено"
                              />
                            )}
                          </>
                        )}
                        
                        {/* Розрахунок вартості повернення */}
                        {(selectedReturnAddress || returnCheckData?.Ref) && (
                          <Box sx={{ mt: 2 }}>
                            <Button
                              variant="outlined"
                              fullWidth
                              onClick={handleCalculateReturnPrice}
                              disabled={loadingPrice || creatingReturn}
                              startIcon={loadingPrice ? <CircularProgress size={16} sx={ANIMATIONS.spin} /> : <BarChartIcon />}
                            >
                              {loadingPrice ? 'Розрахунок...' : 'Розрахувати вартість повернення'}
                            </Button>
                            
                            {returnPrice && (
                              <Box sx={{ mt: 2, bgcolor: 'background.default', p: 2, borderRadius: 1 }}>
                                <Typography variant="h6" sx={{ mb: 1 }}>
                                  Вартість повернення:
                                </Typography>
                                {returnPrice.TCost !== null && returnPrice.TCost !== undefined && (
                                  <Typography variant="body1" sx={{ mb: 1, fontWeight: 'bold', fontSize: '1.2rem' }}>
                                    <strong>Загальна вартість:</strong> {formatNumber(returnPrice.TCost)} грн
                                  </Typography>
                                )}
                                {returnPrice.Cost !== null && returnPrice.Cost !== undefined && returnPrice.Cost !== returnPrice.TCost && (
                                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                                    <strong>Вартість:</strong> {formatNumber(returnPrice.Cost)} грн
                                  </Typography>
                                )}
                                {returnPrice.CostRedelivery !== null && returnPrice.CostRedelivery !== undefined && (
                                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                                    <strong>Вартість переадресації:</strong> {formatNumber(returnPrice.CostRedelivery)} грн
                                  </Typography>
                                )}
                                {returnPrice.Services && returnPrice.Services.length > 0 && (
                                  <Box sx={{ mt: 1 }}>
                                    <Typography variant="body2" sx={{ mb: 0.5, fontWeight: 'bold' }}>
                                      Послуги:
                                    </Typography>
                                    {returnPrice.Services.map((service: any, index: number) => (
                                      <Typography key={index} variant="body2" sx={{ ml: 2, mb: 0.5 }}>
                                        {service.Service || service.Name || 'Послуга'}: {formatNumber(service.Cost || 0)} грн
                                      </Typography>
                                    ))}
                                  </Box>
                                )}
                                {returnPrice.ScheduledDeliveryDate && (
                                  <Typography variant="body2" sx={{ mt: 1, fontStyle: 'italic' }}>
                                    Запланована дата доставки: {formatDate(returnPrice.ScheduledDeliveryDate)}
                                  </Typography>
                                )}
                              </Box>
                            )}
                          </Box>
                        )}
                      </Stack>
                    </Box>
                  ) : (
                    <Alert severity="warning" sx={{ mt: 2 }}>
                      Адреса повернення не знайдена. Неможливо створити заявку на повернення.
                    </Alert>
                  )}
                </>
              ) : (
                <Alert severity="error">
                  Не вдалося отримати дані для повернення. Можливо вже створено заявку на повернення.
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {(selectedReturnAddress || returnCheckData?.Ref) && (userPermissions?.shipmentsEdit || userPermissions?.shipments) && (
            <Button 
              onClick={handleCreateReturn} 
              variant="contained"
              disabled={creatingReturn || loadingAddresses || loadingCities || loadingWarehouses}
              startIcon={creatingReturn ? <CircularProgress size={16} sx={ANIMATIONS.spin} /> : <KeyboardReturnIcon />}
            >
              {creatingReturn ? 'Створення...' : 'Повернути'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Діалог товарів замовлення */}
      <Dialog
        open={orderItemsDialogOpen}
        onClose={() => {}}
        maxWidth="lg"
        PaperProps={{
          sx: {
            borderRadius: 2,
            m: 1
          }
        }}
      >
        <DialogTitle sx={{
          pb: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <Typography variant="h6" component="div">
            Замовлення {selectedOrderNumber}
          </Typography>
          <IconButton
            size="small"
            onClick={() => setOrderItemsDialogOpen(false)}
            sx={{
              bgcolor: 'action.disabledBackground',
              '&:hover': {
                bgcolor: 'action.hover'
              }
            }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: isMobile ? 2 : 3 }}>
          {loadingOrderItems ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress sx={ANIMATIONS.fadeIn} />
            </Box>
          ) : orderItems.length > 0 ? (
            <Box>
              {/* Десктопна версія - таблиця */}
              {!isMobile ? (
                <Box>
                  <Table size="small" sx={{ mt: 1 }}>
                    <TableHead>
                      <TableRow sx={{ bgcolor: 'action.disabledBackground' }}>
                        <TableCell sx={{ fontWeight: 'bold' }}>Назва</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 'bold' }}>Сума</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {orderItems.map((item, index) => {
                        const price1 = item.price1 ?? item.price ?? 0;
                        const price2 = item.price2 ?? 0;
                        const itemPrice = price1 + price2;
                        const itemQuantity = item.quantity || 0;
                        const itemTotal = itemPrice * itemQuantity;
                        
                        // Формуємо назву з номером товару
                        const itemName = item.itemNumber 
                          ? `${item.itemNumber} ${item.name || ''}`.trim()
                          : (item.name || '-');
                        
                        return (
                          <TableRow 
                            key={index}
                            sx={{ 
                              '&:hover': { bgcolor: 'action.hover' },
                              '&:last-child td': { borderBottom: 0 }
                            }}
                          >
                            <TableCell>
                              <Box>
                                <Typography 
                                  variant="body2" 
                                  sx={{ 
                                    fontWeight: 'medium',
                                    fontSize: '0.875rem',
                                    mb: 0.5
                                  }}
                                >
                                  {itemName}
                                </Typography>
                                {item.brandModel && (
                                  <Typography 
                                    variant="body2" 
                                    sx={{ 
                                      color: 'text.secondary',
                                      fontSize: '0.7rem'
                                    }}
                                  >
                                    {item.brandModel}
                                  </Typography>
                                )}
                              </Box>
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold', color: 'primary.main', fontSize: '0.875rem' }}>
                              {formatNumber(itemTotal)} $
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  
                  {/* Загальна сума */}
                  <Box sx={{ 
                    mt: 2, 
                    display: 'flex',
                    justifyContent: 'flex-end'
                  }}>
                    <Box sx={{ 
                      p: 1.5, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), 
                      borderRadius: 1,
                      border: '2px solid',
                      borderColor: 'primary.main',
                      display: 'inline-flex',
                      gap: 2,
                      alignItems: 'center'
                    }}>
                      <Typography variant="body2" sx={{ fontWeight: 'bold', fontSize: '0.875rem' }}>
                        Сума:
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 'bold', color: 'primary.main', fontSize: '1rem' }}>
                        {formatNumber(orderItems.reduce((sum, item) => {
                          const price1 = item.price1 ?? item.price ?? 0;
                          const price2 = item.price2 ?? 0;
                          return sum + (price1 + price2) * (item.quantity || 0);
                        }, 0))} $
                      </Typography>
                    </Box>
                  </Box>
                </Box>
              ) : (
                /* Мобільна версія - картки */
                <Stack spacing={2} sx={{ mt: 1 }}>
                  {orderItems.map((item, index) => {
                    const price1 = item.price1 ?? item.price ?? 0;
                    const price2 = item.price2 ?? 0;
                    const itemPrice = price1 + price2;
                    const itemQuantity = item.quantity || 0;
                    const itemTotal = itemPrice * itemQuantity;
                    
                    // Формуємо назву з номером товару
                    const itemName = item.itemNumber 
                      ? `${item.itemNumber} ${item.name || ''}`.trim()
                      : (item.name || '-');
                    
                    return (
                      <Card 
                        key={index} 
                        variant="outlined"
                        sx={{
                          borderRadius: 2,
                          '&:hover': {
                            boxShadow: 2
                          }
                        }}
                      >
                        <CardContent sx={{ p: 1.5 }}>
                          {/* Назва товару */}
                          <Box sx={{ mb: 0.5 }}>
                            <Typography 
                              variant="body2" 
                              sx={{ 
                                fontWeight: 'medium',
                                fontSize: '0.875rem',
                                lineHeight: 1.4
                              }}
                            >
                              {itemName}
                            </Typography>
                          </Box>
                          
                          {/* Марка/модель зліва та ціна справа */}
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            {item.brandModel && (
                              <Typography 
                                variant="body2" 
                                sx={{ 
                                  color: 'text.secondary',
                                  fontSize: '0.7rem'
                                }}
                              >
                                {item.brandModel}
                              </Typography>
                            )}
                            <Box sx={{ textAlign: 'right', ml: 'auto' }}>
                              <Typography 
                                variant="body2" 
                                sx={{ 
                                  fontWeight: 'bold',
                                  color: 'primary.main',
                                  fontSize: '0.875rem'
                                }}
                              >
                                {formatNumber(itemTotal)} $
                              </Typography>
                            </Box>
                          </Box>
                        </CardContent>
                      </Card>
                    );
                  })}
                  
                  {/* Загальна сума */}
                  <Box sx={{ 
                    mt: 2, 
                    display: 'flex',
                    justifyContent: 'flex-end'
                  }}>
                    <Card 
                      variant="outlined" 
                      sx={{ 
                        bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), 
                        borderRadius: 2,
                        border: '2px solid',
                        borderColor: 'primary.main',
                        display: 'inline-block'
                      }}
                    >
                      <CardContent sx={{ p: 1.5 }}>
                        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                          <Typography variant="body2" sx={{ fontWeight: 'bold', fontSize: '0.875rem' }}>
                            Сума:
                          </Typography>
                          <Typography variant="body1" sx={{ fontWeight: 'bold', color: 'primary.main', fontSize: '1rem' }}>
                            {formatNumber(orderItems.reduce((sum, item) => {
                              const price1 = item.price1 ?? item.price ?? 0;
                              const price2 = item.price2 ?? 0;
                              return sum + (price1 + price2) * (item.quantity || 0);
                            }, 0))} $
                          </Typography>
                        </Box>
                      </CardContent>
                    </Card>
                  </Box>
                </Stack>
              )}
            </Box>
          ) : (
            <Box sx={{ textAlign: 'center', py: 4 }}>
              <Typography color="text.secondary">
                Товари не знайдено
              </Typography>
            </Box>
          )}
        </DialogContent>
      </Dialog>
        
      {/* Діалог звіту */}
      <Dialog 
        open={reportDialogOpen} 
        onClose={(event, reason) => {
          // Закриваємо тільки через хрестик (reason = 'escapeKeyDown' або 'backdropClick')
          // Але не закриваємо при кліку на backdrop
          if (reason === 'escapeKeyDown') {
            setReportDialogOpen(false);
          }
        }}
        maxWidth="lg"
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
            Звіт по відправках
            {(reportDateRange.start || reportDateRange.end) && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {reportDateRange.start && formatDate(new Date(reportDateRange.start), { day: 'numeric', month: 'short', year: 'numeric' })}
                {reportDateRange.start && reportDateRange.end && ' - '}
                {reportDateRange.end && formatDate(new Date(reportDateRange.end), { day: 'numeric', month: 'short', year: 'numeric' })}
              </Typography>
            )}
          </Typography>
          <IconButton 
            onClick={() => setReportDialogOpen(false)}
            size="small"
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        
        {/* Фільтр дат для звіту */}
        <Box sx={{ px: 3, py: 2, bgcolor: 'action.disabledBackground', borderBottom: '1px solid', borderColor: 'divider' }}>
          {/* Перемикач режиму фільтрації та елементи керування */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 2 }}>
            <ToggleButtonGroup
              value={filterMode}
              exclusive
              onChange={(_, newMode) => newMode && setFilterMode(newMode)}
              size="small"
            >
              <ToggleButton value="month">Місяць/Рік</ToggleButton>
              <ToggleButton value="range">Діапазон дат</ToggleButton>
            </ToggleButtonGroup>
            
            {filterMode === 'month' && (
              <>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                  <InputLabel>Рік</InputLabel>
                  <Select
                    value={new Date(reportDateRange.start).getFullYear()}
                    onChange={(e) => {
                      const year = e.target.value as number;
                      const month = new Date(reportDateRange.start).getMonth();
                      handleMonthYearChange(year, month);
                    }}
                    label="Рік"
                  >
                    {getAvailableYears().map(year => (
                      <MenuItem key={year} value={year}>
                        {year}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                
                <FormControl size="small" sx={{ minWidth: 140 }}>
                  <InputLabel>Місяць</InputLabel>
                  <Select
                    value={new Date(reportDateRange.start).getMonth()}
                    onChange={(e) => {
                      const month = e.target.value as number;
                      const year = new Date(reportDateRange.start).getFullYear();
                      handleMonthYearChange(year, month);
                    }}
                    label="Місяць"
                  >
                    {['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 
                      'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'].map((month, index) => (
                      <MenuItem key={index} value={index}>
                        {month}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    variant="outlined"
                    onClick={() => {
                      const now = new Date();
                      handleMonthYearChange(now.getFullYear(), now.getMonth());
                      loadReportData();
                    }}
                    size="small"
                  >
                    Поточний місяць
                  </Button>
                  <Button
                    variant="contained"
                    onClick={loadReportData}
                    size="small"
                    disabled={loadingReport}
                    startIcon={<RefreshIcon />}
                  >
                    Оновити
                  </Button>
                </Box>
              </>
            )}
            
            {filterMode === 'range' && (
              <>
                <TextField
                  label="Дата початку"
                  type="date"
                  value={reportDateRange.start}
                  onChange={(e) => setReportDateRange(prev => ({ ...prev, start: e.target.value }))}
                  size="small"
                  sx={{ minWidth: 160 }}
                  InputLabelProps={{ shrink: true }}
                />
                
                <TextField
                  label="Дата кінця"
                  type="date"
                  value={reportDateRange.end}
                  onChange={(e) => setReportDateRange(prev => ({ ...prev, end: e.target.value }))}
                  size="small"
                  sx={{ minWidth: 160 }}
                  InputLabelProps={{ shrink: true }}
                />
                
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    variant="outlined"
                    onClick={() => {
                      const now = new Date();
                      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
                      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                      
                      const formatDateLocal = (date: Date) => {
                        const year = date.getFullYear();
                        const month = String(date.getMonth() + 1).padStart(2, '0');
                        const day = String(date.getDate()).padStart(2, '0');
                        return `${year}-${month}-${day}`;
                      };
                      
                      setReportDateRange({
                        start: formatDateLocal(firstDay),
                        end: formatDateLocal(lastDay)
                      });
                      // useEffect автоматично завантажить дані
                    }}
                    size="small"
                  >
                    Поточний місяць
                  </Button>
                  <Button
                    variant="contained"
                    onClick={loadReportData}
                    size="small"
                    disabled={loadingReport}
                    startIcon={<RefreshIcon />}
                  >
                    Оновити
                  </Button>
                </Box>
              </>
            )}
          </Box>
        </Box>
        
        <DialogContent sx={{ p: 3 }}>
          {loadingReport ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8 }}>
              <CircularProgress 
                size={60} 
                sx={ANIMATIONS.fadeIn}
              />
              <Typography sx={{ ml: 2, ...ANIMATIONS.fadeIn }}>Завантаження даних звіту...</Typography>
            </Box>
          ) : reportData && Object.keys(reportData).length > 0 ? (
            <Box>
              {/* Загальний підсумок */}
              <Card sx={{ mb: 3, bgcolor: 'primary.50', border: '2px solid', borderColor: 'primary.main' }}>
                <CardContent sx={{ p: 2 }}>
                  <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2, color: 'primary.main' }}>
                    Загальний підсумок
                  </Typography>
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={4}>
                      <Box sx={{ textAlign: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                          Всього відправок
                        </Typography>
                        <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                          {Object.values(reportData).reduce((total: number, dateData: any) => 
                            total + Object.values(dateData).reduce((dayTotal: number, senderData: any) => 
                              dayTotal + senderData.shipments, 0), 0
                          )}
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <Box sx={{ textAlign: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                          Відправок на суму
                        </Typography>
                        <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'success.main' }}>
                          {formatNumber(Object.values(reportData).reduce((total: number, dateData: any) => 
                            total + Object.values(dateData).reduce((dayTotal: number, senderData: any) => 
                              dayTotal + senderData.declaredValue, 0), 0
                          ))} грн
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <Box sx={{ textAlign: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                          Переказів отримано на суму
                        </Typography>
                        <Typography variant="h5" sx={{ fontWeight: 'bold', color: 'info.main' }}>
                          {formatNumber(Object.values(reportData).reduce((total: number, dateData: any) => 
                            total + Object.values(dateData).reduce((dayTotal: number, senderData: any) => 
                              dayTotal + senderData.moneyTransfer, 0), 0
                          ))} грн
                        </Typography>
                      </Box>
                    </Grid>
                    
                    {/* Рядки даних по відправниках */}
                    {(() => {
                      // Обчислюємо загальні суми по кожному відправнику
                      const senderTotals: { [senderName: string]: { shipments: number; declaredValue: number; moneyTransfer: number } } = {};
                      
                      Object.values(reportData).forEach(dateData => {
                        Object.entries(dateData).forEach(([senderName, senderData]) => {
                          if (!senderTotals[senderName]) {
                            senderTotals[senderName] = {
                              shipments: 0,
                              declaredValue: 0,
                              moneyTransfer: 0
                            };
                          }
                          senderTotals[senderName].shipments += senderData.shipments;
                          senderTotals[senderName].declaredValue += senderData.declaredValue;
                          senderTotals[senderName].moneyTransfer += senderData.moneyTransfer;
                        });
                      });
                      
                      return Object.entries(senderTotals).map(([senderName, totals]) => (
                        <Grid item xs={12} key={senderName}>
                          <Box sx={{ 
                            display: 'flex', 
                            justifyContent: 'space-between', 
                            alignItems: 'center',
                            p: 1.5,
                            bgcolor: 'background.paper',
                            borderRadius: 1,
                            border: '1px solid',
                            borderColor: 'action.hover',
                            '&:hover': {
                              bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50')
                            },
                            fontSize: '0.875rem'
                          }}>
                            <Typography variant="body2" sx={{ width: '25%', fontWeight: 'bold', color: 'primary.main' }}>
                              {senderName}
                            </Typography>
                            <Typography variant="body2" component="div" sx={{ width: '25%', textAlign: 'center' }}>
                              <Chip 
                                label={totals.shipments} 
                                size="small" 
                                color="primary" 
                                variant="outlined"
                                onClick={() => loadShipmentDetails(senderName)}
                                sx={{ 
                                  cursor: totals.shipments > 0 ? 'pointer' : 'default',
                                  '&:hover': totals.shipments > 0 ? {
                                    backgroundColor: 'primary.light',
                                    transform: 'scale(1.05)'
                                  } : {},
                                  transition: 'all 0.2s ease-in-out'
                                }}
                              />
                            </Typography>
                            <Typography variant="body2" sx={{ width: '25%', textAlign: 'center', color: 'success.main', fontWeight: 'bold' }}>
                              {formatNumber(totals.declaredValue)} грн
                            </Typography>
                            <Typography variant="body2" sx={{ width: '25%', textAlign: 'center', color: 'info.main', fontWeight: 'bold' }}>
                              {formatNumber(totals.moneyTransfer)} грн
                            </Typography>
                          </Box>
                        </Grid>
                      ));
                    })()}
                  </Grid>
                </CardContent>
              </Card>

              {/* Детальні дані по датах */}
              {Object.entries(reportData)
                .sort(([dateKeyA, sendersA], [dateKeyB, sendersB]) => {
                  // Спочатку намагаємося отримати originalDate з даних
                  const originalDateA = Object.values(sendersA)[0]?.originalDate;
                  const originalDateB = Object.values(sendersB)[0]?.originalDate;
                  
                  // Якщо originalDate є, використовуємо його
                  if (originalDateA && originalDateB) {
                    const dateA = originalDateA instanceof Date ? originalDateA : new Date(originalDateA);
                    const dateB = originalDateB instanceof Date ? originalDateB : new Date(originalDateB);
                    return dateB.getTime() - dateA.getTime();
                  }
                  
                  // Якщо originalDate немає, парсимо дату з ключа (напр. "2 лютого 2026 р.")
                  const parseDateFromKey = (dateKey: string) => {
                    const parts = dateKey.split(' ');
                    if (parts.length >= 3) {
                      const day = parseInt(parts[0]);
                      const monthNames = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 
                                        'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
                      const month = monthNames.indexOf(parts[1]);
                      const year = parseInt(parts[2]);
                      if (!isNaN(day) && month >= 0 && !isNaN(year)) {
                        return new Date(year, month, day);
                      }
                    }
                    return new Date(0); // Якщо не вдалося розпарсити
                  };
                  
                  const dateA = parseDateFromKey(dateKeyA);
                  const dateB = parseDateFromKey(dateKeyB);
                  
                  // Сортування дат від новіших до старіших
                  return dateB.getTime() - dateA.getTime();
                })
                .map(([dateKeyA, sendersData]) => (
                <Card key={dateKeyA} sx={{ mb: 2 }}>
                  <CardContent sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 2, color: 'primary.main' }}>
                        {dateKeyA}
                      </Typography>
                      <IconButton 
                        size="small"
                        onClick={() => toggleDateExpansion(dateKeyA)}
                        sx={{ 
                          transform: expandedDates.has(dateKeyA) ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s ease-in-out'
                        }}
                      >
                        {expandedDates.has(dateKeyA) ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                      </IconButton>
                    </Box>
                    
                    {/* Підсумок за день */}
                    <Box sx={{ 
                      mb: 2, 
                      p: 1.5, 
                      bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), 
                      borderRadius: 2,
                      border: '1px solid',
                      borderColor: 'action.hover'
                    }}>
                      <Grid container spacing={2}>
                        <Grid item xs={6} md={4}>
                          <Typography variant="body2" color="text.secondary">
                            Відправок за день:
                          </Typography>
                          <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                            {Object.values(sendersData as any).reduce((total: number, sender: any) => 
                              total + sender.shipments, 0)}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} md={4}>
                          <Typography variant="body2" color="text.secondary">
                            Відправок на суму:
                          </Typography>
                          <Typography variant="body1" sx={{ fontWeight: 'bold', color: 'success.main' }}>
                            {formatNumber(Object.values(sendersData as any).reduce((total: number, sender: any) => 
                              total + sender.declaredValue, 0))} грн
                          </Typography>
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <Typography variant="body2" color="text.secondary">
                            Переказів отримано на суму:
                          </Typography>
                          <Typography variant="body1" sx={{ fontWeight: 'bold', color: 'info.main' }}>
                            {formatNumber(Object.values(sendersData as any).reduce((total: number, sender: any) => 
                              total + sender.moneyTransfer, 0))} грн
                          </Typography>
                        </Grid>
                      </Grid>
                    </Box>
                    
                    {/* Деталі по відправниках */}
                    <TableContainer>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 'bold' }}>Відправник</TableCell>
                            <TableCell align="center" sx={{ fontWeight: 'bold' }}>Кількість</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>Відправок на суму</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 'bold' }}>Переказів отримано на суму</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {Object.entries(sendersData).map(([senderName, data]: [string, any]) => (
                            <TableRow key={senderName} hover>
                              <TableCell sx={{ fontWeight: 'medium' }}>
                                {senderName}
                              </TableCell>
                              <TableCell align="center">
                                <Chip 
                                  label={data.shipments} 
                                  size="small" 
                                  color="primary" 
                                  variant="outlined"
                                  onClick={() => {
                                    loadShipmentDetails(senderName, dateKeyA);
                                  }} 
                                  sx={{ 
                                    cursor: data.shipments > 0 ? 'pointer' : 'default',
                                    '&:hover': data.shipments > 0 ? {
                                      backgroundColor: 'primary.light',
                                      transform: 'scale(1.05)'
                                    } : {},
                                    transition: 'all 0.2s ease-in-out'
                                  }}
                                />
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 'bold', color: 'success.main' }}>
                                {formatNumber(data.declaredValue)} грн
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 'bold', color: 'info.main' }}>
                                {formatNumber(data.moneyTransfer)} грн
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </CardContent>
                </Card>
              ))}
            </Box>
          ) : (
            <Box sx={{ textAlign: 'center', py: 8 }}>
              <Typography color="text.secondary" variant="h6">
                {Object.keys(reportData).length === 0 
                  ? 'Дані за обраний період відсутні' 
                  : 'Спробуйте змінити період або скинути фільтри'}
              </Typography>
              {Object.keys(reportData).length === 0 && (reportDateRange.start || reportDateRange.end) && (
                <Button 
                  variant="outlined" 
                  sx={{ mt: 2 }}
                  onClick={() => {
                    const now = new Date();
                    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
                    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                    
                    const formatDateLocal = (date: Date) => {
                      const year = date.getFullYear();
                      const month = String(date.getMonth() + 1).padStart(2, '0');
                      const day = String(date.getDate()).padStart(2, '0');
                      return `${year}-${month}-${day}`;
                    };
                    
                    setReportDateRange({
                      start: formatDateLocal(firstDay),
                      end: formatDateLocal(lastDay)
                    });
                    // useEffect автоматично завантажить дані
                  }}
                >
                  Поточний місяць
                </Button>
              )}
            </Box>
          )}
        </DialogContent>
      </Dialog>
        
      {/* Діалог деталей відправок */}
      <Dialog 
        open={shipmentDetailsDialog.open}
        onClose={() => setShipmentDetailsDialog({ open: false, senderName: '', shipments: [] })}
        maxWidth="xl"
        fullWidth
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '1.25rem', fontWeight: 600 }}>
            Деталі відправок: {shipmentDetailsDialog.senderName}
          </span>
          <IconButton 
            onClick={() => setShipmentDetailsDialog({ open: false, senderName: '', shipments: [] })}
            size="small"
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <TableContainer>
            <Table size="small" sx={{ '& .MuiTableCell-root': { whiteSpace: 'nowrap' } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Номер</TableCell>
                  <TableCell>Статус</TableCell>
                  <TableCell align="right">Оголошена вартість</TableCell>
                  <TableCell align="right">Переказ</TableCell>
                  <TableCell>Дата</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shipmentDetailsDialog.shipments.map((shipment: any) => (
                  <TableRow key={shipment._id} hover>
                    <TableCell>
                      <Typography
                        variant="body2"
                        onClick={() => {
                          setSelectedShipment(shipment);
                          setShipmentDetailsOpen(true);
                        }}
                        sx={{
                          cursor: 'pointer',
                          '&:hover': {
                            bgcolor: 'action.hover',
                            borderRadius: 1
                          }
                        }}
                      >
                        {formatDocumentNumber(shipment.documentNumber)}
                      </Typography>
                    </TableCell>
                    <TableCell>{shipment.status}</TableCell>
                    <TableCell align="right">{formatNumber(shipment.announcedPrice)} грн</TableCell>
                    <TableCell align="right">
                    {formatNumber(
                      shipment.redeliverySum !== undefined && shipment.redeliverySum !== null && shipment.redeliverySum !== 0
                        ? shipment.redeliverySum
                        : shipment.afterpaymentOnGoodsCost !== undefined && shipment.afterpaymentOnGoodsCost !== null && shipment.afterpaymentOnGoodsCost !== 0
                          ? shipment.afterpaymentOnGoodsCost
                          : 0
                    )} грн
                  </TableCell>
                    <TableCell>{formatDate(new Date(shipment.dateCreated), { day: 'numeric', month: 'short', year: 'numeric' })}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShipmentDetailsDialog({ open: false, senderName: '', shipments: [] })}>
            Закрити
          </Button>
        </DialogActions>
      </Dialog>
        
      <ScrollToTop />
      </Container>
    </>
    </ErrorBoundary>
  );
}

