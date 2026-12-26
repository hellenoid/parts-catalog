'use client';

import React, { useState, useEffect, useRef, useLayoutEffect, useCallback, useMemo } from 'react';
import VirtualizedTable from '../components/VirtualizedTable';
import { useRouter } from 'next/navigation';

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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  IconButton,
  CircularProgress,
  Tooltip,
  Stack,
  InputAdornment,
  useMediaQuery,
  useTheme,
  Checkbox,
  FormControlLabel,
  Autocomplete,
  Tabs,
  Tab,
  RadioGroup,
  Radio,
  Menu,
  Divider,
  Skeleton,
  NoSsr
} from '@mui/material';
import {
  AttachMoney as MoneyIcon,
  Add as AddIcon,
  Refresh as RefreshIcon,
  Assessment as AssessmentIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Undo as UndoIcon,
  Search as SearchIcon,
  Clear as ClearIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Pending as PendingIcon,
  CalendarToday as CalendarTodayIcon,
  Close as CloseIcon,
  HelpOutline as HelpOutlineIcon,
  Info as InfoIcon,
  History as HistoryIcon,
  Description as DescriptionIcon,
  Remove as RemoveIcon,
  LocalShipping as LocalShippingIcon,
  Inventory as InventoryIcon,
  Tune as TuneIcon,
  MoreVert as MoreVertIcon,
  SmartToy as SmartToyIcon,
  SwapHoriz as SwapHorizIcon,
  ExpandMore as ExpandMoreIcon
} from '@mui/icons-material';
import ContextMenu from '../../components/ui/ContextMenu';
import { useAuth } from '../hooks/useAuth';
import ErrorBoundary from '../components/ErrorBoundary';
import { useNotificationContext } from '../contexts/NotificationContext';
import ScrollToTop from '../components/ScrollToTop';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatDate } from '../lib/date-utils';
import { getPartDisplayName, getPartConditionSuffix, normalizeFirstLetter } from '../lib/part-display-name';
import { notifySalePayrollUpdated } from '@/lib/payroll-events';
import { resolveUserRoles, isSuperadminRole } from '@/lib/user-roles';
import SalesReportModal from '../reports/sales/SalesReportModal';

// Універсальна функція для нормалізації ID до рядка
const normalizeId = (id: any): string => {
  if (id && typeof id === 'object' && id !== null && 'toString' in id && typeof (id as any).toString === 'function') {
    return (id as any).toString();
  } else {
    return String(id);
  }
};

// Функція для додавання міток China до назви та моделі авто
const addChinaLabels = (name: string, brandModel: string, manufacturer?: string): { name: string; brandModel: string } => {
  // Нормалізуємо першу букву
  const lowerName = normalizeFirstLetter(name);
  
  if (manufacturer === 'China') {
    return {
      name: `${lowerName} (china)`,
      brandModel: `${brandModel} (Китай)`
    };
  }
  return { name: lowerName, brandModel };
};

// Назва запчастини для продажу з урахуванням оцінки стану: "назва (має дефекти)"
const getPartNameWithCondition = (part: any): string =>
  `${getPartDisplayName(part)} ${getPartConditionSuffix(part)}`.trim();

// Утиліта для генерації стабільних ID без Date.now() та Math.random()
let idCounter = 0;
const generateStableId = (prefix: string = 'id'): string => {
  return `${prefix}-${++idCounter}`;
};

const getPaymentAmountInputValue = (
  fieldKey: string,
  amount: number | null | undefined,
  focusedField: string | null
): string | number => {
  if (amount === null || amount === undefined) {
    return focusedField === fieldKey ? '' : '';
  }

  if (focusedField === fieldKey && amount === 0) {
    return '';
  }

  return amount;
};

const parsePaymentAmountInput = (inputValue: string): number => {
  if (inputValue === '' || inputValue === null) {
    return 0;
  }

  return parseFloat(inputValue) || 0;
};

const PaymentAmountFillIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 32 32"
    fill="none"
    stroke="#475569"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeMiterlimit="10"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M3 9h26v14H3z" />
    <circle cx="16" cy="16" r="4" />
    <path d="M7 9c0 2.2-1.8 4-4 4m0 6c2.2 0 4 1.8 4 4M25 9c0 2.2 1.8 4 4 4m0 6c-2.2 0-4 1.8-4 4" />
  </svg>
);

const highlightPaymentAmounts = (text: string): React.ReactNode => {
  const amountPattern = /(\$\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:грн|\$)?)/g;

  return text.split(amountPattern).map((part, index) => {
    const isAmount = /^\$?\d/.test(part.trim());

    return (
      <React.Fragment key={index}>
        {isAmount ? (
          <Box
            component="span"
            sx={{
              fontWeight: 700,
              color: 'warning.dark',
              bgcolor: 'rgba(245, 124, 0, 0.12)',
              px: 0.5,
              borderRadius: 0.5
            }}
          >
            {part}
          </Box>
        ) : (
          part
        )}
      </React.Fragment>
    );
  });
};

type PaymentInfoSnapshot = {
  types: Array<'cod' | 'fop' | 'transfer' | 'cash' | 'noPayment'>;
  prepaymentAmount?: number;
  prepaymentSource?: 'fop' | 'transfer';
  prepaymentSenderId?: string;
  prepaymentSenderName?: string;
  controlAmount?: number;
  fopSenderId?: string;
  fopSenderName?: string;
  fopAmount?: number;
  paidAt?: string;
  codSenderName?: string;
  cashAmountUAH?: number;
  cashAmountUSD?: number;
  transferAmount?: number;
  cashCurrency?: 'USD' | 'UAH';
};

const normalizeSaleDateForCompare = (saleDate: string | undefined | null): string => {
  if (!saleDate) return '';
  const trimmed = String(saleDate).trim();
  const dateOnly = trimmed.includes('T') ? trimmed.split('T')[0] : trimmed.split(' ')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return dateOnly;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
  return trimmed;
};

const getLocalDateBoundaryIso = (dateValue: string, endOfDay: boolean): string | null => {
  const [year, month, day] = dateValue.split('-').map(Number);
  if (!year || !month || !day) return null;

  const boundary = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);

  return Number.isNaN(boundary.getTime()) ? null : boundary.toISOString();
};

const appendSaleDateFilters = (
  params: URLSearchParams,
  dateFromFilter: string,
  dateToFilter: string
) => {
  const startDate = dateFromFilter ? getLocalDateBoundaryIso(dateFromFilter, false) : null;
  const endDate = dateToFilter ? getLocalDateBoundaryIso(dateToFilter, true) : null;

  if (startDate) {
    params.append('startDate', startDate);
  }
  if (endDate) {
    params.append('endDate', endDate);
  }
};

// Поля відправки, потрібні для діалогу вибору накладної та логіки на сторінці.
// Використовується у запиті /api/shipments?fields=..., щоб не тягнути важкі additionalData.
const SHIPMENT_LIST_FIELDS = [
  '_id',
  'documentNumber',
  'dateCreated',
  'createdAt',
  'recipientFullName',
  'recipientPhone',
  'cityRecipient',
  'warehouseRecipientNumber',
  'announcedPrice',
  'afterpaymentOnGoodsCost',
  'recipientDateTime',
  'senderName',
  'senderFullName',
  'status',
  'isArchived',
  'lastCreatedOnTheBasisNumber'
].join(',');

const shipmentMatchesInvoiceDateFilter = (shipment: any, dateFilter: string): boolean => {
  if (!dateFilter) return true;
  const [year, month, day] = dateFilter.split('-').map(Number);
  if (!year || !month || !day) return true;

  const start = new Date(year, month - 1, day, 0, 0, 0, 0);
  const end = new Date(year, month - 1, day, 23, 59, 59, 999);
  const rawDate = shipment?.dateCreated != null && shipment?.dateCreated !== ''
    ? shipment.dateCreated
    : shipment?.createdAt;
  const shipmentDate = rawDate ? new Date(rawDate) : null;

  if (!shipmentDate || Number.isNaN(shipmentDate.getTime())) return false;
  return shipmentDate >= start && shipmentDate <= end;
};

const normalizePaymentInfoSnapshot = (raw: unknown): PaymentInfoSnapshot | null => {
  if (!raw || typeof raw !== 'object') return null;
  const paymentInfoAny = raw as Record<string, unknown>;
  return {
    types: Array.isArray(paymentInfoAny.types)
      ? (paymentInfoAny.types as PaymentInfoSnapshot['types'])
      : paymentInfoAny.type
        ? [paymentInfoAny.type as 'cod' | 'fop' | 'transfer' | 'cash' | 'noPayment']
        : [],
    prepaymentAmount: paymentInfoAny.prepaymentAmount as number | undefined,
    prepaymentSource: paymentInfoAny.prepaymentSource as 'fop' | 'transfer' | undefined,
    prepaymentSenderId: paymentInfoAny.prepaymentSenderId as string | undefined,
    prepaymentSenderName: paymentInfoAny.prepaymentSenderName as string | undefined,
    controlAmount: paymentInfoAny.controlAmount as number | undefined,
    fopSenderId: paymentInfoAny.fopSenderId as string | undefined,
    fopSenderName: paymentInfoAny.fopSenderName as string | undefined,
    fopAmount: paymentInfoAny.fopAmount as number | undefined,
    paidAt: paymentInfoAny.paidAt as string | undefined,
    codSenderName: paymentInfoAny.codSenderName as string | undefined,
    cashAmountUAH: paymentInfoAny.cashAmountUAH as number | undefined,
    cashAmountUSD: paymentInfoAny.cashAmountUSD as number | undefined,
    transferAmount: paymentInfoAny.transferAmount as number | undefined,
    cashCurrency:
      paymentInfoAny.cashCurrency === 'USD' || paymentInfoAny.cashCurrency === 'UAH'
        ? (paymentInfoAny.cashCurrency as 'USD' | 'UAH')
        : undefined
  };
};

const getSaleItemLocalId = (
  saleItem: { partId?: string },
  index: number,
  saleId?: string
): string => `sale-item-${saleId || 'sale'}-${index}`;

const mapSaleItemsToSnapshot = (items: any[] | undefined, saleId?: string) =>
  (items || []).map((saleItem: any, index: number) => ({
    id: getSaleItemLocalId(saleItem, index, saleId),
    partId: saleItem.partId || undefined,
    itemNumber: saleItem.itemNumber || '',
    name: saleItem.name || '',
    brandModel: saleItem.brandModel || '',
    quantity: saleItem.quantity || 1,
    price: saleItem.price || 0,
    price1: saleItem.price1 ?? saleItem.price ?? 0,
    price2: saleItem.price2 ?? 0,
    priceExtra: saleItem.priceExtra ?? 0,
    priceExtraPlus: saleItem.priceExtraPlus ?? 0,
    pricePercent: saleItem.pricePercent ?? 7,
    returnedQuantity: saleItem.returnedQuantity || 0,
    isReplacement: saleItem.isReplacement || false,
    originalSaleId: saleItem.originalSaleId || undefined,
    originalItemId: saleItem.originalItemId || undefined,
    originalItemData: saleItem.originalItemData || undefined,
    replacementInvoiceId: saleItem.replacementInvoiceId || undefined
  }));

/** Знімок позицій зі стану форми (ті самі id, що в saleItems) */
const saleItemsStateToSnapshot = (items: Array<{
  id: string;
  partId?: string;
  itemNumber?: string;
  name?: string;
  brandModel?: string;
  quantity?: number;
  price?: number;
  price1?: number;
  price2?: number;
  priceExtra?: number;
  priceExtraPlus?: number;
  pricePercent?: number;
  returnedQuantity?: number;
  isReplacement?: boolean;
  originalSaleId?: string;
  originalItemId?: string;
  originalItemData?: any;
  replacementInvoiceId?: string;
}>) =>
  (items || []).map(item => ({
    id: item.id,
    partId: item.partId || undefined,
    itemNumber: item.itemNumber || '',
    name: item.name || '',
    brandModel: item.brandModel || '',
    quantity: item.quantity || 1,
    price: item.price || 0,
    price1: item.price1 ?? item.price ?? 0,
    price2: item.price2 ?? 0,
    priceExtra: item.priceExtra ?? 0,
    priceExtraPlus: item.priceExtraPlus ?? 0,
    pricePercent: item.pricePercent ?? 7,
    returnedQuantity: item.returnedQuantity || 0,
    isReplacement: item.isReplacement || false,
    originalSaleId: item.originalSaleId || undefined,
    originalItemId: item.originalItemId || undefined,
    originalItemData: item.originalItemData || undefined,
    replacementInvoiceId: item.replacementInvoiceId || undefined
  }));

const findMatchingInitialSaleItem = (item: { id: string; partId?: string; itemNumber?: string }, initialSaleItems: any[]) => {
  if (item.partId) {
    const byPartId = initialSaleItems.find((init: any) => init.partId === item.partId);
    if (byPartId) return byPartId;
  }
  if (item.itemNumber) {
    const byItemNumber = initialSaleItems.find((init: any) => init.itemNumber === item.itemNumber);
    if (byItemNumber) return byItemNumber;
  }
  return initialSaleItems.find((init: any) => init.id === item.id);
};

const normalizeIdForCompare = (id: unknown): string => {
  if (id == null || id === '') return '';
  if (typeof id === 'object' && id !== null && 'toString' in id) {
    return String((id as { toString(): string }).toString());
  }
  return String(id);
};

const paymentInfoSnapshotsEqual = (
  a: PaymentInfoSnapshot | null,
  b: PaymentInfoSnapshot | null
): boolean => JSON.stringify(a) === JSON.stringify(b);

// Компонент для редагування тексту
function EditableText({ value, onChange, sx, disabled = false, placeholder = '' }: { value: string; onChange: (value: string) => void; sx?: any; disabled?: boolean; placeholder?: string }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  useEffect(() => {
    setEditValue(value);
  }, [value]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleClick = () => {
    if (disabled) return;
    setIsEditing(true);
    setEditValue(value);
  };

  const handleBlur = () => {
    onChange(editValue);
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleBlur();
    } else if (e.key === 'Escape') {
      setEditValue(value);
      setIsEditing(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditValue(e.target.value);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    e.target.select();
  };

  if (isEditing) {
    return (
      <TextField
        inputRef={inputRef}
        size={isMobile ? "medium" : "small"}
        value={editValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        autoFocus
        disabled={disabled}
        placeholder={placeholder}
        sx={{ 
          ...sx, 
          '& .MuiInputBase-input': { 
            p: isMobile ? 1.5 : 1,
            fontSize: isMobile ? '1rem' : '0.875rem'
          } 
        }}
      />
    );
  }

  return (
    <Typography
      variant={isMobile ? "body1" : "body2"}
      onClick={handleClick}
      sx={{
        ...sx,
        cursor: disabled ? 'default' : 'pointer',
        p: isMobile ? 1.5 : 1,
        color: !value || value.trim() === '' ? 'text.disabled' : 'text.primary',
        fontSize: isMobile ? '1rem' : '0.875rem',
        '&:hover': {
          bgcolor: disabled ? 'transparent' : 'action.hover',
          borderRadius: 1
        }
      }}
    >
      {value || placeholder}
    </Typography>
  );
}

function EditableNumber({ value, onChange, sx, disabled = false, min = 1, max = Infinity }: { value: number; onChange: (value: number) => void; sx?: any; disabled?: boolean; min?: number; max?: number }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(String(value));
  const inputRef = useRef<HTMLInputElement>(null);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  useEffect(() => {
    setEditValue(String(value));
  }, [value]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleClick = () => {
    if (disabled) return;
    setIsEditing(true);
    setEditValue(String(value));
  };

  const handleBlur = () => {
    const numValue = parseInt(editValue, 10);
    if (!isNaN(numValue) && numValue >= min && numValue <= max) {
      onChange(numValue);
    } else {
      setEditValue(String(value));
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleBlur();
    } else if (e.key === 'Escape') {
      setEditValue(String(value));
      setIsEditing(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    if (/^\d*$/.test(newValue)) {
      setEditValue(newValue);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    e.target.select();
  };

  if (isEditing) {
    return (
      <TextField
        inputRef={inputRef}
        size={isMobile ? "medium" : "small"}
        value={editValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        autoFocus
        disabled={disabled}
        type="number"
        inputProps={{ min, max }}
        sx={{ 
          ...sx, 
          '& .MuiInputBase-input': { 
            p: isMobile ? 1.5 : 1, 
            textAlign: 'center',
            fontSize: isMobile ? '1rem' : '0.875rem'
          }, 
          width: isMobile ? '80px' : '60px' 
        }}
      />
    );
  }

  return (
    <Typography
      variant={isMobile ? "body1" : "body2"}
      onClick={handleClick}
      sx={{
        ...sx,
        cursor: disabled ? 'default' : 'pointer',
        p: isMobile ? 1.5 : 1,
        textAlign: 'center',
        fontWeight: 600,
        fontSize: isMobile ? '1rem' : '0.875rem',
        '&:hover': {
          bgcolor: disabled ? 'transparent' : 'action.hover',
          borderRadius: 1
        }
      }}
    >
      {value}
    </Typography>
  );
}

// Компонент для редагування ціни
const EditablePrice = React.memo(function EditablePrice({ value, onChange, sx, showPercent = false, roundToInteger = false, disabled = false, itemForTooltip = null, usdRate = null, originalUsdRate = null, priceType = 'total', selectedInvoiceData = null, saleItems = null, highlightError = false, highlightWarning = false }: {
  value: number;
  onChange: (value: number) => void;
  sx?: any;
  showPercent?: boolean;
  roundToInteger?: boolean;
  disabled?: boolean;
  itemForTooltip?: any;
  usdRate?: number | null;
  originalUsdRate?: number | null;
  priceType?: 'total' | 'price1' | 'price2' | 'priceExtra' | 'priceExtraPlus' | 'pricePercent';
  selectedInvoiceData?: any[] | null;
  saleItems?: any[] | null;
  highlightError?: boolean;
  highlightWarning?: boolean;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value.toString());
  const inputRef = useRef<HTMLInputElement>(null);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  useEffect(() => {
    setEditValue(value.toString());
  }, [value]);

  useEffect(() => {
    // Виділяємо весь текст при початку редагування
    if (isEditing && inputRef.current) {
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleClick = () => {
    if (disabled) return;
    setIsEditing(true);
    setEditValue(value.toString());
  };

  const handleBlur = () => {
    let numValue = parseFloat(editValue) || 0;
    if (roundToInteger) {
      numValue = Math.round(numValue);
    }
    onChange(numValue);
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleBlur();
    } else if (e.key === 'Escape') {
      setEditValue(value.toString());
      setIsEditing(false);
    }
  };

  // Розрахунок суми в гривнях для підказки з урахуванням типу ціни
  const calculatePriceInUAH = useCallback(() => {
    if (!itemForTooltip) return null;
    
    // Використовуємо поточний курс usdRate для підказок, оскільки вони показують актуальну суму
    const rateToUse = usdRate && usdRate > 0 ? usdRate : originalUsdRate;
    if (!rateToUse) return null;
    
    const quantity = itemForTooltip.quantity || 1;
    const effectiveQuantity = Math.max(0, (itemForTooltip.quantity || 1) - (itemForTooltip.returnedQuantity || 0));
    
    // Розраховуємо всі ціни
    const price1 = (itemForTooltip.price1 ?? itemForTooltip.price ?? 0) * effectiveQuantity;
    const price2 = (itemForTooltip.price2 ?? 0) * effectiveQuantity;
    const priceExtra = (itemForTooltip.priceExtra ?? 0) * effectiveQuantity;
    const priceExtraPlus = (itemForTooltip.priceExtraPlus ?? 0) * effectiveQuantity;
    // pricePercent - це відсоток, розраховуємо від (price1 + price2)
    const pricePercentAmount = (price1 + price2) * ((itemForTooltip.pricePercent ?? 0) / 100) * effectiveQuantity;
    const totalValue = price1 + price2 + priceExtra + priceExtraPlus + pricePercentAmount;
    
    // Розраховуємо суми в гривнях
    const price1UAH = Math.round(price1 * rateToUse);
    const price2UAH = Math.round(price2 * rateToUse);
    const priceExtraUAH = Math.round(priceExtra * rateToUse);
    const priceExtraPlusUAH = Math.round(priceExtraPlus * rateToUse);
    const pricePercentAmountUAH = Math.round(pricePercentAmount * rateToUse);
    // Повна вартість не враховує % від суми, оскільки це комісія
    const totalUAH = price1UAH + price2UAH + priceExtraUAH + priceExtraPlusUAH;
    
    // Для контролю оплати використовуємо суму "Грошовий переказ" з усіх відправлень у замовленні
    // і розподіляємо її пропорційно до вартості поточної запчастини
    let paymentControlUAH = 0;
    if (selectedInvoiceData && selectedInvoiceData.length > 0 && saleItems && saleItems.length > 0) {
      // Загальна сума "Грошовий переказ" з усіх накладних
      const totalAfterpaymentOnGoodsCost = selectedInvoiceData.reduce((sum, invoice) => {
        return sum + (invoice.afterpaymentOnGoodsCost || 0);
      }, 0);
      
      // Обчислюємо загальну вартість усіх товарів у замовленні (price1 + price2 + priceExtra + priceExtraPlus + відсоток)
      const totalOrderValue = saleItems.reduce((sum, item) => {
        const itemQuantity = Math.max(0, (item.quantity || 1) - (item.returnedQuantity || 0));
        const itemPrice1 = (item.price1 ?? item.price ?? 0) * itemQuantity;
        const itemPrice2 = (item.price2 ?? 0) * itemQuantity;
        const itemPriceExtra = (item.priceExtra ?? 0) * itemQuantity;
        const itemPriceExtraPlus = (item.priceExtraPlus ?? 0) * itemQuantity;
        const itemPricePercentAmount = (itemPrice1 + itemPrice2) * ((item.pricePercent ?? 0) / 100);
        return sum + (itemPrice1 + itemPrice2 + itemPriceExtra + itemPriceExtraPlus + itemPricePercentAmount);
      }, 0);
      
      // Розподіляємо контроль оплати пропорційно до вартості поточного товару
      if (totalOrderValue > 0) {
        const currentItemValue = price1 + price2 + priceExtra + priceExtraPlus + pricePercentAmount;
        paymentControlUAH = Math.round((currentItemValue / totalOrderValue) * totalAfterpaymentOnGoodsCost);
      }
    }
    
    // Спеціальні підказки для різних типів полів
    if (priceType === 'pricePercent') {
      let tooltipText = `<span style="color: #19ee59ff; font-weight: bold;">Повна вартість ${totalUAH}грн</span>\n\n`;
      tooltipText += `Вартість #1 ${price1UAH}грн\n`;
      tooltipText += `Вартість #2 ${price2UAH}грн\n`;
      if (priceExtraUAH > 0) {
        tooltipText += `Екстра ${priceExtraUAH}грн\n`;
      }
      if (priceExtraPlusUAH > 0) {
        tooltipText += `Екстра+ ${priceExtraPlusUAH}грн\n`;
      }
      tooltipText += `<span style="color: #eaee19ff; font-weight: bold;">% від суми ${pricePercentAmountUAH}грн</span>\n`;
      tooltipText += `\nКонтроль оплати ${paymentControlUAH}грн`;
      return {
        current: pricePercentAmountUAH,
        total: totalUAH,
        paymentControl: paymentControlUAH,
        formatted: tooltipText
      };
    }

    if (priceType === 'priceExtra') {
      let tooltipText = `<span style="color: #19ee59ff; font-weight: bold;">Повна вартість ${totalUAH}грн</span>\n\n`;
      tooltipText += `Вартість #1 ${price1UAH}грн\n`;
      tooltipText += `Вартість #2 ${price2UAH}грн\n`;
      tooltipText += `<span style="color: #eaee19ff; font-weight: bold;">Екстра ${priceExtraUAH}грн</span>\n`;
      if (priceExtraPlusUAH > 0) {
        tooltipText += `Екстра+ ${priceExtraPlusUAH}грн\n`;
      }
      if (pricePercentAmountUAH > 0) {
        tooltipText += `% від суми ${pricePercentAmountUAH}грн\n`;
      }
      tooltipText += `\nКонтроль оплати ${paymentControlUAH}грн`;
      return {
        current: priceExtraUAH,
        total: totalUAH,
        paymentControl: paymentControlUAH,
        formatted: tooltipText
      };
    }

    if (priceType === 'priceExtraPlus') {
      let tooltipText = `<span style="color: #19ee59ff; font-weight: bold;">Повна вартість ${totalUAH}грн</span>\n\n`;
      tooltipText += `Вартість #1 ${price1UAH}грн\n`;
      tooltipText += `Вартість #2 ${price2UAH}грн\n`;
      if (priceExtraUAH > 0) {
        tooltipText += `Екстра ${priceExtraUAH}грн\n`;
      }
      tooltipText += `<span style="color: #eaee19ff; font-weight: bold;">Екстра+ ${priceExtraPlusUAH}грн</span>\n`;
      if (pricePercentAmountUAH > 0) {
        tooltipText += `% від суми ${pricePercentAmountUAH}грн\n`;
      }
      tooltipText += `\nКонтроль оплати ${paymentControlUAH}грн`;
      return {
        current: priceExtraPlusUAH,
        total: totalUAH,
        paymentControl: paymentControlUAH,
        formatted: tooltipText
      };
    }
    
    // Формуємо детальну підказку з виділенням кольором
    let tooltipText = `<span style="color: #19ee59ff; font-weight: bold;">Повна вартість ${totalUAH}грн</span>\n\n`;
    
    // Виділяємо відповідну ціну кольором
    if (priceType === 'price1') {
      tooltipText += `<span style="color: #eaee19ff; font-weight: bold;">Вартість #1 ${price1UAH}грн</span>\n`;
      tooltipText += `Вартість #2 ${price2UAH}грн\n`;
    } else if (priceType === 'price2') {
      tooltipText += `Вартість #1 ${price1UAH}грн\n`;
      tooltipText += `<span style="color: #eaee19ff; font-weight: bold;">Вартість #2 ${price2UAH}грн</span>\n`;
    } else {
      tooltipText += `<span style="color: #eaee19ff; font-weight: bold;">Вартість #1 ${price1UAH}грн</span>\n`;
      tooltipText += `<span style="color: #eaee19ff; font-weight: bold;">Вартість #2 ${price2UAH}грн</span>\n`;
    }
    
    // Додаємо додаткові компоненти, якщо вони не нульові
    if (priceExtraUAH > 0) {
      tooltipText += `Екстра ${priceExtraUAH}грн\n`;
    }
    if (priceExtraPlusUAH > 0) {
      tooltipText += `Екстра+ ${priceExtraPlusUAH}грн\n`;
    }
    if (pricePercentAmountUAH > 0) {
      tooltipText += `% від суми ${pricePercentAmountUAH}грн\n`;
    }
    
    tooltipText += `\nКонтроль оплати ${paymentControlUAH}грн`;
    
    return {
      current: priceType === 'price1' ? price1UAH : priceType === 'price2' ? price2UAH : totalUAH,
      total: totalUAH,
      paymentControl: paymentControlUAH,
      formatted: tooltipText
    };
  }, [itemForTooltip, usdRate, originalUsdRate, priceType, selectedInvoiceData, saleItems]);

  const priceInfo = useMemo(() => calculatePriceInUAH(), [calculatePriceInUAH]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let input = e.target.value;
    // Замінюємо кому на крапку для зручності введення
    input = input.replace(/,/g, '.');
    // Дозволяємо тільки цифри та крапку
    input = input.replace(/[^\d.]/g, '');
    // Перевіряємо, щоб була тільки одна крапка
    const parts = input.split('.');
    if (parts.length > 2) {
      return;
    }
    setEditValue(input);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    // Виділяємо весь текст при фокусі
    e.target.select();
  };

  if (isEditing) {
    return (
      <TextField
        inputRef={inputRef}
        size={isMobile ? "medium" : "small"}
        value={editValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        autoFocus
        disabled={disabled}
        sx={{ 
          ...sx, 
          '& .MuiInputBase-input': { 
            textAlign: 'right', 
            p: isMobile ? 1.5 : 1,
            fontSize: isMobile ? '1rem' : '0.875rem'
          } 
        }}
        inputProps={{ style: { textAlign: 'right' } }}
      />
    );
  }

  return (
    <Tooltip 
      title={
        priceInfo && priceInfo.formatted ? (
          <div 
            style={{ whiteSpace: 'pre-line', textAlign: 'left' }}
            dangerouslySetInnerHTML={{ 
              __html: priceInfo.formatted.replace(/\n/g, '<br/>') 
            }}
          />
        ) : null
      } 
      arrow 
      placement="top"
      disableInteractive
    >
      <Box
        component="span"
        onClick={handleClick}
        sx={{
          display: 'inline-block',
          width: '100%',
          ...sx,
          textAlign: 'right',
          cursor: disabled ? 'default' : 'pointer',
          '&:hover': {
            bgcolor: disabled ? 'transparent' : 'action.hover',
            borderRadius: 1
          }
        }}
      >
        <Typography
          variant={isMobile ? "body1" : "body2"}
          component="span"
          sx={{
            p: isMobile ? 1.5 : 1,
            color: highlightWarning && value !== 0 ? 'warning.main' : highlightError && value !== 0 ? 'error.main' : value === 0 ? 'text.disabled' : 'text.primary',
            fontSize: isMobile ? '1rem' : '0.875rem'
          }}
        >
          {showPercent ? `${value}%` : roundToInteger ? Math.round(value).toFixed(2) : value.toFixed(2)}
        </Typography>
      </Box>
    </Tooltip>
  );
});

interface Sale {
  _id: string;
  saleNumber?: string; // Унікальний номер угоди
  carId?: string;
  partIds: string[];
  invoiceIds?: string[]; // ID накладних, доданих до угоди
  invoiceData?: Array<{ // Дані накладних (завантажуються динамічно з shipments за ID)
    _id: any; // Може бути string або ObjectId
    documentNumber: string;
    recipientFullName?: string;
    recipientPhone?: string;
    dateCreated?: string;
    createdAt?: string;
    status?: string; // Статус відправки
    senderName?: string;
  }>;
  saleItems?: Array<{ // Всі товари в замовленні (включаючи з каталогу) з цінами
    partId?: string; // ID запчастини з каталогу (якщо є)
    itemNumber: string;
    name: string;
    brandModel?: string;
    quantity: number;
    price: number;
    price1?: number;
    price2?: number;
    priceExtra?: number;
    priceExtraPlus?: number;
    pricePercent?: number;
    returnedQuantity?: number;
    isReplacement?: boolean; // Чи є цей товар заміною для іншого
    originalSaleId?: string; // ID оригінального замовлення, де був замінений товар
    originalItemId?: string; // ID або itemNumber заміненого товару
    originalItemData?: any; // Збережені оригінальні дані товару для відновлення
    replacementInvoiceId?: string; // ID накладної для товару-заміни
  }>;
  manualItems?: Array<{ // Товари, додані вручну (без partId) - залишається для сумісності
    itemNumber: string;
    name: string;
    brandModel?: string;
    quantity: number;
    price: number;
    price1?: number;
    price2?: number;
    priceExtra?: number;
    priceExtraPlus?: number;
    pricePercent?: number;
  }>;
  deliveryMethod?: string; // Спосіб доставки
  /** У звіті: суми #1/#2/% — до «Сайт», екстра та заробіток — до відповідального */
  websiteSalesSplit?: boolean;
  websiteOrderNumber?: string; // Номер замовлення з сайту
  responsibleUserId?: string; // ID відповідального користувача
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  saleDate: string;
  amount: number;
  currency: string;
  amountInUSD: number;
  status: string;
  paymentMethod?: string;
  paymentInfo?: {
    type: 'cod' | 'fop' | 'transfer' | 'cash' | 'noPayment';
    prepaymentAmount?: number;
    prepaymentSource?: 'fop' | 'transfer';
    prepaymentSenderId?: string;
    prepaymentSenderName?: string;
    controlAmount?: number;
    fopSenderId?: string;
    fopSenderName?: string;
    fopAmount?: number;
    paidAt?: string;
    codSenderName?: string;
    cashCurrency?: 'USD' | 'UAH' | string;
  };
  notes?: string;
  declaredValue?: number;
  usdRate?: number;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export default function SalesPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const { showNotification } = useNotificationContext();
  

  // Встановлення поточної дати при ініціалізації (тільки на клієнті)
  useEffect(() => {
    if (typeof window !== 'undefined' && !formData.saleDate) {
      setFormData(prev => ({
        ...prev,
        saleDate: new Date().toISOString().split('T')[0]
      }));
    }
  }, []);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [sales, setSales] = useState<(Sale | null)[]>([]); // null для незавантажених елементів
  
  const [totalSalesCount, setTotalSalesCount] = useState(0); // Загальна кількість продажів
  const [loading, setLoading] = useState(false);
  const [loadedPages, setLoadedPages] = useState<Set<number>>(new Set()); // Відстеження завантажених сторінок
  const [loadingPages, setLoadingPages] = useState<Set<number>>(new Set()); // Відстеження сторінок, які зараз завантажуються
  const SALES_PAGE_SIZE = 100; // Розмір сторінки для завантаження
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('all');
  const [deliveryMethodFilter, setDeliveryMethodFilter] = useState<string>('all');
  const [responsibleFilter, setResponsibleFilter] = useState<string>('all');
  const [dateFromFilter, setDateFromFilter] = useState<string>('');
  const [dateToFilter, setDateToFilter] = useState<string>('');
  const [highlightExtra, setHighlightExtra] = useState<boolean>(false);
  const [filtersMenuAnchor, setFiltersMenuAnchor] = useState<null | HTMLElement>(null);
  const [salesReportOpen, setSalesReportOpen] = useState(false);
  const [partsCache, setPartsCache] = useState<Map<string, { itemNumber?: string; name?: string }>>(new Map()); // Кеш для запчастин
  const [openDialog, setOpenDialog] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    carId: '',
    partIds: [] as string[],
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    saleDate: '',
    amount: '',
    currency: 'USD',
    amountInUSD: '',
    status: 'completed',
    paymentMethod: '',
    notes: ''
  });

  // Оголошення змінних, які потрібні для функцій
  const [usdRate, setUsdRate] = useState<number | null>(null); // Курс USD за дату замовлення
  const [declaredValue, setDeclaredValue] = useState<number | null>(null); // Оголошена вартість угоди
  const selectedInvoiceDataRef = useRef<unknown[]>([]);
  const isDeclaredValueManualRef = useRef(false);

  // Функції для безпечного оновлення товарів за ID
  const updateSaleItem = useCallback((itemId: string, updates: Partial<typeof saleItems[0]>) => {
    markOrderDirty(); // Показуємо кнопку "Зберегти" при будь-яких змінах товарів

    setSaleItems(prevItems => {
      const updatedItems = prevItems.map(item =>
        item.id === itemId ? { ...item, ...updates } : item
      );

      // ВАЖЛИВО: returnedQuantity НЕ змінює курс, declaredValue або Екстра
      // При поверненні товарів курс і сума угоди мають залишатися незмінними
      const isReturnedQuantityChange = 'returnedQuantity' in updates;

      if (isReturnedQuantityChange) {
        // При зміні returnedQuantity просто оновлюємо товар без перерахунку курсу та Екстра
        return updatedItems;
      }

      // % від продажу та інші поля поза ціною/кількістю не змінюють суму угоди для ліміту declaredValue
      const updateAffectsLineTotalForCap = Object.keys(updates).some((key) =>
        ['price', 'price1', 'price2', 'quantity'].includes(key)
      );

      // При зміні цін/кількості автоматично оновлюємо суму угоди або курс та перераховуємо Екстра
      if (usdRate && usdRate > 0 && declaredValue && declaredValue > 0 && updateAffectsLineTotalForCap) {
        // Обчислюємо нову загальну суму товарів (з урахуванням Екстра та Екстра+ для коректного розрахунку курсу при поверненнях)
        const newTotalSum = updatedItems.reduce((sum, item) => {
          const price1 = item.price1 ?? item.price ?? 0;
          const price2 = item.price2 ?? 0;
          const priceExtra = item.priceExtra ?? 0;
          const priceExtraPlus = item.priceExtraPlus ?? 0;
          // Враховуємо всі ціни при розрахунку суми для коректного курсу при поверненнях
          const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
          return sum + ((price1 + price2 + priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity));
        }, 0);

        const newTotalInUAH = Math.round(newTotalSum * usdRate);

        // Keep declaredValue fixed when it comes from invoices or was set manually.
        // Otherwise (no invoices, auto declaredValue) update declaredValue from items at the current rate.
        const hasInvoices = (selectedInvoiceDataRef.current?.length ?? 0) > 0;
        const shouldKeepDeclaredValueFixed = hasInvoices || isDeclaredValueManualRef.current;

        if (shouldKeepDeclaredValueFixed) {
          // Adapt the rate to the new USD total while keeping declaredValue fixed.
          let rateToUse = usdRate;
          if (newTotalSum > 0) {
            const newRate = declaredValue / newTotalSum;
            const roundedRate = Math.round(newRate * 100) / 100;
            setUsdRate(roundedRate);
            setIsUsdRateManual(true);
            rateToUse = roundedRate;
          }

          // Recalculate Extra when price/quantity-related fields change.
          const updateAffectsExtra = Object.keys(updates).some((key) =>
            ['price', 'price1', 'price2', 'quantity'].includes(key)
          );

          if (updateAffectsExtra) {
            return recalculateExtra(updatedItems, rateToUse, declaredValue);
          }
        } else {
          // No invoices and declaredValue is auto-calculated: update declaredValue at the current rate.
          setDeclaredValue(newTotalInUAH);

          // Recalculate Extra when price/quantity-related fields change.
          const updateAffectsExtra = Object.keys(updates).some((key) =>
            ['price', 'price1', 'price2', 'quantity'].includes(key)
          );

          if (updateAffectsExtra) {
            return recalculateExtra(updatedItems, usdRate, newTotalInUAH);
          }
        }
      }

      return updatedItems;
    });
  }, [usdRate, declaredValue]);

  // Видаляє накладну з угоди, якщо вона більше не прив'язана до жодного товару-заміни
  const detachReplacementInvoice = useCallback((invoiceId: string) => {
    const normalizedId = normalizeId(invoiceId);
    const currentInvoices = (selectedInvoiceDataRef.current || []) as Array<{ _id?: any }>;
    const hasInvoice = currentInvoices.some(inv => inv._id && normalizeId(inv._id) === normalizedId);
    if (!hasInvoice) return;

    const remainingInvoices = currentInvoices.filter(inv => !inv._id || normalizeId(inv._id) !== normalizedId);
    setSelectedInvoiceData(remainingInvoices as any);
    setSelectedInvoices(prev => {
      const next = new Set(prev);
      next.delete(invoiceId);
      next.delete(normalizedId);
      return next;
    });
    // Якщо видалили останню накладну - скидаємо блокування declaredValue
    if (remainingInvoices.length === 0) {
      setIsDeclaredValueManual(false);
    }
    markOrderDirty();
  }, []);

  const removeSaleItem = useCallback((itemId: string) => {
    markOrderDirty(); // Показуємо кнопку "Зберегти" при видаленні товару
    const removedItem = saleItemsRef.current.find(item => item.id === itemId);
    const freedInvoiceId = removedItem?.replacementInvoiceId;
    const stillReferenced = freedInvoiceId
      ? saleItemsRef.current.some(item => item.id !== itemId && item.replacementInvoiceId === freedInvoiceId)
      : false;
    setSaleItems(prevItems => prevItems.filter(item => item.id !== itemId));
    // Якщо накладна була прив'язана тільки до цього товару-заміни — звільняємо її з угоди
    if (freedInvoiceId && !stillReferenced) {
      detachReplacementInvoice(freedInvoiceId);
    }
  }, [detachReplacementInvoice]);

  const [saleItems, setSaleItems] = useState<Array<{
    id: string;
    partId?: string;
    itemNumber: string;
    name: string;
    brandModel?: string; // Авто
    quantity: number;
    price: number; // Основна ціна (для сумісності)
    price1?: number; // Ціна Романа
    price2?: number; // Ціна Наша
    priceExtra?: number; // Ціна Екстра
    priceExtraPlus?: number; // Ціна Екстра +
    pricePercent?: number; // % від продажу (7% від суми Романа + Наша)
    available?: number;
    returnedQuantity?: number; // Кількість повернених товарів
    isExtraManuallySet?: boolean; // Прапорець, що вказує, чи користувач явно встановив Екстра
    isReplacement?: boolean; // Чи є цей товар заміною для іншого
    originalSaleId?: string; // ID оригінального замовлення, де був замінений товар
    originalItemId?: string; // ID або itemNumber заміненого товару
    originalItemData?: any; // Збережені оригінальні дані товару для відновлення
    replacementInvoiceId?: string; // ID накладної для товару-заміни
  }>>([]);
  const saleItemsRef = useRef(saleItems);
  useEffect(() => {
    saleItemsRef.current = saleItems;
  }, [saleItems]);
  const [addItemDialogOpen, setAddItemDialogOpen] = useState(false);
  const [addItemDialogKey, setAddItemDialogKey] = useState(0);
  const [partRecognitionDialogOpen, setPartRecognitionDialogOpen] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState<string>('');
  const [websiteSalesSplit, setWebsiteSalesSplit] = useState<boolean>(false);
  const [websiteOrderNumber, setWebsiteOrderNumber] = useState<string>('');
  const [users, setUsers] = useState<Array<{ _id: string; name: string; roles?: string[]; role?: string }>>([]);
  const managerUsers = useMemo(
    () => users.filter((u) => {
      const userRoles = resolveUserRoles(u);
      return userRoles.includes('manager') || isSuperadminRole(userRoles);
    }),
    [users]
  );
  const [responsibleUserId, setResponsibleUserId] = useState<string>('');
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [loadingShipments, setLoadingShipments] = useState(false);
  const [allShipments, setAllShipments] = useState<any[]>([]); // Всі доступні відправки для перевірки
  const [shipmentsCache, setShipmentsCache] = useState<{data: any[], timestamp: number} | null>(null); // Кеш відправлень
  const [SHIPMENTS_CACHE_DURATION] = useState(5 * 60 * 1000); // 5 хвилин кешування
  const [usedInvoiceIdsCache, setUsedInvoiceIdsCache] = useState<{usedIds: Set<string>, invoiceMap: Map<string, { saleNumber?: string; saleId: string }>, timestamp: number} | null>(null); // Кеш використаних накладних
  const [invoiceDateFilter, setInvoiceDateFilter] = useState<string>('');
  const [invoiceNumberFilter, setInvoiceNumberFilter] = useState<string>('');
  const [invoicePhoneFilter, setInvoicePhoneFilter] = useState<string>('');
  const [invoiceRecipientFilter, setInvoiceRecipientFilter] = useState<string>('');
  const [invoiceArchiveFilter, setInvoiceArchiveFilter] = useState<'active' | 'archived' | 'all'>('all');
  const [selectedInvoices, setSelectedInvoices] = useState<Set<string>>(new Set());
  const [replacementItem, setReplacementItem] = useState<any>(null);
  const [isSelectingReplacementInvoice, setIsSelectingReplacementInvoice] = useState(false);

  const openReplacementDialog = useCallback((item: any) => {
    setReplacementItem(item);
    // Відкриваємо діалог додавання товару
    setAddItemDialogOpen(true);
  }, []);

  const openReplacementInvoiceDialog = useCallback((item: any) => {
    setReplacementItem(item);
    setIsSelectingReplacementInvoice(true);
    isSelectingReplacementInvoiceRef.current = true;
    // Скидаємо фільтри та тимчасовий вибір, щоб не тягнутися стан з попереднього діалогу
    const defaultInvoiceDate = normalizeSaleDateForCompare(formData.saleDate);
    autoInvoiceDateFilterRef.current = defaultInvoiceDate;
    setInvoiceDateFilter(defaultInvoiceDate);
    setInvoiceNumberFilter('');
    setInvoicePhoneFilter('');
    setInvoiceRecipientFilter('');
    setInvoiceArchiveFilter('active');
    setTempSelectedInvoices(new Set());
    setTempSelectedInvoiceData([]);
    setFoundInvoiceInOtherSale(null);
    // Відкриваємо діалог вибору накладних
    setInvoiceDialogOpen(true);
  }, [formData.saleDate]);

  const handleSelectReplacementInvoice = useCallback((invoiceId: string) => {
    if (replacementItem) {
      updateSaleItem(replacementItem.id, {
        replacementInvoiceId: invoiceId
      });
      showNotification('Накладну додано до товару-заміни', 'success');
      setIsSelectingReplacementInvoice(false);
      setReplacementItem(null);
    }
  }, [replacementItem, updateSaleItem]);

  const handleAddReplacementItem = useCallback((itemOrItems: any) => {
    // Перевіряємо, чи це масив товарів (коли додають кілька)
    const itemsToAdd = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];

    if (replacementItem && itemsToAdd.length > 0) {
      const newItem = itemsToAdd[0]; // Беремо перший товар
      const originalItemNumber = replacementItem.itemNumber;

      // Зберігаємо оригінальні дані товару
      const originalData = {
        partId: replacementItem.partId,
        itemNumber: replacementItem.itemNumber,
        name: replacementItem.name,
        brandModel: replacementItem.brandModel,
        quantity: replacementItem.quantity,
        price: replacementItem.price,
        price1: replacementItem.price1,
        pricePercent: replacementItem.pricePercent,
        available: replacementItem.available
      };

      // Замінюємо дані поточного товару на нові, але зберігаємо ціну з замовлення
      updateSaleItem(replacementItem.id, {
        partId: newItem.partId,
        itemNumber: newItem.itemNumber,
        name: newItem.name,
        brandModel: newItem.brandModel || '',
        quantity: replacementItem.quantity, // Зберігаємо кількість з замовлення
        price: replacementItem.price, // Зберігаємо ціну з замовлення
        price1: replacementItem.price1, // Зберігаємо ціну з замовлення
        pricePercent: replacementItem.pricePercent, // Зберігаємо % з замовлення
        available: newItem.available,
        isReplacement: true,
        originalSaleId: editingSale?._id,
        originalItemId: originalItemNumber, // Зберігаємо старий номер
        originalItemData: originalData // Зберігаємо повні оригінальні дані
      });

      showNotification(`Товар замінено: ${originalItemNumber} → ${newItem.itemNumber}`, 'success');
      setAddItemDialogOpen(false);
      setReplacementItem(null);
    }
  }, [replacementItem, updateSaleItem, editingSale]);

  const handleClearReplacement = useCallback((itemId: string) => {
    // Знаходимо товар в масиві
    const item = saleItems.find(i => i.id === itemId);
    const freedInvoiceId = item?.replacementInvoiceId;
    const stillReferenced = freedInvoiceId
      ? saleItems.some(i => i.id !== itemId && i.replacementInvoiceId === freedInvoiceId)
      : false;
    if (item && item.originalItemData) {
      // Відновлюємо оригінальні дані товару
      const restoredItem = {
        ...item,
        ...item.originalItemData,
        isReplacement: false,
        originalSaleId: undefined,
        originalItemId: undefined,
        originalItemData: undefined, // Очищаємо збережені дані
        replacementInvoiceId: undefined // Очищаємо прив'язку накладної
      };

      // Оновлюємо товар
      setSaleItems(prev => prev.map(i => i.id === itemId ? restoredItem : i));
      showNotification('Заміну знято, товар відновлено', 'info');
    } else {
      // Просто знімаємо прапорці
      updateSaleItem(itemId, {
        isReplacement: false,
        originalSaleId: undefined,
        originalItemId: undefined,
        originalItemData: undefined,
        replacementInvoiceId: undefined
      });
      showNotification('Позначення заміни знято', 'info');
    }
    // Якщо накладна була прив'язана тільки до цього товару-заміни — звільняємо її з угоди
    if (freedInvoiceId && !stillReferenced) {
      detachReplacementInvoice(freedInvoiceId);
    }
  }, [updateSaleItem, saleItems, detachReplacementInvoice]);

  const [selectedInvoiceData, setSelectedInvoiceData] = useState<Array<{
    documentNumber: string;
    _id: string;
    recipientFullName?: string;
    recipientPhone?: string;
    dateCreated?: string;
    createdAt?: string;
    status?: string;
    announcedPrice?: number;
    afterpaymentOnGoodsCost?: number;
    cityRecipient?: string;
    warehouseRecipientNumber?: string;
    recipientDateTime?: string;
    senderName?: string;
  }>>([]);
  // Тимчасовий стан для вибраних відправок у діалозі (до натискання ОК)
  const [tempSelectedInvoices, setTempSelectedInvoices] = useState<Set<string>>(new Set());
  const [tempSelectedInvoiceData, setTempSelectedInvoiceData] = useState<Array<{
    documentNumber: string;
    _id: string;
    recipientFullName?: string;
    recipientPhone?: string;
    dateCreated?: string;
    createdAt?: string;
    status?: string;
    announcedPrice?: number;
    afterpaymentOnGoodsCost?: number;
    cityRecipient?: string;
    warehouseRecipientNumber?: string;
    recipientDateTime?: string;
    senderName?: string;
  }>>([]);
  const [usedInvoiceIds, setUsedInvoiceIds] = useState<Set<string>>(new Set()); // ID накладних, які вже додані до інших угод
  const [invoiceToSaleMap, setInvoiceToSaleMap] = useState<Map<string, { saleNumber?: string; saleId: string }>>(new Map()); // Мапа invoiceId -> sale info

  // Синхронізуємо refs з початковим станом
  useEffect(() => {
    usedInvoiceIdsRef.current = usedInvoiceIds;
    invoiceToSaleMapRef.current = invoiceToSaleMap;
  }, [usedInvoiceIds, invoiceToSaleMap]);
  const [foundInvoiceInOtherSale, setFoundInvoiceInOtherSale] = useState<{
    documentNumber: string;
    saleNumber?: string;
    isArchived?: boolean;
    /** Накладна знайдена, але в іншому режимі архіву (active ↔ archived) */
    wrongArchiveMode?: 'archived' | 'active';
  } | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [saleToDelete, setSaleToDelete] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
    onCancel: () => void;
  }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
    onCancel: () => {}
  });
  const [initialFormData, setInitialFormData] = useState<any>(null); // Початкові дані для порівняння
  const [originalSaleData, setOriginalSaleData] = useState<any>(null); // Оригінальні дані замовлення при першому відкритті (для відновлення при скасуванні)
  const [originalDeclaredValue, setOriginalDeclaredValue] = useState<number | null>(null); // Оригінальне початкове значення declaredValue (до будь-яких змін)
  const [originalUsdRate, setOriginalUsdRate] = useState<number | null>(null); // Оригінальний курс на дату (не повинен змінюатися автоматично)
  const [hasChanges, setHasChanges] = useState(false); // Відстеження змін для показу кнопки "Зберегти"
  const [hasInitialLoad, setHasInitialLoad] = useState(false); // Відстеження початкового завантаження
  const [isUsdRateManual, setIsUsdRateManual] = useState(false); // Чи курс USD встановлено вручну
  const [usdRateNeedsReview, setUsdRateNeedsReview] = useState(false); // Чи потрібно підтвердити ручний курс після зміни дати замовлення
  const [isDeclaredValueManual, setIsDeclaredValueManual] = useState(false); // Чи declaredValue встановлено вручну

  useEffect(() => {
    selectedInvoiceDataRef.current = selectedInvoiceData as unknown[];
    isDeclaredValueManualRef.current = isDeclaredValueManual;
  }, [selectedInvoiceData, isDeclaredValueManual]);

  const isSavingRef = useRef(false); // Прапорець, що зараз відбувається збереження (використовуємо ref, щоб не викликати useEffect)
  const isSyncingAfterSaveRef = useRef(false); // Прапорець для блокування відстеження змін під час синхронізації після збереження
  const [isAutoCalculating, setIsAutoCalculating] = useState(false); // Прапорець автоматичного розрахунку (блокує відстеження змін)
  const [isLoadingOrder, setIsLoadingOrder] = useState(false); // Прапорець завантаження замовлення (блокуєче автоматичний перерахунок)
  const [isOrderJustLoaded, setIsOrderJustLoaded] = useState(false); // Прапорець, що замовлення щойно завантажено (блокує перерахунок Екстра одразу після завантаження)
  const [isPaid, setIsPaid] = useState(false); // Стан оплати замовлення
  const [isFullOrderLoad, setIsFullOrderLoad] = useState(false); // Прапорець повного завантаження замовлення (блокує кнопку Зберегти)
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false); // Діалог внесення оплати
  // Стани для варіантів оплати
  const [paymentTypes, setPaymentTypes] = useState<Array<'cod' | 'fop' | 'transfer' | 'cash' | 'noPayment'>>([]); // Типи оплати (можна вибрати кілька)
  const [prepaymentAmount, setPrepaymentAmount] = useState<number>(0); // Сума передоплати
  const [prepaymentSource, setPrepaymentSource] = useState<'fop' | 'transfer' | ''>(''); // Джерело передоплати (ФОП чи Переказ)
  const [prepaymentSenderId, setPrepaymentSenderId] = useState<string>(''); // ID відправника для передоплати (якщо ФОП)
  const [prepaymentSenderName, setPrepaymentSenderName] = useState<string>(''); // Ім'я відправника для передоплати (якщо ФОП)
  const [controlAmount, setControlAmount] = useState<number | null>(null); // Сума контролю оплати
  const [fopSenderId, setFopSenderId] = useState<string>(''); // ID відправника для оплати на ФОП
  const [fopSenderName, setFopSenderName] = useState<string>(''); // Ім'я відправника для оплати на ФОП
  const [fopAmount, setFopAmount] = useState<number>(0); // Сума оплати на ФОП (грн)
  const [cashAmountUAH, setCashAmountUAH] = useState<number>(0); // Сума готівки в UAH
  const [cashAmountUSD, setCashAmountUSD] = useState<number>(0); // Сума готівки в USD
  const [transferAmount, setTransferAmount] = useState<number>(0); // Сума грошового переказу
  const [focusedPaymentAmountField, setFocusedPaymentAmountField] = useState<string | null>(null);
  const fopAmountTouchedRef = useRef(false); // Користувач вручну змінив суму ФОП — не перезаписувати автоматично
  const [tooltipUsdRate, setTooltipUsdRate] = useState<number | null>(null); // Курс USD для підказок
  // Мобільний layout - активний таб
  const [mobileTab, setMobileTab] = useState<'items' | 'details' | 'payment'>('items');
  // Інформація про внесену оплату
  const [paymentInfo, setPaymentInfo] = useState<{
    types: Array<'cod' | 'fop' | 'transfer' | 'cash' | 'noPayment'>;
    prepaymentAmount?: number;
    prepaymentSource?: 'fop' | 'transfer';
    prepaymentSenderId?: string;
    prepaymentSenderName?: string;
    controlAmount?: number;
    fopSenderId?: string;
    fopSenderName?: string;
    fopAmount?: number;
    paidAt?: string;
    codSenderName?: string;
    cashAmountUAH?: number;
    cashAmountUSD?: number;
    transferAmount?: number;
    cashCurrency?: 'USD' | 'UAH' | string;
  } | null>(null);

  // Допоміжні функції та refs
  const resetCourseByDateNextRef = useRef(true);
  const prepaymentValueBeforeBlurRef = useRef<number>(0);
  const isMountedRef = useRef(true);
  const salesRef = useRef<(Sale | null)[]>([]);
  const userEditedSinceBaselineRef = useRef(false);
  const dirtyOverrideRef = useRef(false); // Примусове відстеження змін на короткий час
  const isPaymentDialogInitiatedRef = useRef(false); // Чи оплата була ініційована через діалог (захищає від скидання при завантаженні)
  const usedInvoiceIdsRef = useRef<Set<string>>(new Set()); // Синхронна копія для фільтрації без race зі setState
  const invoiceToSaleMapRef = useRef<Map<string, { saleNumber?: string; saleId: string }>>(new Map());
  const usedInvoiceIdsCacheRef = useRef<{ usedIds: Set<string>; invoiceMap: Map<string, { saleNumber?: string; saleId: string }>; timestamp: number } | null>(null);
  const USED_INVOICE_CACHE_DURATION = 5 * 60 * 1000;
  const isSelectingReplacementInvoiceRef = useRef(false); // Синхронна копія для фільтрації відправок
  const saleDateInputRef = useRef<HTMLInputElement>(null); // Ref для поля дати замовлення
  const saleDateMobileInputRef = useRef<HTMLInputElement>(null); // Ref для поля дати замовлення (mobile)
  const dateFromFilterRef = useRef<HTMLInputElement>(null); // Ref для фільтра "Дата від"
  const dateToFilterRef = useRef<HTMLInputElement>(null); // Ref для фільтра "Дата до"
  const invoiceDateFilterRef = useRef<HTMLInputElement>(null); // Ref для фільтра дати в діалозі накладних
  const autoInvoiceDateFilterRef = useRef<string>(''); // Дата, автоматично підставлена з дати замовлення
  const shipmentsLoadInFlightRef = useRef(false); // Чи триває фонове дозавантаження відправок для діалогу накладних

  const openDatePicker = (input: HTMLInputElement | null) => {
    if (!input) return;
    try {
      input.focus();
      input.showPicker?.();
    } catch {
      // showPicker може бути недоступний або заблокований браузером
    }
  };

  // Встановлюємо isMountedRef при монтуванні та демонтажі компонента
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    salesRef.current = sales;
  }, [sales]);

  const resetOrderBaseline = useCallback(() => {
    userEditedSinceBaselineRef.current = false;
    dirtyOverrideRef.current = false; // Скидаємо примусове відстеження
    setHasChanges(false);
  }, []);

  const applyUsedInvoiceMaps = useCallback((
    usedIds: Set<string>,
    invoiceMap: Map<string, { saleNumber?: string; saleId: string }>
  ) => {
    usedInvoiceIdsRef.current = usedIds;
    invoiceToSaleMapRef.current = invoiceMap;
    const cacheEntry = { usedIds, invoiceMap, timestamp: Date.now() };
    usedInvoiceIdsCacheRef.current = cacheEntry;
    setUsedInvoiceIds(usedIds);
    setInvoiceToSaleMap(invoiceMap);
    setUsedInvoiceIdsCache(cacheEntry);
  }, []);

  const registerSaleInvoices = useCallback((sale: { _id?: any; saleNumber?: string; invoiceIds?: any[] } | null | undefined) => {
    if (!sale?.invoiceIds?.length) return;
    const newUsedIds = new Set(usedInvoiceIdsRef.current);
    const newInvoiceMap = new Map(invoiceToSaleMapRef.current);
    const saleId = normalizeId(sale._id);
    sale.invoiceIds.forEach((id: any) => {
      const normalizedId = normalizeId(id);
      newUsedIds.add(normalizedId);
      newInvoiceMap.set(normalizedId, {
        saleNumber: sale.saleNumber,
        saleId,
      });
    });
    applyUsedInvoiceMaps(newUsedIds, newInvoiceMap);
  }, [applyUsedInvoiceMaps]);

  // Видаляє з usedInvoiceIds накладні, які перестали бути прив'язаними до замовлення після збереження
  const releaseSaleInvoices = useCallback((
    previousSale: { _id?: any; invoiceIds?: any[] } | null | undefined,
    savedSale: { _id?: any; invoiceIds?: any[] }
  ) => {
    if (!previousSale?.invoiceIds?.length) return;
    const saleId = normalizeId(savedSale._id);
    const newIds = new Set((savedSale.invoiceIds || []).map((id: any) => normalizeId(id)));
    const removedIds = previousSale.invoiceIds
      .map((id: any) => normalizeId(id))
      .filter(id => !newIds.has(id));
    if (removedIds.length === 0) return;

    const nextUsedIds = new Set(usedInvoiceIdsRef.current);
    const nextInvoiceMap = new Map(invoiceToSaleMapRef.current);
    let changed = false;
    removedIds.forEach(id => {
      const mappedSaleId = nextInvoiceMap.get(id)?.saleId;
      // Звільняємо накладну, якщо вона була прив'язана до цього замовлення (або мапа її не знає)
      if (!mappedSaleId || mappedSaleId === saleId) {
        nextInvoiceMap.delete(id);
        nextUsedIds.delete(id);
        changed = true;
      }
    });
    if (changed) {
      applyUsedInvoiceMaps(nextUsedIds, nextInvoiceMap);
    }
  }, [applyUsedInvoiceMaps]);

  const refreshUsedInvoiceIds = useCallback(async (force = false): Promise<{
    usedIds: Set<string>;
    invoiceMap: Map<string, { saleNumber?: string; saleId: string }>;
  }> => {
    const now = Date.now();
    const cache = usedInvoiceIdsCacheRef.current;
    if (
      !force &&
      cache &&
      (now - cache.timestamp) < USED_INVOICE_CACHE_DURATION &&
      cache.usedIds.size > 0
    ) {
      usedInvoiceIdsRef.current = cache.usedIds;
      invoiceToSaleMapRef.current = cache.invoiceMap;
      return { usedIds: cache.usedIds, invoiceMap: cache.invoiceMap };
    }

    const params = new URLSearchParams();
    params.append('limit', '10000');
    params.append('hasInvoices', 'true');
    // Легка проєкція: для картки використаних накладних потрібні тільки ці поля,
    // інакше API повертає повні документи продажів (saleItems, paymentInfo тощо) — дуже повільно
    params.append('fields', '_id,saleNumber,invoiceIds');

    const response = await fetch(`/api/sales?${params}`, { credentials: 'include' });
    if (!response.ok) {
      return { usedIds: usedInvoiceIdsRef.current, invoiceMap: invoiceToSaleMapRef.current };
    }

    const data = await response.json();
    const allSales = data.sales || [];
    const fullUsedIds = new Set<string>();
    const fullInvoiceMap = new Map<string, { saleNumber?: string; saleId: string }>();

    allSales.forEach((sale: any) => {
      if (sale.invoiceIds) {
        sale.invoiceIds.forEach((id: any) => {
          const normalizedId = normalizeId(id);
          fullUsedIds.add(normalizedId);
          fullInvoiceMap.set(normalizedId, {
            saleNumber: sale.saleNumber,
            saleId: normalizeId(sale._id),
          });
        });
      }
    });

    applyUsedInvoiceMaps(fullUsedIds, fullInvoiceMap);
    return { usedIds: fullUsedIds, invoiceMap: fullInvoiceMap };
  }, [USED_INVOICE_CACHE_DURATION, applyUsedInvoiceMaps]);

  const resetPaymentDialogFields = useCallback(() => {
    setPaymentTypes([]);
    setPrepaymentAmount(0);
    setPrepaymentSource('');
    setPrepaymentSenderId('');
    setPrepaymentSenderName('');
    setControlAmount(null);
    setFopSenderId('');
    setFopAmount(0);
    setCashAmountUAH(0);
    setCashAmountUSD(0);
    setTransferAmount(0);
    setFocusedPaymentAmountField(null);
    fopAmountTouchedRef.current = false;
  }, []);

  // Позначає зміни від дій користувача
  const markOrderDirty = useCallback(() => {
    if (isLoadingOrder || isFullOrderLoad) return;
    userEditedSinceBaselineRef.current = true;
    dirtyOverrideRef.current = true; // Примусове відстеження на короткий час
    setHasChanges(true);
    
    // Автоматично скидаємо примусове відстеження через 3 секунди
    setTimeout(() => {
      dirtyOverrideRef.current = false;
    }, 3000);
  }, [isLoadingOrder, isFullOrderLoad]);
  
  // Функція для отримання курсу USD за дату
  const fetchUsdRateByDate = async (date: string, forceUpdate: boolean = false): Promise<number | null> => {
    try {
      const response = await fetch(`/api/currency-rates/by-date?date=${date}&forceUpdate=${forceUpdate}`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.rates && Object.keys(data.rates).length > 0) {
          const rate = data.rates.USD; // Використовуємо нову структуру даних
          if (rate && rate > 0) {
            // Округлюємо до 2 знаків після коми (соті)
            const roundedRate = Math.round(rate * 100) / 100;
            return roundedRate;
          }
        }
      }
      return null; // Повертаємо null замість 0, коли курс відсутній
    } catch (error) {
      console.error('Помилка завантаження курсу USD:', error);
      return null;
    }
  };

  // Функція для завантаження курсу USD для нового замовлення
  const loadUsdRateForDate = useCallback(async (date: string) => {
    if (!date) return;

    try {
      const rate = await fetchUsdRateByDate(date, true); // forceUpdate=true для нового замовлення
      if (isMountedRef.current) {
        setUsdRate(rate); // Встановлюємо rate (може бути null або число)
        setIsUsdRateManual(false); // Скидаємо прапорець ручного встановлення
        setUsdRateNeedsReview(false);
      }
      // Не показуємо попередження - курс не є обов'язковим для створення замовлення
    } catch (error) {
      console.error('Помилка завантаження курсу USD для нового замовлення:', error);
      if (isMountedRef.current) {
        setUsdRate(null);
        setIsUsdRateManual(false);
        setUsdRateNeedsReview(false);
      }
      // Не показуємо помилку - користувач зможе встановити курс пізніше
    }
  }, [fetchUsdRateByDate, isMountedRef]);

  // Перевірка автентифікації та прав доступу
  useEffect(() => {
    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', { credentials: 'include' });
        if (response.ok) {
          const data = await response.json();
          setUserPermissions(data.user.permissions);
          
          if (!data.user.permissions?.sales && !data.user.permissions?.salesView) {
            router.push('/catalog');
            return;
          }
        }
      } catch (error) {
        console.error('Помилка при отриманні прав доступу:', error);
      }
    };

    if (isAuthenticated) {
      fetchUserPermissions();
    }
  }, [isAuthenticated, isLoading, router]);

  // Список користувачів для колонки «Відповідальний» і фільтра (ім'я за ID)
  useEffect(() => {
    if (!isAuthenticated || (!userPermissions?.sales && !userPermissions?.salesView)) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/users/active', { credentials: 'include' });
        if (!response.ok) return;
        const data = await response.json();
        const list = data.users || [];
        if (!cancelled) {
          setUsers(
            list.map((u: { _id: unknown; name?: string; roles?: string[]; role?: string }) => ({
              _id: normalizeId(u._id),
              name: u.name || '',
              roles: u.roles,
              role: u.role
            }))
          );
        }
      } catch {
        // ігноруємо — таблиця покаже «-» якщо список недоступний
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, userPermissions]);

  // Функція для завантаження даних накладних для продажів
  const loadInvoiceDataForSales = useCallback(async (salesData: any[]) => {
    // Збираємо всі ID накладних з усіх продажів для оптимізації (один запит замість багатьох)
    const allInvoiceIds = new Set<string>();
    const saleToInvoiceIdsMap = new Map<string, string[]>();

    salesData.forEach((sale: any) => {
      if (sale.invoiceIds && sale.invoiceIds.length > 0) {
        const normalizedIds = sale.invoiceIds.map((id: any) => normalizeId(id));
        saleToInvoiceIdsMap.set(sale._id, normalizedIds);
        normalizedIds.forEach((id: string) => allInvoiceIds.add(id));
      }
    });

    // Якщо немає накладних, повертаємо дані без змін
    if (allInvoiceIds.size === 0) {
      return salesData;
    }

    // Завантажуємо всі накладні одним запитом
    let allShipmentsData: any[] = [];
    try {
      const idsArray = Array.from(allInvoiceIds);
      const idsParam = idsArray.join(',');
      
      // Перевіряємо довжину URL (ліміт ~2000 символів для надійності)
      const estimatedUrlLength = `/api/shipments?ids=${idsParam}&includeAll=true`.length;
      const MAX_URL_LENGTH = 2000;
      
      if (estimatedUrlLength > MAX_URL_LENGTH) {
        // Якщо URL занадто довгий, розбиваємо на партії по 50 ID
        const batchSize = 50;
        const batches: string[][] = [];
        
        for (let i = 0; i < idsArray.length; i += batchSize) {
          batches.push(idsArray.slice(i, i + batchSize));
        }
        
        // Завантажуємо партіями паралельно
        const batchPromises = batches.map(batch => {
          const batchIds = batch.join(',');
          return fetch(`/api/shipments?ids=${batchIds}&includeAll=true`, {
            credentials: 'include',
          }).then(response => {
            if (response.ok) {
              return response.json();
            }
            return { shipments: [] };
          }).catch(() => ({ shipments: [] }));
        });
        
        const batchResults = await Promise.all(batchPromises);
        allShipmentsData = batchResults.flatMap(result => result.shipments || []);
      } else {
        // Звичайний запит для невеликих наборів даних
        const response = await fetch(`/api/shipments?ids=${idsParam}&includeAll=true`, {
          credentials: 'include',
        });

        if (response.ok) {
          const shipmentsData = await response.json();
          allShipmentsData = shipmentsData.shipments || [];
        } else {
          const errorText = await response.text();
          console.error('API shipments помилка:', response.status, errorText);
          // Не викидаємо помилку - повертаємо продажі без накладних
        }
      }
    } catch (error) {
      console.error('Помилка при завантаженні накладних:', error);
      // Не викидаємо помилку - повертаємо продажі без накладних
    }

    // Створюємо мапу ID накладної -> даних накладної для швидкого пошуку
    const shipmentMap = new Map<string, any>();
    allShipmentsData.forEach((shipment: any) => {
      const normalizedId = normalizeId(shipment._id);
      shipmentMap.set(normalizedId, shipment);
    });

    // Додаємо invoiceData до кожного продажу
    return salesData.map((sale: any) => {
      const invoiceIds = saleToInvoiceIdsMap.get(sale._id);
      if (invoiceIds && invoiceIds.length > 0) {
        const invoiceData = invoiceIds
          .map(id => shipmentMap.get(id))
          .filter(Boolean); // Фільтруємо undefined
        return {
          ...sale,
          invoiceData
        };
      }
      return sale;
    });
  }, []);

  // Завантаження першої сторінки та загальної кількості
  const loadSalesImpl = useCallback(async (silent: boolean) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }
      if (responsibleFilter !== 'all') {
        params.append('responsibleUserId', responsibleFilter);
      }
      appendSaleDateFilters(params, dateFromFilter, dateToFilter);
      if (paymentMethodFilter !== 'all') {
        params.append('paymentMethod', paymentMethodFilter);
      }
      if (deliveryMethodFilter !== 'all') {
        params.append('deliveryMethod', deliveryMethodFilter);
      }
      if (debouncedSearchTerm) {
        params.append('search', debouncedSearchTerm);
      }

      // Пагінація та загальна кількість для віртуалізованої таблиці
      if (debouncedSearchTerm) {
        params.append('limit', '1000');
      } else {
        params.append('limit', SALES_PAGE_SIZE.toString());
      }
      params.append('skip', '0');
      params.append('total', 'true');

      // Завантажуємо продажі з пагінацією
      const salesResponse = await fetch(`/api/sales?${params}`, {
        credentials: 'include',
      });

      if (!salesResponse.ok) {
        const errorText = await salesResponse.text();
        console.error('API sales помилка:', salesResponse.status, errorText);
        throw new Error(`HTTP error! status: ${salesResponse.status}: ${errorText}`);
      }

      const data = await salesResponse.json();
      const salesData = data.sales || [];
      const total =
        data.pagination?.total ??
        (typeof data.count === 'number' ? data.count : salesData.length);

      if (isMountedRef.current) {
        setTotalSalesCount(total);
      }

      // Карту використаних накладних тримаємо окремо (refreshUsedInvoiceIds),
      // а не з пагінованого списку — інакше зайняті накладні «випадають» з карти

      const salesWithInvoiceData = await loadInvoiceDataForSales(salesData);

      if (isMountedRef.current) {
        const prevSales = salesRef.current;
        const prevFirstPageIds = prevSales
          .slice(0, SALES_PAGE_SIZE)
          .filter((sale): sale is Sale => sale !== null)
          .map(sale => normalizeId(sale._id));
        const nextFirstPageIds = salesWithInvoiceData.map((sale: Sale) => normalizeId(sale._id));
        // Silent refresh keeps already loaded pages when the top slice is unchanged,
        // so the scroll position and loaded rows are not reset on window focus.
        const canPreservePages =
          silent &&
          prevSales.length === total &&
          prevFirstPageIds.length === nextFirstPageIds.length &&
          prevFirstPageIds.every((id, idx) => id === nextFirstPageIds[idx]);

        if (canPreservePages) {
          setSales(prev => {
            const nextSales = [...prev];
            salesWithInvoiceData.forEach((sale, idx) => {
              if (idx < nextSales.length) {
                nextSales[idx] = sale;
              }
            });
            return nextSales;
          });
          setLoadedPages(prev => {
            if (prev.has(0)) return prev;
            const next = new Set(prev);
            next.add(0);
            return next;
          });
        } else {
          // Створюємо масив правильної довжини для віртуалізації
          const salesArray: (Sale | null)[] = new Array(total).fill(null);
          salesWithInvoiceData.forEach((sale, idx) => {
            if (idx < salesArray.length) {
              salesArray[idx] = sale;
            }
          });
          setSales(salesArray);
          setLoadedPages(new Set([0]));
        }
      }
    } catch (error) {
      console.error('Error loading sales:', error);
      if (isMountedRef.current) {
        const errorMessage = error instanceof Error ? error.message : 'Невідома помилка';
        showNotification(`Помилка при завантаженні продажів: ${errorMessage}`, 'error');
      }
    } finally {
      if (!silent && isMountedRef.current) {
        setLoading(false);
      }
    }
  }, [statusFilter, responsibleFilter, dateFromFilter, dateToFilter, paymentMethodFilter, deliveryMethodFilter, debouncedSearchTerm, showNotification, loadInvoiceDataForSales, isMountedRef]);

  const loadSales = useCallback(() => loadSalesImpl(false), [loadSalesImpl]);
  const loadSalesSilent = useCallback(() => loadSalesImpl(true), [loadSalesImpl]);

  // Debounce пошуку для API-запитів
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchTerm(searchTerm.trim()), 500); // Збільшено до 500мс для менших оновлень
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Початкове завантаження продажів та карти використаних накладних
  useEffect(() => {
    if (isAuthenticated && userPermissions && (userPermissions.sales || userPermissions.salesView)) {
      loadSales();
      void refreshUsedInvoiceIds(false).catch(() => {});
    }
  }, [isAuthenticated, userPermissions, loadSales, refreshUsedInvoiceIds]);

  // Оновлюємо список при поверненні на вкладку (як на /admin/part-names та /admin/part-references)
  useEffect(() => {
    if (!(isAuthenticated && userPermissions && (userPermissions.sales || userPermissions.salesView))) {
      return;
    }

    const refreshSales = () => {
      if (document.visibilityState === 'visible') {
        void loadSalesSilent();
        void refreshUsedInvoiceIds(true).catch(() => {});
      }
    };

    window.addEventListener('focus', refreshSales);
    document.addEventListener('visibilitychange', refreshSales);
    return () => {
      window.removeEventListener('focus', refreshSales);
      document.removeEventListener('visibilitychange', refreshSales);
    };
  }, [isAuthenticated, userPermissions, loadSalesSilent, refreshUsedInvoiceIds]);

  // Helper to revert optimistic updates on error
  const revertOptimisticUpdate = () => {
    showNotification('Помилка при збереженні змін, оновлюємо дані...', 'warning');
    setTimeout(() => loadSales(), 100); // Відкладений виклик для уникнення циклічної залежності
  };

  // Helper functions for dialog management
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  
  const closeConfirmDialog = () => {
    setConfirmDialogOpen(false);
  };

  const [paymentDetailsDialogOpen, setPaymentDetailsDialogOpen] = useState(false);
  const [selectedShipment, setSelectedShipment] = useState<any>(null);
  // Сума угоди в USD: ціни #1 та #2 (без Екстра та Екстра+)
  const totalAmount = useMemo(() => {
    return saleItems.reduce((sum, item) => {
      const price1 = item.price1 ?? item.price ?? 0;
      const price2 = item.price2 ?? 0;
      const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
      return sum + (price1 + price2) * Math.max(0, effectiveQuantity);
    }, 0);
  }, [saleItems]);
  const [loadingShipmentDetails, setLoadingShipmentDetails] = useState<boolean>(false);
  const [shipmentDetailsOpen, setShipmentDetailsOpen] = useState<boolean>(false);
  const isDeclaredValueManualChangeRef = useRef<boolean>(false);
  const isRadioClickRef = useRef<boolean>(false);
  const [senders, setSenders] = useState<Array<{ _id: string; name: string }>>([]);

  useEffect(() => {
    if (!openDialog) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/senders', { credentials: 'include' });
        if (!response.ok) return;
        const data = await response.json();
        const list = data.senders || [];
        if (!cancelled) {
          setSenders(
            list
              .map((s: { _id: unknown; name?: string }) => ({
                _id: String(s._id),
                name: s.name || ''
              }))
              .sort((a: { _id: string; name: string }, b: { _id: string; name: string }) => a.name.localeCompare(b.name, 'uk'))
          );
        }
      } catch (e) {
        console.error('Помилка завантаження відправників для оплати:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [openDialog]);

  // Load the market USD rate only for a new order while the rate is not manual.
  // Existing orders keep their saved rate; a manual rate must not be overwritten.
  useEffect(() => {
    if (formData.saleDate && !editingSale && !isLoadingOrder && !isUsdRateManual) {
      loadUsdRateForDate(formData.saleDate);
    }
  }, [formData.saleDate, editingSale, isUsdRateManual, loadUsdRateForDate, isLoadingOrder]);

  // Завантаження курсу USD за дату замовлення для підказки (завжди завантажуємо за датою)
  useEffect(() => {
    const fetchTooltipRate = async () => {
      if (!formData.saleDate) return;

      try {
        const dateStr = formData.saleDate;
        const response = await fetch(
          `/api/currency-rates?currency=USD&dateFrom=${dateStr}&dateTo=${dateStr}`,
          { credentials: 'include' }
        );

        if (response.ok) {
          const data = await response.json();
          if (data.rates && data.rates.length > 0) {
            // Використовуємо курс продажу (sellRate)
            const rate = data.rates[0].sellRate;
            if (isMountedRef.current) {
              setTooltipUsdRate(rate);
            }
          } else {
            if (isMountedRef.current) {
              setTooltipUsdRate(null);
            }
          }
        } else {
          if (isMountedRef.current) {
            setTooltipUsdRate(null);
          }
        }
      } catch (error) {
        console.error('Помилка завантаження курсу USD для підказки:', error);
        if (isMountedRef.current) {
          setTooltipUsdRate(null);
        }
      }
    };

    fetchTooltipRate();
  }, [formData.saleDate]);

  // true, якщо поточний курс USD нижчий за курс на дату замовлення
  const isUsdRateBelowDateRate = Boolean(
    usdRate && usdRate > 0 && tooltipUsdRate && tooltipUsdRate > 0 && usdRate < tooltipUsdRate
  );

  // Режим, коли передоплата за накладеним платежем фактично надійшла на ФОП:
  // її сума переноситься у поле «Оплата на ФОП», а поле «Передоплата» блокується
  const isFopCodPrepaymentMode = Boolean(
    paymentTypes.includes('fop') &&
    paymentTypes.includes('cod') &&
    (prepaymentAmount || 0) > 0
  );

  // Контрольна сума з прив'язаних відправок (накладних)
  const invoiceAfterpaymentTotal = (selectedInvoiceData || []).reduce(
    (sum, invoice) => sum + (invoice.afterpaymentOnGoodsCost || 0),
    0
  );

  // Сума оголошеної вартості та передоплати з прив'язаних відправок (накладних)
  const invoiceAnnouncedTotal = (selectedInvoiceData || []).reduce(
    (sum, invoice) => sum + (invoice.announcedPrice || 0),
    0
  );
  const invoicePrepaymentTotal = Math.max(0, invoiceAnnouncedTotal - invoiceAfterpaymentTotal);

  // Якщо обрано ФОП і у відправці немає контрольної суми — накладений платіж не обирається:
  // вся сума йде через ФОП, а передоплата в COD не потрібна
  const isCodUnavailableByFop = Boolean(
    paymentTypes.includes('fop') &&
    selectedInvoiceData.length > 0 &&
    invoiceAfterpaymentTotal <= 0
  );

  // Стан, коли COD було відмічено, але ФОП робить його непотрібним (контроль = 0)
  const isCodBlockedByFop = Boolean(
    paymentTypes.includes('fop') &&
    paymentTypes.includes('cod') &&
    selectedInvoiceData.length > 0 &&
    !((controlAmount ?? 0) > 0)
  );

  // Коли обрано COD без передоплати (тільки контроль) — сума ФОП не заповнюється автоматично.
  // Так само не заповнюємо її, якщо в накладній немає передоплати, але є контроль оплати —
  // за такого сценарію оплата не могла надійти на рахунок ФОП, навіть коли «Накладений платіж» не відмічено
  const isFopAmountEmpty = Boolean(
    paymentTypes.includes('fop') &&
    !isFopCodPrepaymentMode &&
    (
      paymentTypes.includes('cod') ||
      (selectedInvoiceData.length > 0 && invoicePrepaymentTotal <= 0 && invoiceAfterpaymentTotal > 0)
    )
  );

  // Автозаповнення суми «Оплата на ФОП» (для зручності, значення можна редагувати):
  // - якщо є передоплата за накладеним платежем — у поле ФОП пишеться сума передоплати;
  // - якщо накладений платіж обрано, але передоплати немає (тільки контроль) — поле лишається порожнім;
  // - якщо в накладній немає передоплати, але є контроль оплати — поле теж лишається порожнім
  //   (оплата не могла надійти на рахунок ФОП), навіть коли «Накладений платіж» не відмічено;
  // - інакше — вся сума угоди в грн (з накладної або розрахована за курсом);
  // - після ручного введення суму не чіпаємо — користувач може вносити будь-яке значення самостійно
  useEffect(() => {
    if (!paymentTypes.includes('fop')) {
      if (fopAmount !== 0) {
        setFopAmount(0);
      }
      fopAmountTouchedRef.current = false;
      return;
    }

    if (fopAmountTouchedRef.current) {
      return;
    }

    const orderTotalUAH = declaredValue || (totalAmount * (usdRate || 1));
    const nextAmount = isFopCodPrepaymentMode
      ? (prepaymentAmount || 0)
      : isFopAmountEmpty
        ? 0
        : orderTotalUAH;
    if (fopAmount !== nextAmount) {
      setFopAmount(nextAmount);
    }
  }, [paymentTypes, isFopCodPrepaymentMode, isFopAmountEmpty, prepaymentAmount, declaredValue, totalAmount, usdRate, fopAmount]);

  // У режимі ФОП + накладений платіж джерело передоплати автоматично позначається як ФОП
  useEffect(() => {
    if (isFopCodPrepaymentMode && fopSenderId && !prepaymentSource) {
      setPrepaymentSource('fop');
      setPrepaymentSenderId(fopSenderId);
    }
  }, [isFopCodPrepaymentMode, fopSenderId, prepaymentSource]);

  // Якщо COD став недоступним через ФОП (немає контрольної суми у відправці) —
  // автоматично знімаємо вибір і очищаємо його поля, щоб передоплата лишилась порожньою
  useEffect(() => {
    if (isCodBlockedByFop) {
      setPaymentTypes(prev => prev.filter(t => t !== 'cod'));
      setPrepaymentAmount(0);
      setPrepaymentSource('');
      setPrepaymentSenderId('');
      setControlAmount(null);
    }
  }, [isCodBlockedByFop]);

  // Відправник ФОП автоматично підставляється з накладної (за збігом назви відправника)
  useEffect(() => {
    if (!paymentTypes.includes('fop') || fopSenderId || senders.length === 0) {
      return;
    }

    const invoiceSenderName = (selectedInvoiceData || [])
      .map((invoice) => (invoice.senderName || '').trim())
      .find((name) => name.length > 0);
    if (!invoiceSenderName) {
      return;
    }

    const matchedSender = senders.find(
      (sender) => sender.name.trim().toLowerCase() === invoiceSenderName.toLowerCase()
    );
    if (matchedSender) {
      setFopSenderId(matchedSender._id);
    }
  }, [paymentTypes, fopSenderId, senders, selectedInvoiceData]);

  // Функція для нормалізації дати
  const normalizeDate = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toISOString().split('T')[0];
  };

  // Функція для перерахунку Екстра при зміні цін #1 або #2
  // Сценарій 1: Екстра = (Сума угоди в грн / Курс $) - (Ціна #1 + Ціна #2 + Екстра+)
  // Розподіляється пропорційно до суми (Ціна #1 + Ціна #2 + Екстра+) кожного товару
  // ВАЖЛИВО: Розподіляється тільки між ефективними (неповерненими) товарами
  const recalculateExtra = (
    items: Array<{
      id: string;
      partId?: string;
      itemNumber: string;
      name: string;
      brandModel?: string;
      quantity: number;
      price: number;
      price1?: number;
      price2?: number;
      priceExtra?: number;
      priceExtraPlus?: number;
      pricePercent?: number;
      available?: number;
      returnedQuantity?: number;
      isExtraManuallySet?: boolean;
    }>,
    currentUsdRate: number | null,
    currentDeclaredValue: number | null
  ) => {
    if (!currentUsdRate || currentUsdRate <= 0 || !currentDeclaredValue || currentDeclaredValue <= 0) {
      // Якщо немає курсу або суми угоди, залишаємо Екстра без змін
      // Користувач зможе встановити курс пізніше для автоматичного розрахунку
      return items.map(item => ({
        ...item,
        priceExtra: item.isExtraManuallySet ? item.priceExtra : 0, // Зберігаємо вручну встановлене значення
        // Зберігаємо вручну встановлені значення priceExtraPlus та pricePercent
        priceExtraPlus: item.priceExtraPlus ?? 0,
        pricePercent: item.pricePercent ?? 7
      }));
    }

    // Обчислюємо загальну суму в доларах (Сума угоди в грн / Курс $)
    const totalInUSD = currentDeclaredValue / currentUsdRate;

    // Обчислюємо загальну суму товарів БЕЗ Екстра (Ціна #1 + Ціна #2 + Екстра+) тільки для ефективних (неповернених) товарів
    const totalItemsSumWithoutExtra = items.reduce((sum, item) => {
      const price1 = item.price1 ?? item.price ?? 0;
      const price2 = item.price2 ?? 0;
      const priceExtraPlus = item.priceExtraPlus ?? 0;
      const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);
      // Розподіляємо Екстру тільки між ефективними товарами (з effectiveQuantity > 0)
      if (effectiveQuantity <= 0) {
        return sum; // Пропускаємо повністю повернені товари
      }
      const itemTotal = (price1 + price2 + priceExtraPlus) * Math.max(0, effectiveQuantity);
      return sum + itemTotal;
    }, 0);

    // Якщо немає товарів, повертаємо без змін
    if (items.length === 0) {
      return items;
    }

    // Якщо загальна сума товарів (без Екстра) вже перевищує або дорівнює загальній сумі в USD,
    // встановлюємо Екстра в 0 для всіх товарів
    // Але зберігаємо прапорець isExtraManuallySet, якщо він був встановлений
    if (totalItemsSumWithoutExtra >= totalInUSD) {
      return items.map(item => ({
        ...item,
        priceExtra: 0,
        // Зберігаємо вручну встановлені значення priceExtraPlus та pricePercent
        priceExtraPlus: item.priceExtraPlus ?? 0,
        pricePercent: item.pricePercent ?? 7
      }));
    }

    // Якщо загальна сума товарів дорівнює 0, але є загальна сума в USD, розподіляємо рівномірно
    // Тільки серед ефективних (неповернених) товарів
    if (totalItemsSumWithoutExtra <= 0) {
      const totalQuantity = items.reduce((sum, item) => {
        const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);
        // Рахуємо тільки ефективні товари
        if (effectiveQuantity <= 0) {
          return sum;
        }
        return sum + Math.max(0, effectiveQuantity);
      }, 0);
      if (totalQuantity > 0) {
        return items.map(item => {
          const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);
          // Якщо товар повністю повернено, залишаємо Екстру 0
          if (effectiveQuantity <= 0) {
            return {
              ...item,
              priceExtra: 0,
              priceExtraPlus: item.priceExtraPlus ?? 0,
              pricePercent: item.pricePercent ?? 7
            };
          }
          const itemQuantity = Math.max(0, effectiveQuantity);
          const proportion = itemQuantity / totalQuantity;
          const itemShareInUSD = totalInUSD * proportion;
          const price1 = item.price1 ?? item.price ?? 0;
          const price2 = item.price2 ?? 0;
          const priceExtraPlus = item.priceExtraPlus ?? 0;
          const itemSum = (price1 + price2 + priceExtraPlus) * itemQuantity;
          const extraAmount = itemShareInUSD - itemSum;
          const roundedExtra = Math.round(extraAmount * 100) / 100;
          return {
            ...item,
            priceExtra: Math.max(0, roundedExtra),
            // Зберігаємо вручну встановлені значення priceExtraPlus та pricePercent
            priceExtraPlus: item.priceExtraPlus ?? 0,
            pricePercent: item.pricePercent ?? 7
          };
        });
      }
      return items.map(item => ({
        ...item,
        priceExtra: 0,
        // Зберігаємо вручну встановлені значення priceExtraPlus та pricePercent
        priceExtraPlus: item.priceExtraPlus ?? 0,
        pricePercent: item.pricePercent ?? 7
      }));
    }

    // Розподіляємо загальну суму в USD пропорційно до суми (Ціна #1 + Ціна #2 + Екстра+) кожного товару
    // Екстра = (Загальна сума в USD * Пропорція товару) - (Ціна #1 + Ціна #2 + Екстра+)
    // Розподіляємо тільки серед ефективних (неповернених) товарів
    return items.map(item => {
      const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);

      // Якщо товар повністю повернено, залишаємо Екстру 0 і не розподіляємо на нього
      if (effectiveQuantity <= 0) {
        return {
          ...item,
          priceExtra: 0,
          priceExtraPlus: item.priceExtraPlus ?? 0,
          pricePercent: item.pricePercent ?? 7
        };
      }

      // Якщо користувач явно встановив Екстра в 0, не перераховуємо його
      if (item.isExtraManuallySet && (item.priceExtra === 0 || item.priceExtra === null || item.priceExtra === undefined)) {
        return {
          ...item,
          priceExtra: 0
        };
      }

      const price1 = item.price1 ?? item.price ?? 0;
      const price2 = item.price2 ?? 0;
      const priceExtraPlus = item.priceExtraPlus ?? 0;
      const itemSum = (price1 + price2 + priceExtraPlus) * Math.max(0, effectiveQuantity);

      // Пропорція товару в загальній сумі (без Екстра)
      const proportion = itemSum / totalItemsSumWithoutExtra;

      // Частка товару в загальній сумі USD
      const itemShareInUSD = totalInUSD * proportion;

      // Екстра = Частка в USD - (Ціна #1 + Ціна #2 + Екстра+)
      const extraAmount = itemShareInUSD - itemSum;

      // Округлюємо до 2 знаків після коми
      const roundedExtra = Math.round(extraAmount * 100) / 100;

      // Перевіряємо, щоб сума товарів з Екстра не перевищувала загальну суму в USD
      const itemTotalWithExtra = itemSum + roundedExtra;
      if (itemTotalWithExtra > itemShareInUSD && roundedExtra > 0) {
        // Якщо перевищує, зменшуємо Екстра до максимально можливого значення
        const maxExtra = Math.max(0, itemShareInUSD - itemSum);
        return {
          ...item,
          priceExtra: Math.round(maxExtra * 100) / 100, // Екстра не може бути від'ємною
          // Зберігаємо вручну встановлені значення priceExtraPlus та pricePercent
          priceExtraPlus: item.priceExtraPlus ?? 0,
          pricePercent: item.pricePercent ?? 7
        };
      }

      return {
        ...item,
        priceExtra: Math.max(0, roundedExtra), // Екстра не може бути від'ємною
        // Зберігаємо вручну встановлені значення priceExtraPlus та pricePercent
        priceExtraPlus: item.priceExtraPlus ?? 0,
        pricePercent: item.pricePercent ?? 7
      };
    });
  };

 // Функція для валідації та коригування Екстра, щоб загальна сума не перевищувала declaredValue
 // ВАЖЛИВО: Коригується тільки серед ефективних (неповернених) товарів
  const validateAndAdjustExtra = (
    items: Array<{
      id: string;
      partId?: string;
      itemNumber: string;
      name: string;
      brandModel?: string;
      quantity: number;
      price: number;
      price1?: number;
      price2?: number;
      priceExtra?: number;
      priceExtraPlus?: number;
      pricePercent?: number;
      available?: number;
      returnedQuantity?: number;
      isExtraManuallySet?: boolean;
    }>,
    currentUsdRate: number | null,
    currentDeclaredValue: number | null
  ) => {
    if (!currentUsdRate || currentUsdRate <= 0 || !currentDeclaredValue || currentDeclaredValue <= 0) {
      return items;
    }

    // Обчислюємо загальну суму в доларах (без урахування % від продажу)
    // Тільки для ефективних (неповернених) товарів
    const totalInUSD = items.reduce((sum, item) => {
      const price1 = item.price1 ?? item.price ?? 0;
      const price2 = item.price2 ?? 0;
      const priceExtra = item.priceExtra ?? 0;
      const priceExtraPlus = item.priceExtraPlus ?? 0;
      // pricePercent не враховується в сумі угоди, оскільки це комісія
      const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);
      // Пропускаємо повністю повернені товари
      if (effectiveQuantity <= 0) {
        return sum;
      }
      const itemTotal = (price1 + price2 + priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity);
      // pricePercent không tính vào phép tính giá iced, vì nó là hoa tiêu
      return sum + itemTotal;
    }, 0);

    // pricePercent không tính vào phép tính giá iced, vì nó là hoa tiêu
    const maxTotalInUSD = currentDeclaredValue / currentUsdRate;

    // якщо загальна сума не перевищує максимум, повертаємо без змін
    if (totalInUSD <= maxTotalInUSD) {
      return items;
    }

    // Якщо перевищує, коригуємо Екстра пропорційно
    // Тільки серед ефективних (неповернених) товарів
    const excess = totalInUSD - maxTotalInUSD;
    const totalExtra = items.reduce((sum, item) => {
      const priceExtra = item.priceExtra ?? 0;
      const priceExtraPlus = item.priceExtraPlus ?? 0;
      const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);
      // Пропускаємо повністю повернені товари
      if (effectiveQuantity <= 0) {
        return sum;
      }
      return sum + ((priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity));
    }, 0);

    if (totalExtra <= 0) {
      // Якщо немає Екстра, повертаємо без змін (не можна зменшити price1 або price2 автоматично)
      return items;
    }

    // Зменшуємо Екстра пропорційно
    // Але не змінюємо товари, де користувач явно встановив Екстра в 0
    // Ігноруємо повністю повернені товари
    return items.map(item => {
      const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);

      // Якщо товар повністю повернено, залишаємо його без змін
      if (effectiveQuantity <= 0) {
        return item;
      }

      // Якщо користувач явно встановив Екстра в 0, не змінюємо його
      if (item.isExtraManuallySet && (item.priceExtra === 0 || item.priceExtra === null || item.priceExtra === undefined)) {
        return item;
      }

      const currentExtra = item.priceExtra ?? 0;
      const itemExtraTotal = currentExtra * effectiveQuantity;
      const proportion = totalExtra > 0 ? itemExtraTotal / totalExtra : 0;
      const reduction = excess * proportion;
      const newExtra = Math.max(0, currentExtra - (reduction / effectiveQuantity));
      const roundedExtra = Math.round(newExtra * 100) / 100;

      return {
        ...item,
        priceExtra: roundedExtra,
        // Зберігаємо вручну встановлені значення priceExtraPlus та pricePercent
        priceExtraPlus: item.priceExtraPlus ?? 0,
        pricePercent: item.pricePercent ?? 7
      };
    });
  };

  // Функція для перевірки чи є інші відправки на ту саму дату з тим самим номером отримувача
  const hasOtherShipmentsForSameDateAndPhone = () => {
    if (selectedInvoiceData.length === 0) return false;
    
    const firstInvoice = selectedInvoiceData[0];
    const firstPhone = firstInvoice.recipientPhone?.replace(/\D/g, '') || '';
    const firstDate = normalizeDate(firstInvoice.dateCreated || firstInvoice.createdAt || '');
    
    if (!firstPhone || !firstDate) return false;
    
    // Перевіряємо чи є інші відправки в allShipments з тією ж датою та телефоном
    const otherShipments = allShipments.filter((shipment: any) => {
      const shipmentPhone = shipment.recipientPhone?.replace(/\D/g, '') || '';
      const shipmentDate = normalizeDate(shipment.dateCreated || shipment.createdAt || '');
      
      // Нормалізуємо shipment._id для порівняння
      const shipmentId = shipment._id ? normalizeId(shipment._id) : '';
      if (!shipmentId) return false;
      
      const isAlreadyAdded = selectedInvoiceData.some(inv => {
        return inv._id ? normalizeId(inv._id) === shipmentId : false;
      });
      
      const isShipmentArchived = shipment.isArchived || shipment.status === 'archived';
      return shipmentPhone === firstPhone &&
             shipmentDate === firstDate &&
             !isShipmentArchived &&
             !isAlreadyAdded &&
             !usedInvoiceIdsRef.current.has(shipmentId);
    });
    
    return otherShipments.length > 0;
  };

  // Нова логіка розрахунків відповідно до вимог

  // Розрахунок для самовивозу та Нової Пошти без відправки (основна валюта $)
  useEffect(() => {
    // Не виконуємо під час завантаження замовлення
    if (isLoadingOrder || isOrderJustLoaded) {
      return;
    }

    // Не виконуємо, якщо це ручна зміна declaredValue
    if (isDeclaredValueManual) {
      return;
    }

    // Для нового замовлення (без editingSale) розраховуємо тільки коли є товари,
    // щоб уникнути розрахунку з попередніх даних та запису 0 у порожній формі
    if (!editingSale && saleItems.length === 0) {
      return;
    }

    // Для самовивозу та Нової Пошти без відправки розраховуємо "Сума угоди (грн)"
    // ВИКЛЮЧЕННЯ: Нова Пошта з відправкою - "Сума угоди (грн)" не змінюється автоматично
    if ((deliveryMethod === 'self-pickup' || deliveryMethod === 'nova-poshta' || !deliveryMethod) &&
        usdRate && usdRate > 0 && !selectedInvoiceData?.length) {

      setIsAutoCalculating(true);

      const sum1 = saleItems.reduce((sum, item) => {
        const price1 = item.price1 ?? item.price ?? 0;
        const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
        return sum + (price1 * Math.max(0, effectiveQuantity));
      }, 0);
      const sum2 = saleItems.reduce((sum, item) => {
        const price2 = item.price2 ?? 0;
        const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
        return sum + (price2 * Math.max(0, effectiveQuantity));
      }, 0);
      const totalExtra = saleItems.reduce((sum, item) => {
        const priceExtra = item.priceExtra ?? 0;
        const priceExtraPlus = item.priceExtraPlus ?? 0;
        const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
        return sum + ((priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity));
      }, 0);
      const totalSum = sum1 + sum2 + totalExtra;
      const calculatedValue = Math.round(totalSum * usdRate);
      
      // Валідація: сума угоди не може бути меншою за розрахункову суму товарів
      // Якщо розрахункова сума менша за поточну declaredValue, не оновлюємо її
      if (declaredValue && calculatedValue < declaredValue) {
        // Не оновлюємо declaredValue, щоб уникнути ситуації коли сума угоди < розрахункової суми
        setIsAutoCalculating(false);
        return;
      }
      
      // Оновлюємо тільки якщо є реальна різниця і розрахункова сума не менша
      if (!declaredValue || Math.abs(declaredValue - calculatedValue) > 1) {
        setDeclaredValue(calculatedValue);
      }
      
      setIsAutoCalculating(false);
    }
  }, [saleItems, usdRate, isDeclaredValueManual, isLoadingOrder, isOrderJustLoaded, deliveryMethod, selectedInvoiceData]);

  // Розрахунок для Нової Пошти з відправкою - буде реалізовано покроково за інструкціями
  useEffect(() => {
    // Тимчасово вимкнено для покрокової реалізації
    return;
  }, []);

  
  // Завантаження відправок для вибору накладної (базовий список: активні + архівні)
  const loadShipments = async () => {
    if (!invoiceDialogOpen || shipmentsLoadInFlightRef.current) {
      return;
    }

    setLoadingShipments(true);
    setFoundInvoiceInOtherSale(null);
    try {
      const SHIPMENTS_PAGE_SIZE = 500;
      const MAX_PAGES_TO_LOAD = 20;
      const PAGES_BATCH_SIZE = 4; // Обмежуємо паралельні запити, щоб не перевантажувати API/БД
      const cacheTimestamp = Date.now();
      const shouldUseCache = shipmentsCache && (cacheTimestamp - shipmentsCache.timestamp) < SHIPMENTS_CACHE_DURATION;

      if (shouldUseCache) {
        setAllShipments(shipmentsCache.data || []);
        return;
      }

      const params = new URLSearchParams();
      params.append('outgoingShipments', 'true');
      params.append('includeAll', 'true');
      params.append('fields', SHIPMENT_LIST_FIELDS);
      params.append('skipEnrichment', 'true');
      const queryString = params.toString();

      const fetchPage = (page: number) =>
        fetch(`/api/shipments?limit=${SHIPMENTS_PAGE_SIZE}&skip=${(page - 1) * SHIPMENTS_PAGE_SIZE}&${queryString}`, {
          credentials: 'include',
        });

      shipmentsLoadInFlightRef.current = true;
      try {
        const firstPageResponse = await fetchPage(1);
        if (!firstPageResponse.ok) {
          throw new Error(`HTTP error! status: ${firstPageResponse.status}`);
        }
        const firstPageData = await firstPageResponse.json();
        const mergedShipments: any[] = firstPageData.shipments || [];

        // Першу сторінку показуємо одразу, решту догружаємо у фоні —
        // інакше діалог довго висить на спінері «Завантаження»
        setAllShipments(mergedShipments);
        setLoadingShipments(false);

        const total = firstPageData.pagination?.total || firstPageData.total || mergedShipments.length;
        const totalPages = Math.min(Math.ceil(total / SHIPMENTS_PAGE_SIZE), MAX_PAGES_TO_LOAD);

        const seenIds = new Set<string>();
        mergedShipments.forEach((shipment: any) => {
          const id = shipment?._id ? normalizeId(shipment._id) : '';
          if (id) seenIds.add(id);
        });

        let allPagesLoaded = totalPages <= 1;
        if (totalPages > 1) {
          try {
            for (let batchStart = 2; batchStart <= totalPages; batchStart += PAGES_BATCH_SIZE) {
              const batchEnd = Math.min(batchStart + PAGES_BATCH_SIZE - 1, totalPages);
              const responses = await Promise.all(
                Array.from({ length: batchEnd - batchStart + 1 }, (_, i) => fetchPage(batchStart + i))
              );
              for (const response of responses) {
                if (!response.ok) continue;
                const pageData = await response.json();
                (pageData.shipments || []).forEach((shipment: any) => {
                  const id = shipment?._id ? normalizeId(shipment._id) : '';
                  if (!id || seenIds.has(id)) return;
                  seenIds.add(id);
                  mergedShipments.push(shipment);
                });
              }
              setAllShipments([...mergedShipments]);
            }
            allPagesLoaded = true;
          } catch (backgroundError) {
            // Залишаємо вже завантажені сторінки, але не кешуємо неповний список
            console.error('Помилка при дозавантаженні решти відправок:', backgroundError);
          }
        }

        if (allPagesLoaded) {
          setShipmentsCache({ data: mergedShipments, timestamp: cacheTimestamp });
        }
      } finally {
        shipmentsLoadInFlightRef.current = false;
      }
    } catch (error) {
      console.error('Помилка при завантаженні відправок:', error);
      showNotification('Помилка при завантаженні відправок', 'error');
      setAllShipments([]);
    } finally {
      setLoadingShipments(false);
    }
  };

  // Відображувані накладні обчислюються на льоту з базового списку allShipments
  const shipments = useMemo(() => {
    if (!invoiceDialogOpen) return [];

    return (allShipments || []).filter((shipment: any) => {
      const shipmentId = shipment?._id ? normalizeId(shipment._id) : '';
      if (!shipmentId) return false;

      const isInCurrentSale =
        selectedInvoiceData.some((inv: any) => inv?._id && normalizeId(inv._id) === shipmentId) ||
        (editingSale?.invoiceIds || []).some((id: any) => normalizeId(id) === shipmentId);

      const isInOtherSale = usedInvoiceIdsRef.current.has(shipmentId) && !isInCurrentSale;
      const isArchived = shipment.isArchived || shipment.status === 'archived';

      if (shipment.lastCreatedOnTheBasisNumber && !invoiceNumberFilter) {
        return false;
      }
      if (!isInCurrentSale && invoiceArchiveFilter === 'active' && isArchived) {
        return false;
      }
      if (!isInCurrentSale && invoiceArchiveFilter === 'archived' && !isArchived) {
        return false;
      }
      if (isInOtherSale && !isSelectingReplacementInvoice) {
        return false;
      }

      if (invoiceDateFilter && !shipmentMatchesInvoiceDateFilter(shipment, invoiceDateFilter)) {
        return false;
      }
      if (invoiceNumberFilter) {
        const filterDigits = invoiceNumberFilter.replace(/\D/g, '').trim();
        const shipmentDigits = String(shipment.documentNumber || '').replace(/\D/g, '');
        if (filterDigits && shipmentDigits !== filterDigits && String(shipment.documentNumber || '') !== invoiceNumberFilter) {
          return false;
        }
      }
      if (invoicePhoneFilter) {
        const filterDigits = invoicePhoneFilter.replace(/\D/g, '');
        const shipmentDigits = (shipment.recipientPhone || '').replace(/\D/g, '');
        if (filterDigits && !shipmentDigits.includes(filterDigits) && !filterDigits.includes(shipmentDigits)) {
          return false;
        }
      }
      if (invoiceRecipientFilter) {
        const name = (shipment.recipientFullName || '').toLowerCase();
        if (!name.includes(invoiceRecipientFilter.trim().toLowerCase())) {
          return false;
        }
      }
      return true;
    });
  }, [
    allShipments,
    invoiceDialogOpen,
    invoiceArchiveFilter,
    invoiceDateFilter,
    invoiceNumberFilter,
    invoicePhoneFilter,
    invoiceRecipientFilter,
    selectedInvoiceData,
    editingSale,
    isSelectingReplacementInvoice,
    usedInvoiceIds
  ]);

  // Якщо дату підставлено автоматично з дати замовлення і за нею немає доступних
  // накладних — знімаємо її, щоб не показувати порожній список
  useEffect(() => {
    if (!invoiceDialogOpen || loadingShipments) return;
    const hasOtherInvoiceFilters = invoiceNumberFilter || invoicePhoneFilter || invoiceRecipientFilter;
    if (
      autoInvoiceDateFilterRef.current &&
      invoiceDateFilter === autoInvoiceDateFilterRef.current &&
      !isSelectingReplacementInvoice &&
      invoiceArchiveFilter === 'active' &&
      !hasOtherInvoiceFilters &&
      shipments.length === 0
    ) {
      autoInvoiceDateFilterRef.current = '';
      setInvoiceDateFilter('');
    }
  }, [
    shipments,
    invoiceDialogOpen,
    loadingShipments,
    invoiceDateFilter,
    invoiceArchiveFilter,
    invoiceNumberFilter,
    invoicePhoneFilter,
    invoiceRecipientFilter,
    isSelectingReplacementInvoice
  ]);

  // Локальна перевірка «накладна в іншому замовленні / іншому режимі архіву» без додаткових запитів
  useEffect(() => {
    if (!invoiceDialogOpen) {
      setFoundInvoiceInOtherSale(null);
      return;
    }

    const isInCurrentSale = (shipmentId: string) =>
      selectedInvoiceData.some((inv: any) => inv?._id && normalizeId(inv._id) === shipmentId) ||
      (editingSale?.invoiceIds || []).some((id: any) => normalizeId(id) === shipmentId);

    if (invoiceNumberFilter && invoiceNumberFilter.trim().length > 0 && !isSelectingReplacementInvoice) {
      const filterDigits = invoiceNumberFilter.replace(/\D/g, '').trim();
      const matches = (allShipments || []).filter((shipment: any) => {
        const shipmentDigits = String(shipment.documentNumber || '').replace(/\D/g, '').trim();
        return shipmentDigits === filterDigits || shipment.documentNumber === invoiceNumberFilter;
      });

      for (const shipment of matches) {
        const shipmentId = shipment?._id ? normalizeId(shipment._id) : '';
        if (!shipmentId) continue;
        const inCurrentSale = isInCurrentSale(shipmentId);
        const isArchived = shipment.isArchived || shipment.status === 'archived';
        const isInOtherSale = usedInvoiceIdsRef.current.has(shipmentId) && !inCurrentSale;

        if (isInOtherSale) {
          const saleInfo = invoiceToSaleMapRef.current.get(shipmentId);
          setFoundInvoiceInOtherSale({
            documentNumber: shipment.documentNumber || invoiceNumberFilter,
            saleNumber: saleInfo?.saleNumber,
            isArchived
          });
          return;
        }
        if (!inCurrentSale && isArchived && invoiceArchiveFilter === 'active') {
          setFoundInvoiceInOtherSale({
            documentNumber: shipment.documentNumber || invoiceNumberFilter,
            isArchived: true,
            wrongArchiveMode: 'archived'
          });
          return;
        }
        if (!inCurrentSale && !isArchived && invoiceArchiveFilter === 'archived') {
          setFoundInvoiceInOtherSale({
            documentNumber: shipment.documentNumber || invoiceNumberFilter,
            isArchived: false,
            wrongArchiveMode: 'active'
          });
          return;
        }
      }
      setFoundInvoiceInOtherSale(null);
      return;
    }

    if (invoiceArchiveFilter === 'active' && (invoiceDateFilter || invoicePhoneFilter || invoiceRecipientFilter)) {
      const archivedMatches = (allShipments || []).filter((shipment: any) => {
        const isArchived = shipment.isArchived || shipment.status === 'archived';
        if (!isArchived) return false;
        const shipmentId = shipment?._id ? normalizeId(shipment._id) : '';
        if (!shipmentId || usedInvoiceIdsRef.current.has(shipmentId)) return false;
        if (invoiceDateFilter && !shipmentMatchesInvoiceDateFilter(shipment, invoiceDateFilter)) return false;
        if (invoicePhoneFilter) {
          const filterDigits = invoicePhoneFilter.replace(/\D/g, '');
          const shipmentDigits = (shipment.recipientPhone || '').replace(/\D/g, '');
          if (filterDigits && !shipmentDigits.includes(filterDigits) && !filterDigits.includes(shipmentDigits)) return false;
        }
        if (invoiceRecipientFilter) {
          const name = (shipment.recipientFullName || '').toLowerCase();
          if (!name.includes(invoiceRecipientFilter.trim().toLowerCase())) return false;
        }
        return true;
      });

      if (archivedMatches.length > 0) {
        const firstArchived = archivedMatches[0];
        setFoundInvoiceInOtherSale({
          documentNumber: firstArchived.documentNumber || 'знайдено',
          isArchived: true,
          wrongArchiveMode: 'archived'
        });
      } else {
        setFoundInvoiceInOtherSale(null);
      }
      return;
    }

    setFoundInvoiceInOtherSale(null);
  }, [
    invoiceDialogOpen,
    allShipments,
    invoiceNumberFilter,
    invoiceDateFilter,
    invoicePhoneFilter,
    invoiceRecipientFilter,
    invoiceArchiveFilter,
    isSelectingReplacementInvoice,
    selectedInvoiceData,
    editingSale,
    usedInvoiceIds
  ]);

  // Відкриття діалогу вибору накладної
  const handleOpenInvoiceDialog = async () => {
    // За замовчуванням фільтруємо накладні датою замовлення
    const defaultInvoiceDate = normalizeSaleDateForCompare(formData.saleDate);
    autoInvoiceDateFilterRef.current = defaultInvoiceDate;
    setInvoiceDateFilter(defaultInvoiceDate);
    setInvoiceNumberFilter('');
    setInvoicePhoneFilter('');
    setInvoiceRecipientFilter('');
    setInvoiceArchiveFilter('active');
    // Скидаємо режим вибору накладної для заміни, якщо він залишився
    setIsSelectingReplacementInvoice(false);
    isSelectingReplacementInvoiceRef.current = false;
    setReplacementItem(null);
    // Очищаємо тимчасовий стан при відкритті
    setTempSelectedInvoices(new Set());
    setTempSelectedInvoiceData([]);
    setFoundInvoiceInOtherSale(null);

    // Спочатку оновлюємо used IDs, щоб useEffect при відкритті фільтрував коректно
    try {
      await refreshUsedInvoiceIds(false);
    } catch (error) {
      console.error('Помилка при завантаженні всіх invoiceIds при відкритті діалогу:', error);
    }

    // Відкриття діалогу тригерить useEffect → loadShipments з актуальними used IDs
    setInvoiceDialogOpen(true);
  };

  // Додавання накладної до угоди
  const handleAddInvoice = (
    invoiceId: string,
    documentNumber: string,
    recipientFullName?: string,
    recipientPhone?: string,
    dateCreated?: string,
    createdAt?: string,
    status?: string,
    announcedPrice?: number,
    afterpaymentOnGoodsCost?: number,
    cityRecipient?: string,
    warehouseRecipientNumber?: string,
    recipientDateTime?: string,
    senderName?: string
  ) => {
    // Перевіряємо, чи накладна вже додана
    const exists = selectedInvoiceData.find(item => item._id === invoiceId);
    
    if (!exists) {
      // Якщо це перша накладна - додаємо без перевірки
      if (selectedInvoiceData.length === 0) {
        setSelectedInvoiceData([{
          _id: invoiceId,
          documentNumber,
          recipientFullName,
          recipientPhone,
          dateCreated,
          createdAt,
          status,
          announcedPrice,
          afterpaymentOnGoodsCost,
          cityRecipient,
          warehouseRecipientNumber,
          recipientDateTime,
          senderName
        }]);
        setSelectedInvoices(new Set([invoiceId]));
        
        // Встановлюємо оголошену вартість з накладної, якщо вона є
        if (announcedPrice !== undefined && announcedPrice !== null && announcedPrice > 0) {
          const roundedValue = Math.round(announcedPrice);
          setDeclaredValue(roundedValue);
          // Для Нової Пошти: блокуємо автоматичні зміни declaredValue
          setIsDeclaredValueManual(true);
          
          // Якщо спосіб доставки не встановлений, встановлюємо 'nova-poshta'
          if (!deliveryMethod || deliveryMethod === '') {
            setDeliveryMethod('nova-poshta');
          }
          
          // Розраховуємо курс, якщо є сума угоди
          // Обчислюємо totalAmount безпосередньо тут
          const sum1 = saleItems.reduce((sum, item) => {
            const price1 = item.price1 ?? item.price ?? 0;
            const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
            return sum + (price1 * Math.max(0, effectiveQuantity));
          }, 0);
          const sum2 = saleItems.reduce((sum, item) => {
            const price2 = item.price2 ?? 0;
            const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
            return sum + (price2 * Math.max(0, effectiveQuantity));
          }, 0);
          const sumExtra = saleItems.reduce((sum, item) => {
            const priceExtra = item.priceExtra ?? 0;
            const priceExtraPlus = item.priceExtraPlus ?? 0;
            const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
            return sum + ((priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity));
          }, 0);
          const totalSum = sum1 + sum2 + sumExtra;
          
          if (totalSum > 0) {
            const calculatedRate = roundedValue / totalSum;
            // Округлюємо до 2 знаків після коми (соті)
            const roundedRate = Math.round(calculatedRate * 100) / 100;
            setUsdRate(roundedRate);
            setIsUsdRateManual(false);
            setUsdRateNeedsReview(false);
          }
        }
        
        showNotification(`Накладна ${documentNumber} додана до угоди`, 'success');
      } else {
        // Якщо вже є додані накладні - перевіряємо телефон та дату
        const firstInvoice = selectedInvoiceData[0];
        
        // Нормалізуємо телефони (видаляємо всі символи, залишаємо тільки цифри)
        const firstPhone = firstInvoice.recipientPhone?.replace(/\D/g, '') || '';
        const newPhone = recipientPhone?.replace(/\D/g, '') || '';
        
        // Отримуємо дати (використовуємо dateCreated або createdAt)
        const firstDate = firstInvoice.dateCreated || firstInvoice.createdAt || '';
        const newDate = dateCreated || createdAt || '';
        
        // Нормалізуємо дати до формату YYYY-MM-DD для порівняння
        const normalizeDate = (dateStr: string) => {
          if (!dateStr) return '';
          const date = new Date(dateStr);
          return date.toISOString().split('T')[0];
        };
        
        const firstDateNormalized = normalizeDate(firstDate);
        const newDateNormalized = normalizeDate(newDate);
        
        // Перевіряємо збіг телефону та дати
        if (firstPhone && newPhone && firstPhone !== newPhone) {
          showNotification('Накладні повинні мати однаковий номер телефону', 'error');
          return;
        }
        
        if (firstDateNormalized && newDateNormalized && firstDateNormalized !== newDateNormalized) {
          showNotification('Накладні повинні мати однакову дату відправки', 'error');
          return;
        }
        
        // Якщо все збігається - додаємо накладну
        setSelectedInvoiceData(prev => {
          const newData = [...prev, {
          _id: invoiceId,
          documentNumber,
          recipientFullName,
          recipientPhone,
          dateCreated,
          createdAt,
          status,
          announcedPrice,
          afterpaymentOnGoodsCost,
          cityRecipient,
          warehouseRecipientNumber,
          recipientDateTime,
          senderName
          }];
          
          // Перераховуємо загальну оголошену вартість з усіх накладних
          const totalAnnouncedPrice = newData.reduce((sum: number, invoice: any) => {
            return sum + (invoice.announcedPrice || 0);
          }, 0);
          
          // Оновлюємо declaredValue, якщо є оголошена вартість
          if (totalAnnouncedPrice > 0) {
            const roundedValue = Math.round(totalAnnouncedPrice);
            setDeclaredValue(roundedValue);
            // Для Нової Пошти: блокуємо автоматичні зміни declaredValue
            setIsDeclaredValueManual(true);
            
            // При додаванні другої та наступних відправок скидаємо курс до курсу на дату замовлення
            // замість розрахунку на основі оголошеної вартості
            if (formData.saleDate) {
              fetchUsdRateByDate(formData.saleDate);
            }
          }
          
          return newData;
        });
        setSelectedInvoices(prev => new Set([...prev, invoiceId]));
        showNotification(`Накладна ${documentNumber} додана до угоди`, 'success');
      }
    } else {
      // Видаляємо накладну з угоди
      const updatedInvoices = selectedInvoiceData.filter(item => item._id !== invoiceId);
      setSelectedInvoiceData(updatedInvoices);
      setSelectedInvoices(prev => {
        const newSet = new Set(prev);
        newSet.delete(invoiceId);
        return newSet;
      });

      // Очищаємо прив'язку накладної від товарів-замін
      saleItems.forEach(item => {
        if (item.replacementInvoiceId && normalizeId(item.replacementInvoiceId) === normalizeId(invoiceId)) {
          updateSaleItem(item.id, {
            replacementInvoiceId: undefined
          });
        }
      });

      // Якщо видалили останню накладну - скидаємо блокування declaredValue
      if (updatedInvoices.length === 0) {
        setIsDeclaredValueManual(false);
      }

      showNotification(`Накладна ${documentNumber} видалена з угоди`, 'info');
    }
  };

  // Ефект для оновлення usedInvoiceIds при зміні editingSale
  // Видалилено - usedInvoiceIds тепер будується з основного запиту продажів

  // Базовий список накладних завантажується один раз при відкритті діалогу.
  // Режим архіву та всі фільтри застосовуються на льоту через useMemo вище.
  useEffect(() => {
    if (!invoiceDialogOpen) return;
    loadShipments();
  }, [invoiceDialogOpen]);

  // Завантаження діапазону продажів
  const loadSalesRange = useCallback(async (startIndex: number, stopIndex: number) => {
    // Під час пошуку всі результати завантажуються одним запитом у loadSales
    if (debouncedSearchTerm) return;

    const pageSize = SALES_PAGE_SIZE;
    const startPage = Math.floor(startIndex / pageSize);
    const stopPage = Math.floor(stopIndex / pageSize);

    // Визначаємо сторінки, які потрібно завантажити
    const pagesToLoad: number[] = [];
    for (let p = startPage; p <= stopPage; p++) {
      if (!loadedPages.has(p) && !loadingPages.has(p)) {
        pagesToLoad.push(p);
      }
    }

    if (pagesToLoad.length === 0) return;

    // Позначаємо сторінки як завантажувані
    setLoadingPages(prev => {
      const newSet = new Set(prev);
      pagesToLoad.forEach(p => newSet.add(p));
      return newSet;
    });

    try {
      // Завантажуємо всі сторінки паралельно
      const loadPromises = pagesToLoad.map(async (pageNum): Promise<{ pageNum: number; sales: Sale[] | null; error: string | null }> => {
        const params = new URLSearchParams();
        if (statusFilter !== 'all') {
          params.append('status', statusFilter);
        }
        if (paymentMethodFilter !== 'all') {
          params.append('paymentMethod', paymentMethodFilter);
        }
        if (deliveryMethodFilter !== 'all') {
          params.append('deliveryMethod', deliveryMethodFilter);
        }
        if (responsibleFilter !== 'all') {
          params.append('responsibleUserId', responsibleFilter);
        }
        appendSaleDateFilters(params, dateFromFilter, dateToFilter);
        
        params.append('limit', SALES_PAGE_SIZE.toString());
        params.append('skip', (pageNum * SALES_PAGE_SIZE).toString());

        const response = await fetch(`/api/sales?${params.toString()}`, {
          method: 'GET',
          credentials: 'include',
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error(`API sales помилка для сторінки ${pageNum}:`, response.status, errorText);
          return { pageNum, sales: null, error: `HTTP error! status: ${response.status}: ${errorText}` };
        }

        const data = await response.json();
        const salesData = data.sales || [];
        const salesWithInvoiceData = await loadInvoiceDataForSales(salesData);
        return { pageNum, sales: salesWithInvoiceData as Sale[], error: null };
      });

      const results = await Promise.all(loadPromises);
      const failedResults = results.filter((result) => result.sales === null);
      const successfulResults = results.filter(
        (result): result is { pageNum: number; sales: Sale[]; error: string | null } => result.sales !== null
      );

      if (failedResults.length > 0) {
        showNotification(
          `Не вдалося завантажити сторінки продажів: ${failedResults.map((result) => result.pageNum + 1).join(', ')}`,
          'error'
        );
      }

      if (successfulResults.length > 0) {
        // Мерджимо в глобальну мапу використаних накладних, а не перезаписуємо її частковою сторінкою
        const nextUsedIds = new Set(usedInvoiceIdsRef.current);
        const nextInvoiceMap = new Map(invoiceToSaleMapRef.current);

        successfulResults.forEach(({ sales: pageSales }) => {
          pageSales.forEach((sale) => {
            if (sale.invoiceIds && sale.invoiceIds.length > 0) {
              sale.invoiceIds.forEach((id: any) => {
                const normalizedId = normalizeId(id);
                nextUsedIds.add(normalizedId);
                nextInvoiceMap.set(normalizedId, {
                  saleNumber: sale.saleNumber,
                  saleId: sale._id
                });
              });
            }
          });
        });

        applyUsedInvoiceMaps(nextUsedIds, nextInvoiceMap);

        // Оновлюємо стан тільки для успішно завантажених сторінок
        setSales(prevSales => {
          const newSales = [...prevSales];
          successfulResults.forEach(({ pageNum, sales: pageSales }) => {
            const startIdx = pageNum * SALES_PAGE_SIZE;
            pageSales.forEach((sale, idx) => {
              if (startIdx + idx < newSales.length) {
                newSales[startIdx + idx] = sale;
              } else {
                while (newSales.length < startIdx + idx) {
                  newSales.push(null);
                }
                newSales.push(sale);
              }
            });
          });
          return newSales;
        });

        // Позначаємо як завантажені тільки успішні сторінки, щоб невдалі можна було повторити
        setLoadedPages(prev => {
          const newSet = new Set(prev);
          successfulResults.forEach(({ pageNum }) => newSet.add(pageNum));
          return newSet;
        });
      }
    } catch (error) {
      console.error('Помилка при завантаженні діапазону продажів:', error);
      const errorMessage = error instanceof Error ? error.message : 'Невідома помилка';
      showNotification(`Помилка при завантаженні продажів: ${errorMessage}`, 'error');
    } finally {
      // Прибираємо зі списку завантажуваних
      setLoadingPages(prev => {
        const newSet = new Set(prev);
        pagesToLoad.forEach(p => newSet.delete(p));
        return newSet;
      });
    }
  }, [statusFilter, paymentMethodFilter, deliveryMethodFilter, responsibleFilter, dateFromFilter, dateToFilter, debouncedSearchTerm, loadedPages, loadingPages, loadInvoiceDataForSales, applyUsedInvoiceMaps, showNotification]);

  // Helper functions for optimistic updates
  const addSaleOptimistically = (newSale: Sale) => {
    const newId = normalizeId(newSale._id);
    setSales(prevSales => {
      const exists = prevSales.some(sale => sale && normalizeId(sale._id) === newId);
      if (exists) {
        // Якщо існує, оновлюємо його замість додавання
        return prevSales.map(sale => (sale && normalizeId(sale._id) === newId ? { ...sale, ...newSale } : sale));
      }
      // Якщо не існує, додаємо на початок і збільшуємо лічильник
      setTotalSalesCount(prev => prev + 1);
      return [newSale, ...prevSales];
    });
    // Не оновлюємо loadedPages, щоб уникнути перезавантаження
  };

  const updateSaleOptimistically = (updatedSale: Sale) => {
    setSales(prevSales => {
      // Перевіряємо, чи існує запис у поточному списку
      const existingSale = prevSales.find(sale => sale && sale._id === updatedSale._id);
      
      // Функція для перевірки чи відповідає запис фільтрам
      const checkIfMatchesFilters = (sale: Sale) => {
        // Перевірка пошуку в saleItems та manualItems
        const matchesSearchTerm = !searchTerm || 
          (sale.saleNumber && sale.saleNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
          (sale.customerName && sale.customerName.toLowerCase().includes(searchTerm.toLowerCase())) ||
          (sale.customerPhone && sale.customerPhone.includes(searchTerm)) ||
          (sale.saleItems && sale.saleItems.some((item: any) => 
            (item.itemNumber && item.itemNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.name && item.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.brandModel && item.brandModel.toLowerCase().includes(searchTerm.toLowerCase()))
          )) ||
          (sale.manualItems && sale.manualItems.some((item: any) => 
            (item.itemNumber && item.itemNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.name && item.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.brandModel && item.brandModel.toLowerCase().includes(searchTerm.toLowerCase()))
          ));

        return (
          (statusFilter === 'all' || sale.status === statusFilter) &&
          (responsibleFilter === 'all' || sale.responsibleUserId === responsibleFilter) &&
          (!dateFromFilter || new Date(sale.saleDate) >= new Date(dateFromFilter)) &&
          (!dateToFilter || new Date(sale.saleDate) <= new Date(dateToFilter)) &&
          (paymentMethodFilter === 'all' || sale.paymentMethod === paymentMethodFilter) &&
          (deliveryMethodFilter === 'all' || sale.deliveryMethod === deliveryMethodFilter) &&
          matchesSearchTerm
        );
      };
      
      // Перевіряємо чи відповідав запис фільтрам до оновлення і чи відповідає після
      const oldMatchesFilters = existingSale ? checkIfMatchesFilters(existingSale) : false;
      const newMatchesFilters = checkIfMatchesFilters(updatedSale);
      
            
            
      if (!existingSale) {
        // Якщо запису не було в списку, але він почав відповідати фільтрам - додаємо
        if (newMatchesFilters) {
          setTotalSalesCount(prev => prev + 1);
          // Не оновлюємо loadedPages, щоб уникнути перезавантаження
          return [updatedSale, ...prevSales];
        }
        return prevSales;
      }
      
      if (oldMatchesFilters && !newMatchesFilters) {
        // Запис відповідав фільтрам, але перестав - видаляємо
        const filteredSales = prevSales.filter(sale => !sale || sale._id !== updatedSale._id);
        setTotalSalesCount(prev => Math.max(0, prev - 1));
        // Не оновлюємо loadedPages, щоб уникнути перезавантаження
        return filteredSales;
      } else if (!oldMatchesFilters && newMatchesFilters) {
        // Запис не відповідав фільтрам, але почав відповідати - додаємо
        const newSales = [updatedSale, ...prevSales.filter(sale => !sale || sale._id !== updatedSale._id)];
        setTotalSalesCount(prev => prev + 1);
        // Не оновлюємо loadedPages, щоб уникнути перезавантаження
        return newSales;
      } else if (oldMatchesFilters && newMatchesFilters) {
        // Запис відповідав фільтрам і продовжує відповідати - оновлювати
        const updatedSales = prevSales.map(sale => 
          sale && sale._id === updatedSale._id ? updatedSale : sale
        );
        return updatedSales;
      } else {
        // Запис не відповідав фільтрам і не відповідає - просто видаляємо зі списку
        const filteredSales = prevSales.filter(sale => !sale || sale._id !== updatedSale._id);
        return filteredSales;
      }
    });
  };

  const deleteSaleOptimistically = (saleId: string) => {
    setSales(prevSales => prevSales.filter(sale => !sale || sale._id !== saleId));
    setTotalSalesCount(prev => Math.max(0, prev - 1));
    // Не оновлюємо loadedPages, щоб уникнути перезавантаження
  };

  const loadInvoiceDataForSale = async (sale: Sale): Promise<Sale> => {
    if (sale.invoiceIds && sale.invoiceIds.length > 0) {
      try {
        const invoiceResponse = await fetch(`/api/shipments?ids=${sale.invoiceIds.join(',')}&includeAll=true`, {
          credentials: 'include',
        });
        if (invoiceResponse.ok) {
          const invoiceData = await invoiceResponse.json();
          const shipments = invoiceData.shipments || [];
          const orderedInvoiceData = sale.invoiceIds
            .map((id: any) => {
              const nid = normalizeId(id);
              return shipments.find((shipment: any) => normalizeId(shipment._id) === nid);
            })
            .filter(Boolean);
          return {
            ...sale,
            invoiceData: orderedInvoiceData
          };
        }
      } catch (error) {
        // Помилка завантаження invoice data - пропускаємо
      }
    }
    return {
      ...sale,
      invoiceData: []
    };
  };

  const handleOpenDialog = async (sale?: Sale) => {
    // Спочатку зберігаємо позицію скролу перед будь-якими діями
    if (tableContainerElementRef.current) {
      savedScrollPosition.current = tableContainerElementRef.current.scrollTop;
    }

    if (sale) {
      // Встановлюємо прапорці завантаження замовлення (блокують автоматичний перерахунок та кнопку Зберегти)
      setIsLoadingOrder(true);
      setIsFullOrderLoad(true);
      // Одразу скидаємо дані попереднього замовлення, щоб не підтягувались у новий діалог
      isPaymentDialogInitiatedRef.current = false;
      resetPaymentDialogFields();
      setPaymentDialogOpen(false);
      setPaymentInfo(null);
      setIsPaid(false);
      setSaleItems([]);
      setSelectedInvoiceData([]);
      setSelectedInvoices(new Set());
      setDeclaredValue(null);
      setUsdRate(null);
      setIsDeclaredValueManual(false);
      setIsUsdRateManual(false);
      setUsdRateNeedsReview(false);
      setWebsiteSalesSplit(false);
      setWebsiteOrderNumber('');
      setOriginalSaleData(null); // Скидаємо оригінальні дані попереднього замовлення
      // Завантажуємо повну інформацію про замовлення з бази даних
      try {
        const response = await fetch(`/api/sales/${sale._id}`, {
          credentials: 'include',
        });
        if (response.ok) {
          const data = await response.json();
          const fullSale = data.sale;

          setEditingSale(fullSale);
          setWebsiteSalesSplit(!!fullSale.websiteSalesSplit);
          setWebsiteOrderNumber(fullSale.websiteOrderNumber || '');

          // НЕ викликаємо loadSales() тут, щоб не перезавантажувати таблицю
          // НЕ викликаємо updateSaleOptimistically при відкритті діалогу, щоб уникнути зникнення рядка при фільтрації
          // Оптимістичне оновлення викликається тільки при фактичному збереженні змін
          // loadSales(); // Вимкнено, щоб уникнути перезавантаження таблиці
          
          // Завантажуємо дані накладних для відображення в діалозі (без оновлення таблиці)
          await loadInvoiceDataForSale(fullSale);
          
          // Завантажуємо paymentInfo з бази даних, якщо воно є
          if (fullSale.paymentInfo) {
            // Приводимо типи та валюту до правильних типів
            const paymentInfoAny = fullSale.paymentInfo as any;
            const loadedPaymentInfo = {
              // Нове поле types (масив типів оплати). Якщо в БД збережено старе поле type — перетворюємо його в масив.
              types: Array.isArray(paymentInfoAny.types)
                ? paymentInfoAny.types
                : paymentInfoAny.type
                  ? [paymentInfoAny.type]
                  : [],
              prepaymentAmount: paymentInfoAny.prepaymentAmount,
              prepaymentSource: paymentInfoAny.prepaymentSource,
              prepaymentSenderId: paymentInfoAny.prepaymentSenderId,
              prepaymentSenderName: paymentInfoAny.prepaymentSenderName,
              controlAmount: paymentInfoAny.controlAmount,
              fopSenderId: paymentInfoAny.fopSenderId,
              fopSenderName: paymentInfoAny.fopSenderName,
              fopAmount: paymentInfoAny.fopAmount,
              paidAt: paymentInfoAny.paidAt,
              codSenderName: paymentInfoAny.codSenderName,
              cashAmountUAH: paymentInfoAny.cashAmountUAH,
              cashAmountUSD: paymentInfoAny.cashAmountUSD,
              transferAmount: paymentInfoAny.transferAmount,
              cashCurrency:
                paymentInfoAny.cashCurrency === 'USD' ||
                paymentInfoAny.cashCurrency === 'UAH'
                  ? (paymentInfoAny.cashCurrency as 'USD' | 'UAH')
                  : undefined
            };
            // Не перезаписуємо оплату, якщо користувач щойно ініціював її через діалог
            if (!isPaymentDialogInitiatedRef.current) {
              setPaymentInfo(loadedPaymentInfo);
              setIsPaid(true);
            }
          } else {
            // Не скидаємо оплату, якщо користувач щойно ініціював її через діалог
            if (!isPaymentDialogInitiatedRef.current) {
              setPaymentInfo(null);
              setIsPaid(false);
            }
          }
      setFormData({
            carId: fullSale.carId || '',
            partIds: fullSale.partIds || [],
            customerName: fullSale.customerName || '',
            customerPhone: fullSale.customerPhone || '',
            customerEmail: fullSale.customerEmail || '',
            saleDate: fullSale.saleDate ? new Date(fullSale.saleDate).toISOString().split('T')[0] : '',
            amount: fullSale.amount.toString(),
            currency: fullSale.currency || 'USD',
            amountInUSD: fullSale.amountInUSD.toString(),
            status: fullSale.status || 'completed',
            paymentMethod: fullSale.paymentMethod || '',
            notes: fullSale.notes || ''
      });
      // Завантажуємо товари з угоди
      const itemsToLoad: Array<{
        id: string;
        partId?: string;
        itemNumber: string;
        name: string;
        brandModel?: string;
        quantity: number;
        price: number;
        price1?: number;
        price2?: number;
        priceExtra?: number;
        priceExtraPlus?: number;
        pricePercent?: number;
        available?: number;
        returnedQuantity?: number;
        isExtraManuallySet?: boolean;
        isReplacement?: boolean;
        originalSaleId?: string;
        originalItemId?: string;
        originalItemData?: any;
        replacementInvoiceId?: string;
      }> = [];

      // Спочатку перевіряємо, чи є saleItems (нові замовлення з збереженими цінами)
      if (fullSale.saleItems && fullSale.saleItems.length > 0) {
        // Використовуємо збережені товари з цінами
        fullSale.saleItems.forEach((saleItem: any, index: number) => {
          const item: {
            id: string;
            partId?: string;
            itemNumber: string;
            name: string;
            brandModel?: string;
            quantity: number;
            price: number;
            price1?: number;
            price2?: number;
            priceExtra?: number;
            priceExtraPlus?: number;
            pricePercent?: number;
            available?: number;
            returnedQuantity?: number;
            isExtraManuallySet?: boolean;
            isReplacement?: boolean;
            originalSaleId?: string;
            originalItemId?: string;
            originalItemData?: any;
            replacementInvoiceId?: string;
          } = {
            id: getSaleItemLocalId(saleItem, index, fullSale._id),
            partId: saleItem.partId || undefined,
            itemNumber: saleItem.itemNumber || '',
            name: saleItem.name || '',
            brandModel: saleItem.brandModel || '',
            quantity: saleItem.quantity || 1,
            price: saleItem.price || 0,
            price1: saleItem.price1 !== undefined && saleItem.price1 !== null ? saleItem.price1 : (saleItem.price !== undefined && saleItem.price !== null ? saleItem.price : 0),
            price2: saleItem.price2 !== undefined && saleItem.price2 !== null ? saleItem.price2 : 0,
            priceExtra: saleItem.priceExtra ?? 0,
            priceExtraPlus: saleItem.priceExtraPlus ?? 0,
            pricePercent: saleItem.pricePercent ?? 7,
            available: saleItem.available !== undefined ? saleItem.available : (saleItem.partId ? undefined : undefined),
            returnedQuantity: saleItem.returnedQuantity || 0,
            // При завантаженні не встановлюємо прапорець - він буде встановлений тільки при ручній зміні
            isExtraManuallySet: false,
            // Поля заміни
            isReplacement: saleItem.isReplacement || false,
            originalSaleId: saleItem.originalSaleId || undefined,
            originalItemId: saleItem.originalItemId || undefined,
            originalItemData: saleItem.originalItemData || undefined,
            replacementInvoiceId: saleItem.replacementInvoiceId || undefined
          };
          itemsToLoad.push(item);
        });
      } else if (fullSale.partIds && fullSale.partIds.length > 0) {
        // Старі замовлення без saleItems - спробуємо завантажити дані з каталогу для старих замовлень
        for (let index = 0; index < fullSale.partIds.length; index++) {
          const partId = fullSale.partIds[index];
          try {
            const partResponse = await fetch(`/api/parts/${partId}`, {
              credentials: 'include',
            });
            
            if (partResponse.ok) {
              const part = await partResponse.json();
              const item: {
                id: string;
                partId?: string;
                itemNumber: string;
                name: string;
                brandModel?: string;
                quantity: number;
                price: number;
                price1?: number;
                price2?: number;
                priceExtra?: number;
                priceExtraPlus?: number;
                pricePercent?: number;
                available?: number;
                returnedQuantity?: number;
                isExtraManuallySet?: boolean;
              } = {
                id: `sale-item-${fullSale._id || 'sale'}-${index}`,
                partId: partId,
                itemNumber: part.itemNumber || '',
                name: getPartNameWithCondition(part),
                brandModel: part.brand && part.model 
                  ? `${part.brand} ${part.model}`.trim()
                  : (part.brand || part.model || part.brandModel || ''),
                quantity: 1,
                price: part.price || 0,
                price1: part.price || 0,
                price2: 0,
                priceExtra: 0,
                priceExtraPlus: 0,
                pricePercent: 7,
                available: part.available,
                returnedQuantity: 0,
                isExtraManuallySet: false
              };

              // Додаємо мітки China, якщо виробник China
              const { name: nameWithChina, brandModel: brandModelWithChina } = addChinaLabels(
                item.name,
                item.brandModel || '',
                part.manufacturer
              );
              item.name = nameWithChina;
              item.brandModel = brandModelWithChina;
              itemsToLoad.push(item);
            }
          } catch (error) {
            // Помилка завантаження запчастини - пропускаємо
          }
        }
      }
      
      // Додаємо товари, додані вручну (якщо є manualItems)
      // Перевіряємо, щоб не дублювати товари, які вже є в saleItems
      if (fullSale.manualItems && fullSale.manualItems.length > 0) {
        // Створюємо Set з номерів товарів, які вже завантажені з saleItems
        const existingItemNumbers = new Set(
          itemsToLoad.map(item => item.itemNumber).filter(Boolean)
        );
        
        fullSale.manualItems.forEach((manualItem: any, index: number) => {
          // Пропускаємо товари, які вже є в saleItems (за номером)
          if (manualItem.itemNumber && existingItemNumbers.has(manualItem.itemNumber)) {
            return; // Пропускаємо цей товар, він вже є в saleItems
          }
          
          const itemPrice = manualItem.price || 0;
          const item: {
            id: string;
            itemNumber: string;
            name: string;
            brandModel?: string;
            quantity: number;
            price: number;
            price1?: number;
            price2?: number;
            priceExtra?: number;
            priceExtraPlus?: number;
            pricePercent?: number;
            returnedQuantity?: number;
            isExtraManuallySet?: boolean;
          } = {
            id: `manual-${fullSale._id}-${index}`,
            itemNumber: manualItem.itemNumber || '',
            name: normalizeFirstLetter(manualItem.name || ''),
            brandModel: manualItem.brandModel || '',
            quantity: manualItem.quantity || 1,
            price: itemPrice,
            price1: manualItem.price1 ?? itemPrice, // Ціна заповнюється тільки в першу комірку (Романа)
            price2: manualItem.price2 ?? 0,
            priceExtra: manualItem.priceExtra ?? 0,
            priceExtraPlus: manualItem.priceExtraPlus ?? 0,
            pricePercent: manualItem.pricePercent ?? 7, // За замовчуванням 7%
            returnedQuantity: manualItem.returnedQuantity || 0,
            // При завантаженні не встановлюємо прапорець - він буде встановлений тільки при ручній зміні
            isExtraManuallySet: false
          };
          itemsToLoad.push(item);
          // Додаємо номер до Set, щоб уникнути дублювання в межах manualItems
          if (item.itemNumber) {
            existingItemNumbers.add(item.itemNumber);
          }
        });
      }
      
      setSaleItems(itemsToLoad);
      
      // Завантажуємо накладні, якщо вони є (спочатку завантажуємо, потім встановлюємо deliveryMethod)
      // Примусово оновлюємо дані, щоб отримати архівовані накладні
            
      let loadedInvoiceData: Array<{
        _id: string;
        documentNumber: string;
        recipientFullName?: string;
        recipientPhone?: string;
        dateCreated?: string;
        createdAt?: string;
        status?: string;
        announcedPrice?: number;
        afterpaymentOnGoodsCost?: number;
        cityRecipient?: string;
        warehouseRecipientNumber?: string;
        recipientDateTime?: string;
        senderName?: string;
      }> = [];
      
      if (fullSale.invoiceIds && fullSale.invoiceIds.length > 0) {
        try {
          // Нормалізуємо invoiceIds до рядків для безпечного порівняння
          const invoiceIdsAsStrings = fullSale.invoiceIds!.map((id: any) => {
            // Якщо це ObjectId, конвертуємо в рядок
            if (id && typeof id === 'object' && id.toString) {
              return id.toString();
            }
            // Якщо це вже рядок, повертаємо як є
            return String(id);
          });
          
          // Завантажуємо накладні одним batch запитом для оптимізації
          let shipments: any[] = [];
          try {
            // Спочатку пробуємо завантажити всі накладні одним запитом
            const response = await fetch(`/api/shipments?ids=${invoiceIdsAsStrings.join(',')}&includeAll=true`, {
              credentials: 'include',
            });

            if (response.ok) {
              const data = await response.json();
              shipments = data.shipments || [];
            } else {
              // Якщо batch запит не спрацював, завантажуємо окремо
              const shipmentPromises = invoiceIdsAsStrings.map(async (invoiceId: string) => {
                try {
                  const response = await fetch(`/api/shipments/${invoiceId}?includeAll=true`, {
                    credentials: 'include',
                  });

                  if (response.ok) {
                    const shipment = await response.json();
                    return shipment;
                  }

                  return null;
                } catch (error) {
                  return null;
                }
              });

              shipments = (await Promise.all(shipmentPromises)).filter(s => s !== null);
            }
          } catch (error) {
            console.error('Помилка завантаження накладних:', error);
            shipments = [];
          }
          
          loadedInvoiceData = shipments.map((shipment: any) => ({
            _id: String(shipment._id), // Зберігаємо як рядок для консистентності
                documentNumber: shipment.documentNumber,
                recipientFullName: shipment.recipientFullName,
                recipientPhone: shipment.recipientPhone,
                dateCreated: shipment.dateCreated,
                createdAt: shipment.createdAt,
                status: shipment.status,
            announcedPrice: shipment.announcedPrice,
            afterpaymentOnGoodsCost: shipment.afterpaymentOnGoodsCost,
            cityRecipient: shipment.cityRecipient,
            warehouseRecipientNumber: shipment.warehouseRecipientNumber,
            recipientDateTime: shipment.recipientDateTime ? (typeof shipment.recipientDateTime === 'string' ? shipment.recipientDateTime : new Date(shipment.recipientDateTime).toISOString()) : undefined,
            senderName: shipment.senderName
          }));
          
          // Якщо накладні не знайдені, але invoiceIds є, створюємо мінімальні об'єкти для відображення
          if (fullSale.invoiceIds && loadedInvoiceData.length < fullSale.invoiceIds.length) {
            const foundIds = new Set(loadedInvoiceData.map((inv: any) => inv._id));
            const missingIds = invoiceIdsAsStrings.filter((id: string) => !foundIds.has(id));
            
            // Деякі накладні не знайдені, створюємо мінімальні об'єкти
            
            // Додаємо мінімальні об'єкти для відображення
            missingIds.forEach((id: string) => {
              (loadedInvoiceData as any).push({
                _id: id,
                documentNumber: `ID: ${id.substring(0, 8)}...`,
                recipientFullName: undefined,
                recipientPhone: undefined,
                dateCreated: undefined,
                createdAt: undefined,
                status: 'Не знайдено',
                announcedPrice: undefined,
                afterpaymentOnGoodsCost: undefined,
                cityRecipient: undefined,
                warehouseRecipientNumber: undefined,
                recipientDateTime: undefined,
                senderName: undefined
              });
            });
          }
          
                    
          setSelectedInvoiceData(loadedInvoiceData);
          setSelectedInvoices(new Set(invoiceIdsAsStrings));
          // НЕ встановлюємо оголошену вартість з накладної, якщо вона вже збережена в замовленні
          // Використовуємо тільки збережене значення з fullSale.declaredValue
        } catch (error) {
          // Помилка завантаження накладних - пропускаємо
          // У випадку помилки не очищаємо вже вибрані накладні,
          // щоб не втратити зв'язок invoiceIds із замовленням
        }
      } else {
                setSelectedInvoiceData([]);
        setSelectedInvoices(new Set());
      }
      
      // Замовлення з сумою 0 залишаються "виданими" (completed)
      // Вони відображаються в обох фільтрах через логіку фільтрації
      
      // Встановлюємо спосіб доставки та відповідального з збережених даних
      // НЕ перезаписуємо автоматично, використовуємо тільки збережені значення
      const loadedDeliveryMethod = fullSale.deliveryMethod || '';
      const loadedResponsibleUserId = fullSale.responsibleUserId || '';
      
      // Використовуємо збережений deliveryMethod, не перезаписуємо автоматично
      const finalDeliveryMethod = loadedDeliveryMethod;
      
            
      setDeliveryMethod(finalDeliveryMethod);
      setResponsibleUserId(normalizeIdForCompare(loadedResponsibleUserId));
      setWebsiteSalesSplit(!!fullSale.websiteSalesSplit);
      setWebsiteOrderNumber(fullSale.websiteOrderNumber || '');
      
      // Додаткова перевірка: якщо накладні завантажені, переконаємося, що вони відображаються
      if (loadedInvoiceData.length > 0) {
        // Накладні завантажені успішно
      } else if (fullSale.invoiceIds && fullSale.invoiceIds.length > 0) {
                try {
          const altResponse = await fetch(`/api/shipments?ids=${fullSale.invoiceIds.join(',')}&includeAll=true`, {
            credentials: 'include',
          });
          if (altResponse.ok) {
            const altData = await altResponse.json();
            // Альтернативне завантаження успішне
          }
        } catch (altError) {
          // Помилка альтернативного завантаження
        }
      }
      
      // Встановлюємо initialFormData безпосередньо з даних сервера ПЕРЕД встановленням станів
      const initialFormDataValue = {
        formData: {
          saleDate: normalizeSaleDateForCompare(fullSale.saleDate),
          customerName: fullSale.customerName || '',
          customerPhone: fullSale.customerPhone || '',
          customerEmail: fullSale.customerEmail || '',
          notes: fullSale.notes || ''
        },
        deliveryMethod: fullSale.deliveryMethod || '',
        responsibleUserId: normalizeIdForCompare(fullSale.responsibleUserId),
        websiteSalesSplit: fullSale.websiteSalesSplit ?? false,
        websiteOrderNumber: fullSale.websiteOrderNumber || '',
        saleItems: mapSaleItemsToSnapshot(fullSale.saleItems, fullSale._id),
        invoiceIds: (fullSale.invoiceIds || []).map((id: any) => {
          if (id && typeof id === 'object' && id.toString) {
            return id.toString();
          }
          return String(id);
        }),
        declaredValue: fullSale.declaredValue ?? null,
        usdRate: fullSale.usdRate ?? null,
        paymentInfo: normalizePaymentInfoSnapshot(fullSale.paymentInfo)
      };

      setInitialFormData(initialFormDataValue);
      // Зберігаємо оригінальні дані замовлення для відновлення при скасуванні
      setOriginalSaleData(JSON.parse(JSON.stringify(initialFormDataValue)));
      resetOrderBaseline();

      // Скидаємо прапорець ініціації оплати при завантаженні замовлення
      isPaymentDialogInitiatedRef.current = false;

      // Карту використаних накладних оновлюємо у фоні — не блокуємо відкриття замовлення
      void refreshUsedInvoiceIds(false).catch((error) => {
        console.error('Помилка при завантаженні всіх invoiceIds:', error);
      });

      // Detect whether the saved declaredValue matches the auto-calculated total at the saved rate.
      // Auto values must keep following price changes at a fixed rate; only manual values fix the sum.
      const savedUsdRateForCheck = fullSale.usdRate ?? null;
      const savedDeclaredForCheck = fullSale.declaredValue ?? null;
      let isSavedDeclaredAuto = false;
      if (
        typeof savedUsdRateForCheck === 'number' && savedUsdRateForCheck > 0 &&
        savedDeclaredForCheck !== null && savedDeclaredForCheck !== undefined
      ) {
        const totalUsdForCheck = itemsToLoad.reduce((sum, item) => {
          const effectiveQuantity = Math.max(0, (item.quantity || 1) - (item.returnedQuantity || 0));
          const unitUsd = (item.price1 ?? item.price ?? 0) + (item.price2 ?? 0) + (item.priceExtra ?? 0) + (item.priceExtraPlus ?? 0);
          return sum + unitUsd * effectiveQuantity;
        }, 0);
        isSavedDeclaredAuto = Math.abs(savedDeclaredForCheck - Math.round(totalUsdForCheck * savedUsdRateForCheck)) <= 1;
      }

      // Встановлюємо declaredValue та usdRate з fullSale, якщо вони є
      // Встановлюємо прапорці, щоб вони не перераховувались автоматично після завантаження
      // Завантажуємо навіть якщо значення 0
      // Перевіряємо, чи поле існує в об'єкті (навіть якщо значення 0)
      if ('declaredValue' in fullSale) {
        // Завантажуємо значення, навіть якщо воно 0
        const valueToLoad = fullSale.declaredValue;
        // Перевіряємо, чи значення не null і не undefined (0 - це валідне значення)
        if (valueToLoad !== null && valueToLoad !== undefined) {
          setDeclaredValue(valueToLoad);
          setIsDeclaredValueManual(!isSavedDeclaredAuto); // Auto values keep tracking prices at a fixed rate
        } else if (valueToLoad === 0 || valueToLoad === '0') {
          // Якщо значення 0, також завантажуємо його
          setDeclaredValue(0);
          setIsDeclaredValueManual(!isSavedDeclaredAuto);
        }
      }
      if ('usdRate' in fullSale) {
        // Завантажуємо значення, навіть якщо воно 0
        const rateToLoad = fullSale.usdRate;
        // Перевіряємо, чи значення не null і не undefined (0 - це валідне значення)
        if (rateToLoad !== null && rateToLoad !== undefined) {
          setUsdRate(rateToLoad);
          setIsUsdRateManual(true); // Встановлюємо в true, щоб курс не перераховувався автоматично після завантаження
        } else if (rateToLoad === 0 || rateToLoad === '0') {
          // Якщо значення 0, також завантажуємо його
          setUsdRate(0);
          setIsUsdRateManual(true);
        }
      }
      
      // Зберігаємо оригінальне початкове значення declaredValue
      setOriginalDeclaredValue(fullSale.declaredValue ?? null);
      // Зберігаємо оригінальний курс на дату (якщо є в fullSale, використовуємо його)
      // НЕ завантажуємо курс за датою автоматично, щоб не перезаписати збережений курс
      if (fullSale.usdRate !== undefined && fullSale.usdRate !== null) {
        setOriginalUsdRate(fullSale.usdRate);
      } else {
        // Якщо курсу немає в fullSale, встановлюємо null
        setOriginalUsdRate(null);
      }
      resetCourseByDateNextRef.current = true; // перший клік "Скинути курс" завжди бере курс на дату
      
      // Зберігаємо попередню дату замовлення
      const saleDate = fullSale.saleDate ? new Date(fullSale.saleDate).toISOString().split('T')[0] : formData.saleDate;
      
      // Автоматично оновлюємо статус на 'cancelled', якщо замовлення видане (completed),
      // має суму 0 і всі його товари повернені (замовлення з нульовими цінами не скасовуємо)
      const effectiveAmount = calculateEffectiveAmount(fullSale);
      if (isZeroAmountCancelled(fullSale, effectiveAmount)) {
        try {
          const updateResponse = await fetch(`/api/sales/${fullSale._id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({
              status: 'cancelled'
            }),
          });
          
          if (updateResponse.ok) {
            const updatedSale = await updateResponse.json();
            // Оновлюємо editingSale з новим статусом
            setEditingSale(updatedSale);
            // Видаляємо оптимістичне оновлення, щоб уникнути дублювання при завантаженні
            // Статус оновиться при наступному завантаженні списку
          }
        } catch (error) {
          // Помилка автоматичного оновлення статусу - пропускаємо
        }
      }
      
      // Встановлюємо прапорець, що замовлення завантажується
      setIsLoadingOrder(false); // Завершуємо завантаження замовлення
      setIsFullOrderLoad(false); // Знімаємо блокування кнопки Зберегти
      setIsOrderJustLoaded(true); // Встановлюємо прапорець, що замовлення щойно завантажено (блокуює перерахунок Екстра)
      // Після короткої паузи дозволяємо порівняння змін і ховаємо «Зберегти», якщо даних не чіпали
      setTimeout(() => {
        if (isMountedRef.current) {
          setIsOrderJustLoaded(false);
          if (!userEditedSinceBaselineRef.current) {
            resetOrderBaseline();
          }
        }
      }, 400);
        } else {
          // Якщо не вдалося завантажити повну інформацію, використовуємо дані зі списку
          
          // Встановлюємо initialFormData безпосередньо з даних сервера ПЕРЕД встановленням станів
          const initialFormDataValue = {
            formData: {
              saleDate: normalizeSaleDateForCompare(sale.saleDate),
              customerName: sale.customerName || '',
              customerPhone: sale.customerPhone || '',
              customerEmail: sale.customerEmail || '',
              notes: sale.notes || ''
            },
            deliveryMethod: sale.deliveryMethod || '',
            responsibleUserId: normalizeIdForCompare(sale.responsibleUserId),
            websiteSalesSplit: sale.websiteSalesSplit ?? false,
            websiteOrderNumber: sale.websiteOrderNumber || '',
            saleItems: mapSaleItemsToSnapshot(sale.saleItems, sale._id),
            invoiceIds: (sale.invoiceIds || []).map((id: any) => {
              if (id && typeof id === 'object' && id.toString) {
                return id.toString();
              }
              return String(id);
            }),
            declaredValue: sale.declaredValue ?? null,
            usdRate: sale.usdRate ?? null,
            paymentInfo: normalizePaymentInfoSnapshot(sale.paymentInfo)
          };
          setInitialFormData(initialFormDataValue);
          // Зберігаємо оригінальні дані замовлення для відновлення при скасуванні
          setOriginalSaleData(JSON.parse(JSON.stringify(initialFormDataValue)));
          resetOrderBaseline();

          // Скидаємо прапорець ініціації оплати при завантаженні замовлення
          isPaymentDialogInitiatedRef.current = false;

          // Не звужуємо usedInvoiceIds до поточного замовлення — інакше у виборі з'являться чужі накладні

          setEditingSale(sale);
          setWebsiteSalesSplit(!!sale.websiteSalesSplit);
          setWebsiteOrderNumber(sale.websiteOrderNumber || '');
          if (sale.paymentInfo) {
            const paymentInfoAny = sale.paymentInfo as any;
            const loadedPaymentInfo = {
              types: Array.isArray(paymentInfoAny.types)
                ? paymentInfoAny.types
                : paymentInfoAny.type
                  ? [paymentInfoAny.type]
                  : [],
              prepaymentAmount: paymentInfoAny.prepaymentAmount,
              prepaymentSource: paymentInfoAny.prepaymentSource,
              prepaymentSenderId: paymentInfoAny.prepaymentSenderId,
              prepaymentSenderName: paymentInfoAny.prepaymentSenderName,
              controlAmount: paymentInfoAny.controlAmount,
              fopSenderId: paymentInfoAny.fopSenderId,
              fopSenderName: paymentInfoAny.fopSenderName,
              fopAmount: paymentInfoAny.fopAmount,
              paidAt: paymentInfoAny.paidAt,
              codSenderName: paymentInfoAny.codSenderName,
              cashAmountUAH: paymentInfoAny.cashAmountUAH,
              cashAmountUSD: paymentInfoAny.cashAmountUSD,
              transferAmount: paymentInfoAny.transferAmount,
              cashCurrency:
                paymentInfoAny.cashCurrency === 'USD' ||
                paymentInfoAny.cashCurrency === 'UAH'
                  ? (paymentInfoAny.cashCurrency as 'USD' | 'UAH')
                  : undefined
            };
            // Не перезаписуємо оплату, якщо користувач щойно ініціював її через діалог
            if (!isPaymentDialogInitiatedRef.current) {
              setPaymentInfo(loadedPaymentInfo);
              setIsPaid(true);
            }
          } else {
            // Не скидаємо оплату, якщо користувач щойно ініціював її через діалог
            if (!isPaymentDialogInitiatedRef.current) {
              setPaymentInfo(null);
              setIsPaid(false);
            }
          }
          
          // Завершуємо завантаження замовлення
          setIsLoadingOrder(false);
          setIsFullOrderLoad(false); // Знімаємо блокування кнопки Зберегти
          setIsOrderJustLoaded(true); // Встановлюємо прапорець, що замовлення щойно завантажено
          setTimeout(() => {
            if (isMountedRef.current) {
              setIsOrderJustLoaded(false);
              if (!userEditedSinceBaselineRef.current) {
                resetOrderBaseline();
              }
            }
          }, 400);
        }
      } catch (error) {
        console.error('Помилка завантаження замовлення:', error);
        showNotification('Помилка завантаження замовлення', 'error');
        // Використовуємо дані зі списку як резервний варіант
        
        // Встановлюємо initialFormData безпосередньо з даних сервера ПЕРЕД встановленням станів
        const initialFormDataValue = {
          formData: {
            saleDate: normalizeSaleDateForCompare(sale.saleDate),
            customerName: sale.customerName || '',
            customerPhone: sale.customerPhone || '',
            customerEmail: sale.customerEmail || '',
            notes: sale.notes || ''
          },
          deliveryMethod: sale.deliveryMethod || '',
          responsibleUserId: normalizeIdForCompare(sale.responsibleUserId),
          websiteSalesSplit: sale.websiteSalesSplit ?? false,
          websiteOrderNumber: sale.websiteOrderNumber || '',
          saleItems: mapSaleItemsToSnapshot(sale.saleItems, sale._id),
          invoiceIds: (sale.invoiceIds || []).map((id: any) => {
            if (id && typeof id === 'object' && id.toString) {
              return id.toString();
            }
            return String(id);
          }),
          declaredValue: sale.declaredValue ?? null,
          usdRate: sale.usdRate ?? null,
          paymentInfo: normalizePaymentInfoSnapshot(sale.paymentInfo)
        };
        setInitialFormData(initialFormDataValue);
        // Зберігаємо оригінальні дані замовлення для відновлення при скасуванні
        setOriginalSaleData(JSON.parse(JSON.stringify(initialFormDataValue)));
        resetOrderBaseline();

        // Скидаємо прапорець ініціації оплати при завантаженні замовлення
        isPaymentDialogInitiatedRef.current = false;

        // Не звужуємо usedInvoiceIds до поточного замовлення — інакше у виборі з'являться чужі накладні

        setEditingSale(sale);
        setWebsiteSalesSplit(!!sale.websiteSalesSplit);
        setWebsiteOrderNumber(sale.websiteOrderNumber || '');
        if (sale.paymentInfo) {
          const paymentInfoAny = sale.paymentInfo as any;
          const loadedPaymentInfo = {
            types: Array.isArray(paymentInfoAny.types)
              ? paymentInfoAny.types
              : paymentInfoAny.type
                ? [paymentInfoAny.type]
                : [],
            prepaymentAmount: paymentInfoAny.prepaymentAmount,
            prepaymentSource: paymentInfoAny.prepaymentSource,
            prepaymentSenderId: paymentInfoAny.prepaymentSenderId,
            prepaymentSenderName: paymentInfoAny.prepaymentSenderName,
            controlAmount: paymentInfoAny.controlAmount,
            fopSenderId: paymentInfoAny.fopSenderId,
            fopSenderName: paymentInfoAny.fopSenderName,
            fopAmount: paymentInfoAny.fopAmount,
            paidAt: paymentInfoAny.paidAt,
            codSenderName: paymentInfoAny.codSenderName,
            cashAmountUAH: paymentInfoAny.cashAmountUAH,
            cashAmountUSD: paymentInfoAny.cashAmountUSD,
            transferAmount: paymentInfoAny.transferAmount,
            cashCurrency:
              paymentInfoAny.cashCurrency === 'USD' ||
              paymentInfoAny.cashCurrency === 'UAH'
                ? (paymentInfoAny.cashCurrency as 'USD' | 'UAH')
                : undefined
          };
          // Не перезаписуємо оплату, якщо користувач щойно ініціював її через діалог
          if (!isPaymentDialogInitiatedRef.current) {
            setPaymentInfo(loadedPaymentInfo);
            setIsPaid(true);
          }
        } else {
          // Не скидаємо оплату, якщо користувач щойно ініціював її через діалог
          if (!isPaymentDialogInitiatedRef.current) {
            setPaymentInfo(null);
            setIsPaid(false);
          }
        }
        
        // Завершуємо завантаження замовлення навіть у випадку помилки
        setIsLoadingOrder(false);
        setIsFullOrderLoad(false); // Знімаємо блокування кнопки Зберегти
        setIsOrderJustLoaded(true); // Встановлюємо прапорець, що замовлення щойно завантажено
        setTimeout(() => {
          if (isMountedRef.current) {
            setIsOrderJustLoaded(false);
            if (!userEditedSinceBaselineRef.current) {
              resetOrderBaseline();
            }
          }
        }, 400);
      }
    } else {
      setEditingSale(null);
      setWebsiteSalesSplit(false);
      setWebsiteOrderNumber('');
      setOriginalSaleData(null); // Скидаємо оригінальні дані для нового замовлення
      const currentDate = new Date().toISOString().split('T')[0]; // Поточна дата

      // Примусово скидаємо прапорець ініціації оплати для нового замовлення
      isPaymentDialogInitiatedRef.current = false;
      resetPaymentDialogFields();
      setPaymentDialogOpen(false);

      // НЕ очищаємо usedInvoiceIds — інакше у виборі накладних з'являться вже зайняті

      setFormData({
        carId: '',
        partIds: [],
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        saleDate: currentDate, // Поточна дата для зручності
        amount: '',
        currency: 'USD',
        amountInUSD: '',
        status: 'completed',
        paymentMethod: '',
        notes: ''
      });
      setSaleItems([]);
      setSelectedInvoiceData([]);
      setSelectedInvoices(new Set());

      // Встановлюємо початкові дані для нового замовлення
      setInitialFormData({
        formData: {
          saleDate: currentDate, // Поточна дата для зручності
          customerName: '',
          customerPhone: '',
          customerEmail: '',
          notes: ''
        },
        deliveryMethod: '',
        responsibleUserId: '',
        saleItems: [],
        invoiceIds: [],
        declaredValue: null,
        usdRate: null,
        paymentInfo: null,
        websiteSalesSplit: false,
        websiteOrderNumber: ''
      });
      resetOrderBaseline();
      setDeliveryMethod('');
      setResponsibleUserId('');
      setWebsiteSalesSplit(false);
      setWebsiteOrderNumber('');
      setIsPaid(false);
      setPaymentInfo(null);
      setIsDeclaredValueManual(false);
      setDeclaredValue(null);
      setOriginalDeclaredValue(null);
      setIsLoadingOrder(false); // Для нового замовлення також встановлюємо false
      setIsFullOrderLoad(false); // Знімаємо блокування кнопки Зберегти для нового замовлення
      setIsOrderJustLoaded(false); // Для нового замовлення не встановлюємо прапорець
      setOriginalUsdRate(null);
      setIsUsdRateManual(false);
      setUsdRateNeedsReview(false);
      setUsdRate(null);
      resetCourseByDateNextRef.current = true; // Для нової угоди перший клік "Скинути курс" завантажує курс на дату

      // Автоматично завантажуємо курс USD - спрацює через useEffect після setFormData
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    // Якщо діалог підтвердження вже відкритий, не робимо нічого
    if (confirmDialogOpen) {
      return;
    }
    
    // Якщо є незбережені зміни, показуємо діалог підтвердження
    if (hasChanges) {
      setConfirmDialogOpen(true);
      return;
    }
    
    // Якщо немає змін, закриваємо без підтвердження
    closeDialogWithoutSave();
  };

  const closeDialogWithoutSave = () => {
    setOpenDialog(false);
    setEditingSale(null);
    setSaleItems([]);
    setDeliveryMethod('');
    setResponsibleUserId('');
    setWebsiteSalesSplit(false);
    setWebsiteOrderNumber('');
    setSelectedInvoiceData([]);
    setSelectedInvoices(new Set());
    // Відновлюємо initialFormData з оригінальних даних замовлення
    if (originalSaleData) {
      setInitialFormData(JSON.parse(JSON.stringify(originalSaleData)));
    } else {
      setInitialFormData(null);
    }
    resetOrderBaseline();
    setConfirmDialogOpen(false);
    setIsPaid(false);
    setPaymentInfo(null);
    setIsDeclaredValueManual(false);
    setDeclaredValue(null);
    setOriginalDeclaredValue(null);
    setIsUsdRateManual(false);
    setUsdRateNeedsReview(false);
    setIsLoadingOrder(false); // Скидаємо прапорець завантаження при закритті
    setIsFullOrderLoad(false); // Скидаємо прапорець повного завантаження при закритті
    setIsOrderJustLoaded(false); // Скидаємо прапорець завантаження при закритті
    setUsdRate(null);
    setOriginalUsdRate(null);
    setOriginalDeclaredValue(null);
    resetCourseByDateNextRef.current = true; // Скидаємо для наступного відкриття
    isPaymentDialogInitiatedRef.current = false;
    resetPaymentDialogFields();
    setPaymentDialogOpen(false);
    // Карту використаних накладних не скидаємо — вона потрібна для наступного відкриття

    // Відновлюємо позицію скролу після закриття діалогу
    setTimeout(() => {
      if (tableContainerElementRef.current && savedScrollPosition.current > 0) {
        tableContainerElementRef.current.scrollTop = savedScrollPosition.current;
      }
    }, 100);
  };

  const handleSaveAndClose = async () => {
    // Блокуємо відстеження змін під час збереження
    isSavingRef.current = true;

    // Перевіряємо обов'язкові поля
    if (!formData.saleDate) {
      showNotification('Заповніть всі обов\'язкові поля', 'error');
      isSavingRef.current = false;
      return;
    }

    if (saleItems.length === 0) {
      showNotification('Додайте хоча б один товар до угоди', 'error');
      isSavingRef.current = false;
      return;
    }

    // Allow saving when totalAmount is 0 if it's due to returns or zero-priced items
    const hasReturnedItems = saleItems.some(item => (item.returnedQuantity || 0) > 0);
    const allItemsZeroValue = saleItems.every(item => {
      const itemPrice1 = item.price1 ?? item.price ?? 0;
      const itemPrice2 = item.price2 ?? 0;
      const itemPriceExtra = item.priceExtra ?? 0;
      const itemPriceExtraPlus = item.priceExtraPlus ?? 0;
      const itemEffectiveQuantity = Math.max(0, (item.quantity || 1) - (item.returnedQuantity || 0));
      return (itemPrice1 + itemPrice2 + itemPriceExtra + itemPriceExtraPlus) * itemEffectiveQuantity <= 0;
    });

    if (totalAmount <= 0 && !hasReturnedItems) {
      if (allItemsZeroValue) {
        // Zero-priced items are allowed to be saved with a warning
        showNotification('Сума угоди дорівнює нулю — замовлення буде збережено з нульовою вартістю', 'warning');
      } else {
        showNotification('Сума угоди повинна бути більше нуля', 'error');
        isSavingRef.current = false;
        return;
      }
    }

    try {
      const url = editingSale ? `/api/sales/${editingSale._id}` : '/api/sales';
      const method = editingSale ? 'PUT' : 'POST';

      // Отримуємо partIds з saleItems (тільки товари з каталогу)
      const partIdsFromItems = saleItems
        .filter(item => item.partId)
        .map(item => item.partId!);

      // Отримуємо manualItems з saleItems (товари, додані вручну, без partId)
      const manualItemsFromSale = saleItems
        .filter(item => !item.partId)
        .map(item => ({
          itemNumber: item.itemNumber || '',
          name: item.name || '',
          brandModel: item.brandModel || undefined,
          quantity: item.quantity || 1,
          price: item.price || 0,
          price1: item.price1 ?? item.price ?? undefined,
          price2: item.price2 ?? undefined,
          priceExtra: item.priceExtra ?? undefined,
          priceExtraPlus: item.priceExtraPlus ?? undefined,
          pricePercent: item.pricePercent ?? undefined
        }));

      // Отримуємо invoiceIds з selectedInvoiceData
      // Використовуємо поточний стан selectedInvoiceData, навіть якщо він порожній
      // Це дозволяє користувачу видаляти відправки, і зміни будуть збережені
      // Виключаємо відправки зі статусом "Не знайдено", оскільки вони не існують
      const invoiceIds = (selectedInvoiceData || [])
        .filter(inv => inv.status !== 'Не знайдено')
        .map(inv => inv._id);
      
      // Перевіряємо, чи всі товари повернені
      const allItemsReturned = saleItems.length > 0 && saleItems.every(item => {
        const returnedQty = item.returnedQuantity || 0;
        const quantity = item.quantity || 1;
        return returnedQty >= quantity;
      });
      
      // Визначаємо статус угоди
      // Якщо сума угоди стала 0 (всі товари повернуті) і замовлення було "Видане" (completed),
      // автоматично змінюємо статус на "Скасовано" (cancelled)
      // Замовлення залишається "Виданим" (не повертається в роботу)
      let finalStatus = editingSale?.status || 'pending';

      // Якщо сума угоди 0, всі товари повернені і замовлення було "Видане", змінюємо статус на "Скасовано"
      // Замовлення з нульовими цінами (без повернень) залишається "Завершеним"
      if (totalAmount === 0 && editingSale?.status === 'completed' && isAllItemsReturned(saleItems)) {
        finalStatus = 'cancelled';
      }

      const saleItemsToSave = (saleItems || []).map(item => ({
        partId: item.partId || undefined,
        itemNumber: item.itemNumber || '',
        name: item.name || '',
        brandModel: item.brandModel || undefined,
        quantity: item.quantity || 1,
        price: item.price || 0,
        price1: item.price1 !== undefined ? item.price1 : (item.price !== undefined ? item.price : undefined),
        price2: item.price2 !== undefined ? item.price2 : undefined,
        priceExtra: item.priceExtra !== undefined ? item.priceExtra : undefined,
        priceExtraPlus: item.priceExtraPlus !== undefined ? item.priceExtraPlus : undefined,
        pricePercent: item.pricePercent !== undefined ? item.pricePercent : undefined,
        returnedQuantity: item.returnedQuantity || 0,
        isReplacement: item.isReplacement || false,
        originalSaleId: item.originalSaleId || undefined,
        originalItemId: item.originalItemId || undefined,
        originalItemData: item.originalItemData || undefined,
        replacementInvoiceId: item.replacementInvoiceId || undefined
      }));

      const requestBody = {
          carId: formData.carId || undefined,
        saleItems: saleItemsToSave.length > 0 ? saleItemsToSave : undefined,
        partIds: partIdsFromItems.length > 0 ? partIdsFromItems : undefined, // Для сумісності
        manualItems: manualItemsFromSale.length > 0 ? manualItemsFromSale : undefined, // Для сумісності
        invoiceIds: invoiceIds || [],
          deliveryMethod: deliveryMethod || undefined,
          // Явно передаємо responsibleUserId: якщо порожній рядок - null, інакше значення
          responsibleUserId: responsibleUserId === '' ? null : (responsibleUserId || undefined),
          websiteSalesSplit,
          websiteOrderNumber: websiteOrderNumber.trim() || null,
          customerName: formData.customerName || undefined,
          customerPhone: formData.customerPhone || undefined,
          customerEmail: formData.customerEmail || undefined,
          saleDate: formData.saleDate,
          amount: totalAmount,
          currency: formData.currency,
          amountInUSD: totalAmount,
          status: finalStatus, // Використовуємо визначений статус (може бути "cancelled" якщо всі товари повернені)
          paymentMethod: formData.paymentMethod || undefined,
        paymentInfo: paymentInfo !== undefined ? (paymentInfo !== null ? paymentInfo : null) : undefined,
          notes: (formData.notes && formData.notes.trim() !== '') ? formData.notes : null, // Порожній коментар передається як null для видалення з БД
        // Явно передаємо declaredValue та usdRate, навіть якщо вони 0
        // Перевіряємо, чи значення існує (включно з 0)
        // Якщо значення є (навіть 0), передаємо його, інакше null
        declaredValue: declaredValue !== null && declaredValue !== undefined ? Number(declaredValue) : null,
        usdRate: usdRate !== null && usdRate !== undefined ? Number(usdRate) : null
      };
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(requestBody),
      });

      if (response.ok) {
        const savedSale = await response.json();
        showNotification(editingSale ? 'Продаж оновлено' : 'Продаж створено', 'success');

        // Одразу реєструємо накладні цього замовлення як зайняті
        registerSaleInvoices(savedSale);
        // І звільняємо накладні, які були відв'язані від замовлення
        releaseSaleInvoices(editingSale, savedSale);

        if (savedSale?.saleDate) {
          notifySalePayrollUpdated(savedSale.saleDate);
        }

        // Optimistic update - immediately update the local state without loading invoice data
        // Invoice data will be loaded asynchronously in the background
        if (editingSale) {
          updateSaleOptimistically(savedSale);
          // Оновлюємо editingSale з новими даними (включаючи оновлений статус)
          setEditingSale(savedSale);
          
          // Синхронізуємо saleItems з оновленими даними сервера
          // Зберігаємо існуючі ID для товарів, щоб локальні зміни працювали коректно
          // Зберігаємо локальні значення quantity та available перед синхронізацією
          const localQuantities = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.quantity]));
          const localAvailable = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.available]));
          
          if (savedSale.saleItems && savedSale.saleItems.length > 0) {
            const existingItemsMap = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.id]));
            
            const updatedSaleItems = savedSale.saleItems.map((saleItem: any, index: number) => {
              const key = `${saleItem.partId || saleItem.itemNumber}-${index}`;
              const existingId = existingItemsMap.get(key);
              const localQuantity = localQuantities.get(key);
              const localAvail = localAvailable.get(key);
              
              // Для вручну доданих товарів (без partId) використовуємо стабільний ID на основі індексу
              const manualId = saleItem.partId 
                ? undefined 
                : `manual-${savedSale._id || 'sale'}-${index}`;
              
              return {
                id: existingId || `sale-item-${Date.now()}-${index}`,
                partId: saleItem.partId || undefined,
                itemNumber: saleItem.itemNumber || '',
                name: saleItem.name || '',
                brandModel: saleItem.brandModel || '',
                quantity: localQuantity !== undefined ? localQuantity : (saleItem.quantity || 1),
                price: saleItem.price || 0,
                price1: saleItem.price1 !== undefined && saleItem.price1 !== null ? saleItem.price1 : (saleItem.price !== undefined && saleItem.price !== null ? saleItem.price : 0),
                price2: saleItem.price2 !== undefined && saleItem.price2 !== null ? saleItem.price2 : 0,
                priceExtra: saleItem.priceExtra ?? 0,
                priceExtraPlus: saleItem.priceExtraPlus ?? 0,
                pricePercent: saleItem.pricePercent ?? 7,
                available: localAvail !== undefined ? localAvail : (saleItem.partId ? undefined : undefined),
                returnedQuantity: saleItem.returnedQuantity || 0,
                isExtraManuallySet: false,
                isReplacement: saleItem.isReplacement || false,
                originalSaleId: saleItem.originalSaleId || undefined,
                originalItemId: saleItem.originalItemId || undefined,
                originalItemData: saleItem.originalItemData || undefined,
                replacementInvoiceId: saleItem.replacementInvoiceId || undefined
              };
            });
            setSaleItems(updatedSaleItems);
          }
        } else {
          addSaleOptimistically(savedSale);
        }

        // Load invoice data asynchronously in the background to avoid blocking the UI
        // Завжди лише оновлюємо існуючий рядок — ніколи не додаємо другий раз
        setTimeout(async () => {
          const saleWithInvoiceData = await loadInvoiceDataForSale(savedSale);
          const saleId = normalizeId(saleWithInvoiceData._id);
          setSales(prevSales => {
            const exists = prevSales.some(sale => sale && normalizeId(sale._id) === saleId);
            if (exists) {
              return prevSales.map(sale =>
                sale && normalizeId(sale._id) === saleId ? saleWithInvoiceData : sale
              );
            }
            return [saleWithInvoiceData, ...prevSales];
          });
        }, 100);

        // Оновлюємо declaredValue та usdRate на основі збережених даних
        if (savedSale.declaredValue !== undefined && savedSale.declaredValue !== null) {
          setDeclaredValue(savedSale.declaredValue);
          setIsDeclaredValueManual(true);
        }
        if (savedSale.usdRate !== undefined && savedSale.usdRate !== null) {
          setUsdRate(savedSale.usdRate);
          setIsUsdRateManual(true);
        }
        
        // Оновлюємо paymentInfo та isPaid на основі збережених даних
        if (savedSale.paymentInfo) {
          const paymentInfoAny = savedSale.paymentInfo as any;
          const savedPaymentInfo = {
            types: Array.isArray(paymentInfoAny.types)
              ? paymentInfoAny.types
              : paymentInfoAny.type
                ? [paymentInfoAny.type]
                : [],
            prepaymentAmount: paymentInfoAny.prepaymentAmount,
            prepaymentSource: paymentInfoAny.prepaymentSource,
            prepaymentSenderId: paymentInfoAny.prepaymentSenderId,
            prepaymentSenderName: paymentInfoAny.prepaymentSenderName,
            controlAmount: paymentInfoAny.controlAmount,
            fopSenderId: paymentInfoAny.fopSenderId,
            fopSenderName: paymentInfoAny.fopSenderName,
            fopAmount: paymentInfoAny.fopAmount,
            paidAt: paymentInfoAny.paidAt,
            codSenderName: paymentInfoAny.codSenderName,
            cashAmountUAH: paymentInfoAny.cashAmountUAH,
            cashAmountUSD: paymentInfoAny.cashAmountUSD,
            transferAmount: paymentInfoAny.transferAmount,
            cashCurrency: (paymentInfoAny.cashCurrency === 'USD' || paymentInfoAny.cashCurrency === 'UAH') 
              ? paymentInfoAny.cashCurrency as 'USD' | 'UAH'
              : undefined
          };
          setPaymentInfo(savedPaymentInfo);
          setIsPaid(true);
        } else {
          // Якщо paymentInfo не збережено, але воно є в стані, зберігаємо стан
          if (paymentInfo) {
            setIsPaid(true);
          } else {
            setPaymentInfo(null);
            setIsPaid(false);
          }
        }

        // Скидаємо прапорець ініціації оплати після успішного збереження
        isPaymentDialogInitiatedRef.current = false;
        
        // Оновлюємо initialFormData після збереження, щоб hasChanges став false
        // Використовуємо дані з сервера (savedSale) для коректного порівняння
        const existingItemsMap = new Map((saleItems || []).map(item => [item.partId || item.itemNumber, item.id]));
        
        const savedPaymentInfoSnapshot = normalizePaymentInfoSnapshot(savedSale.paymentInfo);
        const updatedInitialFormData = {
          formData: {
            saleDate: normalizeSaleDateForCompare(savedSale.saleDate || formData.saleDate),
            customerName: savedSale.customerName || formData.customerName || '',
            customerPhone: savedSale.customerPhone || formData.customerPhone || '',
            customerEmail: savedSale.customerEmail || formData.customerEmail || '',
            notes: savedSale.notes || ''
          },
          deliveryMethod: savedSale.deliveryMethod || deliveryMethod,
          responsibleUserId: savedSale.responsibleUserId || responsibleUserId,
          websiteSalesSplit: savedSale.websiteSalesSplit !== undefined ? savedSale.websiteSalesSplit : websiteSalesSplit,
          websiteOrderNumber: savedSale.websiteOrderNumber || websiteOrderNumber,
          saleItems: (savedSale.saleItems || []).map((saleItem: any, index: number) => {
            const key = saleItem.partId || saleItem.itemNumber;
            const existingId = existingItemsMap.get(key);
            
            // Для вручну доданих товарів (без partId) використовуємо стабільний ID на основі індексу
            const manualId = saleItem.partId 
              ? undefined 
              : `manual-${savedSale._id || 'sale'}-${index}`;
            
            return {
              id: existingId || saleItem.partId || manualId,
              partId: saleItem.partId || undefined,
              itemNumber: saleItem.itemNumber || '',
              name: saleItem.name || '',
              brandModel: saleItem.brandModel || '',
              quantity: saleItem.quantity || 1,
              price: saleItem.price || 0,
              price1: saleItem.price1 !== undefined && saleItem.price1 !== null ? saleItem.price1 : (saleItem.price !== undefined && saleItem.price !== null ? saleItem.price : 0),
              price2: saleItem.price2 !== undefined && saleItem.price2 !== null ? saleItem.price2 : 0,
              priceExtra: saleItem.priceExtra ?? 0,
              priceExtraPlus: saleItem.priceExtraPlus ?? 0,
              pricePercent: saleItem.pricePercent ?? 7,
              returnedQuantity: saleItem.returnedQuantity || 0,
              isReplacement: saleItem.isReplacement || false,
              originalItemId: saleItem.originalItemId || undefined,
              replacementInvoiceId: saleItem.replacementInvoiceId || undefined
            };
          }),
          invoiceIds: (savedSale.invoiceIds || []).map((id: any) => {
            if (id && typeof id === 'object' && id.toString) {
              return id.toString();
            }
            return String(id);
          }),
          declaredValue: savedSale.declaredValue !== undefined && savedSale.declaredValue !== null ? savedSale.declaredValue : declaredValue,
          usdRate: savedSale.usdRate !== undefined && savedSale.usdRate !== null ? savedSale.usdRate : usdRate,
          paymentInfo: savedPaymentInfoSnapshot
        };
        setInitialFormData(updatedInitialFormData);
        // НЕ оновлюємо originalSaleData при звичайному збереженні - зберігаємо стан при першому відкритті
        resetOrderBaseline();
        
        // Ховаємо кнопку "Зберегти" тільки після успішного збереження
        setHasChanges(false);
        
        // Знімаємо прапорець збереження з невеликою затримкою
        setTimeout(() => {
          isSavingRef.current = false;
          // Якщо користувач встиг змінити документ під час блокування — показуємо «Зберегти»
          if (userEditedSinceBaselineRef.current) {
            setHasChanges(true);
          }
        }, 50);
        
        // Закриваємо діалог підтвердження та основний діалог після збереження
        setConfirmDialogOpen(false);
        // Використовуємо setTimeout, щоб переконатися, що hasChanges оновився перед закриттям
        setTimeout(() => {
          closeDialogWithoutSave();
        }, 0);
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка при збереженні', 'error');
        revertOptimisticUpdate();
        setHasChanges(true); // Показуємо кнопку "Зберегти" знову при помилці
        isSavingRef.current = false; // Знімаємо прапорець збереження при помилці
      }
    } catch (error) {
      console.error('Помилка при збереженні продажу:', error);
      showNotification('Помилка при збереженні продажу', 'error');
        revertOptimisticUpdate();
      setHasChanges(true); // Показуємо кнопку "Зберегти" знову при помилці
      isSavingRef.current = false; // Знімаємо прапорець збереження при помилці
    }
  };

  const handleSave = async () => {
    // Блокуємо відстеження змін під час збереження
    isSavingRef.current = true;

    if (!formData.saleDate) {
      showNotification('Заповніть всі обов\'язкові поля', 'error');
      isSavingRef.current = false;
      return;
    }

    if (saleItems.length === 0) {
      showNotification('Додайте хоча б один товар до угоди', 'error');
      isSavingRef.current = false;
      return;
    }

    // Allow saving when totalAmount is 0 if it's due to returns or zero-priced items
    const hasReturnedItems = saleItems.some(item => (item.returnedQuantity || 0) > 0);
    const allItemsZeroValue = saleItems.every(item => {
      const itemPrice1 = item.price1 ?? item.price ?? 0;
      const itemPrice2 = item.price2 ?? 0;
      const itemPriceExtra = item.priceExtra ?? 0;
      const itemPriceExtraPlus = item.priceExtraPlus ?? 0;
      const itemEffectiveQuantity = Math.max(0, (item.quantity || 1) - (item.returnedQuantity || 0));
      return (itemPrice1 + itemPrice2 + itemPriceExtra + itemPriceExtraPlus) * itemEffectiveQuantity <= 0;
    });

    if (totalAmount <= 0 && !hasReturnedItems) {
      if (allItemsZeroValue) {
        // Zero-priced items are allowed to be saved with a warning
        showNotification('Сума угоди дорівнює нулю — замовлення буде збережено з нульовою вартістю', 'warning');
      } else {
        showNotification('Сума угоди повинна бути більше нуля', 'error');
        isSavingRef.current = false;
        return;
      }
    }

    try {
      const url = editingSale ? `/api/sales/${editingSale._id}` : '/api/sales';
      const method = editingSale ? 'PUT' : 'POST';

      // Отримуємо partIds з saleItems (тільки товари з каталогу)
      const partIdsFromItems = saleItems
        .filter(item => item.partId)
        .map(item => item.partId!);

      // Отримуємо manualItems з saleItems (товари, додані вручну, без partId)
      const manualItemsFromSale = saleItems
        .filter(item => !item.partId)
        .map(item => ({
          itemNumber: item.itemNumber || '',
          name: item.name || '',
          brandModel: item.brandModel || undefined,
          quantity: item.quantity || 1,
          price: item.price || 0,
          price1: item.price1 ?? item.price ?? undefined,
          price2: item.price2 ?? undefined,
          priceExtra: item.priceExtra ?? undefined,
          priceExtraPlus: item.priceExtraPlus ?? undefined,
          pricePercent: item.pricePercent ?? undefined
        }));

      // Отримуємо invoiceIds з selectedInvoiceData
      // Використовуємо поточний стан selectedInvoiceData, навіть якщо він порожній
      // Це дозволяє користувачу видаляти відправки, і зміни будуть збережені
      // Виключаємо відправки зі статусом "Не знайдено", оскільки вони не існують
      const invoiceIds = (selectedInvoiceData || [])
        .filter(inv => inv.status !== 'Не знайдено')
        .map(inv => inv._id);
      
      // Перевіряємо, чи всі товари повернені
      const allItemsReturned = saleItems.length > 0 && saleItems.every(item => {
        const returnedQty = item.returnedQuantity || 0;
        const quantity = item.quantity || 1;
        return returnedQty >= quantity;
      });
      
      // Визначаємо статус угоди
      // Якщо сума угоди стала 0 (всі товари повернуті) і замовлення було "Видане" (completed),
      // автоматично змінюємо статус на "Скасовано" (cancelled)
      // Замовлення залишається "Виданим" (не повертається в роботу)
      let finalStatus = editingSale?.status || 'pending';

      // Якщо сума угоди 0, всі товари повернені і замовлення було "Видане", змінюємо статус на "Скасовано"
      // Замовлення з нульовими цінами (без повернень) залишається "Завершеним"
      if (totalAmount === 0 && editingSale?.status === 'completed' && isAllItemsReturned(saleItems)) {
        finalStatus = 'cancelled';
      }

      const requestBody = {
          carId: formData.carId || undefined,
        saleItems: (saleItems || []).map(item => ({
            partId: item.partId || undefined,
            itemNumber: item.itemNumber || '',
            name: item.name || '',
            brandModel: item.brandModel || undefined,
            quantity: item.quantity || 1,
            price: item.price || 0,
          price1: item.price1 !== undefined ? item.price1 : (item.price !== undefined ? item.price : undefined),
          price2: item.price2 !== undefined ? item.price2 : undefined,
            priceExtra: item.priceExtra !== undefined ? item.priceExtra : undefined,
            priceExtraPlus: item.priceExtraPlus !== undefined ? item.priceExtraPlus : undefined,
            pricePercent: item.pricePercent !== undefined ? item.pricePercent : undefined,
            returnedQuantity: item.returnedQuantity || 0,
            isReplacement: item.isReplacement || false,
            originalSaleId: item.originalSaleId || undefined,
            originalItemId: item.originalItemId || undefined,
            originalItemData: item.originalItemData || undefined,
            replacementInvoiceId: item.replacementInvoiceId || undefined,
            // Зберігаємо прапорець isExtraManuallySet, якщо він встановлений
            // (не передаємо його в API, але зберігаємо в локальному стані)
          })),
          // Видаляємо старі поля сумісності, щоб уникнути конфліктів
          // partIds: partIdsFromItems.length > 0 ? partIdsFromItems : undefined,
          // manualItems: manualItemsFromSale.length > 0 ? manualItemsFromSale : undefined,
        invoiceIds: invoiceIds || [],
          deliveryMethod: deliveryMethod || undefined,
          // Явно передаємо responsibleUserId: якщо порожній рядок - null, інакше значення
          // Це гарантує, що поле буде оновлено в базі даних навіть при зміні на порожнє значення
          responsibleUserId: responsibleUserId === '' ? null : (responsibleUserId || undefined),
          websiteSalesSplit,
          websiteOrderNumber: websiteOrderNumber.trim() || null,
          customerName: formData.customerName || undefined,
          customerPhone: formData.customerPhone || undefined,
          customerEmail: formData.customerEmail || undefined,
          saleDate: formData.saleDate,
          amount: totalAmount,
          currency: formData.currency,
          amountInUSD: totalAmount, // Поки що використовуємо totalAmount, можна додати конвертацію валют пізніше
          status: finalStatus, // Використовуємо визначений статус (може бути "cancelled" якщо всі товари повернені)
          paymentMethod: formData.paymentMethod || undefined,
        paymentInfo: paymentInfo !== undefined ? (paymentInfo !== null ? paymentInfo : null) : undefined,
          notes: (formData.notes && formData.notes.trim() !== '') ? formData.notes : null,
        // Явно передаємо declaredValue та usdRate, навіть якщо вони 0
        // Перевіряємо, чи значення існує (включно з 0)
        // Якщо значення є (навіть 0), передаємо його, інакше null
        declaredValue: declaredValue !== null && declaredValue !== undefined ? Number(declaredValue) : null,
        usdRate: usdRate !== null && usdRate !== undefined ? Number(usdRate) : null
      };
      
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(requestBody),
      });

      if (response.ok) {
        const savedSale = await response.json();
        showNotification(editingSale ? 'Продаж оновлено' : 'Продаж створено', 'success');

        // Одразу реєструємо накладні цього замовлення як зайняті
        registerSaleInvoices(savedSale);
        // І звільняємо накладні, які були відв'язані від замовлення
        releaseSaleInvoices(editingSale, savedSale);

        // Ховаємо кнопку "Зберегти" тільки після успішного збереження
        setHasChanges(false);

        // Сповіщаємо про оновлення даних відсотків для очищення кешу в профілі
        if (savedSale?.saleDate) {
          notifySalePayrollUpdated(savedSale.saleDate);
        }

        // Optimistic update - immediately update the local state without loading invoice data
        // Invoice data will be loaded asynchronously in the background
        if (editingSale) {
          updateSaleOptimistically(savedSale);
        } else {
          addSaleOptimistically(savedSale);
        }

        // Load invoice data asynchronously in the background to avoid blocking the UI
        // Завжди лише оновлюємо існуючий рядок — ніколи не додаємо другий раз
        setTimeout(async () => {
          const saleWithInvoiceData = await loadInvoiceDataForSale(savedSale);
          const saleId = normalizeId(saleWithInvoiceData._id);
          setSales(prevSales => {
            const exists = prevSales.some(sale => sale && normalizeId(sale._id) === saleId);
            if (exists) {
              return prevSales.map(sale =>
                sale && normalizeId(sale._id) === saleId ? saleWithInvoiceData : sale
              );
            }
            return [saleWithInvoiceData, ...prevSales];
          });
        }, 100);
        
        // Оновлюємо editingSale з новими даними (включно з saleNumber)
        setEditingSale(savedSale);
        
        // Блокуємо відстеження змін під час синхронізації після збереження
        isSyncingAfterSaveRef.current = true;
        
        // Синхронізуємо saleItems з оновленими даними сервера (зберігаємо стабільні id)
        // Зберігаємо локальні значення quantity та available перед синхронізацією
        const localQuantities = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.quantity]));
        const localAvailable = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.available]));
        
        let syncedSaleItems = saleItems;
        if (savedSale.saleItems && savedSale.saleItems.length > 0) {
          const existingItemsMap = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.id]));
          
          syncedSaleItems = savedSale.saleItems.map((saleItem: any, index: number) => {
            const key = `${saleItem.partId || saleItem.itemNumber}-${index}`;
            const existingId = existingItemsMap.get(key);
            const localQuantity = localQuantities.get(key);
            const localAvail = localAvailable.get(key);

            const manualId = saleItem.partId
              ? undefined
              : `manual-${savedSale._id || 'sale'}-${index}`;

            return {
              id: existingId || `sale-item-${Date.now()}-${index}`,
              partId: saleItem.partId || undefined,
              itemNumber: saleItem.itemNumber || '',
              name: saleItem.name || '',
              brandModel: saleItem.brandModel || '',
              quantity: localQuantity !== undefined ? localQuantity : (saleItem.quantity || 1),
              price: saleItem.price || 0,
              price1: saleItem.price1 !== undefined && saleItem.price1 !== null ? saleItem.price1 : (saleItem.price !== undefined && saleItem.price !== null ? saleItem.price : 0),
              price2: saleItem.price2 !== undefined && saleItem.price2 !== null ? saleItem.price2 : 0,
              priceExtra: saleItem.priceExtra ?? 0,
              priceExtraPlus: saleItem.priceExtraPlus ?? 0,
              pricePercent: saleItem.pricePercent ?? 7,
              available: localAvail !== undefined ? localAvail : (saleItem.partId ? undefined : undefined),
              returnedQuantity: saleItem.returnedQuantity || 0,
              isExtraManuallySet: false,
              isReplacement: saleItem.isReplacement || false,
              originalSaleId: saleItem.originalSaleId || undefined,
              originalItemId: saleItem.originalItemId || undefined,
              originalItemData: saleItem.originalItemData || undefined,
              replacementInvoiceId: saleItem.replacementInvoiceId || undefined
            };
          });
          setSaleItems(syncedSaleItems);
        }
        
        // Карту зайнятих накладних вже оновили через registerSaleInvoices —
        // не тягнемо всі 10000 продажів після кожного збереження
        
        // Оновлюємо declaredValue та usdRate з збережених даних ПЕРЕД встановленням initialFormData
        // Це гарантує, що initialFormData містить актуальні значення
        if (savedSale.declaredValue !== undefined && savedSale.declaredValue !== null) {
          setDeclaredValue(savedSale.declaredValue);
          setIsDeclaredValueManual(true);
        }
        if (savedSale.usdRate !== undefined && savedSale.usdRate !== null) {
          setUsdRate(savedSale.usdRate);
          setIsUsdRateManual(true);
        }
        
        // Оновлюємо paymentInfo та isPaid на основі збережених даних ПЕРЕД встановленням initialFormData
        if (savedSale.paymentInfo) {
          const paymentInfoAny = savedSale.paymentInfo as any;
          const savedPaymentInfo = {
            types: Array.isArray(paymentInfoAny.types)
              ? paymentInfoAny.types
              : paymentInfoAny.type
                ? [paymentInfoAny.type]
                : [],
            prepaymentAmount: paymentInfoAny.prepaymentAmount,
            prepaymentSource: paymentInfoAny.prepaymentSource,
            prepaymentSenderId: paymentInfoAny.prepaymentSenderId,
            prepaymentSenderName: paymentInfoAny.prepaymentSenderName,
            controlAmount: paymentInfoAny.controlAmount,
            fopSenderId: paymentInfoAny.fopSenderId,
            fopSenderName: paymentInfoAny.fopSenderName,
            fopAmount: paymentInfoAny.fopAmount,
            paidAt: paymentInfoAny.paidAt,
            codSenderName: paymentInfoAny.codSenderName,
            cashAmountUAH: paymentInfoAny.cashAmountUAH,
            cashAmountUSD: paymentInfoAny.cashAmountUSD,
            transferAmount: paymentInfoAny.transferAmount,
            cashCurrency: (paymentInfoAny.cashCurrency === 'USD' || paymentInfoAny.cashCurrency === 'UAH') 
              ? paymentInfoAny.cashCurrency as 'USD' | 'UAH'
              : undefined
          };
          setPaymentInfo(savedPaymentInfo);
          setIsPaid(true);
        } else {
          // Якщо paymentInfo не збережено, але воно є в стані, зберігаємо стан
          if (paymentInfo) {
            setIsPaid(true);
          } else {
            setPaymentInfo(null);
            setIsPaid(false);
          }
        }

        // Скидаємо прапорець ініціації оплати після успішного збереження
        isPaymentDialogInitiatedRef.current = false;

        const savedPaymentInfoSnapshot = normalizePaymentInfoSnapshot(savedSale.paymentInfo ?? paymentInfo);
        const syncedPaymentInfo = savedSale.paymentInfo
          ? savedPaymentInfoSnapshot
          : paymentInfo
            ? normalizePaymentInfoSnapshot(paymentInfo)
            : null;

        const updatedInitialFormData = {
          formData: {
            saleDate: normalizeSaleDateForCompare(savedSale.saleDate || formData.saleDate),
            customerName: savedSale.customerName || formData.customerName || '',
            customerPhone: savedSale.customerPhone || formData.customerPhone || '',
            customerEmail: savedSale.customerEmail || formData.customerEmail || '',
            notes: savedSale.notes || ''
          },
          deliveryMethod: savedSale.deliveryMethod || deliveryMethod,
          responsibleUserId: normalizeIdForCompare(savedSale.responsibleUserId || responsibleUserId),
          websiteSalesSplit: savedSale.websiteSalesSplit !== undefined ? savedSale.websiteSalesSplit : websiteSalesSplit,
          websiteOrderNumber: savedSale.websiteOrderNumber || websiteOrderNumber,
          saleItems: saleItemsStateToSnapshot(syncedSaleItems),
          invoiceIds: (savedSale.invoiceIds || []).map((id: any) => {
            if (id && typeof id === 'object' && id.toString) {
              return id.toString();
            }
            return String(id);
          }),
          declaredValue: savedSale.declaredValue !== undefined && savedSale.declaredValue !== null ? savedSale.declaredValue : null,
          usdRate: savedSale.usdRate !== undefined && savedSale.usdRate !== null ? savedSale.usdRate : null,
          paymentInfo: syncedPaymentInfo
        };
        setInitialFormData(updatedInitialFormData);
        // НЕ оновлюємо originalSaleData при звичайному збереженні - зберігаємо стан при першому відкритті
        resetOrderBaseline();
        
        // Знімаємо прапорці збереження та синхронізації з невеликою затримкою
        setTimeout(() => {
          isSavingRef.current = false;
          isSyncingAfterSaveRef.current = false;
          // Якщо користувач встиг змінити документ під час блокування — показуємо «Зберегти»
          if (userEditedSinceBaselineRef.current) {
            setHasChanges(true);
          }
          // Додаткова перевірка через короткий час, щоб гарантувати відображення кнопки
          setTimeout(() => {
            if (userEditedSinceBaselineRef.current) {
              setHasChanges(true);
            }
          }, 25);
        }, 50);
        
        // Не закриваємо діалог - залишаємо відкритим для редагування
      } else {
        let errorData;
        try {
          errorData = await response.json();
          console.error('Save error response:', errorData);
          console.error('Response status:', response.status, response.statusText);
        } catch (parseError) {
          console.error('Failed to parse error response:', parseError);
          console.error('Response text:', await response.text());
          errorData = {};
        }
        showNotification(errorData.error || 'Помилка при збереженні', 'error');
        revertOptimisticUpdate();
        setHasChanges(true); // Показуємо кнопку "Зберегти" знову при помилці
        isSavingRef.current = false; // Знімаємо прапорець збереження при помилці
      }
    } catch (error) {
      console.error('Помилка при збереженні продажу:', error);
      showNotification('Помилка при збереженні продажу', 'error');
      revertOptimisticUpdate();
      setHasChanges(true); // Показуємо кнопку "Зберегти" знову при помилці
      isSavingRef.current = false; // Знімаємо прапорець збереження при помилці
    }
  };

  // Функція для масового встановлення статусу "Скасовано" для замовлень з поверненими товарами
  const handleCancelReturnedOrders = async () => {
    try {
      // Знаходимо всі замовлення, де всі товари повернені, але статус не "cancelled"
      const ordersToCancel = sales.filter((sale): sale is Sale => {
        if (!sale) return false;
        if (sale.status === 'cancelled') return false; // Пропускаємо вже скасовані
        
        const items = sale.saleItems || [];
        if (items.length === 0) return false; // Пропускаємо замовлення без товарів
        
        // Перевіряємо, чи всі товари повернені
        const allReturned = items.every(item => {
          const returnedQty = item.returnedQuantity || 0;
          const quantity = item.quantity || 1;
          return returnedQty >= quantity;
        });
        
        return allReturned;
      });
      
      if (ordersToCancel.length === 0) {
        showNotification('Не знайдено замовлень з поверненими товарами для скасування', 'info');
        return;
      }
      
      // Підтвердження через кастомний діалог
      setConfirmDialog({
        open: true,
        title: 'Скасувати замовлення',
        message: `Знайдено ${ordersToCancel.length} замовлень з поверненими товарами. Встановити статус "Скасовано" для всіх?`,
        onConfirm: async () => {
          setConfirmDialog(prev => ({ ...prev, open: false }));
          
          // Оновлюємо кожне замовлення
          let successCount = 0;
          let errorCount = 0;
          
          for (const sale of ordersToCancel) {
            try {
              const response = await fetch(`/api/sales/${sale._id}`, {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                  status: 'cancelled'
                }),
              });
              
              if (response.ok) {
                successCount++;
              } else {
                errorCount++;
                console.error(`Помилка оновлення замовлення ${sale.saleNumber || sale._id}:`, response.statusText);
              }
            } catch (error) {
              errorCount++;
              console.error(`Помилка оновлення замовлення ${sale.saleNumber || sale._id}:`, error);
            }
          }
          
          // Оновлюємо список замовлень
          await loadSales();
          
          if (errorCount === 0) {
            showNotification(`Успішно оновлено ${successCount} замовлень`, 'success');
          } else {
            showNotification(`Оновлено ${successCount} замовлень, помилок: ${errorCount}`, 'warning');
          }
        },
        onCancel: () => {
          setConfirmDialog(prev => ({ ...prev, open: false }));
        }
      });
    } catch (error) {
      console.error('Помилка масового скасування замовлень:', error);
      showNotification('Помилка при масовому скасуванні замовлень', 'error');
    }
  };

  const handleDeleteClick = (saleId: string) => {
    setSaleToDelete(saleId);
    setDeleteConfirmOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!saleToDelete) return;

    try {
      const response = await fetch(`/api/sales/${saleToDelete}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (response.ok) {
        const result = await response.json();
        showNotification('Продаж видалено', 'success');
        if (result?.saleDate) {
          notifySalePayrollUpdated(result.saleDate);
        }
        // Звільняємо накладні видаленого замовлення, щоб їх можна було використати повторно
        const deletedSale = sales.find(s => s && normalizeId(s._id) === normalizeId(saleToDelete));
        if (deletedSale) {
          releaseSaleInvoices(deletedSale, { _id: saleToDelete, invoiceIds: [] });
        }
        deleteSaleOptimistically(saleToDelete);
      } else {
        showNotification('Помилка при видаленні продажу', 'error');
        revertOptimisticUpdate();
      }
    } catch (error) {
      console.error('Помилка при видаленні продажу:', error);
      showNotification('Помилка при видаленні продажу', 'error');
      revertOptimisticUpdate();
    } finally {
      setDeleteConfirmOpen(false);
      setSaleToDelete(null);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteConfirmOpen(false);
    setSaleToDelete(null);
  };

  // Функція для повернення угоди в роботу
  // Важливо: замовлення з поверненими товарами (сума = 0) не потрібно повертати в роботу,
  // воно може бути видане зі статусом "Скасовано"
  const handleReturnToWork = async () => {
    if (!editingSale) {
      showNotification('Помилка: замовлення не знайдено', 'error');
      return;
    }
    if (!editingSale) {
      showNotification('Помилка: замовлення не знайдено', 'error');
      return;
    }

    try {
      const response = await fetch(`/api/sales/${editingSale._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          status: 'pending' // Повертаємо угоду в роботу
        }),
      });

      if (response.ok) {
        const updatedSale = await response.json();
        showNotification('Замовлення повернуто в роботу', 'success');
        if (updatedSale?.saleDate) {
          notifySalePayrollUpdated(updatedSale.saleDate);
        }
        const saleWithInvoiceData = await loadInvoiceDataForSale(updatedSale);
        updateSaleOptimistically(saleWithInvoiceData);
        setEditingSale(updatedSale);
        
        // Синхронізуємо saleItems з оновленими даними сервера
        // Зберігаємо існуючі ID для товарів, щоб локальні зміни працювали коректно
        // Зберігаємо локальні значення quantity та available перед синхронізацією
        const localQuantities = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.quantity]));
        const localAvailable = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.available]));
        
        if (updatedSale.saleItems && updatedSale.saleItems.length > 0) {
          const existingItemsMap = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.id]));
          
          const updatedSaleItems = updatedSale.saleItems.map((saleItem: any, index: number) => {
            const key = `${saleItem.partId || saleItem.itemNumber}-${index}`;
            const existingId = existingItemsMap.get(key);
            const localQuantity = localQuantities.get(key);
            const localAvail = localAvailable.get(key);
            
            // Для вручну доданих товарів (без partId) використовуємо стабільний ID на основі індексу
            const manualId = saleItem.partId 
              ? undefined 
              : `manual-${updatedSale._id || 'sale'}-${index}`;
            
            return {
              id: existingId || `sale-item-${Date.now()}-${index}`,
              partId: saleItem.partId || undefined,
              itemNumber: saleItem.itemNumber || '',
              name: saleItem.name || '',
              brandModel: saleItem.brandModel || '',
              quantity: localQuantity !== undefined ? localQuantity : (saleItem.quantity || 1),
              price: saleItem.price || 0,
              price1: saleItem.price1 !== undefined && saleItem.price1 !== null ? saleItem.price1 : (saleItem.price !== undefined && saleItem.price !== null ? saleItem.price : 0),
              price2: saleItem.price2 !== undefined && saleItem.price2 !== null ? saleItem.price2 : 0,
              priceExtra: saleItem.priceExtra ?? 0,
              priceExtraPlus: saleItem.priceExtraPlus ?? 0,
              pricePercent: saleItem.pricePercent ?? 7,
              available: localAvail !== undefined ? localAvail : (saleItem.partId ? undefined : undefined),
              returnedQuantity: saleItem.returnedQuantity || 0,
              isExtraManuallySet: false,
              isReplacement: saleItem.isReplacement || false,
              originalSaleId: saleItem.originalSaleId || undefined,
              originalItemId: saleItem.originalItemId || undefined,
              originalItemData: saleItem.originalItemData || undefined
            };
          });
          setSaleItems(updatedSaleItems);
        }
        
        // Оновлюємо declaredValue та usdRate з оновлених даних ПЕРЕД встановленням initialFormData
        if (updatedSale.declaredValue !== undefined && updatedSale.declaredValue !== null) {
          setDeclaredValue(updatedSale.declaredValue);
          setIsDeclaredValueManual(true);
        }
        if (updatedSale.usdRate !== undefined && updatedSale.usdRate !== null) {
          setUsdRate(updatedSale.usdRate);
          setIsUsdRateManual(true);
        }
        
        // Оновлюємо paymentInfo
        if (updatedSale.paymentInfo) {
          const paymentInfoAny = updatedSale.paymentInfo as any;
          const savedPaymentInfo = {
            types: Array.isArray(paymentInfoAny.types)
              ? paymentInfoAny.types
              : paymentInfoAny.type
                ? [paymentInfoAny.type]
                : [],
            prepaymentAmount: paymentInfoAny.prepaymentAmount,
            prepaymentSource: paymentInfoAny.prepaymentSource,
            prepaymentSenderId: paymentInfoAny.prepaymentSenderId,
            prepaymentSenderName: paymentInfoAny.prepaymentSenderName,
            controlAmount: paymentInfoAny.controlAmount,
            fopSenderId: paymentInfoAny.fopSenderId,
            fopSenderName: paymentInfoAny.fopSenderName,
            fopAmount: paymentInfoAny.fopAmount,
            paidAt: paymentInfoAny.paidAt,
            codSenderName: paymentInfoAny.codSenderName,
            cashAmountUAH: paymentInfoAny.cashAmountUAH,
            cashAmountUSD: paymentInfoAny.cashAmountUSD,
            transferAmount: paymentInfoAny.transferAmount,
            cashCurrency: (paymentInfoAny.cashCurrency === 'USD' || paymentInfoAny.cashCurrency === 'UAH') 
              ? paymentInfoAny.cashCurrency as 'USD' | 'UAH'
              : undefined
          };
          setPaymentInfo(savedPaymentInfo);
          setIsPaid(true);
        } else {
          setPaymentInfo(null);
          setIsPaid(false);
        }

        // Скидаємо прапорець ініціації оплати після успішного збереження
        isPaymentDialogInitiatedRef.current = false;

        // Оновлюємо початкові дані після повернення в роботу
        // Використовуємо setTimeout, щоб дати час useEffect завершитися та правильно встановити initialFormData
        // Використовуємо дані з сервера (updatedSale) для коректного порівняння
        setTimeout(() => {
          const existingItemsMap = new Map((saleItems || []).map(item => [item.partId || item.itemNumber, item.id]));

          const updatedInitialFormData = {
            formData: {
              saleDate: updatedSale.saleDate || formData.saleDate,
              customerName: updatedSale.customerName || formData.customerName || '',
              customerPhone: updatedSale.customerPhone || formData.customerPhone || '',
              customerEmail: updatedSale.customerEmail || formData.customerEmail || '',
              notes: updatedSale.notes || ''
            },
            deliveryMethod: updatedSale.deliveryMethod || deliveryMethod,
            responsibleUserId: updatedSale.responsibleUserId || responsibleUserId,
            websiteSalesSplit: updatedSale.websiteSalesSplit !== undefined ? updatedSale.websiteSalesSplit : websiteSalesSplit,
            websiteOrderNumber: updatedSale.websiteOrderNumber || websiteOrderNumber,
            saleItems: (updatedSale.saleItems || []).map((saleItem: any, index: number) => {
              const key = saleItem.partId || saleItem.itemNumber;
              const existingId = existingItemsMap.get(key);

              // Для вручну доданих товарів (без partId) використовуємо стабільний ID на основі індексу
              const manualId = saleItem.partId
                ? undefined
                : `manual-${updatedSale._id || 'sale'}-${index}`;

              return {
                id: existingId || saleItem.partId || manualId,
                partId: saleItem.partId || undefined,
                itemNumber: saleItem.itemNumber || '',
                name: saleItem.name || '',
                brandModel: saleItem.brandModel || '',
                quantity: saleItem.quantity || 1,
                price: saleItem.price || 0,
                price1: saleItem.price1 !== undefined && saleItem.price1 !== null ? saleItem.price1 : (saleItem.price !== undefined && saleItem.price !== null ? saleItem.price : 0),
                price2: saleItem.price2 !== undefined && saleItem.price2 !== null ? saleItem.price2 : 0,
                priceExtra: saleItem.priceExtra ?? 0,
                priceExtraPlus: saleItem.priceExtraPlus ?? 0,
                pricePercent: saleItem.pricePercent ?? 7,
                returnedQuantity: saleItem.returnedQuantity || 0,
                isReplacement: saleItem.isReplacement || false,
                originalItemId: saleItem.originalItemId || undefined,
                replacementInvoiceId: saleItem.replacementInvoiceId || undefined
              };
            }),
            selectedInvoiceData: (selectedInvoiceData || []).map(inv => ({
              documentNumber: inv.documentNumber,
              _id: inv._id,
              recipientFullName: inv.recipientFullName,
              recipientPhone: inv.recipientPhone,
              dateCreated: inv.dateCreated,
              createdAt: inv.createdAt,
              status: inv.status,
              announcedPrice: inv.announcedPrice,
              afterpaymentOnGoodsCost: inv.afterpaymentOnGoodsCost
            })),
            invoiceIds: (updatedSale.invoiceIds || []).map((id: any) => {
              if (id && typeof id === 'object' && id.toString) {
                return id.toString();
              }
              return String(id);
            }),
            declaredValue: updatedSale.declaredValue !== undefined && updatedSale.declaredValue !== null ? updatedSale.declaredValue : null,
            usdRate: updatedSale.usdRate !== undefined && updatedSale.usdRate !== null ? updatedSale.usdRate : null,
            paymentInfo: updatedSale.paymentInfo ? JSON.parse(JSON.stringify(updatedSale.paymentInfo)) : null
          };
          setInitialFormData(updatedInitialFormData);
          // Оновлюємо оригінальні дані при зміні статусу
          setOriginalSaleData(JSON.parse(JSON.stringify(updatedInitialFormData)));
          resetOrderBaseline();
        }, 100);
      } else {
        const errorData = await response.json();
        showNotification(errorData.error || 'Помилка при поверненні замовлення в роботу', 'error');
        revertOptimisticUpdate();
      }
    } catch (error) {
      console.error('Помилка при поверненні замовлення в роботу:', error);
      showNotification('Помилка при поверненні замовлення в роботу', 'error');
      revertOptimisticUpdate();
    }
  };

  const handleIssue = async () => {
    if (isSavingRef.current) {
      return;
    }

    // Валідація всіх обов'язкових полів
    if (!formData.saleDate) {
      showNotification('Заповніть дату угоди', 'error');
      return;
    }

    if (saleItems.length === 0) {
      showNotification('Додайте хоча б один товар до угоди', 'error');
      return;
    }

    // Allow saving when totalAmount is 0 if it's due to returns or zero-priced items
    const hasReturnedItems = saleItems.some(item => (item.returnedQuantity || 0) > 0);
    const allItemsZeroValue = saleItems.every(item => {
      const itemPrice1 = item.price1 ?? item.price ?? 0;
      const itemPrice2 = item.price2 ?? 0;
      const itemPriceExtra = item.priceExtra ?? 0;
      const itemPriceExtraPlus = item.priceExtraPlus ?? 0;
      const itemEffectiveQuantity = Math.max(0, (item.quantity || 1) - (item.returnedQuantity || 0));
      return (itemPrice1 + itemPrice2 + itemPriceExtra + itemPriceExtraPlus) * itemEffectiveQuantity <= 0;
    });

    if (totalAmount <= 0 && !hasReturnedItems) {
      if (allItemsZeroValue) {
        // Zero-priced items are allowed to be saved with a warning
        showNotification('Сума угоди дорівнює нулю — замовлення буде збережено з нульовою вартістю', 'warning');
      } else {
        showNotification('Сума угоди повинна бути більше нуля', 'error');
        return;
      }
    }

    if (!deliveryMethod) {
      showNotification('Виберіть спосіб доставки', 'error');
      return;
    }

    if (!responsibleUserId) {
      showNotification('Виберіть відповідального', 'error');
      return;
    }

    if (!editingSale) {
      showNotification('Спочатку збережіть угоду', 'error');
      return;
    }

    isSavingRef.current = true;

    try {
      const saleItemsToSave = (saleItems || []).map(item => ({
        partId: item.partId || undefined,
        itemNumber: item.itemNumber || '',
        name: item.name || '',
        brandModel: item.brandModel || undefined,
        quantity: item.quantity || 1,
        price: item.price || 0,
        price1: item.price1 !== undefined ? item.price1 : (item.price !== undefined ? item.price : undefined),
        price2: item.price2 !== undefined ? item.price2 : undefined,
        priceExtra: item.priceExtra !== undefined ? item.priceExtra : undefined,
        priceExtraPlus: item.priceExtraPlus !== undefined ? item.priceExtraPlus : undefined,
        pricePercent: item.pricePercent !== undefined ? item.pricePercent : undefined,
        returnedQuantity: item.returnedQuantity || 0,
        isReplacement: item.isReplacement || false,
        originalSaleId: item.originalSaleId || undefined,
        originalItemId: item.originalItemId || undefined,
        originalItemData: item.originalItemData || undefined,
        replacementInvoiceId: item.replacementInvoiceId || undefined
      }));

      const invoiceIds = (selectedInvoiceData || [])
        .filter(inv => inv.status !== 'Не знайдено')
        .map(inv => inv._id);

      const response = await fetch(`/api/sales/${editingSale._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          carId: formData.carId || undefined,
          saleItems: saleItemsToSave,
          invoiceIds: invoiceIds || [],
          deliveryMethod: deliveryMethod || undefined,
          // Явно передаємо responsibleUserId: якщо порожній рядок - null, інакше значення
          responsibleUserId: responsibleUserId === '' ? null : (responsibleUserId || undefined),
          websiteSalesSplit,
          websiteOrderNumber: websiteOrderNumber.trim() || null,
          customerName: formData.customerName || undefined,
          customerPhone: formData.customerPhone || undefined,
          customerEmail: formData.customerEmail || undefined,
          saleDate: formData.saleDate,
          amount: totalAmount,
          currency: formData.currency,
          amountInUSD: totalAmount,
          status: 'completed', // Видаємо угоду
          paymentMethod: formData.paymentMethod || undefined,
          paymentInfo: paymentInfo !== undefined ? (paymentInfo !== null ? paymentInfo : null) : undefined,
          notes: (formData.notes && formData.notes.trim() !== '') ? formData.notes : null,
          declaredValue: declaredValue !== null && declaredValue !== undefined ? Number(declaredValue) : null,
          usdRate: usdRate !== null && usdRate !== undefined ? Number(usdRate) : null
        }),
      });
      
      // Логування для відлагодження

      if (response.ok) {
        const updatedSale = await response.json();
        isSyncingAfterSaveRef.current = true;
        resetOrderBaseline();
        showNotification('Угоду видано', 'success');
        registerSaleInvoices(updatedSale);
        releaseSaleInvoices(editingSale, updatedSale);
        if (updatedSale?.saleDate) {
          notifySalePayrollUpdated(updatedSale.saleDate);
        }
        const saleWithInvoiceData = await loadInvoiceDataForSale(updatedSale);
        updateSaleOptimistically(saleWithInvoiceData);
        setEditingSale(updatedSale);
        
        // Синхронізуємо saleItems з оновленими даними сервера
        // Зберігаємо існуючі ID для товарів, щоб локальні зміни працювали коректно
        // Зберігаємо локальні значення quantity та available перед синхронізацією
        const localQuantities = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.quantity]));
        const localAvailable = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.available]));
        
        if (updatedSale.saleItems && updatedSale.saleItems.length > 0) {
          const existingItemsMap = new Map((saleItems || []).map((item, index) => [`${item.partId || item.itemNumber}-${index}`, item.id]));
          
          const updatedSaleItems = updatedSale.saleItems.map((saleItem: any, index: number) => {
            const key = `${saleItem.partId || saleItem.itemNumber}-${index}`;
            const existingId = existingItemsMap.get(key);
            const localQuantity = localQuantities.get(key);
            const localAvail = localAvailable.get(key);
            
            // Для вручну доданих товарів (без partId) використовуємо стабільний ID на основі індексу
            const manualId = saleItem.partId 
              ? undefined 
              : `manual-${updatedSale._id || 'sale'}-${index}`;
            
            return {
              id: existingId || `sale-item-${Date.now()}-${index}`,
              partId: saleItem.partId || undefined,
              itemNumber: saleItem.itemNumber || '',
              name: saleItem.name || '',
              brandModel: saleItem.brandModel || '',
              quantity: localQuantity !== undefined ? localQuantity : (saleItem.quantity || 1),
              price: saleItem.price || 0,
              price1: saleItem.price1 !== undefined && saleItem.price1 !== null ? saleItem.price1 : (saleItem.price !== undefined && saleItem.price !== null ? saleItem.price : 0),
              price2: saleItem.price2 !== undefined && saleItem.price2 !== null ? saleItem.price2 : 0,
              priceExtra: saleItem.priceExtra ?? 0,
              priceExtraPlus: saleItem.priceExtraPlus ?? 0,
              pricePercent: saleItem.pricePercent ?? 7,
              available: localAvail !== undefined ? localAvail : (saleItem.partId ? undefined : undefined),
              returnedQuantity: saleItem.returnedQuantity || 0,
              isExtraManuallySet: false,
              isReplacement: saleItem.isReplacement || false,
              originalSaleId: saleItem.originalSaleId || undefined,
              originalItemId: saleItem.originalItemId || undefined,
              originalItemData: saleItem.originalItemData || undefined,
              replacementInvoiceId: saleItem.replacementInvoiceId || undefined
            };
          });
          setSaleItems(updatedSaleItems);
        }
        
        // Оновлюємо declaredValue та usdRate з оновлених даних ПЕРЕД встановленням initialFormData
        if (updatedSale.declaredValue !== undefined && updatedSale.declaredValue !== null) {
          setDeclaredValue(updatedSale.declaredValue);
          setIsDeclaredValueManual(true);
        }
        if (updatedSale.usdRate !== undefined && updatedSale.usdRate !== null) {
          setUsdRate(updatedSale.usdRate);
          setIsUsdRateManual(true);
        }
        
        // Оновлюємо paymentInfo
        if (updatedSale.paymentInfo) {
          const paymentInfoAny = updatedSale.paymentInfo as any;
          const savedPaymentInfo = {
            types: Array.isArray(paymentInfoAny.types)
              ? paymentInfoAny.types
              : paymentInfoAny.type
                ? [paymentInfoAny.type]
                : [],
            prepaymentAmount: paymentInfoAny.prepaymentAmount,
            prepaymentSource: paymentInfoAny.prepaymentSource,
            prepaymentSenderId: paymentInfoAny.prepaymentSenderId,
            prepaymentSenderName: paymentInfoAny.prepaymentSenderName,
            controlAmount: paymentInfoAny.controlAmount,
            fopSenderId: paymentInfoAny.fopSenderId,
            fopSenderName: paymentInfoAny.fopSenderName,
            fopAmount: paymentInfoAny.fopAmount,
            paidAt: paymentInfoAny.paidAt,
            codSenderName: paymentInfoAny.codSenderName,
            cashAmountUAH: paymentInfoAny.cashAmountUAH,
            cashAmountUSD: paymentInfoAny.cashAmountUSD,
            transferAmount: paymentInfoAny.transferAmount,
            cashCurrency: (paymentInfoAny.cashCurrency === 'USD' || paymentInfoAny.cashCurrency === 'UAH') 
              ? paymentInfoAny.cashCurrency as 'USD' | 'UAH'
              : undefined
          };
          setPaymentInfo(savedPaymentInfo);
          setIsPaid(true);
        } else {
          setPaymentInfo(null);
          setIsPaid(false);
        }

        // Скидаємо прапорець ініціації оплати після успішного збереження
        isPaymentDialogInitiatedRef.current = false;

        // Оновлюємо початкові дані після видачі
        // Використовуємо setTimeout, щоб дати час useEffect завершитися та правильно встановити initialFormData
        // Використовуємо дані з сервера (updatedSale) для коректного порівняння
        setTimeout(() => {
          const existingItemsMap = new Map((saleItems || []).map(item => [item.partId || item.itemNumber, item.id]));

          const updatedInitialFormData = {
            formData: {
              saleDate: updatedSale.saleDate || formData.saleDate,
              customerName: updatedSale.customerName || formData.customerName || '',
              customerPhone: updatedSale.customerPhone || formData.customerPhone || '',
              customerEmail: updatedSale.customerEmail || formData.customerEmail || '',
              notes: updatedSale.notes || ''
            },
            deliveryMethod: updatedSale.deliveryMethod || deliveryMethod,
            responsibleUserId: updatedSale.responsibleUserId || responsibleUserId,
            websiteSalesSplit: updatedSale.websiteSalesSplit !== undefined ? updatedSale.websiteSalesSplit : websiteSalesSplit,
            websiteOrderNumber: updatedSale.websiteOrderNumber || websiteOrderNumber,
            saleItems: (updatedSale.saleItems || []).map((saleItem: any, index: number) => {
              const key = saleItem.partId || saleItem.itemNumber;
              const existingId = existingItemsMap.get(key);

              // Для вручну доданих товарів (без partId) використовуємо стабільний ID на основі індексу
              const manualId = saleItem.partId
                ? undefined
                : `manual-${updatedSale._id || 'sale'}-${index}`;

              return {
                id: existingId || saleItem.partId || manualId,
                partId: saleItem.partId || undefined,
                itemNumber: saleItem.itemNumber || '',
                name: saleItem.name || '',
                brandModel: saleItem.brandModel || '',
                quantity: saleItem.quantity || 1,
                price: saleItem.price || 0,
                price1: saleItem.price1 !== undefined && saleItem.price1 !== null ? saleItem.price1 : (saleItem.price !== undefined && saleItem.price !== null ? saleItem.price : 0),
                price2: saleItem.price2 !== undefined && saleItem.price2 !== null ? saleItem.price2 : 0,
                priceExtra: saleItem.priceExtra ?? 0,
                priceExtraPlus: saleItem.priceExtraPlus ?? 0,
                pricePercent: saleItem.pricePercent ?? 7,
                returnedQuantity: saleItem.returnedQuantity || 0,
                isReplacement: saleItem.isReplacement || false,
                originalItemId: saleItem.originalItemId || undefined,
                replacementInvoiceId: saleItem.replacementInvoiceId || undefined
              };
            }),
            selectedInvoiceData: (selectedInvoiceData || []).map(inv => ({
              documentNumber: inv.documentNumber,
              _id: inv._id,
              recipientFullName: inv.recipientFullName,
              recipientPhone: inv.recipientPhone,
              dateCreated: inv.dateCreated,
              createdAt: inv.createdAt,
              status: inv.status,
              announcedPrice: inv.announcedPrice,
              afterpaymentOnGoodsCost: inv.afterpaymentOnGoodsCost
            })),
            invoiceIds: (updatedSale.invoiceIds || []).map((id: any) => {
              if (id && typeof id === 'object' && id.toString) {
                return id.toString();
              }
              return String(id);
            }),
            declaredValue: updatedSale.declaredValue !== undefined && updatedSale.declaredValue !== null ? updatedSale.declaredValue : null,
            usdRate: updatedSale.usdRate !== undefined && updatedSale.usdRate !== null ? updatedSale.usdRate : null,
            paymentInfo: updatedSale.paymentInfo ? JSON.parse(JSON.stringify(updatedSale.paymentInfo)) : null
          };
          setInitialFormData(updatedInitialFormData);
          // Оновлюємо оригінальні дані при зміні статусу
          setOriginalSaleData(JSON.parse(JSON.stringify(updatedInitialFormData)));
          resetOrderBaseline();

          setTimeout(() => {
            isSavingRef.current = false;
            isSyncingAfterSaveRef.current = false;
          }, 50);
        }, 100);
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка при видачі угоди', 'error');
        revertOptimisticUpdate();
        isSavingRef.current = false;
        isSyncingAfterSaveRef.current = false;
      }
    } catch (error) {
      console.error('Помилка при видачі угоди:', error);
      showNotification('Помилка при видачі угоди', 'error');
      revertOptimisticUpdate();
      isSavingRef.current = false;
      isSyncingAfterSaveRef.current = false;
    }
  };

  const copyOrderToGoogleSheets = async (table: '1a' | '1b' | 2) => {
    try {
      if (!editingSale) {
        showNotification('Спочатку збережіть або відкрийте замовлення', 'error');
        return;
      }

      if (saleItems.length === 0) {
        showNotification('У цьому замовленні немає товарів для експорту', 'error');
        return;
      }

      // Парсинг календарної дати без зміни часового поясу (ISO "2026-02-25T22:00:00.000Z" не має стати 26.02)
      const parseDateParts = (dateStr: string): { y: number; m: number; d: number } | null => {
        if (!dateStr || typeof dateStr !== 'string') return null;
        const s = dateStr.trim();
        const dateOnly = s.includes('T') ? s.split('T')[0] : s.split(' ')[0];
        const match = dateOnly.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (match) {
          const y = parseInt(match[1], 10);
          const m = parseInt(match[2], 10);
          const d = parseInt(match[3], 10);
          if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return { y, m, d };
        }
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return null;
        return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
      };

      const formatDate = (dateStr?: string | null) => {
        const p = dateStr ? parseDateParts(dateStr) : null;
        if (!p) return '';
        return `${String(p.d).padStart(2, '0')}.${String(p.m).padStart(2, '0')}.${p.y}`;
      };

      const formatDateTime = (dateStr?: string | null) => {
        if (!dateStr) return '';
        const p = parseDateParts(dateStr);
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return '';
        const dd = p ? String(p.d).padStart(2, '0') : String(d.getDate()).padStart(2, '0');
        const mm = p ? String(p.m).padStart(2, '0') : String(d.getMonth() + 1).padStart(2, '0');
        const yyyy = p ? p.y : d.getFullYear();
        const hh = String(d.getHours()).padStart(2, '0');
        const mi = String(d.getMinutes()).padStart(2, '0');
        return `${dd}.${mm}.${yyyy} ${hh}:${mi}`;
      };

      const effectiveItems = saleItems.map(item => {
        const qty = (item.quantity || 1) - (item.returnedQuantity || 0);
        return {
          ...item,
          effectiveQuantity: qty > 0 ? qty : 0
        };
      });

      // Розрахунок компонентів суми для Суми #1 (як в інтерфейсі)
      const sum1 = effectiveItems.reduce((sum, item) => {
        const price1 = item.price1 ?? item.price ?? 0;
        return sum + (price1 * item.effectiveQuantity);
      }, 0);
      const sum2 = effectiveItems.reduce((sum, item) => {
        const price2 = item.price2 ?? 0;
        return sum + (price2 * item.effectiveQuantity);
      }, 0);
      const totalExtra = effectiveItems.reduce((sum, item) => {
        const priceExtra = item.priceExtra ?? 0;
        const priceExtraPlus = item.priceExtraPlus ?? 0;
        return sum + ((priceExtra + priceExtraPlus) * item.effectiveQuantity);
      }, 0);

      const usdRateToUse = usdRate && usdRate > 0 ? usdRate : 0;

      // ВАЖЛИВО: Перевіряємо, чи є повернення товарів
      const hasReturns = effectiveItems.some(item => item.returnedQuantity && item.returnedQuantity > 0);

      // Розрахунок Суми #1 та загальної суми - логіка як в інтерфейсі
      let sum1UAH;
      let totalSumUAH;

      if (declaredValue && declaredValue > 0 && usdRateToUse > 0 && !hasReturns) {
        // Розподіляємо declaredValue пропорційно між sum1, sum2, totalExtra (як в інтерфейсі)
        // Тільки якщо НІМАЄ повернень
        const sumExtraPlus = effectiveItems.reduce((sum, item) => {
          const priceExtraPlus = item.priceExtraPlus ?? 0;
          return sum + (priceExtraPlus * item.effectiveQuantity);
        }, 0);

        const orderValueExtraPlus = Math.round(sumExtraPlus * usdRateToUse);
        const declaredValueWithoutExtraPlus = declaredValue - orderValueExtraPlus;
        const totalWeight = sum1 + sum2 + totalExtra;

        if (totalWeight > 0 && declaredValueWithoutExtraPlus > 0) {
          let orderValue1 = Math.round(declaredValueWithoutExtraPlus * (sum1 / totalWeight));
          let orderValue2 = Math.round(declaredValueWithoutExtraPlus * (sum2 / totalWeight));
          let orderValueExtra = Math.round(declaredValueWithoutExtraPlus * (totalExtra / totalWeight));

          // Коригуємо останній компонент, щоб сума точно дорівнювала declaredValueWithoutExtraPlus
          const adjustedSum = orderValue1 + orderValue2 + orderValueExtra;
          const finalDifference = declaredValueWithoutExtraPlus - adjustedSum;
          if (finalDifference !== 0) {
            // Додаємо залишок до найбільшого компонента
            if (orderValue1 >= orderValue2 && orderValue1 >= orderValueExtra) {
              orderValue1 += finalDifference;
            } else if (orderValue2 >= orderValue1 && orderValue2 >= orderValueExtra) {
              orderValue2 += finalDifference;
            } else {
              orderValueExtra += finalDifference;
            }
          }

          sum1UAH = orderValue1;
          totalSumUAH = declaredValue;
        } else {
          sum1UAH = 0;
          totalSumUAH = declaredValue;
        }
      } else {
        // Якщо declaredValue не встановлено АБО Є ПОВЕРНЕННЯ - використовуємо стандартний розрахунок за курсом
        // При поверненнях Сума #1 і Сума #2 розраховуються як sum1 * usdRate і sum2 * usdRate
        sum1UAH = usdRateToUse > 0 ? Math.round(sum1 * usdRateToUse) : 0;
        totalSumUAH = usdRateToUse > 0 ? Math.round((sum1 + sum2 + totalExtra) * usdRateToUse) : 0;
      }

      const prepaymentUAH =
        paymentInfo?.prepaymentAmount && paymentInfo.prepaymentAmount > 0
          ? paymentInfo.prepaymentAmount
          : paymentInfo && paymentInfo.types.includes('cod')
          ? sum1UAH
          : 0;

      const totalAfterpayment = (selectedInvoiceData || []).reduce((sum, inv) => {
        const v = inv.afterpaymentOnGoodsCost || 0;
        return sum + v;
      }, 0);

      const mainInvoice =
        (selectedInvoiceData && selectedInvoiceData[0]) ||
        ((editingSale as any).invoiceData && (editingSale as any).invoiceData[0]) ||
        null;

      // Для експорту використовуємо явну дату замовлення (saleDate/form), а не createdAt — щоб не зсувало на наступний день через часовий пояс
      const orderDateRaw =
        (editingSale.saleDate as string | undefined) ||
        (formData.saleDate as string | undefined) ||
        (editingSale.createdAt as string | undefined) ||
        null;

      const orderDate = orderDateRaw ? formatDate(orderDateRaw) : '';

      const shipmentDateTimeRaw = mainInvoice?.dateCreated || mainInvoice?.createdAt || null;

      const shipmentDate =
        shipmentDateTimeRaw ? formatDate(shipmentDateTimeRaw) : '';

      const shipmentDateTime =
        shipmentDateTimeRaw ? formatDateTime(shipmentDateTimeRaw) : '';

      const formatMonthShort = (dateStr?: string | null) => {
        const p = dateStr ? parseDateParts(dateStr) : null;
        if (!p) return '';
        const months = [
          'січ.', 'лют.', 'бер.', 'квіт.', 'трав.', 'черв.',
          'лип.', 'серп.', 'вер.', 'жовт.', 'лис.', 'груд.'
        ];
        return `${p.d}-${months[p.m - 1]}`;
      };

      const shipmentDateMonthShort = formatMonthShort(shipmentDateTimeRaw || undefined);
      const orderDateMonthShort = formatMonthShort(orderDateRaw || undefined);
      // Дата отримання відправки (recipientDateTime з накладної НП) — беремо з mainInvoice або з editingSale.invoiceData
      const receiptDateTimeRaw =
        (mainInvoice as any)?.recipientDateTime ??
        (editingSale as any)?.invoiceData?.[0]?.recipientDateTime ??
        null;
      const receiptDateStr =
        receiptDateTimeRaw == null
          ? ''
          : typeof receiptDateTimeRaw === 'string'
            ? receiptDateTimeRaw
            : receiptDateTimeRaw instanceof Date
              ? receiptDateTimeRaw.toISOString()
              : String(receiptDateTimeRaw);
      const receiptDateMonthShort = receiptDateStr ? formatMonthShort(receiptDateStr) : '';

      const deliveryMethodLabel =
        deliveryMethod === 'nova-poshta'
          ? 'Нова Пошта'
          : deliveryMethod === 'self-pickup'
          ? 'Самовивіз'
          : '';

      const recipientFullName = mainInvoice?.recipientFullName || '';
      const recipientPhone = mainInvoice?.recipientPhone || '';

      const declarationOrOrderNumber =
        deliveryMethod === 'self-pickup' || !mainInvoice?.documentNumber
          ? (editingSale.saleNumber ? editingSale.saleNumber.replace(/^#/, '') : '')
          : mainInvoice.documentNumber;

      let text = '';

      // Спільні змінні для Таблиць 1a та 1b
      const note1Parts: string[] = [];
      if (deliveryMethod === 'self-pickup') {
        note1Parts.push('Самовивіз');
      } else if (recipientFullName) {
        note1Parts.push(recipientFullName);
      }
      if (saleItems.length > 0 && saleItems[0].brandModel) {
        note1Parts.push(saleItems[0].brandModel as string);
      }
      const note1 = note1Parts.join(' ');

      // Примітка в другій частині: номер накладної (НП) або номер замовлення (Самовивіз) — логіка як у робочому 123, + fallback з invoiceData
      const note2 =
        deliveryMethod === 'self-pickup'
          ? editingSale.saleNumber
            ? editingSale.saleNumber.replace(/^#/, '')
            : ''
          : (mainInvoice?.documentNumber ?? (editingSale as any)?.invoiceData?.[0]?.documentNumber ?? '');

      // Друга частина: якщо "Надходження" порожнє — і "Дата" порожня; при заповнених — додаємо дату отримання та Витрати
      // Обмежуємо накладений платіж значенням Суми #1
      const limitedAfterpayment = totalAfterpayment ? Math.min(totalAfterpayment, sum1UAH ?? 0) : 0;
      const income2 = limitedAfterpayment ? limitedAfterpayment.toString().replace('.', ',') : '';
      const date2 = limitedAfterpayment ? shipmentDate : '';
      const hasSecondBlock = !!(limitedAfterpayment && shipmentDate);
      const receiptDateForTable1 = receiptDateTimeRaw ? formatDate(receiptDateTimeRaw) : '';
      const expenses2 = hasSecondBlock ? limitedAfterpayment.toString().replace('.', ',') : '';

      if (table === '1a') {
        // Перша частина: "Дата" — завжди з замовлення (orderDate). "Надходження": Сума #1 - Накладений платіж
        const income1Value = Math.max(0, (sum1UAH ?? 0) - (totalAfterpayment ?? 0));
        const income1 = income1Value.toString().replace('.', ',');
        // Перша дата — завжди дата замовлення
        const date1 = orderDate || '';

        const row = [
          date1,
          income1,
          '',
          '',
          note1,
          '',
          '',
          date2,
          income2,
          hasSecondBlock ? receiptDateForTable1 : '',
          hasSecondBlock ? expenses2 : '',
          '',
          note2
        ];

        text = row.join('\t');
      } else if (table === '1b') {
        // Таблиця 1b: специфічні дані для окремого відстеження
        const row = [
          receiptDateForTable1,     // 1. Дата отримання
          expenses2,                 // 2. Витрати (накладений платіж)
          '',                        // 3. Порожня
          '',                        // 4. Порожня
          `${note1} ${note2}`.trim() // 5. Примітка 1 + Примітка 2
        ];

        text = row.join('\t');
      } else {
        const rows: string[] = [];
        // У Таблицю 2 потрапляють лише позиції з заповненою Ціною #1 та не повернуті (effectiveQuantity > 0)
        const itemsForTable2 = effectiveItems.filter(item => {
          const p = item.price1 ?? item.price ?? 0;
          return p > 0 && item.effectiveQuantity > 0;
        });

        itemsForTable2.forEach((item, index) => {
          // Додаємо кількість до назви, якщо більше 1
          const quantitySuffix = item.effectiveQuantity > 1 ? ` ${item.effectiveQuantity}шт` : '';
          const nameCombined = `${item.itemNumber || ''} ${item.name || ''}${quantitySuffix}`.trim();

          let address = '';
          if (deliveryMethod !== 'self-pickup') {
            const city = (mainInvoice as any)?.cityRecipient || '';
            const warehouseNumber =
              (mainInvoice as any)?.warehouseRecipientNumber || '';
            if (city && warehouseNumber) {
              address = `${city}, ${warehouseNumber}`;
            } else if (city) {
              address = city;
            } else if (warehouseNumber) {
              address = warehouseNumber;
            }
          }

          const logistics =
            deliveryMethod === 'self-pickup'
              ? 'Самовивіз'
              : deliveryMethod === 'nova-poshta'
              ? 'НП'
              : '';

          const contacts =
            deliveryMethod === 'self-pickup'
              ? ''
              : [recipientPhone, recipientFullName].filter(Boolean).join(' ');

          // Предоплата ГРН = Общая сумма ГРН − Наложенные платежи ГРН (тільки в першому рядку); якщо 0 — комірка порожня
          // Обмежуємо накладений платіж значенням Суми #1
          const limitedAfterpayment = totalAfterpayment ? Math.min(totalAfterpayment, sum1UAH ?? 0) : 0;
          const prepaymentValue = index === 0 ? Math.max(0, (sum1UAH || 0) - limitedAfterpayment) : 0;
          const prepaymentForRow = index === 0 && prepaymentValue > 0 ? prepaymentValue.toString().replace('.', ',') : '';

          const afterpaymentForRow =
            index === 0 && limitedAfterpayment
              ? limitedAfterpayment.toString().replace('.', ',')
              : '';

          const totalSumUAHForRow =
            index === 0 && sum1UAH
              ? sum1UAH.toString().replace('.', ',')
              : '';

          let paymentForm = '';
          if (deliveryMethod === 'self-pickup') {
            paymentForm = 'готівка';
          } else if (totalAfterpayment > 0) {
            paymentForm = 'налож';
          } else if (paymentInfo && !paymentInfo.types.includes('cod') && sum1UAH > 0) {
            paymentForm = 'софт';
          }

          const price1 = item.price1 ?? item.price ?? 0;
          const pricePerRowUSD = price1 * item.effectiveQuantity;

          // Перша дата — завжди дата замовлення
          const dateCol = index === 0
            ? (orderDate || '')
            : '';
          const shipmentDateShortCol = index === 0
            ? (deliveryMethod === 'self-pickup' ? (orderDateMonthShort || '') : (shipmentDateMonthShort || ''))
            : '';
          const receiptDateCol = index === 0
            ? (deliveryMethod === 'self-pickup' ? (orderDateMonthShort || '') : (receiptDateMonthShort || ''))
            : '';
          // Якщо форма оплати софт — "Дата возврата денег Н.П." = та сама що "Дата" (перша колонка)
          const receiptDateCol2 = index === 0
            ? (paymentForm === 'софт' ? dateCol : (deliveryMethod === 'self-pickup' ? (orderDateMonthShort || '') : (receiptDateMonthShort || '')))
            : '';

          const row = [
            dateCol,
            nameCombined,
            index === 0 ? address : '',
            index === 0 ? logistics : '',
            index === 0 ? contacts : '',
            prepaymentForRow,
            afterpaymentForRow,
            totalSumUAHForRow,
            index === 0 ? paymentForm : '',
            shipmentDateShortCol,
            receiptDateCol,
            receiptDateCol2,
            pricePerRowUSD ? pricePerRowUSD.toFixed(2).replace('.', ',') : '',
            index === 0 ? declarationOrOrderNumber || '' : ''
          ];

          rows.push(row.join('\t'));
        });

        text = rows.join('\n');
      }

      try {
        await navigator.clipboard.writeText(text);
      } catch (error) {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }

      showNotification(
        table === '1a'
          ? 'Рядок для Таблиці 1a скопійовано у буфер обміну'
          : table === '1b'
          ? 'Рядок для Таблиці 1b скопійовано у буфер обміну'
          : 'Рядки для Таблиці 2 скопійовано у буфер обміну',
        'success'
      );
    } catch (error) {
      console.error('Помилка копіювання замовлення для Google Sheets:', error);
      showNotification('Не вдалося підготувати дані для Google Sheets', 'error');
    }
  };

  const handleCopyOrderToGoogleSheetsTable1a = async () => {
    await copyOrderToGoogleSheets('1a');
  };

  const handleCopyOrderToGoogleSheetsTable1b = async () => {
    await copyOrderToGoogleSheets('1b');
  };

  const handleCopyOrderToGoogleSheetsTable2 = async () => {
    await copyOrderToGoogleSheets(2);
  };



  // Відстеження змін для показу кнопки "Зберегти"
  useEffect(() => {
    // Не перевіряємо зміни під час завантаження замовлення або автоматичного розрахунку
    if (isLoadingOrder || isAutoCalculating || isFullOrderLoad || isOrderJustLoaded) {
      return;
    }

    // Додатковий захист - не перевіряємо зміни під час завантаження відправлень
    if (loadingShipments) {
      return;
    }

    // Не перевіряємо зміни під час синхронізації після збереження
    if (isSyncingAfterSaveRef.current) {
      return;
    }
    
    if (!editingSale || !initialFormData) {
      // Для нового замовлення перевіряємо чи є якісь дані
      const hasAnyData = (
        (saleItems && saleItems.length > 0) || // Є товари
        // formData.saleDate !== '' || // НЕ враховуємо дату як зміну для нових замовлень (вона встановлюється автоматично)
        formData.customerName !== '' || // Є ім'я клієнта
        formData.customerPhone !== '' || // Є телефон
        formData.customerEmail !== '' || // Є email
        deliveryMethod !== '' || // Є спосіб доставки
        responsibleUserId !== '' || // Є відповідальний
        websiteSalesSplit || // Прапорець «Сайт»
        !!websiteOrderNumber.trim() || // Номер замовлення з сайту
        (selectedInvoiceData && selectedInvoiceData.length > 0) ||
        normalizePaymentInfoSnapshot(paymentInfo) !== null // Внесена оплата
      );
      setHasChanges(!!hasAnyData);
      return;
    }

    const currentData = {
      formData: { ...formData },
      deliveryMethod: deliveryMethod,
      responsibleUserId: responsibleUserId,
      websiteSalesSplit,
      websiteOrderNumber,
      saleItems: (saleItems || []).map(item => ({
        id: item.id,
        partId: item.partId,
        itemNumber: item.itemNumber,
        name: item.name,
        brandModel: item.brandModel || '',
        quantity: item.quantity,
        price: item.price,
        price1: item.price1 ?? item.price ?? 0,
        price2: item.price2 ?? 0,
        priceExtra: item.priceExtra ?? 0,
        priceExtraPlus: item.priceExtraPlus ?? 0,
        pricePercent: item.pricePercent ?? 7,
        returnedQuantity: item.returnedQuantity || 0,
        isReplacement: item.isReplacement || false,
        originalItemId: item.originalItemId || '',
        replacementInvoiceId: item.replacementInvoiceId || ''
      })),
      invoiceIds: (selectedInvoiceData || []).map(inv => {
        const id: any = inv._id;
        if (id && typeof id === 'object' && id.toString) {
          return id.toString();
        }
        return String(id);
      }),
      declaredValue: declaredValue,
      usdRate: usdRate
    };

    const hasFormDataChanges = 
      normalizeSaleDateForCompare(initialFormData.formData.saleDate) !== normalizeSaleDateForCompare(currentData.formData.saleDate) ||
      initialFormData.formData.customerName !== currentData.formData.customerName ||
      (initialFormData.formData.customerPhone || '') !== (currentData.formData.customerPhone || '') ||
      initialFormData.formData.customerEmail !== currentData.formData.customerEmail ||
      (initialFormData.formData.notes || '') !== (currentData.formData.notes || '');

    // Порівнюємо saleItems детально з усіма полями
    const initialSaleItems = initialFormData.saleItems || [];
    const saleItemsChanged = initialSaleItems.length !== currentData.saleItems.length ||
      saleItems.some(item => {
        const initialItem = findMatchingInitialSaleItem(item, initialSaleItems);
        if (!initialItem) return true; // Новий товар
        // Нормалізуємо значення для порівняння (undefined -> null для partId)
        const initialPartId = initialItem.partId || null;
        const currentPartId = item.partId || null;
        return (
          initialPartId !== currentPartId ||
          (initialItem.itemNumber || '') !== (item.itemNumber || '') ||
          (initialItem.name || '') !== (item.name || '') ||
          (initialItem.brandModel || '') !== (item.brandModel || '') ||
          (initialItem.quantity || 1) !== (item.quantity || 1) ||
          (initialItem.price || 0) !== (item.price || 0) ||
          (initialItem.price1 ?? initialItem.price ?? 0) !== (item.price1 ?? item.price ?? 0) ||
          (initialItem.price2 ?? 0) !== (item.price2 ?? 0) ||
          (initialItem.priceExtra ?? 0) !== (item.priceExtra ?? 0) ||
          (initialItem.priceExtraPlus ?? 0) !== (item.priceExtraPlus ?? 0) ||
          (initialItem.pricePercent ?? 7) !== (item.pricePercent ?? 7) ||
          (initialItem.returnedQuantity || 0) !== (item.returnedQuantity || 0) ||
          (initialItem.isReplacement ?? false) !== (item.isReplacement ?? false) ||
          (initialItem.originalItemId || '') !== (item.originalItemId || '') ||
          (initialItem.replacementInvoiceId || '') !== (item.replacementInvoiceId || '')
        );
      }) ||
      initialSaleItems.some((initItem: any) => {
        const currentItem = findMatchingInitialSaleItem(
          { id: initItem.id, partId: initItem.partId, itemNumber: initItem.itemNumber },
          saleItems
        );
        return !currentItem; // Товар видалено
      });
    
    // Порівнюємо invoiceIds
    // Нормалізуємо обидва масиви до рядків для коректного порівняння
    const initialInvoiceIds = (initialFormData.invoiceIds || []).map((id: any) => {
      if (id && typeof id === 'object' && id.toString) {
        return id.toString();
      }
      return String(id);
    });
    const currentInvoiceIds = currentData.invoiceIds.map((id: any) => {
      if (id && typeof id === 'object' && id.toString) {
        return id.toString();
      }
      return String(id);
    });
    const invoiceIdsChanged = initialInvoiceIds.length !== currentInvoiceIds.length ||
      initialInvoiceIds.some((id: string) => !currentInvoiceIds.includes(id)) ||
      currentInvoiceIds.some((id: string) => !initialInvoiceIds.includes(id));

    // Порівнюємо declaredValue та usdRate
    // Нормалізуємо значення для порівняння (враховуємо різницю між null та undefined)
    const initialDeclaredValue = initialFormData.declaredValue ?? null;
    const currentDeclaredValue = currentData.declaredValue ?? null;
    const initialUsdRate = initialFormData.usdRate ?? null;
    const currentUsdRate = currentData.usdRate ?? null;
    
    // Порівнюємо з урахуванням точності для чисел з плаваючою комою
    const declaredValueChanged = initialDeclaredValue !== currentDeclaredValue && 
      (initialDeclaredValue === null || currentDeclaredValue === null || 
       Math.abs((initialDeclaredValue || 0) - (currentDeclaredValue || 0)) > 0.01);
    const usdRateChanged = initialUsdRate !== currentUsdRate && 
      (initialUsdRate === null || currentUsdRate === null || 
       Math.abs((initialUsdRate || 0) - (currentUsdRate || 0)) > 0.0001);
    
    const financialChanged = declaredValueChanged || usdRateChanged;

    // Порівнюємо paymentInfo (нормалізований формат, як у стані форми)
    const initialPaymentInfo = normalizePaymentInfoSnapshot(initialFormData.paymentInfo);
    const currentPaymentInfo = normalizePaymentInfoSnapshot(paymentInfo);
    const paymentInfoChanged = !paymentInfoSnapshotsEqual(initialPaymentInfo, currentPaymentInfo);

    const hasOtherChanges =
      (initialFormData.deliveryMethod || '') !== (currentData.deliveryMethod || '') ||
      // Спеціальна перевірка для responsibleUserId: зміна з ненульового на порожнє має вважатися зміною
      (initialFormData.responsibleUserId && !currentData.responsibleUserId) ||
      (!initialFormData.responsibleUserId && currentData.responsibleUserId) ||
      (initialFormData.responsibleUserId && currentData.responsibleUserId && normalizeIdForCompare(initialFormData.responsibleUserId) !== normalizeIdForCompare(currentData.responsibleUserId)) ||
      (initialFormData.websiteSalesSplit ?? false) !== currentData.websiteSalesSplit ||
      (initialFormData.websiteOrderNumber || '') !== (currentData.websiteOrderNumber || '') ||
      saleItemsChanged ||
      invoiceIdsChanged ||
      financialChanged ||
      paymentInfoChanged;

    const hasChangesValue = hasFormDataChanges || hasOtherChanges;

    // Не встановлюємо hasChanges під час збереження, завантаження або автоматичних розахунків
    if (isSavingRef.current || isLoadingOrder || loadingShipments || isAutoCalculating) {
      // Запам'ятовуємо зміни — після зняття блокування (isSavingRef) кнопка має з'явитися
      if (hasChangesValue) {
        userEditedSinceBaselineRef.current = true;
      }
      return;
    }

    if (hasChangesValue) {
      userEditedSinceBaselineRef.current = true;
      setHasChanges(true);
    } else {
      // Немає реальних змін відносно baseline — ховаємо кнопку
      userEditedSinceBaselineRef.current = false;
      dirtyOverrideRef.current = false;
      setHasChanges(false);
    }
  }, [formData, deliveryMethod, responsibleUserId, websiteSalesSplit, websiteOrderNumber, saleItems, selectedInvoiceData, editingSale, initialFormData, declaredValue, usdRate, paymentInfo, isLoadingOrder, loadingShipments, isAutoCalculating, isFullOrderLoad, isOrderJustLoaded]);

  // Функція для обчислення фактичної суми замовлення з урахуванням повернених товарів
  const calculateEffectiveAmount = (sale: Sale): number => {
    if (!sale.saleItems || sale.saleItems.length === 0) {
      return sale.amountInUSD || sale.amount || 0;
    }
    return sale.saleItems.reduce((sum, item) => {
      const price1 = item.price1 ?? item.price ?? 0;
      const price2 = item.price2 ?? 0;
      const priceExtra = item.priceExtra ?? 0;
      const priceExtraPlus = item.priceExtraPlus ?? 0;
      const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
      return sum + ((price1 + price2 + priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity));
    }, 0);
  };

  // Функція для обчислення суми замовлення БЕЗ Екстра та Екстра+ (для відображення в таблиці)
  const calculateAmountWithoutExtra = (sale: Sale): number => {
    if (!sale.saleItems || sale.saleItems.length === 0) {
      // Якщо немає saleItems, повертаємо amountInUSD (але це може бути застаріле значення)
      return sale.amountInUSD || sale.amount || 0;
    }
    return sale.saleItems.reduce((sum, item) => {
      const price1 = item.price1 ?? item.price ?? 0;
      const price2 = item.price2 ?? 0;
      const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
      return sum + ((price1 + price2) * Math.max(0, effectiveQuantity));
    }, 0);
  };

  const getStatusIcon = (status: string, sale?: Sale): React.ReactElement | undefined => {
    const isCancelled = status === 'cancelled' || (sale ? isZeroAmountCancelled(sale, calculateEffectiveAmount(sale)) : false);
    
    if (isCancelled) {
      return <CancelIcon color="error" />;
    }
    
    switch (status) {
      case 'completed':
        return <CheckCircleIcon color="success" />;
      case 'pending':
        return <PendingIcon color="warning" />;
      default:
        return undefined;
    }
  };

  const getStatusLabel = (status: string, sale?: Sale) => {
    // Якщо замовлення видане (completed), але всі товари повернені — показуємо як скасоване
    const isCancelled = status === 'cancelled' || (sale ? isZeroAmountCancelled(sale, calculateEffectiveAmount(sale)) : false);
    
    if (isCancelled) {
      return 'Скасовано';
    }
    
    switch (status) {
      case 'completed':
        return 'Завершено';
      case 'pending':
        return 'В очікуванні';
      case 'cancelled':
        return 'Скасовано';
      default:
        return status;
    }
  };

  // Перевіряє, чи всі товари замовлення повністю повернені
  const isAllItemsReturned = (items: Array<{ quantity?: number; returnedQuantity?: number }> | undefined | null): boolean => {
    if (!items || items.length === 0) return false;
    return items.every(item => (item.returnedQuantity || 0) >= (item.quantity || 1));
  };

  // Замовлення вважається скасованим за сумою 0 лише якщо всі його товари повернені.
  // Замовлення з нульовими цінами (без повернень) не повинно вважатися скасованим.
  const isZeroAmountCancelled = (sale: Sale, effectiveAmount: number): boolean => {
    if (sale.status !== 'completed' || effectiveAmount !== 0) return false;
    const items = sale.saleItems || [];
    // Якщо немає даних про товари — зберігаємо стару поведінку (сума 0 = скасовано)
    if (items.length === 0) return true;
    return isAllItemsReturned(items);
  };

  // Функції форматування для діалогу деталей відправки
  const formatNumber = (num: number): string => {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  };

  const formatDocumentNumber = (docNumber: string): string => {
    if (!docNumber) return '';
    const cleaned = docNumber.replace(/\D/g, '');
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

  const formatPhoneNumber = (phone: string): string => {
    if (!phone) return '';
    const cleaned = phone.replace(/\s/g, '').replace(/^\+/, '');
    const digits = cleaned.replace(/\D/g, '');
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

  const getShipmentStatusColor = (statusCode: number, status?: string) => {
    const statusLower = status?.toLowerCase() || '';
    if (statusLower.includes('відмова від отримання') || statusLower.includes('відмова')) {
      return 'error';
    }
    if (statusLower.includes('повернено') || statusLower.includes('відміна')) {
      return 'error';
    }
    if (statusLower.includes('прибув') || statusLower.includes('у відділенні') || statusLower.includes('на відділенні')) {
      return 'warning';
    }
    if (statusLower.includes('отримано') || statusLower.includes('доставлено') || statusLower.includes('видано')) {
      return 'success';
    }
    if (statusLower.includes('в дорозі') || statusLower.includes('прямує') || statusLower.includes('очікуйте') || statusLower.includes('у м.')) {
      return 'info';
    }
    if (statusCode === 7 || statusCode === 8) return 'success';
    if (statusCode === 9) return 'error';
    if (statusCode >= 2 && statusCode <= 6) return 'info';
    return 'default';
  };

  const getShipmentStatusIcon = (status: string): React.ReactElement | undefined => {
    const statusLower = (status || '').toLowerCase();
    
    if (statusLower.includes('відправлення отримано') || statusLower.includes('отримано') || statusLower.includes('доставлено') || statusLower.includes('видано')) {
      return (
        <Tooltip title={status || 'Відправлення отримано'} arrow>
          <Box 
            sx={{ 
              width: 24, 
              height: 24, 
              borderRadius: '50%', 
              backgroundColor: 'success.main', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center' 
            }}
          >
            <CheckCircleIcon sx={{ fontSize: 16, color: 'white' }} />
          </Box>
        </Tooltip>
      );
    }
    
    if (statusLower.includes('відмова від отримання') || statusLower.includes('відмова')) {
      return (
        <Tooltip title={status || 'Відмова від отримання'} arrow>
          <Box 
            sx={{ 
              width: 24, 
              height: 24, 
              borderRadius: '50%', 
              backgroundColor: 'error.main', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center' 
            }}
          >
            <CancelIcon sx={{ fontSize: 16, color: 'white' }} />
          </Box>
        </Tooltip>
      );
    }
    
    if (statusLower.includes('прибув') || statusLower.includes('у відділенні') || statusLower.includes('на відділенні')) {
      return (
        <Tooltip title={status || 'Прибув у відділення'} arrow>
          <Box 
            sx={{ 
              width: 24, 
              height: 24, 
              borderRadius: '50%', 
              backgroundColor: 'warning.main', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center' 
            }}
          >
            <InventoryIcon sx={{ fontSize: 16, color: 'white' }} />
          </Box>
        </Tooltip>
      );
    }
    
    // Всі інші статуси
    return (
      <Tooltip title={status || 'В процесі доставки'} arrow>
        <Box 
          sx={{ 
            width: 24, 
            height: 24, 
            borderRadius: '50%', 
            backgroundColor: 'primary.main', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center' 
          }}
        >
          <LocalShippingIcon sx={{ fontSize: 16, color: 'white' }} />
        </Box>
      </Tooltip>
    );
  };

  const getPickupStatusIcon = (status: string): React.ReactElement | undefined => {
    if (status === 'completed') {
      return (
        <Tooltip title="Завершено" arrow>
          <Box 
            sx={{ 
              width: 24, 
              height: 24, 
              borderRadius: '50%', 
              backgroundColor: 'success.main', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center' 
            }}
          >
            <CheckCircleIcon sx={{ fontSize: 16, color: 'white' }} />
          </Box>
        </Tooltip>
      );
    }
    
    if (status === 'pending') {
      return (
        <Tooltip title="В очікуванні" arrow>
          <Box 
            sx={{ 
              width: 24, 
              height: 24, 
              borderRadius: '50%', 
              backgroundColor: 'warning.main', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center' 
            }}
          >
            <PendingIcon sx={{ fontSize: 16, color: 'white' }} />
          </Box>
        </Tooltip>
      );
    }
    
    if (status === 'cancelled') {
      return (
        <Tooltip title="Скасовано" arrow>
          <Box 
            sx={{ 
              width: 24, 
              height: 24, 
              borderRadius: '50%', 
              backgroundColor: 'error.main', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center' 
            }}
          >
            <CancelIcon sx={{ fontSize: 16, color: 'white' }} />
          </Box>
        </Tooltip>
      );
    }
    
    return undefined;
  };

  // Встановлюємо висоту контейнера після монтування
  const [containerHeight, setContainerHeight] = useState(600);
  const tableContainerElementRef = useRef<HTMLElement | null>(null);
  const savedScrollPosition = useRef<number>(0);
  
  useEffect(() => {
    const updateHeight = () => {
      // Не оновлюємо висоту, якщо діалог відкритий, щоб уникнути перескоку рядків
      if (!openDialog && typeof window !== 'undefined') {
        setContainerHeight(window.innerHeight - 350);
      }
    };
    
    if (typeof window !== 'undefined') {
      updateHeight();
      window.addEventListener('resize', updateHeight);
      
      return () => {
        window.removeEventListener('resize', updateHeight);
      };
    }
  }, [openDialog]);

  const filteredSales = useMemo(() => {
  const filtered = sales.filter((sale): sale is Sale => {
    // Фільтруємо null елементи
    if (!sale) return false;
    // Фільтр за статусом
    // Замовлення з поверненими товарами і статусом "completed" відображаються і як "completed", і як "cancelled"
    if (statusFilter !== 'all') {
      const effectiveAmount = calculateEffectiveAmount(sale);
      const isEffectivelyCancelled = isZeroAmountCancelled(sale, effectiveAmount);

      if (statusFilter === 'completed') {
        // Пропускаємо - показуємо в "completed"
      } else if (statusFilter === 'cancelled' && isEffectivelyCancelled) {
        // Пропускаємо - показуємо в "cancelled" також
      } else if (sale.status !== statusFilter) {
        return false;
      }
    }

    // Фільтр за способом оплати
    if (paymentMethodFilter !== 'all') {
      let salePaymentMethod = sale.paymentMethod;
      // Якщо paymentMethod не встановлено, перевіряємо paymentInfo
      if (!salePaymentMethod && sale.paymentInfo?.type) {
        if (sale.paymentInfo.type === 'cod') {
          salePaymentMethod = 'other';
        } else if (sale.paymentInfo.type === 'fop') {
          salePaymentMethod = 'transfer';
        } else {
          salePaymentMethod = sale.paymentInfo.type;
        }
      }
      if (salePaymentMethod !== paymentMethodFilter) {
        return false;
      }
    }

    // Фільтр за способом доставки
    if (deliveryMethodFilter !== 'all' && sale.deliveryMethod !== deliveryMethodFilter) {
      return false;
    }

    // Фільтр за відповідальним
    if (responsibleFilter !== 'all') {
      if (normalizeId(sale.responsibleUserId) !== normalizeId(responsibleFilter)) {
        return false;
      }
    }

    // Фільтр за діапазоном дат
    if (dateFromFilter || dateToFilter) {
      const saleDate = new Date(sale.saleDate);
      saleDate.setHours(0, 0, 0, 0); // Встановлюємо час на початок дня для коректного порівняння
      
      if (dateFromFilter) {
        const fromDate = new Date(dateFromFilter);
        fromDate.setHours(0, 0, 0, 0);
        if (saleDate < fromDate) {
          return false;
        }
      }
      
      if (dateToFilter) {
        const toDate = new Date(dateToFilter);
        toDate.setHours(23, 59, 59, 999); // Встановлюємо час на кінець дня
        if (saleDate > toDate) {
          return false;
        }
      }
    }

    // Пошук по всіх полях
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const searchValue = searchTerm.toLowerCase().trim();
      const searchDigits = searchTerm.replace(/\D/g, '').toLowerCase();
      
            
      return !!(
        // Клієнт
        sale.customerName?.toLowerCase().includes(searchLower) ||
        sale.customerPhone?.toLowerCase().includes(searchLower) ||
        sale.customerEmail?.toLowerCase().includes(searchLower) ||
        // Номер замовлення (покращена обробка)
        (() => {
          const saleNumber = sale.saleNumber;
          if (!saleNumber) return false;
          
          // Нормалізуємо номер замовлення для пошуку
          const normalizedSaleNumber = saleNumber.toString().toLowerCase().replace(/^#/, '');
          const searchNormalized = searchLower.replace(/^#/, '');
          
          // Перевіряємо точний збіг або частковий
          const exactMatch = normalizedSaleNumber === searchNormalized;
          const partialMatch = normalizedSaleNumber.includes(searchNormalized);
          const reverseMatch = searchNormalized.includes(normalizedSaleNumber);
          
          const matches = exactMatch || partialMatch || reverseMatch;
          
                    return matches;
        })() ||
        // ID
        sale._id.toLowerCase().includes(searchLower) ||
        // Сума
        sale.amount.toString().includes(searchValue) ||
        calculateAmountWithoutExtra(sale).toString().includes(searchValue) ||
        // Валюта
        sale.currency?.toLowerCase().includes(searchLower) ||
        // Статус
        (sale.status === 'completed' && ('завершено'.includes(searchLower) || 'completed'.includes(searchLower))) ||
        (sale.status === 'pending' && ('очікується'.includes(searchLower) || 'pending'.includes(searchLower))) ||
        (sale.status === 'cancelled' && ('скасовано'.includes(searchLower) || 'cancelled'.includes(searchLower))) ||
        // Спосіб оплати
        (sale.paymentInfo && 'types' in sale.paymentInfo && Array.isArray((sale.paymentInfo as any).types) && (
          ((sale.paymentInfo as any).types.includes('cash') && ('готівка'.includes(searchLower) || 'cash'.includes(searchLower))) ||
          ((sale.paymentInfo as any).types.includes('transfer') && ('переказ'.includes(searchLower) || 'transfer'.includes(searchLower))) ||
          ((sale.paymentInfo as any).types.includes('fop') && ('фоп'.includes(searchLower) || 'fop'.includes(searchLower))) ||
          ((sale.paymentInfo as any).types.includes('cod') && ('накладений'.includes(searchLower) || 'нп'.includes(searchLower) || 'cod'.includes(searchLower))) ||
          ((sale.paymentInfo as any).types.includes('noPayment') && ('без оплати'.includes(searchLower) || 'nopayment'.includes(searchLower)))
        )) ||
        // Зворотна сумісність для старого формату
        (sale.paymentMethod === 'cash' && ('готівка'.includes(searchLower) || 'cash'.includes(searchLower))) ||
        (sale.paymentMethod === 'card' && ('картка'.includes(searchLower) || 'card'.includes(searchLower))) ||
        (sale.paymentMethod === 'transfer' && ('переказ'.includes(searchLower) || 'transfer'.includes(searchLower))) ||
        // Дата
        new Date(sale.saleDate).toLocaleDateString('uk-UA').includes(searchValue) ||
        new Date(sale.saleDate).toLocaleDateString('en-US').includes(searchValue) ||
        // Спосіб доставки
        (sale.deliveryMethod === 'nova-poshta' && ('нова пошта'.includes(searchLower) || 'nova-poshta'.includes(searchLower))) ||
        (sale.deliveryMethod === 'self-pickup' && ('самовивіз'.includes(searchLower) || 'self-pickup'.includes(searchLower))) ||
        // Коментар
        sale.notes?.toLowerCase().includes(searchLower) ||
        // Товари, додані вручну
        sale.manualItems?.some(item => 
          item.name?.toLowerCase().includes(searchLower) ||
          item.itemNumber?.toLowerCase().includes(searchLower)
        ) ||
        // Товари в замовленні (saleItems) - по номеру товару та назві
        sale.saleItems?.some(item =>
          item.itemNumber?.toLowerCase().includes(searchLower) ||
          item.name?.toLowerCase().includes(searchLower) ||
          item.brandModel?.toLowerCase().includes(searchLower) ||
          // Пошук по заміненим товарам (originalItemId)
          (item.originalItemId && item.originalItemId.toLowerCase().includes(searchLower))
        ) ||
        // Товари з каталогу (по номерах товарів)
        sale.partIds?.some(partId => {
          const part = partsCache.get(partId);
          return part?.itemNumber?.toLowerCase().includes(searchLower) ||
                 part?.name?.toLowerCase().includes(searchLower) ||
                 partId.toLowerCase().includes(searchLower);
        }) ||
        // Номери відправок (ЕН)
        sale.invoiceData?.some(invoice => {
          const doc = invoice.documentNumber;
          if (!doc) return false;
          const docLower = doc.toLowerCase();
          const docDigits = doc.replace(/\D/g, '').toLowerCase();

          // Підтримуємо як пошук по повному номеру, так і по частині,
          // а також введення з пробілами/символами (беремо тільки цифри)
          return (
            docLower.includes(searchLower) ||
            (!!searchDigits && docDigits.includes(searchDigits)) ||
            // Пошук по ПІП отримувача
            (invoice.recipientFullName && invoice.recipientFullName.toLowerCase().includes(searchLower)) ||
            // Пошук по телефону отримувача
            (invoice.recipientPhone && invoice.recipientPhone.toLowerCase().includes(searchLower))
          );
        })
      );
    }
    return true;
  });
  
  return filtered;
  }, [sales, statusFilter, paymentMethodFilter, deliveryMethodFilter, responsibleFilter, dateFromFilter, dateToFilter, debouncedSearchTerm, partsCache]);

  const canEdit = userPermissions?.sales || userPermissions?.salesEdit;

  // Функція для формування контенту tooltip з товарами
  const renderItemsTooltip = (sale: Sale) => {
    // Використовуємо saleItems якщо є (воно містить всі товари), інакше manualItems
    const items = sale.saleItems && sale.saleItems.length > 0 
      ? sale.saleItems 
      : (sale.manualItems || []);
    
    if (items.length === 0) {
      return (
        <Box sx={{ maxWidth: 400, p: 0.5 }}>
          <Typography variant="body2" sx={{ mb: 0.5 }}>Немає товарів</Typography>
          <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.7)' }}>
            Дата: {new Date(sale.saleDate).toLocaleDateString('uk-UA')}
          </Typography>
        </Box>
      );
    }

    return (
      <Box sx={{ maxWidth: 400, p: 0.5 }}>
        <Box sx={{ mb: 1.5, pb: 1, borderBottom: '1px solid rgba(255,255,255,0.2)' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>
            Товари в замовленні:
          </Typography>
          <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.7)' }}>
            Дата: {new Date(sale.saleDate).toLocaleDateString('uk-UA')}
          </Typography>
        </Box>
        {items.map((item, index) => {
          const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);
          // Використовуємо ціну, збережену в замовленні (price1 + price2 + priceExtraPlus - без priceExtra)
          const price1 = (item as any).price1 ?? item.price ?? 0;
          const price2 = (item as any).price2 ?? 0;
          const priceExtraPlus = (item as any).priceExtraPlus ?? 0;
          const totalPrice = (price1 + price2 + priceExtraPlus) * Math.max(0, effectiveQuantity);
          return (
            <Box key={`${item.itemNumber || 'unknown'}-${index}`} sx={{ mb: 1, pb: 1, borderBottom: index < items.length - 1 ? '1px solid rgba(255,255,255,0.1)' : 'none' }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {item.itemNumber ? `${item.itemNumber} - ` : ''}{item.name}
              </Typography>
              {item.brandModel && (
                <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.7)', display: 'block' }}>
                  {item.brandModel}
                </Typography>
              )}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5 }}>
                <Typography variant="body2">
                  Кількість: {item.quantity || 1}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  ${totalPrice.toFixed(2)}
                </Typography>
              </Box>
            </Box>
          );
        })}
        <Box sx={{ mt: 1, pt: 1, borderTop: '1px solid rgba(255,255,255,0.2)' }}>
          <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>
            Всього: ${calculateAmountWithoutExtra(sale).toFixed(2)}
          </Typography>
        </Box>
      </Box>
    );
  };

  if (isLoading) {
    return (
      <NoSsr>
        <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2, py: 4 }}>
            <CircularProgress size={24} />
            <Typography>Завантаження...</Typography>
          </Box>
        </Container>
      </NoSsr>
    );
  }

  if (!isAuthenticated || (!userPermissions?.sales && !userPermissions?.salesView)) {
    return null;
  }

  // Функція для перевірки, чи є в замовленні Екстра
  const hasExtra = (sale: Sale): boolean => {
    if (!sale.saleItems || sale.saleItems.length === 0) {
      return false;
    }
    return sale.saleItems.some((item: any) => {
      const priceExtra = item.priceExtra ?? 0;
      return priceExtra > 0;
    });
  };

  // Перевірка, чи є активні фільтри
  const hasActiveFilters = statusFilter !== 'all' || 
                          paymentMethodFilter !== 'all' || 
                          deliveryMethodFilter !== 'all' || 
                          responsibleFilter !== 'all' || 
                          dateFromFilter || 
                          dateToFilter;

  // Функція для скидання всіх фільтрів
  const resetAllFilters = () => {
    setStatusFilter('all');
    setPaymentMethodFilter('all');
    setDeliveryMethodFilter('all');
    setResponsibleFilter('all');
    setDateFromFilter('');
    setDateToFilter('');
  };

  return (
    <ErrorBoundary>
    <>
      {/* Фіксована шапка */}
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
          <Stack direction="row" spacing={1}>
            {isMobile ? (
              <>
                <Tooltip title="Звіти">
                  <IconButton
                    color="primary"
                    onClick={() => setSalesReportOpen(true)}
                    sx={{ border: '1px solid', borderColor: 'primary.main' }}
                  >
                    <AssessmentIcon />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Фільтри">
                  <IconButton
                    color="primary"
                    onClick={(e) => setFiltersMenuAnchor(e.currentTarget)}
                    sx={{ border: '1px solid', borderColor: 'primary.main' }}
                  >
                    <TuneIcon />
                  </IconButton>
                </Tooltip>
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
                <TextField
                  size="small"
                  placeholder="Пошук..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  sx={{ minWidth: 150, maxWidth: 200 }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon />
                      </InputAdornment>
                    ),
                    endAdornment: searchTerm && (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setSearchTerm('')}>
                          <ClearIcon />
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />
                {hasActiveFilters && (
                  <Tooltip title="Скинути фільтр">
                    <IconButton
                      color="error"
                      onClick={resetAllFilters}
                      sx={{ border: '1px solid', borderColor: 'error.main' }}
                    >
                      <ClearIcon />
                    </IconButton>
                  </Tooltip>
                )}
              </>
            ) : (
              <>
                <Button
                  variant="outlined"
                  startIcon={<AssessmentIcon />}
                  onClick={() => setSalesReportOpen(true)}
                >
                  Звіти
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<TuneIcon />}
                  onClick={(e) => setFiltersMenuAnchor(e.currentTarget)}
                >
                  Фільтри
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={loadSales}
                  disabled={loading}
                >
                  Оновити
                </Button>
                <TextField
                  size="small"
                  placeholder="Пошук..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  sx={{ minWidth: 200 }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon />
                      </InputAdornment>
                    ),
                    endAdornment: searchTerm && (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setSearchTerm('')}>
                          <ClearIcon />
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />
                {hasActiveFilters && (
                  <Button
                    variant="outlined"
                    color="error"
                    startIcon={<ClearIcon />}
                    onClick={resetAllFilters}
                  >
                    Скинути фільтр
                  </Button>
                )}
              </>
            )}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ ml: { xs: 1, sm: 0 } }}>
            {canEdit && (
              isMobile ? (
                <Tooltip title="Нова угода">
                  <IconButton
                    color="primary"
                    onClick={() => handleOpenDialog()}
                    sx={{ 
                      bgcolor: 'primary.main', 
                      color: 'white', 
                      '&:hover': { bgcolor: 'primary.dark' }
                    }}
                  >
                    <AddIcon />
                  </IconButton>
                </Tooltip>
              ) : (
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => handleOpenDialog()}
                >
                  Нова угода
                </Button>
              )
            )}
          </Stack>
        </Container>
      </Box>
      
      <Container maxWidth="xl" sx={{ mt: { xs: 2, sm: 4 }, mb: { xs: 2, sm: 4 }, px: { xs: 1, sm: 2 }, pt: 10 }}>

        {/* Випадаюче меню фільтрів */}
        <Menu
          anchorEl={filtersMenuAnchor}
          open={Boolean(filtersMenuAnchor)}
          onClose={() => setFiltersMenuAnchor(null)}
          PaperProps={{
            sx: {
              width: 320,
              maxHeight: '80vh',
              p: 2
            }
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">Фільтри</Typography>
            <Typography variant="body2" color="text.secondary">
              Всього угод: {filteredSales.length}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Статус</InputLabel>
              <Select
                value={statusFilter}
                label="Статус"
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="all">Всі</MenuItem>
                <MenuItem value="completed">Завершені</MenuItem>
                <MenuItem value="pending">В очікуванні</MenuItem>
                <MenuItem value="cancelled">Скасовані</MenuItem>
              </Select>
            </FormControl>
            <FormControl fullWidth size="small">
              <InputLabel>Оплата</InputLabel>
              <Select
                value={paymentMethodFilter}
                label="Оплата"
                onChange={(e) => setPaymentMethodFilter(e.target.value)}
              >
                <MenuItem value="all">Всі</MenuItem>
                <MenuItem value="cash">Готівка</MenuItem>
                <MenuItem value="card">Картка</MenuItem>
                <MenuItem value="fop">ФОП</MenuItem>
                <MenuItem value="transfer">Грошовий переказ</MenuItem>
                <MenuItem value="other">Накладений платіж</MenuItem>
              </Select>
            </FormControl>
            <FormControl fullWidth size="small">
              <InputLabel>Доставка</InputLabel>
              <Select
                value={deliveryMethodFilter}
                label="Доставка"
                onChange={(e) => setDeliveryMethodFilter(e.target.value)}
              >
                <MenuItem value="all">Всі</MenuItem>
                <MenuItem value="nova-poshta">Нова Пошта</MenuItem>
                <MenuItem value="self-pickup">Самовивіз</MenuItem>
              </Select>
            </FormControl>
            <FormControl fullWidth size="small">
              <InputLabel>Відповідальний</InputLabel>
              <Select
                value={responsibleFilter}
                label="Відповідальний"
                onChange={(e) => setResponsibleFilter(e.target.value)}
              >
                <MenuItem value="all">Всі</MenuItem>
                {[...managerUsers].sort((a, b) => {
                  const nameA = (a.name || '').toLowerCase();
                  const nameB = (b.name || '').toLowerCase();
                  return nameA.localeCompare(nameB, 'uk');
                }).map((user) => (
                  <MenuItem key={user._id} value={user._id}>
                    {user.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Дата від"
              value={dateFromFilter}
              inputRef={dateFromFilterRef}
              onChange={(e) => setDateFromFilter(e.target.value)}
              InputLabelProps={{
                shrink: true,
              }}
              inputProps={{
                max: dateToFilter || undefined,
              }}
            />
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Дата до"
              value={dateToFilter}
              inputRef={dateToFilterRef}
              onChange={(e) => setDateToFilter(e.target.value)}
              InputLabelProps={{
                shrink: true,
              }}
              inputProps={{
                min: dateFromFilter || undefined,
              }}
            />
            <Divider />
            <FormControlLabel
              control={
                <Checkbox
                  checked={highlightExtra}
                  onChange={(e) => setHighlightExtra(e.target.checked)}
                />
              }
              label="Підсвічувати замовлення з Екстра"
            />
            <Divider />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setFiltersMenuAnchor(null)}
              >
                ОК
              </Button>
              {hasActiveFilters && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ClearIcon />}
                  onClick={resetAllFilters}
                >
                  Скинути
                </Button>
              )}
            </Box>
          </Box>
        </Menu>

        {/* Таблиця продажів */}
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            {isMobile ? (
              // Мобільна версія - картки
              <>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 2 }}>
                  {filteredSales.map((sale, index) => {
                    // Візуальне розділення по датах для мобільної версії
                    const currentDate = new Date(sale.saleDate).toDateString();
                    const previousSale = index > 0 ? filteredSales[index - 1] : null;
                    const previousDate = previousSale ? new Date(previousSale.saleDate).toDateString() : '';
                    const isDifferentDate = currentDate !== previousDate && index > 0;
                    
                    // Підсвічування жовтим за умовами (для всіх статусів, крім completed та cancelled)
                    const isNotCompletedOrCancelled = sale.status !== 'completed' && sale.status !== 'cancelled';
                    const novaPoshtaWithoutInvoice = sale.deliveryMethod === 'nova-poshta' && 
                      (!sale.invoiceData || sale.invoiceData.length === 0 || !sale.invoiceData[0]?.documentNumber);
                    const shouldHighlightYellow = isNotCompletedOrCancelled && novaPoshtaWithoutInvoice;
                    
                    return (
                      <React.Fragment key={sale._id}>
                        {isDifferentDate && (
                          <Box 
                            sx={{ 
                              height: '3px', 
                              backgroundColor: 'primary.main', 
                              mx: -2, 
                              my: 1 
                            }} 
                          />
                        )}
                        <Card
                        sx={{
                          '&:hover': { boxShadow: 3 },
                          ...(highlightExtra && hasExtra(sale) ? {
                            bgcolor: '#ffdc42',
                            borderLeft: '4px solid #ffdc42'
                          } : {}),
                          ...(shouldHighlightYellow ? {
                            bgcolor: 'amber.light'
                          } : {})
                        }}
                      >
                        <CardContent>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5 }}>
                            <Box sx={{ flex: 1 }}>
                              <Tooltip 
                                title={renderItemsTooltip(sale)}
                                arrow
                                placement="top"
                                componentsProps={{
                                  tooltip: {
                                    sx: {
                                      bgcolor: 'rgba(0, 0, 0, 0.9)',
                                      maxWidth: 450,
                                    }
                                  }
                                }}
                              >
                                <Typography 
                                  variant="h6" 
                                  sx={{ fontWeight: 600, mb: 0.5, cursor: 'help', display: 'inline-block' }}
                                >
                                  {sale.saleNumber ? sale.saleNumber.replace(/^#/, '') : 'Без номера'}
                                </Typography>
                              </Tooltip>
                              <Typography variant="body2" color="text.secondary">
                                {new Date(sale.saleDate).toLocaleDateString('uk-UA')}
                              </Typography>
                              {sale.deliveryMethod && (
                                <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                                  {sale.deliveryMethod === 'nova-poshta'
                                    ? 'Нова Пошта'
                                    : sale.deliveryMethod === 'self-pickup'
                                    ? 'Самовивіз'
                                    : sale.deliveryMethod}
                                </Typography>
                              )}
                              {sale.invoiceData && sale.invoiceData.length > 0 && (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                  <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                                    Відправка: {sale.invoiceData.map((inv: any) => inv.documentNumber).join(', ')}
                                  </Typography>
                                  {sale.invoiceData[0].status && getShipmentStatusIcon(sale.invoiceData[0].status)}
                                </Box>
                              )}
                              {sale.deliveryMethod === 'self-pickup' && getPickupStatusIcon(sale.status)}
                            </Box>
                            <Chip
                              icon={getStatusIcon(sale.status, sale)}
                              label={getStatusLabel(sale.status, sale)}
                              size="small"
                              color={
                                (() => {
                                  const effectiveAmount = calculateEffectiveAmount(sale);
                                  const isCancelled = sale.status === 'cancelled' || isZeroAmountCancelled(sale, effectiveAmount);
                                  return isCancelled
                                    ? 'error'
                                    : sale.status === 'completed'
                                    ? 'success'
                                    : sale.status === 'pending'
                                    ? 'warning'
                                    : 'error';
                                })()
                              }
                            />
                          </Box>
                          
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
                            {sale.customerName && (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography variant="body2" color="text.secondary" sx={{ minWidth: '80px' }}>
                                  Клієнт:
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                  {sale.customerName}
                                </Typography>
                              </Box>
                            )}
                            {sale.customerPhone && (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography variant="body2" color="text.secondary" sx={{ minWidth: '80px' }}>
                                  Телефон:
                                </Typography>
                                <Typography variant="body2">
                                  {sale.customerPhone}
                                </Typography>
                              </Box>
                            )}
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography variant="body2" color="text.secondary" sx={{ minWidth: '80px' }}>
                                Сума:
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {sale.amount.toFixed(2)} {sale.currency} (${calculateAmountWithoutExtra(sale).toFixed(2)})
                              </Typography>
                            </Box>
                            {sale.paymentMethod && (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography variant="body2" color="text.secondary" sx={{ minWidth: '80px' }}>
                                  Оплата:
                                </Typography>
                                <Typography variant="body2">
                                  {sale.paymentMethod === 'cash'
                                    ? 'Готівка'
                                    : sale.paymentMethod === 'card'
                                    ? 'Картка'
                                    : sale.paymentMethod === 'transfer'
                                    ? 'Переказ'
                                    : sale.paymentMethod}
                                </Typography>
                              </Box>
                            )}
                          </Box>

                          {canEdit && (
                            <ContextMenu
                              actions={[
                                {
                                  id: 'edit',
                                  label: 'Редагувати',
                                  icon: <EditIcon />,
                                  onClick: () => handleOpenDialog(sale),
                                  color: 'primary'
                                },
                                {
                                  id: 'delete',
                                  label: 'Видалити',
                                  icon: <DeleteIcon />,
                                  onClick: () => handleDeleteClick(sale._id),
                                  color: 'error',
                                  danger: true,
                                  divider: true
                                }
                              ]}
                              menuId={`sale-menu-${sale._id}`}
                              tooltip="Дії"
                              buttonSize="small"
                            />
                          )}
                        </CardContent>
                      </Card>
                    </React.Fragment>
                    );
                  })}
                </Box>
              </>
            ) : (
              // Десктопна версія - віртуалізована таблиця
              <>
                {/* Шапка таблиці над таблицею */}
                <Paper sx={{ mb: 1 }}>
                  <Table sx={{ tableLayout: 'fixed', width: '100%' }}>
                    <colgroup>
                      <col style={{ width: 160 }} />
                      <col style={{ width: 110 }} />
                      <col style={{ width: 130 }} />
                      <col style={{ width: 130 }} />
                      <col style={{ width: 70 }} />
                      <col style={{ width: 90 }} />
                      <col style={{ width: 200 }} />
                      <col style={{ width: 130 }} />
                      <col style={{ width: 120 }} />
                      <col style={{ width: 56 }} />
                    </colgroup>
                    <TableHead>
                      <TableRow>
                        <TableCell>Замовлення</TableCell>
                        <TableCell>Дата</TableCell>
                        <TableCell>Спосіб доставки</TableCell>
                        <TableCell>Номер ЕН</TableCell>
                        <TableCell>Статус</TableCell>
                        <TableCell sx={{ textAlign: 'center' }}>Сума ($)</TableCell>
                        <TableCell>Спосіб оплати</TableCell>
                        <TableCell>Статус угоди</TableCell>
                        <TableCell>Відповідальний</TableCell>
                        <TableCell>Дії</TableCell>
                      </TableRow>
                    </TableHead>
                  </Table>
                </Paper>
                <TableContainer 
                  ref={(el: HTMLElement | null) => {
                    if (el) {
                      tableContainerElementRef.current = el;
                    }
                  }}
                  component={Paper} 
                  sx={{ maxHeight: 'calc(100vh - 300px)' }}
                >
                  <Table sx={{ tableLayout: 'fixed', width: '100%' }}>
                    <colgroup>
                      <col style={{ width: 160 }} />
                      <col style={{ width: 110 }} />
                      <col style={{ width: 130 }} />
                      <col style={{ width: 130 }} />
                      <col style={{ width: 70 }} />
                      <col style={{ width: 90 }} />
                      <col style={{ width: 200 }} />
                      <col style={{ width: 130 }} />
                      <col style={{ width: 120 }} />
                      <col style={{ width: 56 }} />
                    </colgroup>
                    {/* Віртуалізована таблиця для продажів */}
                    <VirtualizedTable
                      items={debouncedSearchTerm ? filteredSales : sales}
                      totalCount={debouncedSearchTerm ? filteredSales.length : totalSalesCount}
                      itemHeight={53}
                      containerHeight={containerHeight}
                      columns={[
                        { field: 'saleNumber', label: 'Номер', minWidth: 160 }, 
                        { field: 'saleDate', label: 'Дата', minWidth: 110 },
                        { field: 'deliveryMethod', label: 'Доставка', minWidth: 130 },
                        { field: 'invoiceData', label: 'Номер ЕН', minWidth: 130 },
                        { field: 'status', label: 'Статус', minWidth: 70 },
                        { field: 'amountInUSD', label: 'Сума', minWidth: 90 },
                        { field: 'paymentMethod', label: 'Оплата', minWidth: 200 },
                        { field: 'saleStatus', label: 'Статус угоди', minWidth: 130 },
                        { field: 'responsibleUserId', label: 'Відповідальний', minWidth: 120 },
                        { field: 'actions', label: 'Дії', minWidth: 56 },
                      ]}
                      isSimpleView={false}
                      isEditMode={false}
                      isLoading={loading}
                      localChanges={{}}
                      activeCell={null}
                      activeCellValue=""
                      setActiveCell={() => {}}
                      setActiveCellValue={() => {}}
                      setLocalChanges={() => {}}
                      savePartField={async () => {}}
                      disableRowClick={true}
                      handleRowClick={(sale) => {
                        if (canEdit) {
                          handleOpenDialog(sale);
                        }
                      }}
                      handleNumberClick={() => () => {}}
                      columnWidths={{
                        saleNumber: 160,
                        saleDate: 110,
                        deliveryMethod: 130,
                        invoiceData: 130,
                        status: 70,
                        amountInUSD: 90,
                        paymentMethod: 200,
                        saleStatus: 130,
                        responsibleUserId: 120,
                        actions: 56,
                      }}
                      onLoadRange={loadSalesRange}
                      itemsPerPage={SALES_PAGE_SIZE}
                      getRowStyle={(sale: any, index: number) => {
                        if (!sale) return undefined;

                        // Роздільник дат — лише якщо попередній рядок УЖЕ завантажений.
                        // Інакше sales[index-1] === null (віртуалізація) → previousDate '' ≠ currentDate
                        // і синя смуга з'являється посеред однієї дати при скролі.
                        const previousSale = index > 0 ? sales[index - 1] : null;
                        const currentDate = normalizeSaleDateForCompare(sale.saleDate);
                        const previousDate = previousSale
                          ? normalizeSaleDateForCompare(previousSale.saleDate)
                          : null;
                        const isDifferentDate = Boolean(
                          previousSale &&
                          currentDate &&
                          previousDate &&
                          currentDate !== previousDate
                        );
                        const isExpanded = sale._id === expandedRowId;

                        let baseStyle = {};
                        if (highlightExtra && hasExtra(sale)) {
                          baseStyle = {
                            backgroundColor: '#ffdc42',
                            borderLeft: '4px solid #ff9800'
                          };
                        }

                        // Підсвічування жовтим за умовами (для всіх статусів, крім completed та cancelled)
                        const isNotCompletedOrCancelled = sale.status !== 'completed' && sale.status !== 'cancelled';
                        const novaPoshtaWithoutInvoice = sale.deliveryMethod === 'nova-poshta' &&
                          (!sale.invoiceData || sale.invoiceData.length === 0 || !sale.invoiceData[0]?.documentNumber);

                        if (isNotCompletedOrCancelled && novaPoshtaWithoutInvoice) {
                          baseStyle = {
                            ...baseStyle,
                            backgroundColor: '#ffdc42'
                          };
                        }

                        // Візуальне виділення розгорнутого рядка
                        if (isExpanded) {
                          baseStyle = {
                            ...baseStyle,
                            backgroundColor: theme.palette.mode === 'dark' ? 'rgba(25, 118, 210, 0.18)' : '#e3f2fd',
                            borderLeft: '4px solid #2196f3'
                          };
                        }

                        if (isDifferentDate) {
                          return {
                            ...baseStyle,
                            borderTop: '3px solid #1976d2'
                          };
                        }

                        return baseStyle;
                      }}
                      getRowHeight={(sale: any, index: number) => {
                        if (sale && sale._id === expandedRowId) {
                          const items = sale.saleItems && sale.saleItems.length > 0
                            ? sale.saleItems
                            : (sale.manualItems || []);
                          return 53 + (items.length * 40) + 50; // Базова висота + висота товарів + відступи
                        }
                        return 53;
                      }}
                      isRowExpanded={(sale: any) => sale && sale._id === expandedRowId}
                      renderExpandedContent={(sale: any) => {
                        const items = sale.saleItems && sale.saleItems.length > 0
                          ? sale.saleItems
                          : (sale.manualItems || []);

                        if (items.length === 0) {
                          return (
                            <Typography variant="body2" color="text.secondary">
                              Немає товарів у замовленні
                            </Typography>
                          );
                        }

                        return (
                          <Table size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell sx={{ fontWeight: 600 }}>Номер</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Назва</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>Кількість</TableCell>
                                <TableCell sx={{ fontWeight: 600, textAlign: 'right' }}>Ціна 1 ($)</TableCell>
                                <TableCell sx={{ fontWeight: 600, textAlign: 'right' }}>Ціна 2 ($)</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {items.map((item: any, idx: number) => {
                                const effectiveQuantity = (item.quantity || 1) - ((item as any).returnedQuantity || 0);
                                const price1 = (item as any).price1 ?? item.price ?? 0;
                                const price2 = (item as any).price2 ?? 0;

                                return (
                                  <TableRow key={idx}>
                                    <TableCell>{item.itemNumber || '-'}</TableCell>
                                    <TableCell>{item.name || '-'}</TableCell>
                                    <TableCell>{effectiveQuantity}</TableCell>
                                    <TableCell sx={{ textAlign: 'right' }}>{price1 > 0 ? `$${price1.toFixed(2)}` : '-'}</TableCell>
                                    <TableCell sx={{ textAlign: 'right' }}>{price2 > 0 ? `$${price2.toFixed(2)}` : '-'}</TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        );
                      }}
                      renderCell={(sale: any, column, colIndex, index) => {
                        if (!sale) return <Box sx={{ py: 1 }}><Skeleton /></Box>;
                        
                        switch (column.field) {
                          case 'saleNumber':
                            return (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0, width: '100%' }}>
                                <IconButton
                                  size="small"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (sale && sale._id) {
                                      setExpandedRowId(prev => prev === sale._id ? null : sale._id);
                                    }
                                  }}
                                  sx={{
                                    flexShrink: 0,
                                    transform: expandedRowId === sale._id ? 'rotate(180deg)' : 'rotate(0deg)',
                                    transition: 'transform 0.2s',
                                  }}
                                >
                                  <ExpandMoreIcon fontSize="small" />
                                </IconButton>
                                <Tooltip
                                  title={renderItemsTooltip(sale)}
                                  arrow
                                  placement="right"
                                  componentsProps={{
                                    tooltip: {
                                      sx: {
                                        bgcolor: 'rgba(0, 0, 0, 0.9)',
                                        maxWidth: 450,
                                        '& .MuiTooltip-tooltip': {
                                          textDecoration: 'none'
                                        }
                                      }
                                    }
                                  }}
                                >
                                  <Box sx={{
                                    cursor: 'help',
                                    display: 'block',
                                    minWidth: 0,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    transition: 'all 0.2s ease-in-out',
                                  }}>
                                    {sale.saleNumber ? sale.saleNumber.replace(/^#/, '') : '-'}
                                  </Box>
                                </Tooltip>
                              </Box>
                            );
                          
                          case 'saleDate':
                            return (
                              <Box sx={{ py: 1, display: 'flex', alignItems: 'center', height: '100%', whiteSpace: 'nowrap', transition: 'all 0.2s ease-in-out' }}>
                                {new Date(sale.saleDate).toLocaleDateString('uk-UA')}
                              </Box>
                            );
                          
                          case 'deliveryMethod':
                            return (
                              <Box sx={{ py: 1, display: 'flex', alignItems: 'center', height: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', transition: 'all 0.2s ease-in-out' }}>
                                {sale.deliveryMethod === 'nova-poshta'
                                  ? 'Нова Пошта'
                                  : sale.deliveryMethod === 'self-pickup'
                                  ? 'Самовивіз'
                                  : '-'}
                              </Box>
                            );
                          
                          case 'invoiceData':
                            return (
                              <Box sx={{ py: 1, display: 'flex', alignItems: 'center', height: '100%', transition: 'all 0.2s ease-in-out', flexWrap: 'wrap', gap: 0.5, minWidth: 0 }}>
                                {sale.invoiceData && sale.invoiceData.length > 0 ? (
                                  sale.invoiceData.map((inv: any, idx: number) => (
                                    <Tooltip
                                      key={idx}
                                      title={
                                        <Box sx={{ p: 0.5 }}>
                                          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                                            {formatDocumentNumber(inv.documentNumber)}
                                          </Typography>
                                          {inv.recipientFullName && (
                                            <Typography variant="caption" sx={{ display: 'block', mb: 0.25 }}>
                                              {inv.recipientFullName}
                                            </Typography>
                                          )}
                                          {inv.recipientPhone && (
                                            <Typography variant="caption" sx={{ display: 'block', mb: 0.25 }}>
                                              {formatPhoneNumber(inv.recipientPhone)}
                                            </Typography>
                                          )}
                                          {inv.cityRecipient && (
                                            <Typography variant="caption" sx={{ display: 'block', mb: 0.25 }}>
                                              {inv.cityRecipient}
                                            </Typography>
                                          )}
                                          {inv.recipientAddress && (
                                            <Typography variant="caption" sx={{ display: 'block', mb: 0.25 }}>
                                              {inv.recipientAddress}
                                            </Typography>
                                          )}
                                          {inv.status && (
                                            <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: 'rgba(255,255,255,0.7)' }}>
                                              Статус: {inv.status}
                                            </Typography>
                                          )}
                                          {inv.senderName && (
                                            <Typography variant="caption" sx={{ display: 'block', mt: 0.25, color: 'rgba(255,255,255,0.7)' }}>
                                              Відправник: {inv.senderName}
                                            </Typography>
                                          )}
                                        </Box>
                                      }
                                      arrow
                                      placement="top"
                                      componentsProps={{
                                        tooltip: {
                                          sx: {
                                            bgcolor: 'rgba(0, 0, 0, 0.9)',
                                            maxWidth: 300,
                                            fontSize: '0.875rem'
                                          }
                                        }
                                      }}
                                    >
                                      <Typography
                                        onClick={async () => {
                                          if (inv._id) {
                                            setLoadingShipmentDetails(true);
                                            setShipmentDetailsOpen(true);
                                            try {
                                              // Використовуємо includeAll=true, щоб знаходити також архівні відправки
                                              const response = await fetch(`/api/shipments/${inv._id}?includeAll=true`, {
                                                credentials: 'include',
                                              });
                                              if (response.ok) {
                                                const shipmentData = await response.json();
                                                setSelectedShipment(shipmentData);
                                              } else {
                                                showNotification('Не вдалося завантажити деталі відправки', 'error');
                                                setShipmentDetailsOpen(false);
                                              }
                                            } catch (error) {
                                              console.error('Помилка завантаження деталей відправки:', error);
                                              showNotification('Помилка завантаження деталей відправки', 'error');
                                              setShipmentDetailsOpen(false);
                                            } finally {
                                              setLoadingShipmentDetails(false);
                                            }
                                          }
                                        }}
                                        sx={{
                                          cursor: inv._id ? 'pointer' : 'default',
                                          color: 'text.primary',
                                          textDecoration: 'none',
                                          '&:hover': inv._id ? {
                                            color: 'text.secondary',
                                            opacity: 0.8
                                          } : {},
                                          fontSize: '0.875rem'
                                        }}
                                      >
                                        {formatDocumentNumber(inv.documentNumber)}
                                      </Typography>
                                    </Tooltip>
                                  ))
                                ) : (
                                  <Typography>-</Typography>
                                )}
                              </Box>
                            );
                          
                          case 'status':
                            return (
                              <Box sx={{ py: 1, display: 'flex', alignItems: 'center', height: '100%', justifyContent: 'center', transition: 'all 0.2s ease-in-out' }}>
                                {(() => {
                                  // Для самовивізу показуємо іконки статусу угоди
                                  if (sale.deliveryMethod === 'self-pickup') {
                                    return getPickupStatusIcon(sale.status) || '-';
                                  }
                                  // Для Нової пошти показуємо іконки статусу відправки
                                  if (sale.invoiceData && sale.invoiceData.length > 0) {
                                    return (sale.invoiceData[0].status && getShipmentStatusIcon(sale.invoiceData[0].status)) || '-';
                                  }
                                  return '-';
                                })()}
                              </Box>
                            );
                          
                          case 'amountInUSD':
                            const amountWithoutExtra = calculateAmountWithoutExtra(sale);
                            return (
                              <Box sx={{ py: 1, textAlign: 'center', display: 'flex', alignItems: 'center', height: '100%', justifyContent: 'center', whiteSpace: 'nowrap', transition: 'all 0.2s ease-in-out' }}>
                                ${amountWithoutExtra.toFixed(2)}
                              </Box>
                            );
                          
                          case 'paymentMethod': {
                            let paymentLabel = '-';
                            // Перевіряємо новий формат - масив types в paymentInfo
                            if (sale.paymentInfo && 'types' in sale.paymentInfo && Array.isArray((sale.paymentInfo as any).types)) {
                              const paymentLabels: string[] = [];
                              const types = (sale.paymentInfo as any).types as Array<'cod' | 'fop' | 'transfer' | 'cash' | 'noPayment'>;
                              const hasCod = types.includes('cod');
                              const hasFop = types.includes('fop');
                              const fopSenderName = (sale.paymentInfo.fopSenderName || '').trim();
                              const prepaymentSenderName = (sale.paymentInfo.prepaymentSenderName || '').trim();
                              // У режимі ФОП + НП передоплата вже врахована в сумі ФОП —
                              // не показуємо її вдруге в блоці НП (legacy-дані могли містити обидві суми)
                              const isPrepaymentDuplicateOfFop = hasCod && hasFop &&
                                sale.paymentInfo.prepaymentSource === 'fop' &&
                                (!prepaymentSenderName || !fopSenderName || prepaymentSenderName === fopSenderName);
                              const formatUah = (value: number) =>
                                Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2);
                              let codPaymentLabel = '';
                              let fopPrepaymentLabel = '';

                              types.forEach((type: 'cod' | 'fop' | 'transfer' | 'cash' | 'noPayment') => {
                                if (type === 'cash') {
                                  const cashUAH = sale.paymentInfo.cashAmountUAH || 0;
                                  const cashUSD = sale.paymentInfo.cashAmountUSD || 0;
                                  const cashEntries: string[] = [];
                                  if (sale.paymentInfo.cashCurrency === 'USD') {
                                    if (cashUSD > 0) cashEntries.push(`$${formatUah(cashUSD)}`);
                                    if (cashUAH > 0) cashEntries.push(`${formatUah(cashUAH)} грн`);
                                  } else {
                                    if (cashUAH > 0) cashEntries.push(`${formatUah(cashUAH)} грн`);
                                    if (cashUSD > 0) cashEntries.push(`$${formatUah(cashUSD)}`);
                                  }
                                  paymentLabels.push(cashEntries.length > 0 ? `Готівка: ${cashEntries.join(' + ')}` : 'Готівка');
                                } else if (type === 'transfer') {
                                  const transferAmountValue = sale.paymentInfo.transferAmount || 0;
                                  paymentLabels.push(transferAmountValue > 0 ? `Переказ: ${formatUah(transferAmountValue)} грн` : 'Переказ');
                                } else if (type === 'fop') {
                                  const senderName = (sale.paymentInfo.fopSenderName || '').trim();
                                  const fopAmountValue = (sale.paymentInfo as any).fopAmount || 0;
                                  // Якщо fopAmount не збережений (legacy), але передоплата
                                  // з джерелом ФОП від того самого відправника — це сума ФОП.
                                  // Для чистої оплати на ФОП (без накладеного платежу) це повна
                                  // оплата — беремо оголошену вартість замовлення
                                  const effectiveFopAmount = fopAmountValue > 0
                                    ? fopAmountValue
                                    : (isPrepaymentDuplicateOfFop
                                        ? (sale.paymentInfo.prepaymentAmount || 0)
                                        : (!hasCod ? (sale.declaredValue || 0) : 0));
                                  if (hasCod) {
                                    // У режимі ФОП + НП сума ФОП — це передоплата, показуємо окремим рядком
                                    fopPrepaymentLabel = `${senderName || 'ФОП'}${effectiveFopAmount > 0 ? `: ${formatUah(effectiveFopAmount)} грн` : ''}`;
                                  } else {
                                    paymentLabels.push(`${senderName || 'ФОП'}${effectiveFopAmount > 0 ? `: ${formatUah(effectiveFopAmount)} грн` : ''}`);
                                  }
                                } else if (type === 'cod') {
                                  const codParts: string[] = [];
                                  if (sale.paymentInfo.prepaymentAmount && sale.paymentInfo.prepaymentAmount > 0 && !isPrepaymentDuplicateOfFop) {
                                    const prepaymentSourceLabel = sale.paymentInfo.prepaymentSource === 'fop' ? 'ФОП' : 'Переказ';
                                    const prepaymentSenderSuffix = sale.paymentInfo.prepaymentSenderName ? ` (${sale.paymentInfo.prepaymentSenderName})` : '';
                                    codParts.push(`${prepaymentSourceLabel}: ${formatUah(sale.paymentInfo.prepaymentAmount)} грн${prepaymentSenderSuffix}`);
                                  }
                                  if (sale.paymentInfo.controlAmount && sale.paymentInfo.controlAmount > 0) {
                                    const invoiceSenderNames = Array.from(new Set(
                                      ((sale.invoiceData || []) as Array<{ senderName?: string }>)
                                        .map((invoice) => (invoice.senderName || '').trim())
                                        .filter((name) => name.length > 0)
                                    ));
                                    const codSenderLabel = (sale.paymentInfo.codSenderName || '').trim()
                                      || invoiceSenderNames.join(', ')
                                      || 'НП';
                                    codParts.push(`${codSenderLabel} (Контроль оплати): ${formatUah(sale.paymentInfo.controlAmount)} грн`);
                                  }
                                  codPaymentLabel = codParts.length > 0 ? codParts.join('\n') : 'Накладений платіж';
                                } else if (type === 'noPayment') {
                                  paymentLabels.push('Без оплати');
                                }
                              });

                              // У режимі ФОП + НП передоплата йде окремим рядком перед контролем оплати
                              if (fopPrepaymentLabel && codPaymentLabel) {
                                paymentLabels.push(`${fopPrepaymentLabel}\n${codPaymentLabel}`);
                              } else {
                                if (fopPrepaymentLabel) paymentLabels.push(fopPrepaymentLabel);
                                if (codPaymentLabel) paymentLabels.push(codPaymentLabel);
                              }

                              paymentLabel = paymentLabels.length > 0 ? paymentLabels.join('\n') : '-';
                            } else if (sale.paymentMethod) {
                              // Зворотна сумісність - перевіряємо старий формат
                              if (sale.paymentMethod === 'cash') {
                                paymentLabel = 'Готівка';
                              } else if (sale.paymentMethod === 'card') {
                                paymentLabel = 'Картка';
                              } else if (sale.paymentMethod === 'fop') {
                                paymentLabel = `Оплата на ${sale.paymentInfo?.fopSenderName}`;
                              } else if (sale.paymentMethod === 'transfer') {
                                paymentLabel = 'Грошовий переказ';
                              } else if (sale.paymentMethod === 'other') {
                                paymentLabel = 'Накладений платіж';
                              } else {
                                paymentLabel = sale.paymentMethod;
                              }
                            } else if (sale.paymentInfo?.type) {
                              // Якщо paymentMethod немає, перевіряємо paymentInfo.type (старий формат)
                              if (sale.paymentInfo.type === 'cash') {
                                paymentLabel = 'Готівка';
                              } else if (sale.paymentInfo.type === 'transfer') {
                                paymentLabel = 'Переказ';
                              } else if (sale.paymentInfo.type === 'fop') {
                                paymentLabel = `Оплата на ${sale.paymentInfo?.fopSenderName}`;
                              } else if (sale.paymentInfo.type === 'cod') {
                                paymentLabel = 'Накладений платіж';
                              }
                            }

                            return (
                              <Tooltip title={paymentLabel !== '-' ? paymentLabel : ''} arrow placement="top">
                                <Box sx={{ py: 1, display: 'block', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'pre-line', fontSize: '0.75rem', lineHeight: 1.3, transition: 'all 0.2s ease-in-out' }}>
                                  {paymentLabel}
                                </Box>
                              </Tooltip>
                            );
                          }
                          
                          case 'saleStatus':
                            // Визначаємо, чи замовлення скасоване (статус cancelled або completed з поверненими товарами)
                            const effectiveAmount = calculateEffectiveAmount(sale);
                            const isCancelled = sale.status === 'cancelled' || isZeroAmountCancelled(sale, effectiveAmount);
                            return (
                              <Box sx={{ py: 1, display: 'flex', alignItems: 'center', height: '100%', minWidth: 0, overflow: 'hidden', transition: 'all 0.2s ease-in-out' }}>
                                <Chip
                                  icon={getStatusIcon(sale.status, sale)}
                                  label={getStatusLabel(sale.status, sale)}
                                  size="small"
                                  color={
                                    isCancelled
                                      ? 'error'
                                      : sale.status === 'completed'
                                      ? 'success'
                                      : sale.status === 'pending'
                                      ? 'warning'
                                      : 'error'
                                  }
                                />
                              </Box>
                            );
                          
                          case 'responsibleUserId': {
                            const rid = sale.responsibleUserId != null && sale.responsibleUserId !== ''
                              ? normalizeId(sale.responsibleUserId)
                              : '';
                            const responsibleName = rid
                              ? users.find(u => normalizeId(u._id) === rid)?.name
                              : undefined;
                            return (
                              <Box sx={{ py: 1, display: 'flex', alignItems: 'center', height: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', transition: 'all 0.2s ease-in-out' }}>
                                {responsibleName ?? '-'}
                              </Box>
                            );
                          }
                          
                          case 'actions':
                            return (
                              <Box sx={{ py: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', transition: 'all 0.2s ease-in-out' }}>
                                {canEdit && (
                                  <ContextMenu
                                    actions={[
                                      {
                                        id: 'edit',
                                        label: 'Редагувати',
                                        icon: <EditIcon />,
                                        onClick: () => handleOpenDialog(sale),
                                        color: 'primary'
                                      },
                                      {
                                        id: 'delete',
                                        label: 'Видалити',
                                        icon: <DeleteIcon />,
                                        onClick: () => handleDeleteClick(sale._id),
                                        color: 'error',
                                        danger: true,
                                        divider: true
                                      }
                                    ]}
                                    menuId={`sale-menu-${sale._id}`}
                                    tooltip="Дії"
                                    buttonSize="small"
                                  />
                                )}
                              </Box>
                            );
                          
                          default:
                            return <Box sx={{ py: 1, display: 'flex', alignItems: 'center', height: '100%' }}></Box>;
                        }
                      }}
                    />
                  </Table>
                </TableContainer>
              </>
            )}
          </>
        )}

        {filteredSales.length === 0 && !loading && (
          <Alert severity="info" sx={{ mt: 3 }}>
            {searchTerm || statusFilter !== 'all' || paymentMethodFilter !== 'all' || deliveryMethodFilter !== 'all' || responsibleFilter !== 'all' || dateFromFilter || dateToFilter 
              ? (searchTerm ? 'Нічого не знайдено за вашим запитом' : 'Немає продажів для відображення')
              : 'Немає продажів в системі'
            }
          </Alert>
        )}
      </Container>

      {/* Модальне вікно звіту продажів */}
      <SalesReportModal
        open={salesReportOpen}
        onClose={() => setSalesReportOpen(false)}
      />

      {/* Діалог підтвердження видалення */}
      <Dialog
        open={deleteConfirmOpen}
        onClose={handleDeleteCancel}
      >
        <DialogTitle>Підтвердження видалення</DialogTitle>
        <DialogContent>
          <Typography>
            Ви впевнені, що хочете видалити цю угоду? Цю дію неможливо скасувати.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteCancel} color="inherit">
            Скасувати
          </Button>
          <Button onClick={handleDeleteConfirm} color="error" variant="contained">
            Видалити
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог створення/редагування */}
      <Dialog 
        open={openDialog} 
        onClose={(event, reason) => {
          // Забороняємо закриття при кліку поза межами
          if (reason === 'backdropClick') {
            return;
          }
          handleCloseDialog();
        }}
        maxWidth={false}
        fullWidth
        sx={{
          '& .MuiDialog-container': {
            alignItems: 'flex-start',
            paddingTop: { xs: 0, sm: '5vh' }
          }
        }}
        PaperProps={{
          sx: {
            width: { xs: '100vw', sm: '95vw' },
            maxWidth: '1800px',
            height: { xs: '100dvh', sm: '90vh' },
            maxHeight: { xs: '100dvh', sm: '900px' },
            m: { xs: 0, sm: 2 },
            borderRadius: { xs: 0, sm: 1 },
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            '& .MuiDialogContent-root': {
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              minHeight: 0
            }
          }
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', maxHeight: '100%', overflow: 'hidden' }}>
          {/* Заголовок */}
          <Box sx={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: { xs: 'flex-start', sm: 'center' },
            flexDirection: { xs: 'column', sm: 'row' },
            gap: { xs: 1, sm: 0 },
            p: { xs: 1, sm: 2 },
            borderBottom: '1px solid',
            borderColor: 'divider',
            flexShrink: 0
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 }, flex: 1, flexWrap: 'wrap' }}>
            <Typography variant={isMobile ? "h6" : "h5"} component="h1" sx={{ fontWeight: 600, fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
                Замовлення
            </Typography>
              {editingSale?.saleNumber && (
                <Typography variant={isMobile ? "body1" : "h5"} component="span" color="text.secondary" sx={{ fontWeight: 600, fontSize: { xs: '1rem', sm: '1.5rem' } }}>
                  {editingSale.saleNumber.replace(/^#/, '')}
                </Typography>
              )}
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, sm: 1 }, flexWrap: 'wrap', justifyContent: { xs: 'flex-end', sm: 'flex-start' }, width: { xs: '100%', sm: 'auto' } }}>
              {/* Кнопка "Зберегти" - показується якщо є зміни (включно з виданими замовленнями) */}
              {editingSale && hasChanges && (
                <Button
                  variant="outlined"
                  onClick={handleSave}
                  size={isMobile ? 'small' : 'medium'}
                  sx={{ mr: { xs: 0, sm: 1 } }}
                >
                  Зберегти
                </Button>
              )}
              {/* Кнопки експорту для Google Sheets */}
              {editingSale && (() => {
                // Розраховуємо Суму #1 для перевірки активності кнопок
                const sum1 = saleItems.reduce((sum, item) => {
                  const price1 = item.price1 ?? item.price ?? 0;
                  const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                  return sum + (price1 * Math.max(0, effectiveQuantity));
                }, 0);

                const totalAfterpayment = (selectedInvoiceData || []).reduce((sum, inv) => {
                  const v = inv.afterpaymentOnGoodsCost || 0;
                  return sum + v;
                }, 0);

                const isSum1Zero = sum1 <= 0;
                const hasAfterpayment = totalAfterpayment > 0;

                return (
                  <>
                    <Button
                      variant="outlined"
                      color="secondary"
                      onClick={handleCopyOrderToGoogleSheetsTable1a}
                      size={isMobile ? 'small' : 'medium'}
                      sx={{ mr: { xs: 0, sm: 1 } }}
                      disabled={isSum1Zero}
                    >
                      Sheets – Таблиця 1a
                    </Button>
                    <Button
                      variant="outlined"
                      color="secondary"
                      onClick={handleCopyOrderToGoogleSheetsTable1b}
                      size={isMobile ? 'small' : 'medium'}
                      sx={{ mr: { xs: 0, sm: 1 } }}
                      disabled={isSum1Zero || !hasAfterpayment}
                    >
                      Sheets – Таблиця 1b
                    </Button>
                    <Button
                      variant="outlined"
                      color="secondary"
                      onClick={handleCopyOrderToGoogleSheetsTable2}
                      size={isMobile ? 'small' : 'medium'}
                      disabled={isSum1Zero}
                    >
                      Sheets – Таблиця 2
                    </Button>
                  </>
                );
              })()}
              {/* Кнопка "Створити", "Видати" або "Повернути в роботу" */}
              {editingSale && editingSale.saleNumber ? (
                // Показуємо "Повернути в роботу" для виданих (completed) та скасованих (cancelled) замовлень
                // Скасовані замовлення - це видані замовлення з поверненими товарами
                editingSale.status === 'completed' || editingSale.status === 'cancelled' ? (
                  <Button
                    variant="contained"
                    color="warning"
                    onClick={handleReturnToWork}
                    size={isMobile ? 'small' : 'medium'}
                    sx={{ mr: { xs: 0, sm: 1 } }}
                  >
                    Повернути в роботу
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    onClick={handleIssue}
                    size={isMobile ? 'small' : 'medium'}
                    sx={{ mr: { xs: 0, sm: 1 } }}
                    disabled={!isPaid}
                  >
                    Видати
                  </Button>
                )
              ) : (
                <Button
                  variant="contained"
                  onClick={handleSave}
                  size={isMobile ? 'small' : 'medium'}
                  sx={{ mr: { xs: 0, sm: 1 } }}
                >
                  Створити
                </Button>
              )}
              <IconButton
                onClick={handleCloseDialog}
                size={isMobile ? 'small' : 'medium'}
                sx={{ ml: { xs: 0, sm: 1 } }}
              >
                <CloseIcon />
              </IconButton>
            </Box>
          </Box>

          {/* Основний контент - три колонки на десктопі, таби на мобільних */}
          <Box sx={{ 
            display: 'flex', 
            flex: 1, 
            overflow: 'hidden', 
            flexDirection: { xs: 'column', md: 'row' }, 
            minHeight: 0,
            maxHeight: '100%',
            height: { xs: 'auto', md: '100%' }
          }}>
            {/* Мобільні таби - тільки на мобільних */}
            {isMobile && (
              <Box sx={{ 
                display: 'flex', 
                borderBottom: '1px solid', 
                borderColor: 'divider',
                bgcolor: 'background.paper',
                flexShrink: 0
              }}>
                <Tab 
                  label="Товари" 
                  value="items"
                  onClick={() => setMobileTab('items')}
                  sx={{ 
                    flex: 1, 
                    minHeight: 48,
                    color: mobileTab === 'items' ? 'primary' : 'text.secondary',
                    fontWeight: mobileTab === 'items' ? 600 : 400
                  }}
                />
                <Tab 
                  label="Деталі" 
                  value="details"
                  onClick={() => setMobileTab('details')}
                  sx={{ 
                    flex: 1, 
                    minHeight: 48,
                    color: mobileTab === 'details' ? 'primary' : 'text.secondary',
                    fontWeight: mobileTab === 'details' ? 600 : 400
                  }}
                />
                <Tab 
                  label="Оплата" 
                  value="payment"
                  onClick={() => setMobileTab('payment')}
                  sx={{ 
                    flex: 1, 
                    minHeight: 48,
                    color: mobileTab === 'payment' ? 'primary' : 'text.secondary',
                    fontWeight: mobileTab === 'payment' ? 600 : 400
                  }}
                />
              </Box>
            )}
            {/* Ліва колонка - Форма */}
            <Box sx={{ 
              width: { xs: '100%', md: '450px' },
              borderRight: { xs: 'none', md: '1px solid' },
              borderBottom: { xs: 'none', md: 'none' },
              borderColor: 'divider',
              overflowY: 'auto',
              overflowX: 'hidden',
              p: { xs: 1, sm: 2 },
              minHeight: { xs: 'auto', md: 0 },
              height: { xs: 'auto', md: '100%' },
              maxHeight: { xs: 'none', md: '100%' },
              WebkitOverflowScrolling: 'touch',
              '&::-webkit-scrollbar': {
                width: '8px'
              },
              '&::-webkit-scrollbar-thumb': {
                backgroundColor: 'rgba(0,0,0,0.2)',
                borderRadius: '4px'
              },
              // На мобільних приховуємо ліву колонку - використовуємо таби
              display: { xs: 'none', md: 'block' }
            }}>
              {/* Курс та За курсом */}
              <Card sx={{ mb: 2, bgcolor: 'background.paper' }}>
                <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                  <Grid container spacing={2}>
                    <Grid item xs={6}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                        <Typography variant="caption" color="text.secondary">
                          Курс $
                        </Typography>
                        {formData.saleDate && (
                          <IconButton
                            size="small"
                            onClick={async () => {
                              if (formData.saleDate) {
                                // Примусово встановлюємо прапорець зміни перед завантаженням курсу
                                dirtyOverrideRef.current = true;
                                
                                // Завантажуємо курс з БД на дату замовлення
                                const rate = await fetchUsdRateByDate(formData.saleDate, false);
                                if (isMountedRef.current) {
                                  setUsdRate(rate);
                                  setIsUsdRateManual(false); // Скидаємо прапорець ручного встановлення
                                  setUsdRateNeedsReview(false); // Скидаємо попередження про ручний курс
                                  resetCourseByDateNextRef.current = false; // Скидаємо референс
                                  // Показуємо «Зберегти» одразу після зміни
                                  markOrderDirty();
                                }

                                // Перераховуємо Екстра якщо є сума угоди
                                if (declaredValue && declaredValue > 0 && rate && rate > 0) {
                                  setSaleItems(prevItems => {
                                    const recalculated = recalculateExtra(prevItems, rate, declaredValue);
                                    return recalculated;
                                  });
                                }

                                showNotification(`Курс скинуто до ${rate || 'значення за замовчуванням'}`, 'info');
                              }
                            }}
                            sx={{ p: 0.25, '&:hover': { bgcolor: 'action.hover' } }}
                            title="Скинути курс до значення з бази даних"
                          >
                            <UndoIcon sx={{ fontSize: '0.875rem' }} />
                          </IconButton>
                        )}
                      </Box>
                      {/* Завжди показуємо поле для введення курсу - можна редагувати для всіх замовлень */}
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        {usdRateNeedsReview && (
                          <Tooltip title="Підтвердити, що курс перевірено для нової дати" arrow>
                            <IconButton
                              size="small"
                              color="warning"
                              onClick={() => setUsdRateNeedsReview(false)}
                              sx={{ p: 0.25 }}
                            >
                              <CheckCircleIcon sx={{ fontSize: '1rem' }} />
                            </IconButton>
                          </Tooltip>
                        )}
                        <EditablePrice
                          value={usdRate || 0} // Якщо null, показуємо 0
                          disabled={false} // Завжди дозволено редагувати курс
                          highlightWarning={usdRateNeedsReview}
                          onChange={(newValue) => {
                            // Округлюємо до 2 знаків після коми (соті)
                            const roundedValue = Math.round(newValue * 100) / 100;
                            setUsdRate(roundedValue);
                            setIsUsdRateManual(true);
                            setUsdRateNeedsReview(false);
                            setIsOrderJustLoaded(false); // Скидаємо прапорець завантаження при ручній зміні курсу
                            markOrderDirty();

                            // При ручному введенні курсу перераховуємо Екстра:
                            // Екстра = ("Сума угоди (грн)" / "Курс $") - (price1 + price2 + priceExtraPlus)
                            // Розподіляємо різницю пропорційно між ефективними (неповерненими) товарами
                            setSaleItems(prevItems => {
                              const recalculated = recalculateExtra(prevItems, roundedValue, declaredValue);
                              return recalculated;
                            });
                          }}
                          selectedInvoiceData={selectedInvoiceData}
                          saleItems={saleItems}
                          sx={{ 
                            flex: 1, 
                            maxWidth: '150px',
                            fontSize: '1.25rem',
                            fontWeight: 600,
                            lineHeight: 1.2,
                            '& .MuiTypography-root': {
                              fontSize: '1.25rem !important',
                              fontWeight: '600 !important',
                              lineHeight: 1.2,
                              cursor: 'text !important',
                              '&:hover': {
                                backgroundColor: 'action.hover',
                                borderRadius: 1
                              }
                            },
                            '& .MuiInputBase-input': {
                              fontSize: '1.25rem !important',
                              fontWeight: '600 !important',
                              textAlign: 'right',
                              padding: '4px 8px !important',
                              cursor: 'text !important',
                              '&:hover': {
                                backgroundColor: 'action.hover'
                              }
                            },
                            '&:hover': {
                              backgroundColor: 'action.hover',
                              borderRadius: 1
                            }
                          }}
                          highlightError={isUsdRateBelowDateRate}/>
                        <Typography variant="h6" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                          грн
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={6}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Typography variant="caption" color="text.secondary">
                            Сума угоди (грн)
                          </Typography>
                          {(() => {
                            // Обчислюємо значення з накладної (якщо є)
                            let invoiceValue: number | null = null;
                                if (selectedInvoiceData.length > 0) {
                                  const firstInvoice = selectedInvoiceData[0];
                                  const firstPhone = firstInvoice.recipientPhone?.replace(/\D/g, '') || '';
                                  const firstDate = normalizeDate(firstInvoice.dateCreated || firstInvoice.createdAt || '');
                                  
                                  let totalAnnouncedPrice = 0;
                                  
                                  if (firstPhone && firstDate && allShipments.length > 0) {
                                    const matchingShipments = allShipments.filter((shipment: any) => {
                                      const shipmentPhone = shipment.recipientPhone?.replace(/\D/g, '') || '';
                                      const shipmentDate = normalizeDate(shipment.dateCreated || shipment.createdAt || '');
                                      return shipmentPhone === firstPhone && shipmentDate === firstDate && !(shipment.isArchived || shipment.status === 'archived');
                                    });
                                    
                                    totalAnnouncedPrice = matchingShipments.reduce((sum: number, shipment: any) => {
                                      return sum + (shipment.announcedPrice || 0);
                                    }, 0);
                                  } else {
                                    totalAnnouncedPrice = selectedInvoiceData.reduce((sum: number, invoice: any) => {
                                      return sum + (invoice.announcedPrice || 0);
                                    }, 0);
                                  }
                                  
                                  if (totalAnnouncedPrice > 0) {
                                invoiceValue = Math.round(totalAnnouncedPrice);
                              }
                            }
                            
                            // Показуємо іконку, якщо:
                            // 1. Значення було змінено вручну (isDeclaredValueManual === true) - ПРІОРИТЕТ
                            // 2. АБО declaredValue відрізняється від originalDeclaredValue (включаючи випадок, коли обидва не null, але різні)
                            // 3. АБО є накладні з значенням (щоб можна було перемикатися між значенням з накладної та оригінальним)
                            // 4. АБО declaredValue встановлено (навіть якщо = 0), але originalDeclaredValue = null
                            // 5. АБО є накладні (selectedInvoiceData.length > 0) - щоб завжди можна було встановити значення з накладної
                            const shouldShow = 
                              (isDeclaredValueManual === true) ||
                              (originalDeclaredValue !== null && originalDeclaredValue !== undefined && declaredValue !== originalDeclaredValue) ||
                              (originalDeclaredValue === null && (declaredValue !== null && declaredValue !== undefined)) ||
                              (invoiceValue !== null) ||
                              (selectedInvoiceData.length > 0);
                            
                            if (!shouldShow) return null;
                            
                            return (
                            <IconButton
                              size="small"
                              onClick={() => {
                                  // Сценарій 1: Скидання "Сума угоди (грн)"
                                  // Екстра = 0 для всіх товарів
                                  // Курс $ = "Сума угоди (грн)" ÷ (price1 + price2 + priceExtraPlus)
                                  
                                  const resetDeclaredValue = () => {
                                    // Показуємо «Зберегти» одразу (не чекаємо useEffect — після збереження isSavingRef ще блокує)
                                    markOrderDirty();

                                    // Перераховуємо значення з накладної безпосередньо в обробнику
                                    let currentInvoiceValue: number | null = null;
                                    if (selectedInvoiceData.length > 0) {
                                      // Спочатку перевіряємо, чи є announcedPrice безпосередньо в selectedInvoiceData
                                      const totalFromInvoices = selectedInvoiceData.reduce((sum: number, invoice: any) => {
                                        const price = invoice.announcedPrice;
                                        if (price !== undefined && price !== null && price > 0) {
                                          return sum + price;
                                        }
                                        return sum;
                                      }, 0);

                                      if (totalFromInvoices > 0) {
                                        currentInvoiceValue = Math.round(totalFromInvoices);
                                      } else {
                                        // Якщо в selectedInvoiceData немає announcedPrice, шукаємо в allShipments
                                const firstInvoice = selectedInvoiceData[0];
                                const firstPhone = firstInvoice.recipientPhone?.replace(/\D/g, '') || '';
                                const firstDate = normalizeDate(firstInvoice.dateCreated || firstInvoice.createdAt || '');

                                        if (firstPhone && firstDate && allShipments.length > 0) {
                                  const matchingShipments = allShipments.filter((shipment: any) => {
                                    const shipmentPhone = shipment.recipientPhone?.replace(/\D/g, '') || '';
                                    const shipmentDate = normalizeDate(shipment.dateCreated || shipment.createdAt || '');
                                    return shipmentPhone === firstPhone && shipmentDate === firstDate && !(shipment.isArchived || shipment.status === 'archived');
                                  });

                                          const totalFromShipments = matchingShipments.reduce((sum: number, shipment: any) => {
                                    return sum + (shipment.announcedPrice || 0);
                                  }, 0);

                                          if (totalFromShipments > 0) {
                                            currentInvoiceValue = Math.round(totalFromShipments);
                                          }
                                        }
                                      }
                                    }

                                    // Якщо є накладна, завжди скидаємо до значення з накладної
                                    if (selectedInvoiceData.length > 0) {
                                      // Якщо значення знайдено, використовуємо його
                                      if (currentInvoiceValue !== null && currentInvoiceValue > 0) {
                                        // Встановлюємо значення з накладної
                                        setDeclaredValue(currentInvoiceValue);
                                        setIsDeclaredValueManual(false);

                                        // Логіка для Нової Пошти з відправкою (Сценарій 1)
                                        if (deliveryMethod === 'nova-poshta' && selectedInvoiceData.length > 0) {
                                          // Екстра = 0 для всіх товарів
                                          setSaleItems(prev => prev.map(item => ({
                                            ...item,
                                            priceExtra: 0
                                          })));

                                          // Розраховуємо загальну суму товарів БЕЗ Екстра
                                          const totalAmountWithoutExtra = saleItems.reduce((sum, item) => {
                                            const price1 = item.price1 ?? item.price ?? 0;
                                            const price2 = item.price2 ?? 0;
                                            const priceExtraPlus = item.priceExtraPlus ?? 0;
                                            const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                            return sum + ((price1 + price2 + priceExtraPlus) * Math.max(0, effectiveQuantity));
                                          }, 0);

                                          // Курс $ = "Сума угоди (грн)" ÷ (price1 + price2 + priceExtraPlus)
                                          if (totalAmountWithoutExtra > 0) {
                                            const newRate = currentInvoiceValue / totalAmountWithoutExtra;
                                            const roundedRate = Math.round(newRate * 100) / 100;
                                            setUsdRate(roundedRate);
                                            setIsUsdRateManual(true);
                                          }
                                        }
                                      } else {
                                        // Якщо значення не знайдено, але є накладна, встановлюємо 0
                                        setDeclaredValue(0);
                                        setIsDeclaredValueManual(false);

                                        // Встановлюємо Екстра = 0 для всіх товарів
                                        setSaleItems(prev => prev.map(item => ({
                                          ...item,
                                          priceExtra: 0
                                        })));
                                      }
                                    } else {
                                      // Якщо немає накладної, скидаємо до розрахункового значення
                                      const sum1 = saleItems.reduce((sum, item) => {
                                        const price1 = item.price1 ?? item.price ?? 0;
                                        const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                        return sum + (price1 * Math.max(0, effectiveQuantity));
                                      }, 0);
                                      const sum2 = saleItems.reduce((sum, item) => {
                                        const price2 = item.price2 ?? 0;
                                        const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                        return sum + (price2 * Math.max(0, effectiveQuantity));
                                      }, 0);
                                      const totalExtra = saleItems.reduce((sum, item) => {
                                        const priceExtra = item.priceExtra ?? 0;
                                        const priceExtraPlus = item.priceExtraPlus ?? 0;
                                        const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                        return sum + ((priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity));
                                      }, 0);
                                      const totalSum = sum1 + sum2 + totalExtra;

                                      if (usdRate && usdRate > 0) {
                                        const calculatedValue = Math.round(totalSum * usdRate);
                                        setDeclaredValue(calculatedValue);
                                        setIsDeclaredValueManual(false);
                                      } else {
                                        setDeclaredValue(null);
                                        setIsDeclaredValueManual(false);
                                      }
                                    }
                                  };
                                  
                                  // Виконуємо дію двічі - спочатку синхронно, потім з невеликою затримкою
                                  resetDeclaredValue();
                                  setTimeout(() => {
                                    resetDeclaredValue();
                                  }, 100);
                              }}
                              sx={{ p: 0.25, '&:hover': { bgcolor: 'action.hover' } }}
                              title="Скинути суму угоди"
                            >
                              <UndoIcon sx={{ fontSize: '0.875rem' }} />
                            </IconButton>
                            );
                          })() as React.ReactNode}
                        </Box>
                      </Box>
                      <Tooltip 
                        title={usdRate && usdRate > 0 && declaredValue !== null && declaredValue > 0 ? `$${(declaredValue / usdRate).toFixed(2)}` : (tooltipUsdRate && tooltipUsdRate > 0 && declaredValue !== null && declaredValue > 0 ? `$${(declaredValue / tooltipUsdRate).toFixed(2)}` : '')}
                        arrow
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, cursor: (usdRate && usdRate > 0 || tooltipUsdRate && tooltipUsdRate > 0) && declaredValue !== null && declaredValue > 0 ? 'help' : 'default' }}>
                        <EditablePrice
                          value={declaredValue ?? 0}
                          onChange={(newValue) => {
                            const roundedValue = Math.round(newValue);
                            markOrderDirty();

                            // Для Нової Пошти з відправкою: просто встановлюємо declaredValue та курс БЕЗ змін Екстра
                            if (deliveryMethod === 'nova-poshta' && selectedInvoiceData.length > 0) {
                              // Спеціальний випадок: якщо в замовленні 1 товар без ціни, проставляємо price1
                              if (saleItems.length === 1 && roundedValue > 0 && usdRate && usdRate > 0) {
                                const item = saleItems[0];
                                const price1 = item.price1 ?? item.price ?? 0;
                                const price2 = item.price2 ?? 0;
                                const priceExtra = item.priceExtra ?? 0;
                                const priceExtraPlus = item.priceExtraPlus ?? 0;
                                const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);

                                // Якщо товар без ціни (price1, price2, priceExtra та priceExtraPlus = 0), розраховуємо price1
                                if (price1 === 0 && price2 === 0 && priceExtra === 0 && priceExtraPlus === 0 && effectiveQuantity > 0) {
                                  const newPrice1 = (roundedValue / usdRate) / effectiveQuantity;
                                  const roundedPrice1 = Math.round(newPrice1 * 100) / 100;

                                  setSaleItems(prev => prev.map((item, index) => {
                                    if (index === 0) {
                                      return {
                                        ...item,
                                        price1: roundedPrice1,
                                        price: roundedPrice1
                                      };
                                    }
                                    return item;
                                  }));

                                  // Встановлюємо declaredValue та курс
                                  setDeclaredValue(roundedValue);
                                  setIsDeclaredValueManual(true);
                                  setIsOrderJustLoaded(false);
                                  setIsUsdRateManual(true);

                                  // Скидаємо прапорець ручної зміни
                                  setTimeout(() => {
                                    isDeclaredValueManualChangeRef.current = false;
                                  }, 100);
                                  return;
                                }
                              }

                              // Звичайна логіка для Нової Пошти з відправкою
                              // Просто встановлюємо declaredValue та курс без змін Екстра
                              setDeclaredValue(roundedValue);
                              setIsDeclaredValueManual(true);
                              setIsOrderJustLoaded(false);

                              // Розраховуємо загальну суму товарів БЕЗ Екстра
                              const totalAmountWithoutExtra = saleItems.reduce((sum, item) => {
                                const price1 = item.price1 ?? item.price ?? 0;
                                const price2 = item.price2 ?? 0;
                                const priceExtraPlus = item.priceExtraPlus ?? 0;
                                const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                return sum + ((price1 + price2 + priceExtraPlus) * Math.max(0, effectiveQuantity));
                              }, 0);

                              // Обчислюємо курс
                              if (totalAmountWithoutExtra > 0 && roundedValue > 0) {
                                const newRate = roundedValue / totalAmountWithoutExtra;
                                const roundedRate = Math.round(newRate * 100) / 100;
                                setUsdRate(roundedRate);
                                setIsUsdRateManual(true);
                              }

                              // НЕ змінюємо Екстра - залишаємо як є
                              return;
                            }

                            // Зв'язок код для інших способів доставки
                            // Встановлюємо прапорець ручної зміни перед оновленням стану
                            isDeclaredValueManualChangeRef.current = true;

                            // Спеціальний випадок: якщо в замовленні 1 товар без ціни, проставляємо price1
                            if (saleItems.length === 1 && roundedValue > 0 && usdRate && usdRate > 0) {
                              const item = saleItems[0];
                              const price1 = item.price1 ?? item.price ?? 0;
                              const price2 = item.price2 ?? 0;
                              const priceExtra = item.priceExtra ?? 0;
                              const priceExtraPlus = item.priceExtraPlus ?? 0;
                              const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);

                              // Якщо товар без ціни (price1, price2, priceExtra та priceExtraPlus = 0), розраховуємо price1
                              if (price1 === 0 && price2 === 0 && priceExtra === 0 && priceExtraPlus === 0 && effectiveQuantity > 0) {
                                const newPrice1 = (roundedValue / usdRate) / effectiveQuantity;
                                const roundedPrice1 = Math.round(newPrice1 * 100) / 100;

                                setSaleItems(prev => prev.map((item, index) => {
                                  if (index === 0) {
                                    return {
                                      ...item,
                                      price1: roundedPrice1,
                                      price: roundedPrice1
                                    };
                                  }
                                  return item;
                                }));

                                // Встановлюємо declaredValue та курс
                                setDeclaredValue(roundedValue);
                                setIsDeclaredValueManual(true);
                                setIsOrderJustLoaded(false);
                                setIsUsdRateManual(true);

                                // Скидаємо прапорець ручної зміни
                                setTimeout(() => {
                                  isDeclaredValueManualChangeRef.current = false;
                                }, 100);
                                return;
                              }
                            }

                            // Calculate the USD total used as the rate denominator.
                            const hasInvoices = selectedInvoiceData.length > 0;
                            const totalAmountForRate = saleItems.reduce((sum, item) => {
                              const price1 = item.price1 ?? item.price ?? 0;
                              const price2 = item.price2 ?? 0;
                              const priceExtra = item.priceExtra ?? 0;
                              const priceExtraPlus = item.priceExtraPlus ?? 0;
                              const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                              return sum + ((price1 + price2 + priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity));
                            }, 0);

                            const rateFromDeclaredValue = !hasInvoices && totalAmountForRate > 0 && roundedValue > 0
                              ? Math.round((roundedValue / totalAmountForRate) * 100) / 100
                              : null;

                            // FIRST: set declaredValue and derive the USD rate from it.
                            setDeclaredValue(roundedValue);
                            setIsDeclaredValueManual(true); // Mark the value as manually set
                            setIsOrderJustLoaded(false); // Reset the order-loaded flag on manual change

                            if (rateFromDeclaredValue && rateFromDeclaredValue > 0) {
                              setUsdRate(rateFromDeclaredValue);
                              setIsUsdRateManual(true);
                            }

                            // THEN: recalculate Extra using the derived rate.
                            const rateToUse = rateFromDeclaredValue ?? usdRate;
                            if (roundedValue === 0) {
                              // If the order amount becomes 0, set Extra to 0 for all items.
                              setSaleItems(prev => prev.map(item => ({
                                ...item,
                                priceExtra: 0
                              })));
                            } else if (rateToUse && rateToUse > 0 && roundedValue > 0) {
                              setSaleItems(prevItems => {
                                if (prevItems.length === 0) {
                                  return prevItems;
                                }
                                const recalculated = recalculateExtra(prevItems, rateToUse, roundedValue);
                                return recalculated;
                              });
                            }
                            
                            // Скидаємо прапорець ручної зміни після завершення всіх операцій
                            setTimeout(() => {
                              isDeclaredValueManualChangeRef.current = false;
                            }, 100);
                          }}
                          roundToInteger={true}
                          disabled={false}
                          selectedInvoiceData={selectedInvoiceData}
                          saleItems={saleItems}
                          sx={{ 
                            flex: 1, 
                            maxWidth: '150px',
                            fontSize: '1.25rem',
                            fontWeight: 600,
                            lineHeight: 1.2,
                            '& .MuiTypography-root': {
                              fontSize: '1.25rem !important',
                              fontWeight: '600 !important',
                              lineHeight: 1.2
                            },
                            '& .MuiInputBase-input': {
                              fontSize: '1.25rem !important',
                              fontWeight: '600 !important',
                              lineHeight: 1.2
                            }
                          }}
                        />
                        <Typography variant="h6" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                          грн
                        </Typography>
                      </Box>
                      </Tooltip>
                    </Grid>
                  </Grid>
                  {/* Сума угоди в грн для #1, #2, Екстра і загальна */}
                  {(() => {
                    const sum1 = saleItems.reduce((sum, item) => {
                      const price1 = item.price1 ?? item.price ?? 0;
                      const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                      return sum + (price1 * Math.max(0, effectiveQuantity));
                    }, 0);
                    const sum2 = saleItems.reduce((sum, item) => {
                      const price2 = item.price2 ?? 0;
                      const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                      return sum + (price2 * Math.max(0, effectiveQuantity));
                    }, 0);
                    const sumExtraPlus = saleItems.reduce((sum, item) => {
                      const priceExtraPlus = item.priceExtraPlus ?? 0;
                      const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                      return sum + (priceExtraPlus * Math.max(0, effectiveQuantity));
                    }, 0);
                    const totalExtra = saleItems.reduce((sum, item) => {
                      const priceExtra = item.priceExtra ?? 0;
                      const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                      return sum + (priceExtra * Math.max(0, effectiveQuantity));
                    }, 0);
                    const totalSum = sum1 + sum2;

                    // ВАЖЛИВО: Перевіряємо, чи є повернення товарів
                    const hasReturns = saleItems.some(item => (item.returnedQuantity || 0) > 0);

                    // Для самовивізу або коли спосіб доставки не обрано - сума розраховується автоматично за курсом
                    // Для Нової Пошти - використовуємо declaredValue

                    // Розраховуємо загальну суму в USD (з Екстра, що відповідає declaredValue)
                    const totalSumInUSD = sum1 + sum2 + totalExtra + sumExtraPlus;

                    // Прямий розрахунок згідно з вимогами:
                    // Сума #1 = sum $ ціні #1 * Курс
                    // Сума #2 = sum $ ціні #2 * Курс
                    // Екстра = sum $ Екстра * Курс
                    // Всього = Сума #1 + Сума #2 + Екстра + Екстра+ (відповідає declaredValue)
                    const rateToUse = usdRate || 1; // Використовуємо поточний курс

                    // Всього = Сума #1 + Сума #2 + Екстра + Екстра+ (відповідає declaredValue)
                    // Якщо declaredValue встановлено, розподіляємо його пропорційно між sum1, sum2, totalExtra
                    // sumExtraPlus розраховується окремо і додається до загальної суми
                    let orderValue1, orderValue2, orderValueExtra, orderValueExtraPlus, orderValueTotalRounded;

                    if (declaredValue && declaredValue > 0 && !hasReturns) {
                      // Розподіляємо declaredValue тільки якщо НІМАЄ повернень
                      // Розраховуємо sumExtraPlus окремо за курсом
                      orderValueExtraPlus = Math.round(sumExtraPlus * rateToUse);

                      // Виключаємо sumExtraPlus з declaredValue перед розподілом
                      const declaredValueWithoutExtraPlus = declaredValue - orderValueExtraPlus;

                      // Розраховуємо загальну вагу в USD (без sumExtraPlus)
                      const totalWeight = sum1 + sum2 + totalExtra;

                      if (totalWeight > 0 && declaredValueWithoutExtraPlus > 0) {
                        // Розподіляємо declaredValueWithoutExtraPlus пропорційно до ваги кожного компонента
                        orderValue1 = Math.round(declaredValueWithoutExtraPlus * (sum1 / totalWeight));
                        orderValue2 = Math.round(declaredValueWithoutExtraPlus * (sum2 / totalWeight));
                        orderValueExtra = Math.round(declaredValueWithoutExtraPlus * (totalExtra / totalWeight));

                        // Коригуємо останній компонент, щоб сума точно дорівнювала declaredValueWithoutExtraPlus
                        const adjustedSum = orderValue1 + orderValue2 + orderValueExtra;
                        const finalDifference = declaredValueWithoutExtraPlus - adjustedSum;
                        if (finalDifference !== 0) {
                          // Додаємо залишок до найбільшого компонента
                          if (orderValue1 >= orderValue2 && orderValue1 >= orderValueExtra) {
                            orderValue1 += finalDifference;
                          } else if (orderValue2 >= orderValue1 && orderValue2 >= orderValueExtra) {
                            orderValue2 += finalDifference;
                          } else {
                            orderValueExtra += finalDifference;
                          }
                        }
                      } else {
                        // Якщо totalWeight = 0 або declaredValueWithoutExtraPlus <= 0, всі компоненти = 0
                        orderValue1 = 0;
                        orderValue2 = 0;
                        orderValueExtra = 0;
                      }

                      // Загальна сума включає всі компоненти
                      orderValueTotalRounded = orderValue1 + orderValue2 + orderValueExtra + orderValueExtraPlus;
                    } else {
                      // Якщо declaredValue не встановлено АБО Є ПОВЕРНЕННЯ - використовуємо стандартний розрахунок за курсом
                      // При поверненнях Сума #1 і Сума #2 розраховуються як sum1 * usdRate і sum2 * usdRate
                      orderValue1 = Math.round(sum1 * rateToUse);
                      orderValue2 = Math.round(sum2 * rateToUse);
                      orderValueExtra = Math.round(totalExtra * rateToUse);
                      orderValueExtraPlus = Math.round(sumExtraPlus * rateToUse);
                      orderValueTotalRounded = orderValue1 + orderValue2 + orderValueExtra + orderValueExtraPlus;
                    }
                    
                    // Сума в USD для "Всього" - якщо declaredValue встановлено, конвертуємо його
                    // Інакше використовуємо totalSumInUSD (суму компонентів в USD)
                    const totalSumInUSDDisplay = declaredValue && declaredValue > 0 && rateToUse && rateToUse > 0
                      ? declaredValue / rateToUse
                      : totalSumInUSD;
                      
                      return (
                        <Box sx={{ mt: 1.5 }}>
                          <Grid container spacing={2}>
                            <Grid item xs={3}>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                Сума #1
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: 'primary.main' }}>
                                {orderValue1.toFixed(2)} грн
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: 'primary.main', fontSize: '0.875rem', mt: 0.5 }}>
                                ${sum1.toFixed(2)}
                              </Typography>
                            </Grid>
                            <Grid item xs={3}>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                Сума #2
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: 'secondary.main' }}>
                                {orderValue2.toFixed(2)} грн
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: 'secondary.main', fontSize: '0.875rem', mt: 0.5 }}>
                                ${sum2.toFixed(2)}
                              </Typography>
                            </Grid>
                            <Grid item xs={3}>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                Екстра
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: 'warning.main' }}>
                                {orderValueExtra.toFixed(2)} грн
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: 'warning.main', fontSize: '0.875rem', mt: 0.5 }}>
                                ${totalExtra.toFixed(2)}
                              </Typography>
                            </Grid>
                            <Grid item xs={3}>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                Всього
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: 'error.main' }}>
                                {orderValueTotalRounded.toFixed(2)} грн
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: 'error.main', fontSize: '0.875rem', mt: 0.5 }}>
                                ${totalSumInUSDDisplay.toFixed(2)}
                              </Typography>
                            </Grid>
                          </Grid>
                          {/* % від продажу */}
                          <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                              % від продажу:
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                              <Box>
                                <Typography variant="body2" sx={{ fontWeight: 600, color: 'primary.main' }}>
                                  #1: ${saleItems.reduce((sum, item) => {
                                    const price1 = item.price1 ?? item.price ?? 0;
                                    const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                    // Використовуємо індивідуальний відсоток товару (якщо встановлено) або 7% за замовчуванням
                                    const percentValue = item.pricePercent ?? 7; // pricePercent зберігається як число (7 = 7%)
                                    const percent = percentValue / 100; // Конвертуємо в коефіцієнт (7 -> 0.07)
                                    return sum + (price1 * percent * Math.max(0, effectiveQuantity));
                                  }, 0).toFixed(2)}
                                </Typography>
                              </Box>
                              <Box>
                                <Typography variant="body2" sx={{ fontWeight: 600, color: 'secondary.main' }}>
                                  #2: ${saleItems.reduce((sum, item) => {
                                    const price2 = item.price2 ?? 0;
                                    const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                    // Використовуємо індивідуальний відсоток товару (якщо встановлено) або 7% за замовчуванням
                                    const percentValue = item.pricePercent ?? 7; // pricePercent зберігається як число (7 = 7%)
                                    const percent = percentValue / 100; // Конвертуємо в коефіцієнт (7 -> 0.07)
                                    return sum + (price2 * percent * Math.max(0, effectiveQuantity));
                                  }, 0).toFixed(2)}
                                </Typography>
                              </Box>
                            </Box>
                          </Box>
                        </Box>
                      );
                  })()}
                </CardContent>
              </Card>

              {/* Сума угоди, Повернено та Оплачено (без Екстра/Екстра+ у сумах) */}
              <Card sx={{ mb: 2, bgcolor: 'background.paper' }}>
                <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                  <Grid container spacing={2}>
                    <Grid item xs={4}>
                      <Typography variant="caption" color="text.secondary">
                        Сума угоди
                      </Typography>
                      <Typography variant="h6">
                        ${totalAmount.toFixed(2)}
                      </Typography>
                    </Grid>
                    <Grid item xs={4}>
                      <Typography variant="caption" color="text.secondary">
                        Повернено
                      </Typography>
                      <Typography variant="h6">
                        ${saleItems.reduce((sum, item) => {
                          const returnedQty = item.returnedQuantity || 0;
                          const price1 = item.price1 ?? item.price ?? 0;
                          const price2 = item.price2 ?? 0;
                          return sum + returnedQty * (price1 + price2);
                        }, 0).toFixed(2)}
                      </Typography>
                    </Grid>
                    <Grid item xs={4}>
                    <Typography variant="caption" color="text.secondary">
                        Оплачено
                        {isPaid && paymentInfo && (
                          <IconButton
                            size="small"
                            onClick={() => setPaymentDetailsDialogOpen(true)}
                            sx={{ p: 0, ml: 0.5 }}
                          >
                            <InfoIcon fontSize="small" sx={{ fontSize: '0.875rem', color: 'text.secondary' }} />
                          </IconButton>
                        )}
                      </Typography>
                      <Typography variant="h6">
                        ${isPaid && paymentInfo ? Math.max(0, totalAmount).toFixed(2) : '0.00'}
                      </Typography>
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>

              {/* Кнопка "Внести оплату" / "Повернути оплату" */}
              <Button
                variant="outlined"
                fullWidth
                sx={{ mb: 2 }}
                onClick={() => {
                  if (isPaid) {
                    // Повернення оплати
                    setIsPaid(false);
                    setPaymentInfo(null);
                    setFormData(prev => ({ ...prev, paymentMethod: '' }));
                    markOrderDirty();
                    showNotification('Оплату повернено', 'success');
                    // Скидаємо прапорець ініціації оплати при поверненні
                    isPaymentDialogInitiatedRef.current = false;
                  } else {
                    // Внесення оплати
                    isPaymentDialogInitiatedRef.current = true;
                    resetPaymentDialogFields();
                    setPaymentDialogOpen(true);
                  }
                }}
                // Кнопка завжди активна, щоб можна було повернути оплату або її частину
                disabled={false}
                color={isPaid ? 'error' : 'primary'}
              >
                {isPaid ? 'Повернути оплату' : 'Внести оплату'}
              </Button>

              {/* Дата та Відповідальний */}
              <Grid container spacing={1} sx={{ mb: 2 }}>
                <Grid item xs={5}>
                  <TextField
                    fullWidth
                    label="Дата"
                    type="date"
                    value={formData.saleDate}
                    inputRef={saleDateInputRef}
                    onChange={async (e) => {
                      const newDate = e.target.value;
                      // Only mark dirty if value actually changed
                      if (newDate !== formData.saleDate) {
                        setFormData({ ...formData, saleDate: newDate });
                        markOrderDirty();
                      }

                      // Ручний курс не перезаписується при зміні дати — лише показуємо попередження
                      if (newDate && isUsdRateManual) {
                        setUsdRateNeedsReview(true);
                      } else if (newDate) {
                        const rate = await fetchUsdRateByDate(newDate, true);
                        if (isMountedRef.current) {
                          setUsdRate(rate);
                          setIsUsdRateManual(false);
                          setUsdRateNeedsReview(false);
                          if (rate) {
                            showNotification(`Курс валют оновлено: ${rate}`, 'info');
                          } else {
                            showNotification('Курс валют за обрану дату не знайдено', 'warning');
                          }
                        }
                      }
                    }}
                    size="small"
                    InputLabelProps={{
                      shrink: true,
                    }}
                  />
                </Grid>
                <Grid item xs={7}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Відповідальний</InputLabel>
                    <Select
                      value={responsibleUserId}
                      label="Відповідальний"
                      onChange={(e) => {
                        const newValue = e.target.value;
                        if (newValue !== responsibleUserId) {
                          setResponsibleUserId(newValue);
                          markOrderDirty();
                        }
                      }}
                    >
                      <MenuItem value="">- Не вибраний -</MenuItem>
                      {[...managerUsers].sort((a, b) => {
                        const nameA = (a.name || '').toLowerCase();
                        const nameB = (b.name || '').toLowerCase();
                        return nameA.localeCompare(nameB, 'uk');
                      }).map((user) => (
                        <MenuItem key={user._id} value={user._id}>
                          {user.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>

              {/* Спосіб доставки + «Сайт» */}
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Спосіб доставки</InputLabel>
                    <Select
                      value={deliveryMethod}
                      label="Спосіб доставки"
                      onChange={(e) => {
                        const newValue = e.target.value;
                        if (newValue !== deliveryMethod) {
                          setDeliveryMethod(newValue);
                          markOrderDirty();
                        }
                      }}
                    >
                      <MenuItem value="">- Не вибрано -</MenuItem>
                      <MenuItem value="nova-poshta">Нова Пошта</MenuItem>
                      <MenuItem value="self-pickup">Самовивіз</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={6}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={websiteSalesSplit}
                          onChange={(e) => {
                            setWebsiteSalesSplit(e.target.checked);
                            markOrderDirty();
                          }}
                          size="small"
                        />
                      }
                      label="Сайт"
                      sx={{ m: 0, flexShrink: 0, userSelect: 'none' }}
                    />
                    {websiteSalesSplit && (
                      <TextField
                        label="# замовлення"
                        value={websiteOrderNumber}
                        onChange={(e) => {
                          setWebsiteOrderNumber(e.target.value);
                          markOrderDirty();
                        }}
                        size="small"
                        sx={{ width: 140 }}
                        placeholder="#"
                      />
                    )}
                  </Box>
                </Grid>
              </Grid>
              {(deliveryMethod === 'nova-poshta' || selectedInvoiceData.length > 0) && (
                <Box sx={{ mb: 2 }}>
                  {editingSale?.status !== 'completed' && (
                    // Показуємо кнопку тільки якщо немає відправок або є інші відправки на ту саму дату з тим самим номером
                    (selectedInvoiceData.length === 0 || hasOtherShipmentsForSameDateAndPhone()) && (
              <Button
                variant="text"
                size="small"
                      startIcon={<AddIcon />}
                      onClick={handleOpenInvoiceDialog}
                      sx={{ textTransform: 'none', justifyContent: 'flex-start', px: 0, mb: selectedInvoiceData.length > 0 ? 1 : 0 }}
              >
                      Додати відправку
              </Button>
                    )
                  )}
                  {selectedInvoiceData.length > 0 && (
                    <Box sx={{ mt: 1 }}>
                      {selectedInvoiceData.map((invoice) => (
                        <Card 
                          key={invoice._id}
                          sx={{ 
                            p: 1.5, 
                            mb: 1,
                            bgcolor: 'background.paper',
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: 1,
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            gap: 1
                          }}
                        >
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                              <Typography
                                variant="body2"
                                sx={{
                                  fontWeight: 600,
                                  mb: 0.5,
                                  fontSize: '0.95rem',
                                  cursor: 'pointer',
                                  '&:hover': {
                                    color: 'primary.main'
                                  }
                                }}
                                onClick={() => {
                                  navigator.clipboard.writeText(invoice.documentNumber);
                                  showNotification('Номер накладної скопійовано', 'success');
                                }}
                                title="Клікніть, щоб скопіювати номер"
                              >
                                {formatDocumentNumber(invoice.documentNumber)}
                              </Typography>
                              {invoice.senderName && (
                                <Chip
                                  label={invoice.senderName}
                                  size="small"
                                  variant="outlined"
                                  sx={{
                                    height: 20,
                                    fontSize: '0.7rem',
                                    fontWeight: 500,
                                    mb: 0.5
                                  }}
                                />
                              )}
                              {editingSale?.saleItems?.some((item: any) => item.replacementInvoiceId === invoice._id) && (
                                <Chip
                                  label="заміна"
                                  size="small"
                                  variant="filled"
                                  color="info"
                                  sx={{
                                    height: 20,
                                    fontSize: '0.7rem',
                                    fontWeight: 500,
                                    mb: 0.5
                                  }}
                                />
                              )}
                            </Box>
                            {invoice.recipientFullName && (
                              <Typography 
                                variant="body2" 
                                color="text.secondary"
                                sx={{ mb: 0.25, fontSize: '0.875rem' }}
                              >
                                {invoice.recipientFullName}
                              </Typography>
                            )}
                            {invoice.recipientPhone && (
                              <Typography 
                                variant="body2" 
                                color="text.secondary"
                                sx={{ mb: invoice.status ? 0.5 : 0, fontSize: '0.875rem' }}
                              >
                                {formatPhoneNumber(invoice.recipientPhone)}
                              </Typography>
                            )}
                            {invoice.status && (
                              <Chip 
                                label={invoice.status}
                                size="small"
                                color={getShipmentStatusColor((invoice as any).statusCode || 0, invoice.status)}
                                sx={{ 
                                  height: 20,
                                  fontSize: '0.7rem',
                                  fontWeight: 500,
                                  mt: 0.5
                                }}
                              />
                            )}
                          </Box>
                          {editingSale?.status !== 'completed' && (
                            <IconButton
                              size="small"
                              onClick={() => {
                                const updatedInvoices = selectedInvoiceData.filter(item => item._id !== invoice._id);
                                setSelectedInvoiceData(updatedInvoices);
                                setSelectedInvoices(prev => {
                                  const newSet = new Set(prev);
                                  newSet.delete(invoice._id);
                                  return newSet;
                                });

                                // Очищаємо прив'язку накладної від товарів-замін
                                saleItems.forEach(item => {
                                  if (item.replacementInvoiceId === invoice._id) {
                                    updateSaleItem(item.id, {
                                      replacementInvoiceId: undefined
                                    });
                                  }
                                });

                                // Якщо видалили останню накладну - скидаємо блокування declaredValue
                                if (updatedInvoices.length === 0) {
                                  setIsDeclaredValueManual(false);
                                }
                              }}
                              sx={{
                                p: 0.5,
                                color: 'error.main',
                                '&:hover': {
                                  bgcolor: 'error.light',
                                  color: 'error.dark'
                                }
                              }}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          )}
                        </Card>
                      ))}

                      {/* Кнопка для додавання відправки для товарів-замін */}
                      {editingSale?.status !== 'completed' && saleItems.some(item => item.isReplacement && item.originalItemId && !item.replacementInvoiceId) && (
                        <Box sx={{ mt: 1 }}>
                          <Button
                            variant="text"
                            size="small"
                            startIcon={<AddIcon />}
                            onClick={() => openReplacementInvoiceDialog(null)}
                            sx={{ textTransform: 'none', justifyContent: 'flex-start', px: 0, fontSize: '0.8rem' }}
                          >
                            Додати відправку для замін
                          </Button>
                        </Box>
                      )}
                    </Box>
                  )}
                </Box>
              )}

              {/* Коментар до угоди - в самому низу */}
              <Box sx={{ pt: 2 }}>
                <TextField
                  fullWidth
                  label="Коментар до угоди"
                  multiline
                  rows={4}
                  value={formData.notes}
                  onChange={(e) => {
                    const newValue = e.target.value;
                    if (newValue !== formData.notes) {
                      setFormData({ ...formData, notes: newValue });
                      markOrderDirty();
                    }
                  }}
                  size="small"
                />
              </Box>
            </Box>

            {/* Центральна колонка - Основний контент */}
            <Box sx={{ 
              flex: 1, 
              borderRight: { xs: 'none', md: 'none' },
              borderBottom: { xs: 'none', md: 'none' },
              borderColor: 'divider',
              overflowY: 'auto',
              overflowX: 'hidden',
              p: { xs: 1, sm: 2 },
              display: { xs: mobileTab === 'items' ? 'flex' : 'none', md: 'flex' },
              flexDirection: 'column',
              minHeight: { xs: 'auto', md: 0 },
              height: { xs: 'auto', md: '100%' },
              maxHeight: { xs: 'none', md: '100%' },
              WebkitOverflowScrolling: 'touch',
              '&::-webkit-scrollbar': {
                width: '8px'
              },
              '&::-webkit-scrollbar-thumb': {
                backgroundColor: 'rgba(0,0,0,0.2)',
                borderRadius: '4px'
              }
            }}>
              {editingSale?.status !== 'completed' && (
              <Box sx={{ 
                display: 'flex', 
                justifyContent: 'flex-end', 
                gap: 1, 
                mb: 2,
                position: 'sticky',
                top: 0,
                zIndex: 10,
                bgcolor: 'background.paper',
                py: 1,
                borderBottom: '1px solid',
                borderColor: 'divider'
              }}>
                <Button
                  variant="text"
                  startIcon={<SmartToyIcon />}
                  sx={{ 
                    textTransform: 'none',
                    fontSize: { xs: '0.875rem', sm: '1rem' },
                    minWidth: { xs: 'auto', sm: 'auto' }
                  }}
                  onClick={() => {
                    setPartRecognitionDialogOpen(true);
                  }}
                >
                  Розпізнати
                </Button>
                <Button
                  variant="text"
                  startIcon={<AddIcon />}
                  sx={{ 
                    textTransform: 'none',
                    fontSize: { xs: '0.875rem', sm: '1rem' },
                    minWidth: { xs: 'auto', sm: 'auto' }
                  }}
                  onClick={() => {
                    setAddItemDialogKey((key) => key + 1);
                    setAddItemDialogOpen(true);
                  }}
                >
                  Додати
                </Button>
              </Box>
              )}
              {saleItems.length === 0 ? (
                <Box sx={{ 
                  flex: 1, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  color: 'text.secondary'
                }}>
                  <Typography variant="body1">
                    Документ порожній
                  </Typography>
                </Box>
              ) : (
                <Box>
                  {/* Заголовок таблиці */}
                  {!isMobile && (
                  <Box sx={{ 
                    display: 'flex', 
                    bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#0f172a' : 'grey.100'),
                    p: 1,
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    position: 'sticky',
                    top: editingSale?.status !== 'completed' ? '56px' : 0,
                    zIndex: 9
                  }}>
                    <Box sx={{ width: '40px' }}></Box>
                    <Box sx={{ width: '35px', fontWeight: 600, fontSize: '0.75rem', textAlign: 'center' }}>№</Box>
                    <Box sx={{ width: '120px', fontWeight: 600 }}>Авто</Box>
                    <Box sx={{ width: '120px', fontWeight: 600 }}>Номер</Box>
                    <Box sx={{ flex: 2, fontWeight: 600 }}>Назва</Box>
                    <Box sx={{ width: '120px', fontWeight: 600 }}>Кількість</Box>
                      {/* Розділена колонка Ціна */}
                      <Box sx={{ 
                        display: 'flex', 
                        width: '520px'
                      }}>
                        {/* Ціна з підколонками Романа/Наша */}
                        <Box sx={{ 
                          flex: 1, 
                          fontWeight: 600,
                          p: 0.5,
                          borderRight: '1px solid',
                          borderColor: 'divider',
                          display: 'flex',
                          flexDirection: 'column'
                        }}>
                          <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                            <Box sx={{ flex: 1, textAlign: 'center', fontSize: '0.7rem', color: 'text.secondary' }}>#1</Box>
                            <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.75rem' }}>
                              Ціна
                            </Typography>
                            <Box sx={{ flex: 1, textAlign: 'center', fontSize: '0.7rem', color: 'text.secondary' }}>#2</Box>
                  </Box>
                        </Box>
                        {/* Екстра */}
                        <Box sx={{ 
                          width: '80px', 
                          fontWeight: 600,
                          p: 0.5,
                          borderRight: '1px solid',
                          borderColor: 'divider',
                          textAlign: 'center',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.75rem'
                        }}>
                          Екстра
                        </Box>
                        {/* Екстра + */}
                        <Box sx={{
                          width: '90px',
                          fontWeight: 600,
                          p: 0.5,
                          borderRight: '1px solid',
                          borderColor: 'divider',
                          textAlign: 'center',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          bgcolor: 'background.paper',
                          fontSize: '0.75rem'
                        }}>
                          Екстра +
                        </Box>
                        {/* % від продажу */}
                        <Box sx={{ 
                          width: '100px', 
                          fontWeight: 600,
                          p: 0.5,
                          textAlign: 'center',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.7rem',
                          borderRight: '1px solid',
                          borderColor: 'divider'
                        }}>
                          <Box>% від</Box>
                          <Box>продажу</Box>
                        </Box>
                        {/* Сума % від продажу в $ */}
                        <Box sx={{ 
                          width: '100px', 
                          fontWeight: 600,
                          p: 0.5,
                          textAlign: 'center',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.7rem'
                        }}>
                          <Box>Сума %</Box>
                          <Box>в $</Box>
                        </Box>
                      </Box>
                    </Box>
                  )}
                  {/* Список товарів */}
                  {saleItems.map((item, index) => (
                    isMobile ? (
                      // Мобільна версія - картка
                      <Card key={item.id} sx={{ mb: 2, '&:hover': { boxShadow: 2 } }}>
                        <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                            <Box sx={{ flex: 1, minWidth: 0, pr: 1 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                                <Typography variant="body1" sx={{ fontWeight: 600, fontSize: '1rem' }}>
                                  {item.itemNumber}
                                </Typography>
                              </Box>
                              {item.isReplacement && item.originalItemId && (
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                                    заміна: {item.originalItemId}
                                  </Typography>
                                </Box>
                              )}
                              <EditableText
                                value={item.name}
                                onChange={(newValue) => {
                                  updateSaleItem(item.id, { name: newValue });
                                }}
                                placeholder="Назва товару"
                                sx={{ mb: 1, width: '100%' }}
                              />
                            </Box>
                            {/* Для виданих замовлень (completed або cancelled) показуємо кнопку повернення, для інших - видалення */}
                            {(editingSale?.status === 'completed' || editingSale?.status === 'cancelled') ? (
                              <Box sx={{ display: 'flex', gap: 0.5 }}>
                                <IconButton
                                  size="medium"
                                  onClick={() => {
                                    const newReturnedQuantity = Math.max(0, Math.min(item.quantity, (item.returnedQuantity || 0) + ((item.returnedQuantity || 0) < item.quantity ? 1 : -1)));
                                    updateSaleItem(item.id, { returnedQuantity: newReturnedQuantity });
                                  }}
                                  color={(item.returnedQuantity || 0) > 0 ? "success" : "warning"}
                                  disabled={(item.returnedQuantity || 0) >= item.quantity && (item.returnedQuantity || 0) === 0}
                                  sx={{ width: 44, height: 44 }}
                                >
                                  {(item.returnedQuantity || 0) > 0 ? (
                                    <AddIcon />
                                  ) : (
                                    <RemoveIcon />
                                  )}
                                </IconButton>
                                {item.isReplacement ? (
                                  <IconButton
                                    size="medium"
                                    onClick={() => handleClearReplacement(item.id)}
                                    color="primary"
                                    sx={{ width: 44, height: 44 }}
                                    title="Зняти заміну"
                                  >
                                    <SwapHorizIcon />
                                  </IconButton>
                                ) : (
                                  <IconButton
                                    size="medium"
                                    onClick={() => openReplacementDialog(item)}
                                    color="info"
                                    sx={{ width: 44, height: 44 }}
                                    title="Замінити товар (додати новий замість цього)"
                                  >
                                    <SwapHorizIcon />
                                  </IconButton>
                                )}
                              </Box>
                            ) : (
                              <Box sx={{ display: 'flex', gap: 0.5 }}>
                                <IconButton
                                  size="medium"
                                  onClick={() => {
                                    removeSaleItem(item.id);
                                  }}
                                  sx={{ width: 44, height: 44, color: '#d32f2f' }}
                                >
                                  <DeleteIcon />
                                </IconButton>
                                {item.isReplacement ? (
                                  <IconButton
                                    size="medium"
                                    onClick={() => handleClearReplacement(item.id)}
                                    sx={{ width: 44, height: 44, color: '#0288d1' }}
                                    title="Зняти заміну"
                                  >
                                    <SwapHorizIcon />
                                  </IconButton>
                                ) : (
                                  <IconButton
                                    size="medium"
                                    onClick={() => openReplacementDialog(item)}
                                    sx={{ width: 44, height: 44, color: '#0288d1' }}
                                    title="Замінити товар (додати новий замість цього)"
                                  >
                                    <SwapHorizIcon />
                                  </IconButton>
                                )}
                              </Box>
                            )}
                          </Box>
                          
                          {/* Кількість та ціна в одному рядку */}
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                              <Typography variant="body1" color="text.secondary" sx={{ fontSize: '0.9rem' }}>
                                Кількість:
                              </Typography>
                              {/* Для виданих замовлень (completed або cancelled) показуємо тільки кількість, для інших - кнопки +/- */}
                              {(editingSale?.status === 'completed' || editingSale?.status === 'cancelled') ? (
                                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                  <Typography variant="body1" sx={{ fontWeight: 600, fontSize: '1rem' }}>
                                    {item.quantity}
                                  </Typography>
                                  {(item.returnedQuantity || 0) > 0 && (
                                    <Typography variant="caption" color="warning.main" sx={{ fontSize: '0.75rem' }}>
                                      Повернено: {item.returnedQuantity}
                                    </Typography>
                                  )}
                                </Box>
                              ) : (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                  <IconButton 
                                    size="medium"
                                    onClick={() => {
                                      if (item.quantity > 1) {
                                        updateSaleItem(item.id, { quantity: item.quantity - 1 });
                                      }
                                    }}
                                    sx={{ width: 36, height: 36 }}
                                  >
                                    <RemoveIcon fontSize="small" />
                                  </IconButton>
                                  <EditableNumber
                                    value={item.quantity}
                                    onChange={(newValue) => {
                                      const maxQuantity = item.partId && item.available !== undefined ? item.available : Infinity;
                                      if (newValue >= 1 && newValue <= maxQuantity) {
                                        updateSaleItem(item.id, { quantity: newValue });
                                      }
                                    }}
                                    min={1}
                                    max={item.partId && item.available !== undefined ? item.available : Infinity}
                                  />
                                  <IconButton
                                    size="medium"
                                    onClick={() => {
                                      const maxQuantity = item.partId && item.available !== undefined ? item.available : Infinity;
                                      if (item.quantity < maxQuantity) {
                                        updateSaleItem(item.id, { quantity: item.quantity + 1 });
                                      }
                                    }}
                                    disabled={!!(item.partId && item.available !== undefined && item.quantity >= item.available)}
                                    sx={{ width: 36, height: 36 }}
                                  >
                                    <AddIcon fontSize="small" />
                                  </IconButton>
                                </Box>
                              )}
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                              <Typography variant="body1" color="text.secondary" sx={{ fontSize: '0.9rem' }}>
                                Ціна:
                              </Typography>
                              <EditablePrice
                                value={item.price}
                                onChange={(newPrice) => {
                                  updateSaleItem(item.id, { price: newPrice });
                                }}
                                sx={{ minWidth: '100px' }}
                                selectedInvoiceData={selectedInvoiceData}
                                saleItems={saleItems}
                              />
                            </Box>
                          </Box>
                          
                          {/* % від продажу та сума % у $ */}
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                              <Typography variant="body1" color="text.secondary" sx={{ whiteSpace: 'nowrap', fontSize: '0.9rem' }}>
                                % від продажу:
                              </Typography>
                              <EditablePrice
                                value={item.pricePercent ?? 7}
                                itemForTooltip={item}
                                usdRate={usdRate}
                                originalUsdRate={originalUsdRate}
                                priceType="pricePercent"
                                selectedInvoiceData={selectedInvoiceData}
                                saleItems={saleItems}
                                onChange={(newPrice) => {
                                  updateSaleItem(item.id, { pricePercent: newPrice });
                                }}
                                showPercent={true}
                                sx={{ minWidth: '80px' }}
                              />
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                              <Typography variant="body1" color="text.secondary" sx={{ whiteSpace: 'nowrap', fontSize: '0.9rem' }}>
                                Сума % у $:
                              </Typography>
                              <Typography variant="body1" sx={{ fontWeight: 600, fontSize: '1rem' }}>
                                {(() => {
                                  const price1 = item.price1 ?? item.price ?? 0;
                                  const price2 = item.price2 ?? 0;
                                  const pricePercent = item.pricePercent ?? 7;
                                  const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                  const total = (price1 + price2) * (pricePercent / 100) * Math.max(0, effectiveQuantity);
                                  return total.toFixed(2);
                                })()}
                              </Typography>
                            </Box>
                          </Box>
                        </CardContent>
                      </Card>
                    ) : (
                      // Десктопна версія - рядок таблиці
                    <Box
                      key={item.id}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        p: 1.5,
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        '&:hover': { bgcolor: 'action.hover' }
                      }}
                    >
                      {/* Для виданих замовлень (completed або cancelled) показуємо кнопку повернення, для інших - видалення */}
                      {(editingSale?.status === 'completed' || editingSale?.status === 'cancelled') ? (
                        <Box sx={{ display: 'flex', gap: 0.5 }}>
                          <IconButton
                            size="small"
                            sx={{ 
                              width: '30px',
                              borderRadius: '50%'
                            }}
                            onClick={() => {
                              const newReturnedQuantity = Math.max(0, Math.min(item.quantity, (item.returnedQuantity || 0) + ((item.returnedQuantity || 0) < item.quantity ? 1 : -1)));
                              updateSaleItem(item.id, { returnedQuantity: newReturnedQuantity });
                            }}
                            color={(item.returnedQuantity || 0) > 0 ? "success" : "warning"}
                            disabled={(item.returnedQuantity || 0) >= item.quantity && (item.returnedQuantity || 0) === 0}
                            title={(item.returnedQuantity || 0) > 0 ? "Відмінити повернення" : "Повернути товар"}
                          >
                            {(item.returnedQuantity || 0) > 0 ? (
                              <AddIcon fontSize="small" />
                            ) : (
                              <RemoveIcon fontSize="small" />
                            )}
                          </IconButton>
                          {item.isReplacement ? (
                            <IconButton
                              size="small"
                              onClick={() => handleClearReplacement(item.id)}
                              color="primary"
                              title="Зняти позначення заміни"
                            >
                              <SwapHorizIcon fontSize="small" />
                            </IconButton>
                          ) : (
                            <IconButton
                              size="small"
                              onClick={() => openReplacementDialog(item)}
                              color="info"
                              title="Позначити як заміну"
                            >
                              <SwapHorizIcon fontSize="small" />
                            </IconButton>
                          )}
                        </Box>
                      ) : (
                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                        <IconButton
                          size="small"
                          sx={{ width: '40px', color: '#d32f2f' }}
                          onClick={() => {
                            removeSaleItem(item.id);
                          }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                        {item.isReplacement ? (
                          <IconButton
                            size="small"
                            onClick={() => handleClearReplacement(item.id)}
                            sx={{ color: '#0288d1' }}
                            title="Зняти позначення заміни"
                          >
                            <SwapHorizIcon fontSize="small" />
                          </IconButton>
                        ) : (
                          <IconButton
                            size="small"
                            onClick={() => openReplacementDialog(item)}
                            sx={{ color: '#0288d1' }}
                            title="Позначити як заміну"
                          >
                            <SwapHorizIcon fontSize="small" />
                          </IconButton>
                        )}
                      </Box>
                      )}
                      <Box sx={{ width: '35px', textAlign: 'center', fontSize: '0.75rem', color: 'text.secondary' }}>
                        {index + 1}
                      </Box>
                      <Box sx={{ width: '120px' }}>
                        <EditableText
                          value={item.brandModel || ''}
                          onChange={(newValue) => {
                            updateSaleItem(item.id, { brandModel: newValue });
                          }}
                          placeholder="Авто"
                          sx={{ width: '100%' }}
                        />
                      </Box>
                      <Box sx={{ width: '120px' }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            {item.itemNumber}
                          </Box>
                          {item.isReplacement && item.originalItemId && (
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                                заміна: {item.originalItemId}
                              </Typography>
                            </Box>
                          )}
                        </Box>
                      </Box>
                      <Box sx={{ flex: 2 }}>
                        <EditableText
                          value={item.name}
                          onChange={(newValue) => {
                            updateSaleItem(item.id, { name: newValue });
                          }}
                          placeholder="Назва товару"
                          sx={{ width: '100%' }}
                        />
                      </Box>
                      <Box sx={{ width: '120px' }}>
                        {/* Для виданих замовлень (completed або cancelled) показуємо тільки кількість, для інших - кнопки +/- */}
                        {(editingSale?.status === 'completed' || editingSale?.status === 'cancelled') ? (
                          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                            <Typography variant="body2" sx={{ textAlign: 'center' }}>
                              {item.quantity}
                            </Typography>
                            {(item.returnedQuantity || 0) > 0 && (
                              <Typography 
                                variant="caption" 
                                color="warning.main" 
                                sx={{ fontSize: '0.7rem' }}
                              >
                                Повернено: {item.returnedQuantity}
                              </Typography>
                            )}
                          </Box>
                        ) : (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <IconButton 
                            size="small"
                            onClick={() => {
                              if (item.quantity > 1) {
                                updateSaleItem(item.id, { quantity: item.quantity - 1 });
                              }
                            }}
                          >
                            <RemoveIcon fontSize="small" />
                          </IconButton>
                          <EditableNumber
                            value={item.quantity}
                            onChange={(newValue) => {
                              const maxQuantity = item.partId && item.available !== undefined ? item.available : Infinity;
                              if (newValue >= 1 && newValue <= maxQuantity) {
                                updateSaleItem(item.id, { quantity: newValue });
                              }
                            }}
                            min={1}
                            max={item.partId && item.available !== undefined ? item.available : Infinity}
                          />
                          <IconButton
                            size="small"
                            onClick={() => {
                              const maxQuantity = item.partId && item.available !== undefined ? item.available : Infinity;
                              if (item.quantity < maxQuantity) {
                                updateSaleItem(item.id, { quantity: item.quantity + 1 });
                              }
                            }}
                            disabled={!!(item.partId && item.available !== undefined && item.quantity >= item.available)}
                          >
                            <AddIcon fontSize="small" />
                          </IconButton>
                        </Box>
                        )}
                      </Box>
                        {/* Розділена колонка Ціна */}
                        <Box sx={{ 
                          display: 'flex', 
                          width: '520px'
                        }}>
                          {/* Ціна з підколонками Романа/Наша */}
                          <Box sx={{ 
                            flex: 1, 
                            p: 0.5,
                            borderRight: '1px solid',
                            borderColor: 'divider',
                            display: 'flex',
                            gap: 0.5
                          }}>
                            <Box sx={{ flex: 1, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <EditablePrice
                                value={item.price1 ?? item.price}
                                itemForTooltip={item}
                                usdRate={usdRate}
                                originalUsdRate={originalUsdRate}
                                priceType="price1"
                                selectedInvoiceData={selectedInvoiceData}
                                saleItems={saleItems}
                        onChange={(newPrice) => {
                          updateSaleItem(item.id, {
                            price1: newPrice,
                            price: item.price || newPrice,
                            pricePercent: item.pricePercent ?? 7
                          });
                        }}  
                                sx={{ width: '100%' }}
                      />
                    </Box>
                            <Box sx={{ 
                              width: '1px', 
                              bgcolor: 'divider',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}>
                              <IconButton
                                size="small"
                                onClick={() => {
                                  // Перемикаємо значення між price1 і price2 без зміни курсу
                                  const price1Value = item.price1 ?? item.price ?? 0;
                                  const price2Value = item.price2 ?? 0;

                                  // Отримуємо поточний прапорець ручного встановлення курсу
                                  const currentIsUsdRateManual = isUsdRateManual;

                                  markOrderDirty();
                                  updateSaleItem(item.id, {
                                    price1: price2Value,
                                    price2: price1Value,
                                    price: price2Value || item.price,
                                    pricePercent: item.pricePercent ?? 7
                                  });

                                  // Відновлюємо прапорець ручного встановлення курсу, щоб уникнути перерахунку
                                  setIsUsdRateManual(currentIsUsdRateManual);
                                }}
                                sx={{ 
                                  width: '16px', 
                                  height: '16px',
                                  mx: 0.5,
                                  color: 'text.secondary',
                                  '&:hover': {
                                    color: 'primary.main',
                                    backgroundColor: 'action.hover'
                                  }
                                }}
                                title="Перемістити ціну"
                              >
                                <SwapHorizIcon sx={{ fontSize: '14px' }} />
                              </IconButton>
                            </Box>
                            <Box sx={{ flex: 1, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <EditablePrice
                                value={item.price2 ?? 0}
                                itemForTooltip={item}
                                usdRate={usdRate}
                                originalUsdRate={originalUsdRate}
                                priceType="price2"
                                selectedInvoiceData={selectedInvoiceData}
                                saleItems={saleItems}
                                onChange={(newPrice) => {
                                  updateSaleItem(item.id, {
                                    price2: newPrice,
                                    pricePercent: item.pricePercent ?? 7
                                  });
                                }}
                                sx={{ width: '100%' }}
                              />
                </Box>
            </Box>
                          {/* Екстра */}
            <Box sx={{ 
                            width: '80px',
                            p: 0.5,
                            borderRight: '1px solid',
                            borderColor: 'divider',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}>
                            <EditablePrice
                              value={item.priceExtra ?? 0}
                              itemForTooltip={item}
                              usdRate={usdRate}
                              originalUsdRate={originalUsdRate}
                              priceType="priceExtra"
                              selectedInvoiceData={selectedInvoiceData}
                              saleItems={saleItems}
                              onChange={(newPrice) => {
                                updateSaleItem(item.id, {
                                  priceExtra: newPrice,
                                  isExtraManuallySet: newPrice === 0
                                });
                              }}
                              sx={{ width: '100%' }}
                            />
                          </Box>
                          {/* Екстра + */}
              <Box sx={{ 
                            width: '90px',
                            p: 0.5,
                            borderRight: '1px solid',
                            borderColor: 'divider',
                display: 'flex', 
                alignItems: 'center',
                            justifyContent: 'center'
                          }}>
                            <EditablePrice
                              value={item.priceExtraPlus ?? 0}
                              itemForTooltip={item}
                              usdRate={usdRate}
                              originalUsdRate={originalUsdRate}
                              priceType="priceExtraPlus"
                              selectedInvoiceData={selectedInvoiceData}
                              saleItems={saleItems}
                              onChange={(newPrice) => {
                                updateSaleItem(item.id, {
                                  priceExtraPlus: newPrice
                                });
                              }}
                              sx={{ width: '100%' }}
                            />
              </Box>
                          {/* % від продажу */}
                          <Box sx={{ 
                            width: '100px',
                            p: 0.5,
                            borderRight: '1px solid',
                            borderColor: 'divider',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}>
                            <EditablePrice
                              value={item.pricePercent ?? 7}
                              itemForTooltip={item}
                              usdRate={usdRate}
                              originalUsdRate={originalUsdRate}
                              priceType="pricePercent"
                              selectedInvoiceData={selectedInvoiceData}
                              saleItems={saleItems}
                              onChange={(newPrice) => {
                                updateSaleItem(item.id, { pricePercent: newPrice });
                              }}
                              showPercent={true}
                              sx={{ width: '100%' }}
                            />
                          </Box>
                          {/* Сума % від продажу в $ */}
                          <Box sx={{ 
                            width: '100px',
                            p: 0.5,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}>
                            <Tooltip 
                              title={
                                (() => {
                                  const price1 = item.price1 ?? item.price ?? 0;
                                  const price2 = item.price2 ?? 0;
                                  const priceExtra = item.priceExtra ?? 0;
                                  const pricePercent = item.pricePercent ?? 7;
                                  const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                  const percentTotalUSD = (price1 + price2) * (pricePercent / 100) * Math.max(0, effectiveQuantity);
                                  const extraTotalUSD = priceExtra * Math.max(0, effectiveQuantity);
                                  const combinedTotalUSD = percentTotalUSD + extraTotalUSD;
                                  
                                  return (
                                    <div style={{ textAlign: 'left', whiteSpace: 'pre-line' }}>
                                      <div><strong>Загальна з Екстра</strong></div>
                                      <div>${combinedTotalUSD.toFixed(2)}</div>
                                    </div>
                                  );
                                })()
                              } 
                              arrow 
                              placement="top"
                            >
                              <Typography variant="body2" sx={{ textAlign: 'center', fontWeight: 500, cursor: 'default' }}>
                                {(() => {
                                  const price1 = item.price1 ?? item.price ?? 0;
                                  const price2 = item.price2 ?? 0;
                                  const pricePercent = item.pricePercent ?? 7;
                                  const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                                  const total = (price1 + price2) * (pricePercent / 100) * Math.max(0, effectiveQuantity);
                                  return total.toFixed(2);
                                })()}
                              </Typography>
                            </Tooltip>
                          </Box>
                        </Box>
                      </Box>
                    )
                  ))}
                </Box>
              )}
            </Box>

            {/* Мобільний блок деталей - тільки на мобільних */}
            {isMobile && mobileTab === 'details' && (
              <Box sx={{ 
                p: 2, 
                overflowY: 'auto',
                maxHeight: 'calc(100vh - 150px)',
                WebkitOverflowScrolling: 'touch'
              }}>
                {/* Курс та Сума угоди */}
                <Card sx={{ mb: 2 }}>
                  <CardContent sx={{ p: 2 }}>
                    <Grid container spacing={2}>
                      <Grid item xs={6}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                          <Typography variant="caption" color="text.secondary">
                            Курс $
                          </Typography>
                          {formData.saleDate && (
                            <IconButton
                              size="small"
                              onClick={async () => {
                                if (formData.saleDate) {
                                  const rate = await fetchUsdRateByDate(formData.saleDate, false);
                                  if (isMountedRef.current) {
                                    setUsdRate(rate);
                                    setIsUsdRateManual(false);
                                    setUsdRateNeedsReview(false);
                                    markOrderDirty();
                                  }
                                  if (declaredValue && declaredValue > 0 && rate && rate > 0) {
                                    setSaleItems(prevItems => {
                                      const recalculated = recalculateExtra(prevItems, rate, declaredValue);
                                      return recalculated;
                                    });
                                  }
                                  showNotification(`Курс скинуто до ${rate || 'значення за замовчуванням'}`, 'info');
                                }
                              }}
                              sx={{ p: 0.25, '&:hover': { bgcolor: 'action.hover' } }}
                              title="Скинути курс до значення з бази даних"
                            >
                              <UndoIcon sx={{ fontSize: '0.875rem' }} />
                            </IconButton>
                          )}
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          {usdRateNeedsReview && (
                            <Tooltip title="Підтвердити, що курс перевірено для нової дати" arrow>
                              <IconButton
                                size="small"
                                color="warning"
                                onClick={() => setUsdRateNeedsReview(false)}
                                sx={{ p: 0.25 }}
                              >
                                <CheckCircleIcon sx={{ fontSize: '1rem' }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          <EditablePrice
                            value={usdRate || 0}
                            disabled={false}
                            highlightWarning={usdRateNeedsReview}
                            onChange={(newValue) => {
                              const roundedValue = Math.round(newValue * 100) / 100;
                              setUsdRate(roundedValue);
                              setIsUsdRateManual(true);
                              setUsdRateNeedsReview(false);
                              setIsOrderJustLoaded(false);
                              markOrderDirty();
                              setSaleItems(prevItems => {
                                const recalculated = recalculateExtra(prevItems, roundedValue, declaredValue);
                                return recalculated;
                              });
                            }}
                            selectedInvoiceData={selectedInvoiceData}
                            saleItems={saleItems}
                            highlightError={isUsdRateBelowDateRate}
                            sx={{ flex: 1, fontSize: '1.25rem', fontWeight: 600 }}
                          />
                          <Typography variant="h6" sx={{ fontWeight: 600 }}>
                            грн
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={6}>
                        <Typography variant="caption" color="text.secondary">
                          Сума угоди (грн)
                        </Typography>
                        <EditablePrice
                          value={declaredValue || 0}
                          disabled={false}
                          onChange={(newValue) => {
                            const roundedValue = Math.round(newValue);
                            const hasInvoices = selectedInvoiceData.length > 0;
                            const totalAmountForRate = saleItems.reduce((sum, item) => {
                              const price1 = item.price1 ?? item.price ?? 0;
                              const price2 = item.price2 ?? 0;
                              const priceExtra = item.priceExtra ?? 0;
                              const priceExtraPlus = item.priceExtraPlus ?? 0;
                              const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                              return sum + ((price1 + price2 + priceExtra + priceExtraPlus) * Math.max(0, effectiveQuantity));
                            }, 0);
                            const rateFromDeclaredValue = !hasInvoices && totalAmountForRate > 0 && roundedValue > 0
                              ? Math.round((roundedValue / totalAmountForRate) * 100) / 100
                              : null;

                            setDeclaredValue(roundedValue);
                            setIsDeclaredValueManual(true);
                            markOrderDirty();

                            if (rateFromDeclaredValue && rateFromDeclaredValue > 0) {
                              setUsdRate(rateFromDeclaredValue);
                              setIsUsdRateManual(true);
                              setIsOrderJustLoaded(false);
                            }

                            // Recalculate Extra using the derived rate when there are no invoices.
                            const rateToUse = rateFromDeclaredValue ?? usdRate;
                            if (rateToUse && rateToUse > 0 && roundedValue > 0) {
                              setSaleItems(prevItems => {
                                const recalculated = recalculateExtra(prevItems, rateToUse, roundedValue);
                                return recalculated;
                              });
                            } else if (roundedValue === 0) {
                              // If the order amount becomes 0, set Extra to 0.
                              setSaleItems(prev => prev.map(item => ({
                                ...item,
                                priceExtra: 0
                              })));
                            }
                          }}
                          sx={{ fontSize: '1.25rem', fontWeight: 600 }}
                        />
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>

                {/* Клієнт */}
                <Card sx={{ mb: 2 }}>
                  <CardContent sx={{ p: 2 }}>
                    <TextField
                      fullWidth
                      label="Клієнт"
                      value={formData.customerName}
                      onChange={(e) => {
                        setFormData({ ...formData, customerName: e.target.value });
                        markOrderDirty();
                      }}
                      size="small"
                      sx={{ mb: 2 }}
                    />
                    <TextField
                      fullWidth
                      label="Телефон"
                      value={formData.customerPhone}
                      onChange={(e) => {
                        setFormData({ ...formData, customerPhone: e.target.value });
                        markOrderDirty();
                      }}
                      size="small"
                      sx={{ mb: 2 }}
                    />
                    <TextField
                      fullWidth
                      label="Email"
                      value={formData.customerEmail}
                      onChange={(e) => {
                        setFormData({ ...formData, customerEmail: e.target.value });
                        markOrderDirty();
                      }}
                      size="small"
                    />
                  </CardContent>
                </Card>

                {/* Спосіб доставки */}
                <Card sx={{ mb: 2 }}>
                  <CardContent sx={{ p: 2 }}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Спосіб доставки</InputLabel>
                      <Select
                        value={deliveryMethod}
                        onChange={(e) => {
                          setDeliveryMethod(e.target.value);
                          markOrderDirty();
                        }}
                        label="Спосіб доставки"
                      >
                        <MenuItem value="">Не вибрано</MenuItem>
                        <MenuItem value="nova-poshta">Нова Пошта</MenuItem>
                        <MenuItem value="self-pickup">Самовивіз</MenuItem>
                      </Select>
                    </FormControl>
                  </CardContent>
                </Card>

                {/* Дата та Відповідальний */}
                <Card sx={{ mb: 2 }}>
                  <CardContent sx={{ p: 2 }}>
                    <TextField
                      fullWidth
                      label="Дата"
                      type="date"
                      value={formData.saleDate}
                      inputRef={saleDateMobileInputRef}
                      onChange={async (e) => {
                        const newDate = e.target.value;
                        if (newDate !== formData.saleDate) {
                          setFormData({ ...formData, saleDate: newDate });
                          markOrderDirty();
                        }

                        // Ручний курс не перезаписується при зміні дати — лише показуємо попередження
                        if (newDate && isUsdRateManual) {
                          setUsdRateNeedsReview(true);
                        } else if (newDate) {
                          const rate = await fetchUsdRateByDate(newDate, true);
                          if (isMountedRef.current) {
                            setUsdRate(rate);
                            setIsUsdRateManual(false);
                            setUsdRateNeedsReview(false);
                          }
                        }
                      }}
                      size="small"
                      sx={{ mb: 2 }}
                      InputLabelProps={{ shrink: true }}
                      InputProps={{
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              size="small"
                              onClick={() => openDatePicker(saleDateMobileInputRef.current)}
                              edge="end"
                            >
                              <CalendarTodayIcon fontSize="small" />
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                    />
                    <FormControl fullWidth size="small">
                      <InputLabel>Відповідальний</InputLabel>
                      <Select
                        value={responsibleUserId}
                        onChange={(e) => {
                          setResponsibleUserId(e.target.value);
                          markOrderDirty();
                        }}
                        label="Відповідальний"
                      >
                        <MenuItem value="">Не вибрано</MenuItem>
                        {managerUsers.map((user) => (
                          <MenuItem key={user._id} value={user._id}>
                            {user.name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </CardContent>
                </Card>

                {/* Коментар */}
                <Card sx={{ mb: 2 }}>
                  <CardContent sx={{ p: 2 }}>
                    <TextField
                      fullWidth
                      label="Коментар до угоди"
                      multiline
                      rows={4}
                      value={formData.notes}
                      onChange={(e) => {
                        setFormData({ ...formData, notes: e.target.value });
                        markOrderDirty();
                      }}
                      size="small"
                    />
                  </CardContent>
                </Card>
              </Box>
            )}

            {/* Мобільний блок оплати - тільки на мобільних */}
            {isMobile && mobileTab === 'payment' && (
              <Box sx={{ 
                p: 2, 
                overflowY: 'auto',
                maxHeight: 'calc(100vh - 150px)',
                WebkitOverflowScrolling: 'touch'
              }}>
                {/* Суми */}
                <Card sx={{ mb: 2 }}>
                  <CardContent sx={{ p: 2 }}>
                    <Grid container spacing={2}>
                      <Grid item xs={4}>
                        <Typography variant="caption" color="text.secondary">
                          Сума угоди
                        </Typography>
                        <Typography variant="h6">
                          ${totalAmount.toFixed(2)}
                        </Typography>
                      </Grid>
                      <Grid item xs={4}>
                        <Typography variant="caption" color="text.secondary">
                          Повернено
                        </Typography>
                        <Typography variant="h6">
                          ${saleItems.reduce((sum, item) => {
                            const returnedQty = item.returnedQuantity || 0;
                            const price1 = item.price1 ?? item.price ?? 0;
                            const price2 = item.price2 ?? 0;
                            return sum + returnedQty * (price1 + price2);
                          }, 0).toFixed(2)}
                        </Typography>
                      </Grid>
                      <Grid item xs={4}>
                        <Typography variant="caption" color="text.secondary">
                          Оплачено
                        </Typography>
                        <Typography variant="h6">
                          ${isPaid && paymentInfo ? Math.max(0, totalAmount).toFixed(2) : '0.00'}
                        </Typography>
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>

                {/* Кнопка оплати */}
                <Button
                  variant="outlined"
                  fullWidth
                  sx={{ mb: 2 }}
                  onClick={() => {
                    if (isPaid) {
                      setIsPaid(false);
                      setPaymentInfo(null);
                      setFormData(prev => ({ ...prev, paymentMethod: '' }));
                      markOrderDirty();
                      showNotification('Оплату повернено', 'success');
                      // Скидаємо прапорець ініціації оплати при поверненні
                      isPaymentDialogInitiatedRef.current = false;
                    } else {
                      isPaymentDialogInitiatedRef.current = true;
                      resetPaymentDialogFields();
                      setPaymentDialogOpen(true);
                    }
                  }}
                  disabled={false}
                  color={isPaid ? 'error' : 'primary'}
                >
                  {isPaid ? 'Повернути оплату' : 'Внести оплату'}
                </Button>

                {/* Деталі оплати */}
                {isPaid && paymentInfo && (
                  <Card sx={{ mb: 2 }}>
                    <CardContent sx={{ p: 2 }}>
                      <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600 }}>
                        Деталі оплати
                      </Typography>
                      {paymentInfo.types.includes('cash') && (
                        <Box sx={{ mb: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            Готівка
                          </Typography>
                          <Typography variant="body2">
                            {((paymentInfo.cashAmountUAH || 0) > 0 ? `${paymentInfo.cashAmountUAH?.toFixed(2) || 0} грн` : '') +
                             ((paymentInfo.cashAmountUSD || 0) > 0 ? ((paymentInfo.cashAmountUAH || 0) > 0 ? ' + ' : '') + `$${paymentInfo.cashAmountUSD?.toFixed(2) || 0}` : '')}
                          </Typography>
                        </Box>
                      )}
                      {paymentInfo.types.includes('transfer') && (
                        <Box sx={{ mb: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            Переказ
                          </Typography>
                          <Typography variant="body2">
                            {paymentInfo.transferAmount?.toFixed(2) || 0} грн
                          </Typography>
                        </Box>
                      )}
                      {paymentInfo.types.includes('fop') && (
                        <Box sx={{ mb: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            ФОП
                          </Typography>
                          <Typography variant="body2">
                            {paymentInfo.fopSenderName || 'Невідомий'}
                            {(paymentInfo.fopAmount || 0) > 0 ? ` — ${paymentInfo.fopAmount?.toFixed(2)} грн` : ''}
                          </Typography>
                        </Box>
                      )}
                      {paymentInfo.types.includes('cod') && (
                        <Box sx={{ mb: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            Накладений платіж
                          </Typography>
                          <Typography variant="body2">
                            ${paymentInfo.controlAmount?.toFixed(2) || 0}
                          </Typography>
                        </Box>
                      )}
                      {paymentInfo.types.includes('noPayment') && (
                        <Box sx={{ mb: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            Оплата
                          </Typography>
                          <Typography variant="body2">
                            Без оплати
                          </Typography>
                        </Box>
                      )}
                    </CardContent>
                  </Card>
                )}
              </Box>
            )}
          </Box>
        </Box>
      </Dialog>

      {/* Діалог додавання товару */}
      <Dialog
        open={addItemDialogOpen}
        onClose={(event, reason) => {
          // Забороняємо закриття при кліку поза межами
          if (reason === 'backdropClick') {
            return;
          }
          setAddItemDialogOpen(false);
        }}
        maxWidth={false}
        fullWidth
        PaperProps={{
          sx: {
            width: { xs: '100vw', sm: '95%', md: '90%', lg: '85%' },
            maxWidth: { xs: '100vw', sm: '700px', md: '800px', lg: '900px' },
            height: { xs: '100dvh', sm: '90vh', md: '85vh' },
            maxHeight: { xs: '100dvh', sm: '90vh', md: '700px' },
            m: { xs: 0, sm: 2 },
            borderRadius: { xs: 0, sm: 1 }
          }
        }}
      >
          <AddItemToSaleDialog
            key={addItemDialogKey}
            existingItems={saleItems}
            onAdd={(items) => {
              // Якщо це заміна, обробляємо через handleAddReplacementItem
              if (replacementItem) {
                handleAddReplacementItem(items);
                return true;
              }

              // Може бути один товар або масив товарів
              const itemsToAdd = Array.isArray(items) ? items : [items];

              // Перевіряємо доступну кількість перед додаванням (тільки для товарів з partId)
              const itemsWithInsufficientQuantity = itemsToAdd.filter((item: { partId?: string; itemNumber: string; name: string; quantity?: number; available?: number }) => {
                if (item.partId && item.available !== undefined && item.quantity && item.quantity > item.available) {
                  return true;
                }
                return false;
              });

              if (itemsWithInsufficientQuantity.length > 0) {
                const itemNames = itemsWithInsufficientQuantity.map(item => item.name || item.itemNumber).join(', ');
                alert(`Недостатня кількість на складі для: ${itemNames}`);
                return false;
              }

              let addedCount = 0;
              setSaleItems(prev => {
                const existingPartIds = new Set(prev.map(item => item.partId).filter(Boolean));
                const existingItemNumbers = new Set(prev.map(item => item.itemNumber));

                const newItems = itemsToAdd
                  .filter((item: { partId?: string; itemNumber: string; name: string; brandModel?: string; donorNumber?: string; quantity?: number; price?: number; available?: number }) => {
                    if (item.partId && existingPartIds.has(item.partId)) {
                      return false;
                    }
                    if (existingItemNumbers.has(item.itemNumber)) {
                      return false;
                    }
                    return true;
                  })
                  .map((item: { partId?: string; itemNumber: string; name: string; brandModel?: string; donorNumber?: string; quantity?: number; price?: number; available?: number }, index) => {
                    const itemPrice = item.price || 0;
                    const uniqueId = `${generateStableId('sale-item')}-${Date.now()}-${index}`;
                    // Товар без донора → ціна в колонку #2 (Наша), з донором → в #1 (Романа)
                    const hasDonor = !!(item.donorNumber && String(item.donorNumber).trim() !== '');
                    return {
                      id: uniqueId,
                      partId: item.partId,
                      itemNumber: item.itemNumber,
                      name: item.name,
                      brandModel: item.brandModel || '',
                      quantity: item.quantity || 1,
                      price: itemPrice,
                      price1: hasDonor ? itemPrice : 0,
                      price2: hasDonor ? 0 : itemPrice,
                      pricePercent: 7,
                      available: item.available
                    };
                  });

                addedCount = newItems.length;
                if (newItems.length === 0) {
                  return prev;
                }

                return [...prev, ...newItems];
              });

              if (addedCount === 0) {
                showNotification('Товар вже додано до замовлення', 'warning');
                return false;
              }

              if (addedCount < itemsToAdd.length) {
                showNotification('Частину товарів пропущено — вже в замовленні', 'warning');
              }

              markOrderDirty();
              // Закриваємо діалог тільки якщо це не заміна
              if (!replacementItem) {
                setAddItemDialogOpen(false);
              }
              return true;
            }}
            onClose={() => setAddItemDialogOpen(false)}
            onCloseDialog={() => setAddItemDialogOpen(false)}
          />
      </Dialog>

      {/* Діалог розпізнавання запчастин */}
      <PartRecognitionDialog
        open={partRecognitionDialogOpen}
        onClose={() => setPartRecognitionDialogOpen(false)}
        existingSaleItems={saleItems}
        usdRate={usdRate}
        onAddRecognized={(items) => {
          // Обчислюємо загальну суму в грн з priceInUAH
          const totalUAHFromRecognition = items.reduce((sum, item) => {
            return sum + (item.priceInUAH || 0);
          }, 0);
          
          const newItems = items.map((item, index) => {
            const uniqueId = `${generateStableId('sale-item')}-${Date.now()}-${index}`;
            return {
              id: uniqueId,
              partId: item.partId, // Додаємо partId для запчастин з бази
              itemNumber: item.itemNumber,
              name: item.name,
              brandModel: item.brandModel || '', // Використовуємо brandModel з запчастини
              quantity: item.quantity,
              price: item.price,
              price1: item.price,
              pricePercent: 7,
              available: item.available // Додаємо інформацію про доступну кількість
            };
          });

          setSaleItems(prev => [...prev, ...newItems]);
          
          // Якщо є сума в грн від розпізнавання, оновлюємо Сума угоди (грн)
          if (totalUAHFromRecognition > 0) {
            setDeclaredValue(totalUAHFromRecognition);
            setIsDeclaredValueManual(true); // Позначаємо як ручне встановлення
          }
          
          markOrderDirty();
          showNotification(`Додано ${newItems.length} запчастин${totalUAHFromRecognition > 0 ? `, сумою ${totalUAHFromRecognition} грн` : ''}`, 'success');
        }}
      />

      {/* Діалог вибору накладної */}
      <Dialog
        open={invoiceDialogOpen}
        onClose={(event, reason) => {
          // Якщо закриваємо діалог без вибору для заміни - скидаємо флаг
          if (isSelectingReplacementInvoice) {
            setIsSelectingReplacementInvoice(false);
            isSelectingReplacementInvoiceRef.current = false;
            setReplacementItem(null);
          }
          // Забороняємо закриття при кліку поза межами вікна
          if (reason === 'backdropClick') {
            return;
          }
          setInvoiceDialogOpen(false);
          // Очищаємо тимчасовий стан при закритті
          setTempSelectedInvoices(new Set());
          setTempSelectedInvoiceData([]);
        }}
        maxWidth={false}
        fullWidth
        PaperProps={{
          sx: {
            width: { xs: '100vw', sm: '95%', md: '90%', lg: '85%' },
            maxWidth: '1600px',
            height: { xs: '100dvh', sm: '90vh', md: '85vh' },
            maxHeight: { xs: '100dvh', sm: '90vh', md: '900px' },
            m: { xs: 0, sm: 2 },
            borderRadius: { xs: 0, sm: 1 }
          }
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6" component="span">
              {isSelectingReplacementInvoice ? 'Вибір накладної для товару-заміни' : 'Вибір накладної'}
            </Typography>
            {isSelectingReplacementInvoice && (
              <Typography variant="caption" color="info.main" sx={{ mr: 2 }}>
                {replacementItem
                  ? `Товар: ${replacementItem.itemNumber} → Замінює: ${replacementItem.originalItemId}`
                  : 'Вибір накладної для замін'}
              </Typography>
            )}
            <IconButton
              onClick={() => {
                setIsSelectingReplacementInvoice(false);
                isSelectingReplacementInvoiceRef.current = false;
                setReplacementItem(null);
                setInvoiceDialogOpen(false);
                setTempSelectedInvoices(new Set());
                setTempSelectedInvoiceData([]);
              }}
              size="small"
            >
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ 
          p: 0, 
          display: 'flex', 
          flexDirection: { xs: 'column', md: 'row' },
          height: '100%', 
          overflow: 'hidden' 
        }}>
          {/* Ліва панель з фільтрами */}
          <Box sx={{
            width: { xs: '100%', md: '280px' },
            minWidth: { xs: '100%', md: '280px' },
            borderRight: { xs: 'none', md: '1px solid' },
            borderBottom: { xs: '1px solid', md: 'none' },
            borderColor: 'divider',
            p: { xs: 1, md: 2 },
            display: 'flex',
            flexDirection: 'column',
            bgcolor: { xs: 'transparent', md: 'background.paper' },
            maxHeight: { xs: '40%', md: '100%' },
            overflow: 'hidden'
          }}>
            <Box sx={{ overflowY: 'auto', flex: 1 }}>
            <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600 }}>
              Швидкі фільтри
            </Typography>
            
            {/* Фільтр по даті */}
            <TextField
              fullWidth
              label="Дата"
              type="date"
              value={invoiceDateFilter}
              inputRef={invoiceDateFilterRef}
              onChange={(e) => {
                autoInvoiceDateFilterRef.current = '';
                setInvoiceDateFilter(e.target.value);
              }}
              size="small"
              InputLabelProps={{
                shrink: true,
              }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end" sx={{ display: 'flex', gap: 0.5 }}>
                    {invoiceDateFilter && (
                      <IconButton
                        size="small"
                        onClick={() => setInvoiceDateFilter('')}
                        sx={{ mr: -0.5 }}
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    )}
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 2 }}
            />

            {/* Фільтр по номеру накладної */}
            <TextField
              fullWidth
              label="Номер накладної"
              value={invoiceNumberFilter}
              onChange={(e) => {
                // Тільки цифри
                const value = e.target.value.replace(/\D/g, '');
                setInvoiceNumberFilter(value);
              }}
              size="small"
              InputProps={{
                endAdornment: invoiceNumberFilter && (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setInvoiceNumberFilter('')}
                    >
                      <ClearIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 2 }}
            />

            {/* Фільтр по телефону */}
            <TextField
              fullWidth
              label="Телефон"
              value={invoicePhoneFilter}
              onChange={(e) => setInvoicePhoneFilter(e.target.value)}
              size="small"
              InputProps={{
                endAdornment: invoicePhoneFilter && (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setInvoicePhoneFilter('')}
                    >
                      <ClearIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 2 }}
            />

            {/* Фільтр по отримувачу */}
            <TextField
              fullWidth
              label="Отримувач"
              value={invoiceRecipientFilter}
              onChange={(e) => setInvoiceRecipientFilter(e.target.value)}
              size="small"
              InputProps={{
                endAdornment: invoiceRecipientFilter && (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setInvoiceRecipientFilter('')}
                    >
                      <ClearIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 2 }}
            />

            {/* Режим відображення накладних */}
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
              Режим відображення
            </Typography>
            <FormControl component="fieldset" sx={{ mb: 2 }}>
              <RadioGroup
                value={invoiceArchiveFilter}
                onChange={(e) => setInvoiceArchiveFilter(e.target.value as 'active' | 'archived' | 'all')}
              >
                <FormControlLabel
                  value="active"
                  control={<Radio size="small" />}
                  label="Активні"
                />
                <FormControlLabel
                  value="archived"
                  control={<Radio size="small" />}
                  label="Архівні"
                />
                <FormControlLabel
                  value="all"
                  control={<Radio size="small" />}
                  label="Всі"
                />
              </RadioGroup>
            </FormControl>
            </Box>

            {/* Кнопка ОК та інформація про вибір - знизу */}
            {tempSelectedInvoices.size > 0 && (
              <Box sx={{ pt: 2, borderTop: '1px solid', borderColor: 'divider', flexShrink: 0 }}>
                <Button
                  variant="contained"
                  fullWidth
                  onClick={() => {
                    // Перевіряємо, чи вже є додані накладні (для заміни завжди йдемо в else-гілку)
                    const isFirstInvoice = selectedInvoiceData.length === 0 && !isSelectingReplacementInvoice;
                    
                    if (isFirstInvoice) {
                      // Якщо це перша накладна - додаємо всі вибрані без перевірки
                      setSelectedInvoiceData(tempSelectedInvoiceData);
                      setSelectedInvoices(new Set(tempSelectedInvoiceData.map(inv => inv._id)));
                      
                      // Встановлюємо оголошену вартість з першої накладної, якщо вона є
                      const firstInvoice = tempSelectedInvoiceData[0];
                      if (firstInvoice && firstInvoice.announcedPrice !== undefined && firstInvoice.announcedPrice !== null && firstInvoice.announcedPrice > 0) {
                        const roundedValue = Math.round(firstInvoice.announcedPrice);
                        setDeclaredValue(roundedValue);
                        setIsDeclaredValueManual(true);
                        
                        // Якщо спосіб доставки не встановлений, встановлюємо 'nova-poshta'
                        if (!deliveryMethod || deliveryMethod === '') {
                          setDeliveryMethod('nova-poshta');
                        }
                        
                        // Розраховуємо курс, якщо є сума угоди
                        const sum1 = saleItems.reduce((sum, item) => {
                          const price1 = item.price1 ?? item.price ?? 0;
                          const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                          return sum + (price1 * Math.max(0, effectiveQuantity));
                        }, 0);
                        const sum2 = saleItems.reduce((sum, item) => {
                          const price2 = item.price2 ?? 0;
                          const effectiveQuantity = (item.quantity || 1) - (item.returnedQuantity || 0);
                          return sum + (price2 * Math.max(0, effectiveQuantity));
                        }, 0);
                        const totalSum = sum1 + sum2;
                        
                        if (totalSum > 0) {
                          const calculatedRate = roundedValue / totalSum;
                          const roundedRate = Math.round(calculatedRate * 100) / 100;
                          setUsdRate(roundedRate);
                          setIsUsdRateManual(false);
                          setUsdRateNeedsReview(false);
                        }
                      }
                    } else {
                      // Якщо вже є накладні - перевіряємо телефон та дату для всіх нових накладних
                      const firstInvoice = selectedInvoiceData[0];
                      const firstPhone = firstInvoice?.recipientPhone?.replace(/\D/g, '') || '';
                      const firstDate = firstInvoice?.dateCreated || firstInvoice?.createdAt || '';
                      const normalizeDate = (dateStr: string) => {
                        if (!dateStr) return '';
                        const date = new Date(dateStr);
                        return date.toISOString().split('T')[0];
                      };
                      const firstDateNormalized = normalizeDate(firstDate);

                      // Перевіряємо всі нові накладні (крім випадку заміни)
                      for (const invoice of tempSelectedInvoiceData) {
                        const newPhone = invoice.recipientPhone?.replace(/\D/g, '') || '';
                        const newDate = invoice.dateCreated || invoice.createdAt || '';
                        const newDateNormalized = normalizeDate(newDate);

                        if (firstPhone && newPhone && firstPhone !== newPhone) {
                          showNotification('Накладні повинні мати однаковий номер телефону', 'error');
                          return;
                        }

                        // Пропускаємо перевірку дати для вибору накладної для товару-заміни
                        if (!isSelectingReplacementInvoice) {
                          if (firstDateNormalized && newDateNormalized && firstDateNormalized !== newDateNormalized) {
                            showNotification('Накладні повинні мати однакову дату відправки', 'error');
                            return;
                          }
                        }
                      }
                      // Якщо вибираємо накладну для товару-заміни
                      if (isSelectingReplacementInvoice && tempSelectedInvoiceData.length > 0) {
                        const invoice = tempSelectedInvoiceData[0];

                        // Якщо обрано конкретний товар - прив'язуємо тільки до нього
                        if (replacementItem) {
                          // Перевіряємо, чи ця накладна вже прив'язана до іншого товару-заміни
                          const isAlreadyUsedByOther = saleItems.some(item =>
                            item.id !== replacementItem.id &&
                            item.replacementInvoiceId === invoice._id
                          );

                          if (isAlreadyUsedByOther) {
                            showNotification('Ця накладна вже використана для іншого товару-заміни', 'error');
                            setIsSelectingReplacementInvoice(false);
                            isSelectingReplacementInvoiceRef.current = false;
                            setReplacementItem(null);
                            // Очищаємо тимчасовий стан та закриваємо діалог
                            setTempSelectedInvoices(new Set());
                            setTempSelectedInvoiceData([]);
                            setInvoiceDialogOpen(false);
                            return;
                          }

                          // Додаємо накладну до загального списку замовлення
                          setSelectedInvoiceData(prev => [...prev, invoice]);
                          setSelectedInvoices(prev => new Set([...prev, invoice._id]));
                          // Прив'язуємо накладну до товару-заміни
                          updateSaleItem(replacementItem.id, {
                            replacementInvoiceId: invoice._id
                          });
                          showNotification(`Накладну ${invoice.documentNumber} додано до товару-заміни`, 'success');
                        } else {
                          // Якщо товар не обрано - прив'язуємо до всіх товарів-замін без відправки
                          const itemsWithoutInvoice = saleItems.filter(item =>
                            item.isReplacement && item.originalItemId && !item.replacementInvoiceId
                          );

                          if (itemsWithoutInvoice.length === 0) {
                            showNotification('Немає товарів-замін без відправки', 'error');
                            setIsSelectingReplacementInvoice(false);
                            isSelectingReplacementInvoiceRef.current = false;
                            setReplacementItem(null);
                            // Очищаємо тимчасовий стан та закриваємо діалог
                            setTempSelectedInvoices(new Set());
                            setTempSelectedInvoiceData([]);
                            setInvoiceDialogOpen(false);
                            return;
                          }

                          // Додаємо накладну до загального списку замовлення
                          setSelectedInvoiceData(prev => [...prev, invoice]);
                          setSelectedInvoices(prev => new Set([...prev, invoice._id]));

                          // Прив'язуємо накладну до всіх товарів-замін
                          itemsWithoutInvoice.forEach(item => {
                            updateSaleItem(item.id, {
                              replacementInvoiceId: invoice._id
                            });
                          });

                          showNotification(`Накладну ${invoice.documentNumber} додано до ${itemsWithoutInvoice.length} товарів-замін`, 'success');
                        }

                        setIsSelectingReplacementInvoice(false);
                        isSelectingReplacementInvoiceRef.current = false;
                        setReplacementItem(null);
                        // Очищаємо тимчасовий стан та закриваємо діалог
                        setTempSelectedInvoices(new Set());
                        setTempSelectedInvoiceData([]);
                        setInvoiceDialogOpen(false);
                        return;
                      }

                      // Якщо всі перевірки пройшли - додаємо всі накладні до замовлення
                      setSelectedInvoiceData(prev => [...prev, ...tempSelectedInvoiceData]);
                        setSelectedInvoices(prev => new Set([...prev, ...tempSelectedInvoiceData.map(inv => inv._id)]));

                        // Перераховуємо загальну оголошену вартість
                        const totalAnnouncedPrice = [...selectedInvoiceData, ...tempSelectedInvoiceData].reduce((sum: number, invoice: any) => {
                          return sum + (invoice.announcedPrice || 0);
                        }, 0);

                        if (totalAnnouncedPrice > 0) {
                          const roundedValue = Math.round(totalAnnouncedPrice);
                          setDeclaredValue(roundedValue);
                          setIsDeclaredValueManual(true);

                          if (formData.saleDate) {
                            fetchUsdRateByDate(formData.saleDate);
                          }
                        }

                        showNotification(`Додано ${tempSelectedInvoiceData.length} накладних до угоди`, 'success');
                      }

                    // Очищаємо тимчасовий стан та закриваємо діалог
                    setTempSelectedInvoices(new Set());
                    setTempSelectedInvoiceData([]);
                    setInvoiceDialogOpen(false);
                  }}
                  sx={{ mb: 1 }}
                >
                  ОК
                </Button>
                <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
                  Вибрано: {tempSelectedInvoices.size}
                </Typography>
              </Box>
            )}
            </Box>

          {/* Права панель з таблицею */}
          <Box sx={{ 
            flex: 1, 
            display: 'flex', 
            flexDirection: 'column',
            overflow: 'hidden',
            minHeight: { xs: '60%', md: 'auto' },
            p: { xs: 1, md: 0 }
          }}>
            {(() => {
              // Перевіряємо, чи введений номер накладної вже доданий до замовлення
              let matchingInvoicesWarning = null;
              let hasMatchingInvoice = false;
              let matchingInvoices: Array<{_id: string; documentNumber: string; recipientFullName?: string; recipientPhone?: string}> = [];
              
              // Перевіряємо тільки якщо є фільтр і це не вибір для заміни
              if (invoiceNumberFilter && invoiceNumberFilter.trim().length > 0 && !isSelectingReplacementInvoice) {
                // Нормалізуємо номер фільтра (тільки цифри)
                const filterDigits = invoiceNumberFilter.replace(/\D/g, '').trim();

                // Перевіряємо, чи є додані накладні
                if (filterDigits && selectedInvoiceData && Array.isArray(selectedInvoiceData) && selectedInvoiceData.length > 0) {
                  // Шукаємо накладні, які вже додані
                  matchingInvoices = selectedInvoiceData.filter(inv => {
                    if (!inv || !inv.documentNumber) return false;
                    // Нормалізуємо номер накладної (тільки цифри)
                    const invoiceDigits = String(inv.documentNumber).replace(/\D/g, '').trim();
                    // Перевіряємо точний збіг нормалізованих номерів або точний збіг оригінальних
                    const exactMatch = invoiceDigits === filterDigits;
                    const originalMatch = String(inv.documentNumber) === invoiceNumberFilter || String(inv.documentNumber) === filterDigits;
                    return exactMatch || originalMatch;
                  });

                  hasMatchingInvoice = matchingInvoices.length > 0;

                  if (hasMatchingInvoice) {
                    matchingInvoicesWarning = (
                      <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                        <Alert severity="warning">
                          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                            Накладна {invoiceNumberFilter} вже додана до замовлення
                          </Typography>
                          {matchingInvoices.map((invoice) => (
                            <Typography key={invoice._id} variant="body2" sx={{ ml: 1 }}>
                              • {invoice.documentNumber} - {invoice.recipientFullName || 'Без імені'} {invoice.recipientPhone && `(${invoice.recipientPhone})`}
                            </Typography>
                          ))}
                        </Alert>
                      </Box>
                    );
                  }
                }
              }
              
              return (
                <>
                  {loadingShipments ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1 }}>
                      <CircularProgress />
                    </Box>
                  ) : (
                    <>
                      {matchingInvoicesWarning}
                      {shipments.length === 0 ? (
                        <Box sx={{ p: 3 }}>
                          {(() => {
                            // Перевіряємо, чи накладна вже додана до поточного замовлення
                            if (invoiceNumberFilter && invoiceNumberFilter.trim().length > 0 && selectedInvoiceData && selectedInvoiceData.length > 0 && !hasMatchingInvoice) {
                              const filterDigits = invoiceNumberFilter.replace(/\D/g, '').trim();
                              const localMatchingInvoices = selectedInvoiceData.filter(inv => {
                                if (!inv || !inv.documentNumber) return false;
                                const invoiceDigits = String(inv.documentNumber).replace(/\D/g, '').trim();
                                return invoiceDigits === filterDigits || String(inv.documentNumber) === invoiceNumberFilter || String(inv.documentNumber) === filterDigits;
                              });
                              
                              if (localMatchingInvoices.length > 0) {
                                return (
                                  <Alert severity="warning">
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                                      Накладна {invoiceNumberFilter} вже додана до замовлення
                                    </Typography>
                                    {localMatchingInvoices.map((invoice) => (
                                      <Typography key={invoice._id} variant="body2" sx={{ ml: 1 }}>
                                        • {invoice.documentNumber} - {invoice.recipientFullName || 'Без імені'} {invoice.recipientPhone && `(${invoice.recipientPhone})`}
                                      </Typography>
                                    ))}
                                  </Alert>
                                );
                              }
                            }
                            
                            // Перевіряємо, чи накладна вже додана до іншого замовлення або в архіві
                            if (foundInvoiceInOtherSale) {
                              if (foundInvoiceInOtherSale.saleNumber) {
                                // Накладна додана до замовлення
                                return (
                                  <Alert severity="warning">
                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                      Накладна {foundInvoiceInOtherSale.documentNumber} вже додана до замовлення {foundInvoiceInOtherSale.saleNumber ? foundInvoiceInOtherSale.saleNumber.replace(/^#/, '') : '(без номера)'}
                                      {foundInvoiceInOtherSale.isArchived && ' (в архіві)'}
                                    </Typography>
                                  </Alert>
                                );
                              } else if (foundInvoiceInOtherSale.wrongArchiveMode === 'archived' || foundInvoiceInOtherSale.isArchived) {
                                return (
                                  <Alert severity="info">
                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                      {foundInvoiceInOtherSale.documentNumber !== 'знайдено'
                                        ? `Накладна ${foundInvoiceInOtherSale.documentNumber} знаходиться в архіві`
                                        : 'Знайдено відправлення в архіві, які відповідають фільтрам'}
                                    </Typography>
                                    <Typography variant="body2" sx={{ mt: 1, fontSize: '0.875rem' }}>
                                      Оберіть режим «Архівні» або «Всі», щоб переглянути їх
                                    </Typography>
                                    <Button
                                      size="small"
                                      sx={{ mt: 1 }}
                                      onClick={() => setInvoiceArchiveFilter('archived')}
                                    >
                                      Показати архівні
                                    </Button>
                                  </Alert>
                                );
                              } else if (foundInvoiceInOtherSale.wrongArchiveMode === 'active') {
                                return (
                                  <Alert severity="info">
                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                      Накладна {foundInvoiceInOtherSale.documentNumber} є активною (не в архіві)
                                    </Typography>
                                    <Typography variant="body2" sx={{ mt: 1, fontSize: '0.875rem' }}>
                                      Оберіть режим «Активні» або «Всі», щоб переглянути її
                                    </Typography>
                                    <Button
                                      size="small"
                                      sx={{ mt: 1 }}
                                      onClick={() => setInvoiceArchiveFilter('active')}
                                    >
                                      Показати активні
                                    </Button>
                                  </Alert>
                                );
                              }
                            }
                            
                            // Стандартні повідомлення
                            if (selectedInvoiceData.length > 0) {
                              return (
                                <Alert severity="info">
                                  <Typography variant="body2" sx={{ mb: 1 }}>
                                    Не знайдено відправок за вказаними фільтрами
                                  </Typography>
                                  <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                                    Вже додані до замовлення:
                                  </Typography>
                                  {selectedInvoiceData.map((invoice) => {
                                    const saleInfo = invoiceToSaleMap.get(invoice._id);
                                    return (
                                      <Typography key={invoice._id} variant="body2" sx={{ ml: 1 }}>
                                        • {invoice.documentNumber} {invoice.recipientFullName && `(${invoice.recipientFullName})`}
                                        {saleInfo?.saleNumber && ` - В замовленні #${saleInfo.saleNumber}`}
                                      </Typography>
                                    );
                                  })}
                                </Alert>
                              );
                            }
                            
                            return (
                              <Alert severity="info">
                                Не знайдено відправок за вказаними фільтрами
                              </Alert>
                            );
                          })()}
                        </Box>
                      ) : (
                        <TableContainer sx={{ flex: 1, overflow: 'auto' }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ width: '60px', fontWeight: 600 }}></TableCell>
                      <TableCell sx={{ fontWeight: 600, minWidth: '150px' }}>Номер накладної</TableCell>
                      <TableCell sx={{ fontWeight: 600, minWidth: '130px', whiteSpace: 'nowrap' }}>Дата створення</TableCell>
                      <TableCell sx={{ fontWeight: 600, minWidth: '200px', whiteSpace: 'nowrap' }}>Отримувач</TableCell>
                      <TableCell sx={{ fontWeight: 600, minWidth: '130px', whiteSpace: 'nowrap' }}>Телефон</TableCell>
                      <TableCell sx={{ fontWeight: 600, minWidth: '120px', whiteSpace: 'nowrap' }}>Адреса</TableCell>
                      <TableCell sx={{ fontWeight: 600, minWidth: '120px', whiteSpace: 'nowrap' }}>Вартість</TableCell>
                      <TableCell sx={{ fontWeight: 600, minWidth: '130px', whiteSpace: 'nowrap' }}>Відправник</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {shipments.map((shipment) => {
                      // Нормалізуємо ID для ключа та перевірок
                      let shipmentId: string;
                      if (shipment._id) {
                        if (typeof shipment._id === 'object' && shipment._id !== null && 'toString' in shipment._id && typeof (shipment._id as any).toString === 'function') {
                          shipmentId = (shipment._id as any).toString();
                        } else {
                          shipmentId = String(shipment._id);
                        }
                      } else {
                        shipmentId = '';
                      }
                      
                      const isSelected = tempSelectedInvoices.has(shipmentId);
                      const isAlreadyAdded = selectedInvoices.has(shipmentId);
                      const isInOtherSale = usedInvoiceIdsRef.current.has(shipmentId) && !isAlreadyAdded;
                      const isArchived = (shipment as any).isArchived || shipment.status === 'archived';
                      const isArchivedInOtherSale = isArchived && isInOtherSale;
                      return (
                        <TableRow
                          key={shipmentId || `shipment-${generateStableId('shipment')}`}
                          sx={{
                            '&:hover': { bgcolor: 'action.hover' },
                            bgcolor: isSelected ? 'action.selected' : 'inherit',
                            opacity: isAlreadyAdded ? 0.5 : 1
                          }}
                        >
                          <TableCell>
                            <IconButton
                              size="small"
                              color={isSelected ? 'primary' : 'default'}
                              disabled={isAlreadyAdded}
                              title={isArchivedInOtherSale ? `Архівна накладна, додана до замовлення ${invoiceToSaleMap.get(shipmentId)?.saleNumber || ''}` : isAlreadyAdded ? 'Вже додана до замовлення' : ''}
                              onClick={() => {
                                if (isSelected) {
                                  // Видаляємо з тимчасового вибору
                                  setTempSelectedInvoices(prev => {
                                    const newSet = new Set(prev);
                                    newSet.delete(shipmentId);
                                    return newSet;
                                  });
                                  setTempSelectedInvoiceData(prev => prev.filter(item => {
                                    let itemId: string;
                                    if (item._id) {
                                      if (typeof item._id === 'object' && item._id !== null && 'toString' in item._id && typeof (item._id as any).toString === 'function') {
                                        itemId = (item._id as any).toString();
                                      } else {
                                        itemId = String(item._id);
                                      }
                                    } else {
                                      return false;
                                    }
                                    return itemId !== shipmentId;
                                  }));
                                } else {
                                  // Перевіряємо телефон перед додаванням до тимчасового вибору
                                  if (tempSelectedInvoiceData.length > 0) {
                                    const firstInvoice = tempSelectedInvoiceData[0];
                                    const firstPhone = firstInvoice.recipientPhone?.replace(/\D/g, '') || '';
                                    const newPhone = shipment.recipientPhone?.replace(/\D/g, '') || '';
                                    
                                    if (firstPhone && newPhone && firstPhone !== newPhone) {
                                      showNotification('Накладні повинні мати однаковий номер телефону', 'error');
                                      return;
                                    }
                                    
                                    // Перевіряємо дату
                                    const firstDate = firstInvoice.dateCreated || firstInvoice.createdAt || '';
                                    const newDate = shipment.dateCreated || shipment.createdAt || '';
                                    
                                    const normalizeDate = (dateStr: string) => {
                                      if (!dateStr) return '';
                                      const date = new Date(dateStr);
                                      return date.toISOString().split('T')[0];
                                    };
                                    
                                    const firstDateNormalized = normalizeDate(firstDate);
                                    const newDateNormalized = normalizeDate(newDate);
                                    
                                    if (firstDateNormalized && newDateNormalized && firstDateNormalized !== newDateNormalized) {
                                      showNotification('Накладні повинні мати однакову дату відправки', 'error');
                                      return;
                                    }
                                  }
                                  
                                  // Додаємо до тимчасового вибору
                                  setTempSelectedInvoices(prev => new Set([...prev, shipmentId]));
                                  setTempSelectedInvoiceData(prev => [...prev, {
                                    _id: shipmentId,
                                    documentNumber: shipment.documentNumber,
                                    recipientFullName: shipment.recipientFullName,
                                    recipientPhone: shipment.recipientPhone,
                                    dateCreated: shipment.dateCreated,
                                    createdAt: shipment.createdAt,
                                    status: shipment.status,
                                    announcedPrice: (shipment as any).announcedPrice,
                                    afterpaymentOnGoodsCost: (shipment as any).afterpaymentOnGoodsCost,
                                    cityRecipient: (shipment as any).cityRecipient,
                                    warehouseRecipientNumber: (shipment as any).warehouseRecipientNumber,
                                    recipientDateTime: (shipment as any).recipientDateTime ? (typeof (shipment as any).recipientDateTime === 'string' ? (shipment as any).recipientDateTime : new Date((shipment as any).recipientDateTime).toISOString()) : undefined,
                                    senderName: (shipment as any).senderName
                                  }]);
                                }
                              }}
                              sx={{
                                border: `1px solid ${isSelected ? 'primary.main' : 'divider'}`,
                                borderRadius: 1,
                                '&:hover': {
                                  bgcolor: isSelected ? 'primary.light' : 'action.hover'
                                }
                              }}
                            >
                              {isSelected ? <CheckCircleIcon fontSize="small" /> : <AddIcon fontSize="small" />}
                            </IconButton>
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {shipment.documentNumber}
                            {isArchived && (
                              <Chip 
                                label="Архів" 
                                size="small" 
                                color="default" 
                                sx={{ ml: 1, fontSize: '0.7rem', height: '20px' }} 
                              />
                            )}
                            {isArchivedInOtherSale && (
                              <Chip 
                                label={`В замовленні ${invoiceToSaleMap.get(shipmentId)?.saleNumber || ''}`} 
                                size="small" 
                                color="warning" 
                                sx={{ ml: 1, fontSize: '0.7rem', height: '20px' }} 
                              />
                            )}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {shipment.dateCreated
                              ? new Date(shipment.dateCreated).toLocaleDateString('uk-UA')
                              : new Date(shipment.createdAt).toLocaleDateString('uk-UA')}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{shipment.recipientFullName || '-'}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{shipment.recipientPhone || '-'}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {(() => {
                              const city = shipment.cityRecipient || '';
                              const warehouseNumber = (shipment as any).warehouseRecipientNumber || '';
                              if (city && warehouseNumber) {
                                return `${city}, ${warehouseNumber}`;
                              } else if (city) {
                                return city;
                              } else if (warehouseNumber) {
                                return warehouseNumber;
                              }
                              return '-';
                            })()}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            {shipment.announcedPrice ? `${shipment.announcedPrice.toFixed(2)} грн` : '-'}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{(shipment as any).senderName || (shipment as any).senderFullName || '-'}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
                      )}
                    </>
                  )}
                </>
              );
            })()}
          </Box>
        </DialogContent>
      </Dialog>

      {/* Діалог внесення оплати */}
      <Dialog
        open={paymentDialogOpen}
        onClose={() => {
          setPaymentDialogOpen(false);
          isPaymentDialogInitiatedRef.current = false;
          resetPaymentDialogFields();
        }}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            m: { xs: 0, sm: 2 },
            borderRadius: { xs: 0, sm: 2 }
          }
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6" component="span">
              Внести оплату
            </Typography>
            <IconButton
              onClick={() => {
                setPaymentDialogOpen(false);
                isPaymentDialogInitiatedRef.current = false;
                resetPaymentDialogFields();
              }}
              size="small"
            >
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ p: 3, pt: 3 }}>
          <Stack spacing={2.5} sx={{ mt: 1 }}>
            {/* Накладений платіж */}
            <Box
              sx={{
                border: `1px solid ${paymentTypes.includes('cod') ? 'primary.main' : 'divider'}`,
                borderRadius: 1,
                p: 2,
                transition: 'all 0.2s ease',
                bgcolor: paymentTypes.includes('cod') ? 'action.selected' : 'transparent',
                '&:hover': {
                  borderColor: paymentTypes.includes('cod') ? 'primary.main' : 'text.secondary',
                  bgcolor: paymentTypes.includes('cod') ? 'action.selected' : 'action.hover'
                },
                display: 'flex',
                alignItems: 'flex-start',
                gap: 2
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={paymentTypes.includes('cod')}
                    disabled={isCodUnavailableByFop}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setPaymentTypes([...paymentTypes.filter(pt => pt !== 'noPayment'), 'cod']);
                        let totalAnnouncedPrice = 0;
                        let totalAfterpaymentOnGoodsCost = 0;
                        selectedInvoiceData.forEach((invoice) => {
                          totalAnnouncedPrice += invoice.announcedPrice || 0;
                          totalAfterpaymentOnGoodsCost += invoice.afterpaymentOnGoodsCost || 0;
                        });
                        const prepayment = Math.max(0, totalAnnouncedPrice - totalAfterpaymentOnGoodsCost);
                        if (prepayment > 0) {
                          setPrepaymentAmount(prepayment);
                        }
                        if (totalAfterpaymentOnGoodsCost > 0) {
                          setControlAmount(totalAfterpaymentOnGoodsCost);
                        }
                      } else {
                        setPaymentTypes(paymentTypes.filter(t => t !== 'cod'));
                        setPrepaymentAmount(0);
                        setPrepaymentSource('');
                        setPrepaymentSenderId('');
                        setControlAmount(null);
                      }
                    }}
                  />
                }
                label="Накладений платіж"
                sx={{ flex: '0 0 auto' }}
              />
              
              {paymentTypes.includes('cod') && (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {/* Передоплата */}
                  <TextField
                    label="Передоплата (грн)"
                    type="number"
                    disabled={isFopCodPrepaymentMode}
                    // У режимі ФОП передоплата відображається в полі ФОП — тут поле порожнє
                    value={isFopCodPrepaymentMode ? '' : getPaymentAmountInputValue('prepayment', prepaymentAmount, focusedPaymentAmountField)}
                          onChange={(e) => {
                            const inputValue = e.target.value;
                            // Якщо поле порожнє, встановлюємо 0
                            if (inputValue === '' || inputValue === null) {
                              setPrepaymentAmount(0);
                              setPrepaymentSource('');
                              setPrepaymentSenderId('');
                              return;
                            }
                            const newAmount = parsePaymentAmountInput(inputValue);
                            setPrepaymentAmount(newAmount);
                            // Скидаємо вибір джерела, якщо передоплата = 0
                            if (newAmount === 0) {
                              setPrepaymentSource('');
                              setPrepaymentSenderId('');
                            }
                          }}
                          onFocus={() => {
                            setFocusedPaymentAmountField('prepayment');
                            // Зберігаємо поточне значення перед втратою фокусу
                            prepaymentValueBeforeBlurRef.current = prepaymentAmount ?? 0;
                            isRadioClickRef.current = false;
                          }}
                          onBlur={(e) => {
                            setFocusedPaymentAmountField(null);
                            // Перевіряємо, чи фокус перейшов на радіо-кнопку або її контейнер
                            const relatedTarget = e.relatedTarget as HTMLElement;
                            const isRadioClick = isRadioClickRef.current || (relatedTarget && (
                              relatedTarget.closest('[role="radio"]') ||
                              relatedTarget.closest('input[type="radio"]') ||
                              relatedTarget.closest('.MuiRadio-root') ||
                              relatedTarget.closest('.MuiRadioGroup-root') ||
                              relatedTarget.closest('.MuiFormControlLabel-root')
                            ));
                            
                            // Якщо був клік на радіо-кнопку, не перераховуємо і не змінюємо значення
                            if (isRadioClick) {
                              // Скидаємо прапорець після затримки
                              setTimeout(() => {
                                isRadioClickRef.current = false;
                              }, 200);
                              return; // Повністю виходимо, не виконуючи жодних дій
                            }
                            
                            // Використовуємо setTimeout для затримки, щоб переконатися, що радіо-кнопка встигла обробити клік
                            setTimeout(() => {
                              // Перевіряємо, чи фокус дійсно не на радіо-кнопці
                              const activeElement = document.activeElement;
                              if (activeElement && (
                                activeElement.closest('[role="radio"]') ||
                                activeElement.closest('input[type="radio"]') ||
                                activeElement.closest('.MuiRadio-root') ||
                                activeElement.closest('.MuiRadioGroup-root') ||
                                activeElement.closest('.MuiFormControlLabel-root')
                              )) {
                                return; // Не перераховуємо, якщо фокус на радіо-кнопці
                              }
                              
                              // Перевіряємо, чи не був клік на радіо-кнопку після затримки
                              if (isRadioClickRef.current) {
                                return; // Не перераховуємо, якщо був клік на радіо-кнопку
                              }
                              
                              // Перевіряємо, чи не вибрано радіо-кнопку (ФОП або Переказ)
                              // Якщо вибрано, не перераховуємо значення
                              if (prepaymentSource === 'fop' || prepaymentSource === 'transfer') {
                                return; // Не перераховуємо, якщо вибрано радіо-кнопку
                              }
                              
                              // При втраті фокусу, якщо значення дорівнює 0, перераховуємо з selectedInvoiceData
                              const currentValue = prepaymentAmount;
                              // Перераховуємо тільки якщо значення дорівнює 0
                              if (currentValue === 0) {
                                let totalAnnouncedPrice = 0;
                                let totalAfterpaymentOnGoodsCost = 0;
                                
                                // Використовуємо дані з selectedInvoiceData
                                selectedInvoiceData.forEach((invoice) => {
                                  totalAnnouncedPrice += (invoice.announcedPrice || 0);
                                  totalAfterpaymentOnGoodsCost += (invoice.afterpaymentOnGoodsCost || 0);
                                });
                                
                                // Передоплата = AnnouncedPrice - AfterpaymentOnGoodsCost
                                const prepayment = Math.max(0, totalAnnouncedPrice - totalAfterpaymentOnGoodsCost);
                                // Оновлюємо тільки якщо значення дійсно порожнє або 0
                                if (prepayment > 0) {
                                  setPrepaymentAmount(prepayment);
                                }
                              }
                            }, 400);
                          }}
                    size="small"
                    margin="dense"
                    sx={{ width: { xs: '100%', sm: 240 }, maxWidth: '100%' }}
                  />

                  {/* Відправник ФОП для передоплати не показується —
                      він автоматично збігається з відправником «Оплата на ФОП» */}

                  {/* Контроль оплати */}
                  <TextField
                    label="Контроль оплати (грн)"
                    type="number"
                    value={getPaymentAmountInputValue('control', controlAmount, focusedPaymentAmountField)}
                    onChange={(e) => setControlAmount(parsePaymentAmountInput(e.target.value))}
                    onFocus={() => setFocusedPaymentAmountField('control')}
                    onBlur={() => {
                      setFocusedPaymentAmountField(null);
                      // При втраті фокусу, якщо значення порожнє або 0, встановлюємо AfterpaymentOnGoodsCost з selectedInvoiceData
                      if (!controlAmount || controlAmount === 0) {
                        let totalAfterpaymentOnGoodsCost = 0;
                        
                        // Використовуємо дані з selectedInvoiceData
                        selectedInvoiceData.forEach((invoice) => {
                          totalAfterpaymentOnGoodsCost += (invoice.afterpaymentOnGoodsCost || 0);
                        });
                        
                        // Контроль оплати = AfterpaymentOnGoodsCost
                        setControlAmount(totalAfterpaymentOnGoodsCost);
                      }
                    }}
                    size="small"
                    margin="dense"
                    sx={{ width: { xs: '100%', sm: 240 }, maxWidth: '100%' }}
                  />
                </Box>
              )}
            </Box>
            
            {/* Оплата на ФОП */}
            <Box
              sx={{
                border: `1px solid ${paymentTypes.includes('fop') ? 'primary.main' : 'divider'}`,
                borderRadius: 1,
                p: 2,
                transition: 'all 0.2s ease',
                bgcolor: paymentTypes.includes('fop') ? 'action.selected' : 'transparent',
                '&:hover': {
                  borderColor: paymentTypes.includes('fop') ? 'primary.main' : 'text.secondary',
                  bgcolor: paymentTypes.includes('fop') ? 'action.selected' : 'action.hover'
                },
                display: 'flex',
                alignItems: 'flex-start',
                gap: 2
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={paymentTypes.includes('fop')}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setPaymentTypes([...paymentTypes.filter(pt => pt !== 'noPayment'), 'fop']);
                      } else {
                        setPaymentTypes(paymentTypes.filter(t => t !== 'fop'));
                        setFopSenderId('');
                      }
                    }}
                  />
                }
                label="Оплата на ФОП"
                sx={{ flex: '0 0 auto' }}
              />
              
              {paymentTypes.includes('fop') && (
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                  <FormControl sx={{ flex: 1, minWidth: 200 }} size="small" margin="dense">
                    <InputLabel>Відправник (ФОП)</InputLabel>
                    <Select
                      value={fopSenderId}
                      onChange={(e) => setFopSenderId(e.target.value)}
                      label="Відправник (ФОП)"
                    >
                      {senders.map((sender) => (
                        <MenuItem key={sender._id} value={sender._id}>
                          {sender.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <TextField
                    label={isFopCodPrepaymentMode ? 'Передоплата (грн)' : 'Сума (грн)'}
                    type="number"
                    value={isFopAmountEmpty && fopAmount === 0 ? '' : getPaymentAmountInputValue('fop', fopAmount, focusedPaymentAmountField)}
                    onFocus={() => setFocusedPaymentAmountField('fop')}
                    onBlur={() => setFocusedPaymentAmountField(null)}
                    onChange={(e) => {
                      fopAmountTouchedRef.current = true;
                      setFopAmount(parsePaymentAmountInput(e.target.value));
                    }}
                    size="small"
                    margin="dense"
                    sx={{ width: { xs: '100%', sm: 240 }, maxWidth: '100%' }}
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title='Заповнити'>
                            <IconButton
                              size="small"
                              aria-label="Заповнити сумою угоди в гривнях"
                              onClick={() => {
                                fopAmountTouchedRef.current = true;
                                setFopAmount(declaredValue || (totalAmount * (usdRate || 1)));
                                setFocusedPaymentAmountField(null);
                              }}
                            >
                              <PaymentAmountFillIcon />
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      )
                    }}
                  />
                </Box>
              )}
            </Box>
            
            {/* Грошовий переказ */}
            <Box
              sx={{
                border: `1px solid ${paymentTypes.includes('transfer') ? 'primary.main' : 'divider'}`,
                borderRadius: 1,
                p: 2,
                transition: 'all 0.2s ease',
                bgcolor: paymentTypes.includes('transfer') ? 'action.selected' : 'transparent',
                '&:hover': {
                  borderColor: paymentTypes.includes('transfer') ? 'primary.main' : 'text.secondary',
                  bgcolor: paymentTypes.includes('transfer') ? 'action.selected' : 'action.hover'
                },
                display: 'flex',
                alignItems: 'flex-start',
                gap: 2
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={paymentTypes.includes('transfer')}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setPaymentTypes([...paymentTypes.filter(pt => pt !== 'noPayment'), 'transfer']);
                      } else {
                        setPaymentTypes(paymentTypes.filter(t => t !== 'transfer'));
                        setTransferAmount(0);
                      }
                    }}
                  />
                }
                label="Грошовий переказ"
                sx={{ flex: '0 0 auto' }}
              />
              
              {paymentTypes.includes('transfer') && (
                <Box sx={{ flex: 1 }}>
                  <TextField
                    label="Сума угоди (грн)"
                    type="number"
                    value={getPaymentAmountInputValue('transfer', transferAmount, focusedPaymentAmountField)}
                    onFocus={() => setFocusedPaymentAmountField('transfer')}
                    onBlur={() => setFocusedPaymentAmountField(null)}
                    onChange={(e) => setTransferAmount(parsePaymentAmountInput(e.target.value))}
                    size="small"
                    margin="dense"
                    sx={{ width: { xs: '100%', sm: 240 }, maxWidth: '100%' }}
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title='Заповнити'>
                            <IconButton
                              size="small"
                              aria-label="Заповнити сумою угоди в гривнях"
                              onClick={() => {
                                setTransferAmount(declaredValue || (totalAmount * (usdRate || 1)));
                                setFocusedPaymentAmountField(null);
                              }}
                            >
                              <PaymentAmountFillIcon />
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      )
                    }}
                  />
                </Box>
              )}
            </Box>
            
            {/* Готівка */}
            <Box
              sx={{
                border: `1px solid ${paymentTypes.includes('cash') ? 'primary.main' : 'divider'}`,
                borderRadius: 1,
                p: 2,
                transition: 'all 0.2s ease',
                bgcolor: paymentTypes.includes('cash') ? 'action.selected' : 'transparent',
                '&:hover': {
                  borderColor: paymentTypes.includes('cash') ? 'primary.main' : 'text.secondary',
                  bgcolor: paymentTypes.includes('cash') ? 'action.selected' : 'action.hover'
                },
                display: 'flex',
                alignItems: 'flex-start',
                gap: 2
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={paymentTypes.includes('cash')}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setPaymentTypes([...paymentTypes.filter(pt => pt !== 'noPayment'), 'cash']);
                      } else {
                        setPaymentTypes(paymentTypes.filter(t => t !== 'cash'));
                        setCashAmountUAH(0);
                        setCashAmountUSD(0);
                      }
                    }}
                  />
                }
                label="Готівка"
                sx={{ flex: '0 0 auto' }}
              />
              
              {paymentTypes.includes('cash') && (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <TextField
                    label="Сума (UAH)"
                    type="number"
                    value={getPaymentAmountInputValue('cashUah', cashAmountUAH, focusedPaymentAmountField)}
                    onFocus={() => setFocusedPaymentAmountField('cashUah')}
                    onBlur={() => setFocusedPaymentAmountField(null)}
                    onChange={(e) => setCashAmountUAH(parsePaymentAmountInput(e.target.value))}
                    size="small"
                    margin="dense"
                    sx={{ width: { xs: '100%', sm: 240 }, maxWidth: '100%' }}
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title='Заповнити'>
                            <IconButton
                              size="small"
                              aria-label="Заповнити сумою угоди в гривнях"
                              onClick={() => {
                                setCashAmountUAH(declaredValue || (totalAmount * (usdRate || 1)));
                                setCashAmountUSD(0);
                                setFocusedPaymentAmountField(null);
                              }}
                            >
                              <PaymentAmountFillIcon />
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      )
                    }}
                  />
                  <TextField
                    label="Сума (USD)"
                    type="number"
                    value={getPaymentAmountInputValue('cashUsd', cashAmountUSD, focusedPaymentAmountField)}
                    onFocus={() => setFocusedPaymentAmountField('cashUsd')}
                    onBlur={() => setFocusedPaymentAmountField(null)}
                    onChange={(e) => setCashAmountUSD(parsePaymentAmountInput(e.target.value))}
                    size="small"
                    margin="dense"
                    sx={{ width: { xs: '100%', sm: 240 }, maxWidth: '100%' }}
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title='Заповнити'>
                            <IconButton
                              size="small"
                              aria-label="Заповнити сумою угоди в доларах"
                              onClick={() => {
                                setCashAmountUSD(totalAmount);
                                setCashAmountUAH(0);
                                setFocusedPaymentAmountField(null);
                              }}
                            >
                              <PaymentAmountFillIcon />
                            </IconButton>
                          </Tooltip>
                        </InputAdornment>
                      )
                    }}
                  />
                </Box>
              )}
            </Box>

            {/* Без оплати */}
            <Box
              sx={{
                border: `1px solid ${paymentTypes.includes('noPayment') ? 'primary.main' : 'divider'}`,
                borderRadius: 1,
                p: 2,
                transition: 'all 0.2s ease',
                bgcolor: paymentTypes.includes('noPayment') ? 'action.selected' : 'transparent',
                '&:hover': {
                  borderColor: paymentTypes.includes('noPayment') ? 'primary.main' : 'text.secondary',
                  bgcolor: paymentTypes.includes('noPayment') ? 'action.selected' : 'action.hover'
                },
                display: 'flex',
                alignItems: 'center',
                gap: 2
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={paymentTypes.includes('noPayment')}
                    onChange={(e) => {
                      if (e.target.checked) {
                        // "Без оплати" є взаємовиключним з іншими типами оплати
                        setPaymentTypes(['noPayment']);
                      } else {
                        setPaymentTypes(paymentTypes.filter(t => t !== 'noPayment'));
                      }
                    }}
                  />
                }
                label="Без оплати"
                sx={{ flex: '0 0 auto' }}
              />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 3, pt: 2, gap: 1.5 }}>
          <Button
            onClick={() => {
              setPaymentDialogOpen(false);
              isPaymentDialogInitiatedRef.current = false;
              resetPaymentDialogFields();
            }}
            sx={{
              px: 3,
              py: 1,
              borderRadius: 2,
              textTransform: 'none',
              fontWeight: 500
            }}
          >
            Скасувати
          </Button>
          <Button
            variant="contained"
            disabled={paymentTypes.length === 0}
            onClick={() => {
              // Функція для обробки оплати
              const processPayment = () => {
                // Зберігаємо інформацію про оплату перед скиданням
                // Якщо накладений платіж заблоковано вибором ФОП (контроль = 0) —
                // не зберігаємо його тип і суми, щоб вони не потрапили у звіт
                const savedPaymentInfo: typeof paymentInfo = {
                  types: isCodBlockedByFop
                    ? paymentTypes.filter(t => t !== 'cod')
                    : [...paymentTypes],
                  paidAt: new Date().toISOString(), // Дата фактичного внесення оплати для звіту
                };

                if (paymentTypes.includes('cod') && !isCodBlockedByFop) {
                  // У режимі ФОП + COD передоплата вже врахована в сумі ФОП —
                  // не зберігаємо її вдруге в COD, інакше буде подвійний рахунок у звіті
                  if (!isFopCodPrepaymentMode && prepaymentAmount && prepaymentAmount > 0) {
                    savedPaymentInfo.prepaymentAmount = prepaymentAmount;
                    savedPaymentInfo.prepaymentSource = finalPrepaymentSource || undefined;
                    savedPaymentInfo.prepaymentSenderId = finalPrepaymentSenderId || undefined;
                    if (finalPrepaymentSource === 'fop' && finalPrepaymentSenderId) {
                      savedPaymentInfo.prepaymentSenderName = senders.find(s => s._id === finalPrepaymentSenderId)?.name;
                    }
                  }
                  if (controlAmount && controlAmount > 0) {
                    savedPaymentInfo.controlAmount = controlAmount;
                  }
                  // Відправник(и) накладної для звіту по оплатах (від кого надійшов накладений платіж)
                  const codSenderNames = Array.from(new Set(
                    (selectedInvoiceData || [])
                      .map((invoice) => (invoice.senderName || '').trim())
                      .filter((name) => name.length > 0)
                  ));
                  if (codSenderNames.length > 0) {
                    savedPaymentInfo.codSenderName = codSenderNames.join(', ');
                  }
                }
                
                if (paymentTypes.includes('fop')) {
                  savedPaymentInfo.fopSenderId = fopSenderId;
                  savedPaymentInfo.fopSenderName = senders.find(s => s._id === fopSenderId)?.name;
                  savedPaymentInfo.fopAmount = fopAmount || 0;
                }
                
                if (paymentTypes.includes('transfer')) {
                  savedPaymentInfo.transferAmount = transferAmount || 0;
                }
                
                if (paymentTypes.includes('cash')) {
                  savedPaymentInfo.cashAmountUAH = cashAmountUAH || 0;
                  savedPaymentInfo.cashAmountUSD = cashAmountUSD || 0;
                  // Визначаємо основну валюту готівки (якщо обидва поля заповнені, пріоритет у USD)
                  savedPaymentInfo.cashCurrency = (cashAmountUSD > 0) ? 'USD' : 'UAH';
                }

                setPaymentInfo(savedPaymentInfo);
                setIsPaid(true);
                markOrderDirty();

                // Скидаємо прапорець ініціації оплати після успішного збереження
                isPaymentDialogInitiatedRef.current = false;
                
                // Формуємо повідомлення про оплату
                const paymentMessages: string[] = [];
                
                if (paymentTypes.includes('cod') && !isCodBlockedByFop) {
                  const codParts: string[] = [];
                  // У режимі ФОП передоплата йде в суму ФОП — у повідомленні COD показуємо лише контроль
                  if (!isFopCodPrepaymentMode && prepaymentAmount && prepaymentAmount > 0) {
                    codParts.push(`Передоплата: ${prepaymentAmount.toFixed(2)} грн (${finalPrepaymentSource === 'fop' ? 'ФОП' : 'Переказ'})`);
                  }
                  if (controlAmount && controlAmount > 0) {
                    codParts.push(`Контроль оплати: ${controlAmount.toFixed(2)} грн`);
                  }
                  if (codParts.length > 0) {
                    paymentMessages.push(`Накладений платіж: ${codParts.join(', ')}`);
                  } else {
                    paymentMessages.push('Накладений платіж');
                  }
                }
                
                if (paymentTypes.includes('fop')) {
                  const senderName = senders.find(s => s._id === fopSenderId)?.name || '';
                  paymentMessages.push(`Оплата на ФОП: ${senderName}${fopAmount > 0 ? ` (${fopAmount.toFixed(2)} грн)` : ''}`);
                }
                
                if (paymentTypes.includes('transfer')) {
                  paymentMessages.push(`Грошовий переказ: ${transferAmount.toFixed(2)} грн`);
                }
                
                if (paymentTypes.includes('cash')) {
                  const cashParts: string[] = [];
                  if (cashAmountUAH && cashAmountUAH > 0) {
                    cashParts.push(`${cashAmountUAH.toFixed(2)} грн`);
                  }
                  if (cashAmountUSD && cashAmountUSD > 0) {
                    cashParts.push(`${cashAmountUSD.toFixed(2)} USD`);
                  }
                  paymentMessages.push(`Готівка: ${cashParts.join(', ')}`);
                }

                if (paymentTypes.includes('noPayment')) {
                  paymentMessages.push('Без оплати');
                }
                
                const paymentMessage = paymentMessages.length > 0 
                  ? `Оплату внесено: ${paymentMessages.join(', ')}`
                  : 'Оплату внесено';
                
                showNotification(paymentMessage, 'success');
                
                // Закриваємо діалог оплати але зберігаємо вибір способу оплати
                setFocusedPaymentAmountField(null);
                setPaymentDialogOpen(false);
              };

              // Автоматично встановлюємо джерело передоплати, якщо вибрано FOP і є передоплата
              let finalPrepaymentSource = prepaymentSource;
              let finalPrepaymentSenderId = prepaymentSenderId;
              
              if (paymentTypes.includes('cod') && paymentTypes.includes('fop') && prepaymentAmount && prepaymentAmount > 0 && !finalPrepaymentSource && fopSenderId) {
                finalPrepaymentSource = 'fop';
                finalPrepaymentSenderId = fopSenderId;
                setPrepaymentSource('fop');
                setPrepaymentSenderId(fopSenderId);
              }
              
              // Перевірка валідності вибору
              if (paymentTypes.includes('cod')) {
                // Для накладеного платежу перевіряємо передоплату та контроль оплати
                //if (prepaymentAmount && prepaymentAmount > 0 && !finalPrepaymentSource) {
                  //showNotification('Виберіть куди надійшла передоплата', 'error');
                  //return;
                //}
                if (prepaymentAmount && prepaymentAmount > 0 && finalPrepaymentSource === 'fop' && !finalPrepaymentSenderId) {
                  showNotification('Виберіть відправника (ФОП) для передоплати', 'error');
                  return;
                }
              }
              
              if (paymentTypes.includes('fop') && !fopSenderId) {
                showNotification('Виберіть відправника (ФОП)', 'error');
                return;
              }
              
              // Перевірка суми оплати для кожного типу окремо
              // Для готівки в UAH порівнюємо з "Сума угоди (грн)" (declaredValue)
              // Для готівки в USD порівнюємо з "Сума угоди" (totalAmount)
              // Для переказу та COD порівнюємо з "Сума угоди (грн)" (declaredValue)
              
              let validationError: string | null = null;
              let validationPaymentType: 'cash' | 'transfer' | 'cod' | 'fop' | null = null;
              const getAmountMismatchError = (
                enteredAmount: number,
                expectedAmount: number,
                enteredLabel: string,
                expectedLabel: string
              ): string | null => {
                if (enteredAmount > expectedAmount + 0.10) {
                  return `${enteredLabel} перевищує ${expectedLabel}`;
                }
                if (enteredAmount < expectedAmount - 0.10) {
                  return `${enteredLabel} менша за ${expectedLabel}`;
                }
                return null;
              };
              
              // Перевірка готівки в UAH
              if (paymentTypes.includes('cash') && cashAmountUAH > 0) {
                const maxUAH = declaredValue || (totalAmount * (usdRate || 1));
                const cashUAHError = getAmountMismatchError(
                  cashAmountUAH,
                  maxUAH,
                  `Сума готівки в UAH (${cashAmountUAH.toFixed(2)} грн)`,
                  `"Сума угоди (грн)" (${maxUAH.toFixed(2)} грн)`
                );
                if (cashUAHError) {
                  validationError = cashUAHError;
                  validationPaymentType = 'cash';
                }
              }

              // Перевірка готівки в USD
              if (paymentTypes.includes('cash') && cashAmountUSD > 0 && !validationError) {
                const cashUSDError = getAmountMismatchError(
                  cashAmountUSD,
                  totalAmount,
                  `Сума готівки в USD ($${cashAmountUSD.toFixed(2)})`,
                  `"Сума угоди" ($${totalAmount.toFixed(2)})`
                );
                if (cashUSDError) {
                  validationError = cashUSDError;
                  validationPaymentType = 'cash';
                }
              }

              // Перевірка грошового переказу
              if (paymentTypes.includes('transfer') && transferAmount > 0 && !validationError) {
                const maxTransfer = declaredValue || (totalAmount * (usdRate || 1));
                const transferError = getAmountMismatchError(
                  transferAmount,
                  maxTransfer,
                  `Сума грошового переказу (${transferAmount.toFixed(2)} грн)`,
                  `"Сума угоди (грн)" (${maxTransfer.toFixed(2)} грн)`
                );
                if (transferError) {
                  validationError = transferError;
                  validationPaymentType = 'transfer';
                }
              }

              // Перевірка оплати на ФОП (у режимі з передоплатою сума ФОП = передоплата, валідація не потрібна)
              if (paymentTypes.includes('fop') && fopAmount > 0 && !validationError && !isFopCodPrepaymentMode) {
                const maxFop = declaredValue || (totalAmount * (usdRate || 1));
                const fopError = getAmountMismatchError(
                  fopAmount,
                  maxFop,
                  `Сума оплати на ФОП (${fopAmount.toFixed(2)} грн)`,
                  `"Сума угоди (грн)" (${maxFop.toFixed(2)} грн)`
                );
                if (fopError) {
                  validationError = fopError;
                  validationPaymentType = 'fop';
                }
              }

              // Перевірка COD (передоплата + контроль оплати)
              // У режимі ФОП + накладений платіж передоплата враховується в сумі ФОП,
              // тому для COD перевіряємо тільки контрольну суму відносно залишку суми угоди.
              // Якщо накладений платіж заблоковано ФОП (контроль = 0) — валідація не потрібна
              if (paymentTypes.includes('cod') && !validationError && !isCodBlockedByFop) {
                const codPrepayment = isFopCodPrepaymentMode ? 0 : (prepaymentAmount || 0);
                const codTotal = codPrepayment + (controlAmount || 0);
                if (codTotal > 0) {
                  const maxCOD = declaredValue || (totalAmount * (usdRate || 1));
                  const expectedCOD = isFopCodPrepaymentMode ? Math.max(0, maxCOD - fopAmount) : maxCOD;
                  const codError = getAmountMismatchError(
                    codTotal,
                    expectedCOD,
                    `Сума COD (${codTotal.toFixed(2)} грн)`,
                    `"Сума угоди (грн)" (${expectedCOD.toFixed(2)} грн)`
                  );
                  if (codError) {
                    validationError = codError;
                    validationPaymentType = 'cod';
                  }
                }
              }

              if (validationError) {
                // Пропонуємо підтвердження для готівки (ручне введення) та грошового переказу
                const hasCashPayment = paymentTypes.includes('cash');
                const hasTransferPayment = paymentTypes.includes('transfer');
                const hasFopPayment = paymentTypes.includes('fop');
                const isManualEntry = hasCashPayment && (cashAmountUAH > 0 || cashAmountUSD > 0);

                const canConfirm = isManualEntry || hasTransferPayment || hasFopPayment;

                if (canConfirm) {
                  const paymentTypeText = validationPaymentType === 'transfer'
                    ? 'грошового переказу'
                    : validationPaymentType === 'cod'
                      ? 'накладеного платежу'
                      : validationPaymentType === 'fop'
                        ? 'оплати на ФОП'
                        : 'ручного введення готівки';
                  setConfirmDialog({
                    open: true,
                    title: 'Перевищення суми угоди',
                    message: (
                      <>
                        {highlightPaymentAmounts(validationError)}. Це може бути пов'язано з {paymentTypeText}.
                        <br />
                        <br />
                        Продовжити внесення оплати?
                      </>
                    ),
                    onConfirm: () => {
                      setConfirmDialog(prev => ({ ...prev, open: false }));
                      // Продовжуємо обробку оплати
                      processPayment();
                    },
                    onCancel: () => {
                      setConfirmDialog(prev => ({ ...prev, open: false }));
                    }
                  });
                } else {
                  showNotification(validationError, 'error');
                }
                return;
              }
              
              // В іншому випадку викликаємо processPayment напряму
              processPayment();
            }}
          >
            Підтвердити
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог підтвердження закриття */}
      <Dialog
        open={confirmDialogOpen}
        onClose={closeConfirmDialog}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          <Typography variant="h6" component="span">Підтвердження закриття</Typography>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body1" sx={{ mb: 2 }}>
            У замовленні є незбережені зміни. Що ви хочете зробити?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button
            onClick={closeConfirmDialog}
            variant="outlined"
          >
            Скасувати
          </Button>
          <Button
            onClick={closeDialogWithoutSave}
            variant="outlined"
            color="error"
          >
            Закрити без збереження
          </Button>
          <Button
            onClick={handleSaveAndClose}
            variant="contained"
            color="primary"
          >
            Зберегти і закрити
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог детальної інформації про оплату */}
      <Dialog
        open={paymentDetailsDialogOpen}
        onClose={() => setPaymentDetailsDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Детальна інформація про оплату
          <IconButton
            aria-label="close"
            onClick={() => setPaymentDetailsDialogOpen(false)}
            sx={{
              position: 'absolute',
              right: 8,
              top: 8,
            }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {isPaid && paymentInfo ? (
            <Box sx={{ mt: 2 }}>
              {paymentInfo.types && paymentInfo.types.includes('cod') && (
                <Box>
                  <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
                    Накладений платіж
                  </Typography>
                  {paymentInfo.prepaymentAmount && paymentInfo.prepaymentAmount > 0 && (
                    <Box sx={{ mb: 1 }}>
                      <Typography variant="body2" color="text.secondary">
                        Передоплата:
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {paymentInfo.prepaymentAmount.toFixed(2)} грн
                        {paymentInfo.prepaymentSource && (
                          <> ({paymentInfo.prepaymentSource === 'fop' ? 'ФОП' : 'Переказ'}{paymentInfo.prepaymentSenderName ? `: ${paymentInfo.prepaymentSenderName}` : ''})</>
                        )}
                      </Typography>
                    </Box>
                  )}
                  {paymentInfo.controlAmount && paymentInfo.controlAmount > 0 && (
                    <Box>
                      <Typography variant="body2" color="text.secondary">
                        Контроль оплати:
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 500 }}>
                        {paymentInfo.controlAmount.toFixed(2)} грн
                      </Typography>
                    </Box>
                  )}
                </Box>
              )}
              {paymentInfo.types && paymentInfo.types.includes('fop') && (
                <Box>
                  <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
                    Оплата на ФОП
                  </Typography>
                  {paymentInfo.fopSenderName && (
                    <Typography variant="body1">
                      {paymentInfo.fopSenderName}
                    </Typography>
                  )}
                  {(paymentInfo.fopAmount || 0) > 0 && (
                    <Typography variant="body1" sx={{ fontWeight: 500 }}>
                      {paymentInfo.fopAmount?.toFixed(2)} грн
                    </Typography>
                  )}
                </Box>
              )}
              {paymentInfo.types && paymentInfo.types.includes('transfer') && (
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Грошовий переказ
                  </Typography>
                </Box>
              )}
              {paymentInfo.types && paymentInfo.types.includes('cash') && (
                <Box>
                  <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
                    Готівка
                  </Typography>
                  {(paymentInfo.cashAmountUAH || 0) > 0 && (
                    <Typography variant="body1">
                      UAH: {paymentInfo.cashAmountUAH?.toFixed(2) || 0} грн
                    </Typography>
                  )}
                  {(paymentInfo.cashAmountUSD || 0) > 0 && (
                    <Typography variant="body1">
                      USD: ${paymentInfo.cashAmountUSD?.toFixed(2) || 0}
                    </Typography>
                  )}
                </Box>
              )}
              {paymentInfo.types && paymentInfo.types.includes('noPayment') && (
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Без оплати
                  </Typography>
                </Box>
              )}
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Оплата не внесена
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPaymentDetailsDialogOpen(false)} variant="contained">
            Закрити
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог детальної інформації про відправлення */}
      <Dialog 
        open={shipmentDetailsOpen} 
        onClose={(event, reason) => {
          if (reason === 'backdropClick') {
            return; // Не закривати при кліку поза межами
          }
          setShipmentDetailsOpen(false);
        }}
        maxWidth="md"
        PaperProps={{
          sx: {
            width: { xs: '95vw', sm: '700px' },
            maxWidth: { xs: '95vw', sm: '90vw' },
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
                bgcolor: 'background.paper',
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
                <Box
                  sx={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    bgcolor: (theme) => {
                      const statusColor = getShipmentStatusColor(selectedShipment.statusCode || 0, selectedShipment.status);
                      if (statusColor === 'error') return theme.palette.error.main;
                      if (statusColor === 'warning') return theme.palette.warning.main;
                      if (statusColor === 'success') return theme.palette.success.main;
                      if (statusColor === 'info') return theme.palette.info.main;
                      return theme.palette.grey[500];
                    }
                  }}
                />
              </Box>
            </Box>
          )}
        </DialogTitle>
        <DialogContent sx={{ pt: 3, pb: 3, px: { xs: 2, sm: 3 } }}>
          {loadingShipmentDetails ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
              <CircularProgress />
            </Box>
          ) : selectedShipment ? (
            <Box>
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
                      label={selectedShipment.status || '-'}
                      color={getShipmentStatusColor(selectedShipment.statusCode || 0, selectedShipment.status)}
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
                        {formatNumber(selectedShipment.announcedPrice)} грн
                      </Typography>
                    </Box>
                  )}
                  
                  {/* Грошовий переказ */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                      Грошовий переказ
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {selectedShipment.redeliverySum !== undefined && selectedShipment.redeliverySum !== null && selectedShipment.redeliverySum !== 0
                        ? `${formatNumber(selectedShipment.redeliverySum)} грн`
                        : selectedShipment.afterpaymentOnGoodsCost !== undefined && selectedShipment.afterpaymentOnGoodsCost !== null && selectedShipment.afterpaymentOnGoodsCost !== 0
                          ? `${formatNumber(selectedShipment.afterpaymentOnGoodsCost)} грн`
                          : '0 грн'}
                    </Typography>
                  </Box>
                  
                  {/* Вартість доставки */}
                  {selectedShipment.documentCost !== undefined && selectedShipment.documentCost !== null && (
                    <Box>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                        Вартість доставки
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {formatNumber(selectedShipment.documentCost)} грн
                      </Typography>
                    </Box>
                  )}
                  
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
                    <Box sx={{ bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), p: 1.5, borderRadius: 1 }}>
                      <Typography variant="body2" sx={{ mb: 0.5 }}>
                        {selectedShipment.recipientFullName || '-'}
                      </Typography>
                      {selectedShipment.recipientPhone && (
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
                      )}
                    </Box>
                  </Box>
                  
                  {/* Відправник */}
                  <Box>
                    <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                      Відправник
                    </Typography>
                    <Box sx={{ bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), p: 1.5, borderRadius: 1 }}>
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
                    <Box sx={{ bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), p: 1.5, borderRadius: 1 }}>
                      <Typography variant="body2">
                        {selectedShipment.recipientAddress}
                      </Typography>
                    </Box>
                  </Box>
                )}
              </Box>
            </Box>
          ) : null}
        </DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 3, pt: 0 }}>
          <Button onClick={() => setShipmentDetailsOpen(false)} variant="contained">
            Закрити
          </Button>
        </DialogActions>
      </Dialog>

      <ScrollToTop />
      
      {/* Кастомний діалог підтвердження */}
      <ConfirmDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog(prev => ({ ...prev, open: false }))}
        onConfirm={confirmDialog.onConfirm}
        onCancel={confirmDialog.onCancel}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText="Підтвердити"
        cancelText="Скасувати"
        type="info"
      />
    </>
    </ErrorBoundary>
  );
}

// Компонент для додавання товару
function AddItemToSaleDialog({ 
  onAdd, 
  onClose, 
  existingItems = [],
  onCloseDialog
}: { 
  onAdd: (item: { partId?: string; itemNumber: string; name: string; brandModel?: string; donorNumber?: string; quantity?: number; price?: number; available?: number } | Array<{ partId?: string; itemNumber: string; name: string; brandModel?: string; donorNumber?: string; quantity?: number; price?: number; available?: number }>) => boolean;
  onClose: () => void;
  existingItems?: Array<{ partId?: string; itemNumber: string; name: string; quantity?: number; price?: number; available?: number }>;
  onCloseDialog?: () => void;
}) {
  const [tabValue, setTabValue] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<(any | null)[]>([]);
  const [catalogTotalCount, setCatalogTotalCount] = useState(0);
  const [searching, setSearching] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogPage, setCatalogPage] = useState(0);
  const [catalogLimit] = useState(20);
  const [hasMore, setHasMore] = useState(true);
  const [selectedParts, setSelectedParts] = useState<any[]>([]); // Мультивибір
  const [catalogPriceOverrides, setCatalogPriceOverrides] = useState<{[key: string]: string}>({}); // Відредаговані ціни з каталогу як рядки (key: partId або itemNumber)
  const isLoadingRef = useRef(false);
  const catalogPageRef = useRef(0);
  const hasMoreRef = useRef(true);
  const loadingPagesRef = useRef<Set<number>>(new Set()); // Відстеження сторінок, які зараз завантажуються
  const [manualItems, setManualItems] = useState<Array<{
    itemNumber: string;
    name: string;
    donorNumber: string;
    quantity: number;
    price: number;
    priceDisplay: string;
  }>>([]);
  const [focusedFields, setFocusedFields] = useState<{[key: string]: boolean}>({});
  const [partNames, setPartNames] = useState<string[]>([]);
  const [loadingPartNames, setLoadingPartNames] = useState(false);
  const [nameSearchQueries, setNameSearchQueries] = useState<{[key: number]: string}>({});
  const [serverMaxPrtNumber, setServerMaxPrtNumber] = useState<number>(0);
  const [prtCounterReady, setPrtCounterReady] = useState(false);
  const nextPrtNumberRef = useRef(0);
  const serverMaxPrtRef = useRef<number | null>(null); // Кеш максимального PRT на час життя діалогу

  const getMaxPrtNumber = useCallback((items: typeof existingItems = existingItems) => {
    let max = 0;
    for (const item of items) {
      const match = (item.itemNumber || '').match(/^PRT-(\d+)$/i);
      if (match) {
        max = Math.max(max, parseInt(match[1], 10));
      }
    }
    return max;
  }, [existingItems]);

  const getMinAllowedPrtNumber = useCallback(() => {
    return Math.max(serverMaxPrtNumber, getMaxPrtNumber());
  }, [serverMaxPrtNumber, getMaxPrtNumber]);

  const syncPrtCounter = useCallback((serverMax: number) => {
    const base = Math.max(serverMax, getMaxPrtNumber(), nextPrtNumberRef.current);
    nextPrtNumberRef.current = base;
    return base;
  }, [getMaxPrtNumber]);

  const fetchServerMaxPrtNumber = useCallback(async () => {
    // Повертаємо закешоване значення — не дублюємо запит при кожному відкритті вкладки
    if (serverMaxPrtRef.current !== null) {
      return serverMaxPrtRef.current;
    }
    try {
      const response = await fetch('/api/sales?maxPrtNumber=true', {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        const max = data.maxPrtNumber || 0;
        serverMaxPrtRef.current = max;
        setServerMaxPrtNumber(max);
        syncPrtCounter(max);
        return max;
      }
    } catch (error) {
      console.error('Помилка при завантаженні останнього номера PRT:', error);
    }
    syncPrtCounter(0);
    return 0;
  }, [syncPrtCounter]);

  const isPrtNumberInvalid = useCallback((value: string) => {
    if (!value || !/^PRT-\d+$/i.test(value)) {
      return false;
    }
    const num = parseInt(value.split('-')[1], 10);
    if (existingItems.some((item) => item.itemNumber?.toUpperCase() === value.toUpperCase())) {
      return true;
    }
    return num <= getMinAllowedPrtNumber();
  }, [existingItems, getMinAllowedPrtNumber]);

  // Функція для генерації автоматичного номера (PRT-1, PRT-2, ...)
  const generateAutoItemNumber = useCallback((): string => {
    nextPrtNumberRef.current += 1;
    return `PRT-${nextPrtNumberRef.current}`;
  }, []);

  const resetManualForm = useCallback(() => {
    const autoNumber = generateAutoItemNumber();
    setManualItems([{
      itemNumber: autoNumber,
      name: '',
      donorNumber: '',
      quantity: 1,
      price: 0,
      priceDisplay: ''
    }]);
    setNameSearchQueries({});
    setPartNames([]);
    setFocusedFields({});
    setDonorHints({});
  }, [generateAutoItemNumber]);

  // Завантажуємо максимальний номер PRT з сервера при відкритті діалогу
  useEffect(() => {
    if (manualItems.length > 0) {
      return;
    }

    let cancelled = false;

    const initializeComponent = async () => {
      await fetchServerMaxPrtNumber();
      if (!cancelled) {
        setPrtCounterReady(true);
      }
    };

    initializeComponent();

    return () => {
      cancelled = true;
    };
  }, [manualItems.length, fetchServerMaxPrtNumber]);

  // Генеруємо перший номер після завантаження лічильника
  useEffect(() => {
    if (!prtCounterReady || manualItems.length > 0) {
      return;
    }

    setManualItems([{
      itemNumber: generateAutoItemNumber(),
      name: '',
      donorNumber: '',
      quantity: 1,
      price: 0,
      priceDisplay: ''
    }]);
  }, [prtCounterReady, generateAutoItemNumber, manualItems.length]);

  // Оновлюємо serverMaxPrtNumber при перемиканні на вкладку "Вручну"
  useEffect(() => {
    if (tabValue === 1) {
      fetchServerMaxPrtNumber();
    }
  }, [tabValue, fetchServerMaxPrtNumber]);


  // Пошук в каталозі
  const searchCatalog = async (query: string) => {
    if (query.length < 2) {
      setCatalogResults([]);
      setCatalogTotalCount(0);
      setCatalogPage(0);
      setHasMore(true);
      hasMoreRef.current = true;
      loadCatalogPage(0);
      return;
    }

    setSearching(true);
    try {
      const response = await fetch(`/api/parts?itemNumber=${encodeURIComponent(query)}&limit=${catalogLimit}`, {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        const newParts = data.parts || [];
        setCatalogTotalCount(data.total || newParts.length);
        // Для пошуку створюємо масив з null для віртуалізації
        const searchResults: (any | null)[] = new Array(data.total || newParts.length).fill(null);
        newParts.forEach((part: any, idx: number) => {
          searchResults[idx] = part;
        });
        setCatalogResults(searchResults);
        setHasMore(newParts.length === catalogLimit);
        hasMoreRef.current = newParts.length === catalogLimit;
        setCatalogPage(0);
        catalogPageRef.current = 0;
      }
    } catch (error) {
      console.error('Помилка пошуку:', error);
    } finally {
      setSearching(false);
    }
  };


  // Завантаження каталогу при відкритті вкладки - завантажуємо першу порцію
  useEffect(() => {
    if (tabValue === 0 && catalogResults.length === 0 && !searchQuery) {
      loadCatalogPage(0);
    }
  }, [tabValue]);
  
  // Завантаження каталогу (як в каталозі)
  const loadCatalogPage = async (pageNum: number = 0): Promise<void> => {
    // Перевіряємо, чи сторінка вже завантажується
    if (loadingPagesRef.current.has(pageNum)) {
      return;
    }
    
    // Позначаємо сторінку як завантажувану
    loadingPagesRef.current.add(pageNum);
    
    // Для першої сторінки встановлюємо загальний стан завантаження
    if (pageNum === 0) {
    isLoadingRef.current = true;
    setLoadingCatalog(true);
    }
    
    try {
      const params = new URLSearchParams();
      params.append('limit', catalogLimit.toString());
      params.append('skip', (pageNum * catalogLimit).toString());

      const response = await fetch(`/api/parts?${params.toString()}`, {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        const newParts = data.parts || [];
        
        // Оновлюємо totalCount тільки на першій сторінці
        if (pageNum === 0) {
          const total = data.total || 0;
          setCatalogTotalCount(total);
          // Створюємо масив з правильними індексами для віртуалізації
          // Масив має бути рівний total, щоб VirtualizedTable міг правильно працювати
          const newResults: (any | null)[] = new Array(total).fill(null);
          newParts.forEach((part: any, idx: number) => {
            if (idx < newResults.length) {
            newResults[idx] = part;
            }
          });
          setCatalogResults(newResults);
        } else {
          // Додаємо дані в правильну позицію для наступних сторінок (як в каталозі)
          setCatalogResults(prev => {
            const newResults = [...prev];
            const startIndex = pageNum * catalogLimit;
            // Переконаємося, що масив достатньо великий (як в каталозі)
            while (newResults.length < startIndex + newParts.length) {
              newResults.push(null);
            }
            newParts.forEach((part: any, idx: number) => {
              if (startIndex + idx < newResults.length) {
                newResults[startIndex + idx] = part;
              }
            });
            return newResults;
          });
        }
        
        setHasMore(newParts.length === catalogLimit);
        hasMoreRef.current = newParts.length === catalogLimit;
        setCatalogPage(pageNum);
        catalogPageRef.current = pageNum;
      } else {
        console.error('Помилка завантаження каталогу: статус', response.status);
      }
    } catch (error) {
      console.error('Помилка завантаження каталогу:', error);
    } finally {
      // Видаляємо сторінку з набору завантажуваних
      loadingPagesRef.current.delete(pageNum);
      
      // Для першої сторінки скидаємо загальний стан завантаження
      if (pageNum === 0) {
      setLoadingCatalog(false);
      isLoadingRef.current = false;
      }
    }
  };

  const searchQueryRef = useRef('');
  
  useEffect(() => {
    if (tabValue === 0) {
      if (searchQuery.length >= 2) {
        searchQueryRef.current = searchQuery;
        const timeoutId = setTimeout(() => {
          if (searchQueryRef.current === searchQuery) {
            searchCatalog(searchQuery);
          }
        }, 300);
        return () => clearTimeout(timeoutId);
      } else if (searchQuery.length === 0 && searchQueryRef.current.length > 0) {
        // Очищаємо результати пошуку тільки якщо раніше був пошук
        searchQueryRef.current = '';
        setCatalogResults([]);
        setCatalogTotalCount(0);
        setCatalogPage(0);
        catalogPageRef.current = 0;
        setHasMore(true);
        hasMoreRef.current = true;
        if (!isLoadingRef.current) {
          loadCatalogPage(0);
        }
      }
    }
  }, [searchQuery, tabValue]);

  // Очищення пошукового запиту при зміні вкладки
  useEffect(() => {
    if (tabValue !== 1) {
      setNameSearchQueries({});
      setPartNames([]);
    }
  }, [tabValue]);

  // Завантаження списку назв запчастин для автозаповнення
  useEffect(() => {
    if (tabValue === 1) {
      // Знаходимо всі активні пошукові запити
      const activeQueries = Object.values(nameSearchQueries).filter(q => q && q.length >= 2);
      if (activeQueries.length > 0) {
        const latestQuery = activeQueries[activeQueries.length - 1];
        const timeoutId = setTimeout(async () => {
          setLoadingPartNames(true);
          try {
            const params = new URLSearchParams();
            params.append('field', 'name');
            if (latestQuery) {
              params.append('search', latestQuery);
            }
            
            const response = await fetch(`/api/parts/unique-values?${params.toString()}`, {
              credentials: 'include'
            });
            
            if (response.ok) {
              const data = await response.json();
              // Перетворюємо назви на маленькі літери (перша літера маленька, решта як є)
              const formattedNames = (data.values || []).map((name: string) => {
                if (!name) return name;
                return name.charAt(0).toLowerCase() + name.slice(1);
              });
              setPartNames(formattedNames);
            }
          } catch (error) {
            console.error('Помилка завантаження назв запчастин:', error);
          } finally {
            setLoadingPartNames(false);
          }
        }, 300);
        
        return () => clearTimeout(timeoutId);
      } else {
        setPartNames([]);
      }
    }
  }, [nameSearchQueries, tabValue]);

  // Ключ для перевизначених цін каталогу
  const getCatalogPartKey = useCallback((part: any): string => {
    return part?._id?.toString?.() ?? part?._id ?? part?.itemNumber ?? '';
  }, []);

  // Обробка вибору/зняття вибору запчастини
  const handleTogglePartSelection = useCallback((part: any) => {
    const partId = part?._id?.toString?.() ?? part?._id;
    if (!partId) {
      return;
    }

    setSelectedParts(prev => {
      const isSelected = prev.some(p => (p._id?.toString?.() ?? p._id) === partId);
      if (isSelected) {
        // При знятті вибору очищаємо перевизначену ціну
        setCatalogPriceOverrides(prevOverrides => {
          const key = getCatalogPartKey(part);
          if (!(key in prevOverrides)) return prevOverrides;
          const next = { ...prevOverrides };
          delete next[key];
          return next;
        });
        return prev.filter(p => (p._id?.toString?.() ?? p._id) !== partId);
      }
      return [...prev, part];
    });
  }, [getCatalogPartKey]);

  // Додавання вибраних запчастин до списку
  const handleAddSelectedParts = () => {
    // Перевіряємо доступну кількість перед додаванням
    const itemsToAdd = selectedParts.map(part => {
      let name = getPartNameWithCondition(part);
      // Якщо є номер донора, додаємо його в кінці назви в дужках
      if (part.donorNumber && part.donorNumber.trim() !== '') {
        // Перевіряємо, чи номер донора вже не додано в назву
        if (!name.includes(`(${part.donorNumber})`) && !name.includes(`(vin-${part.donorNumber})`)) {
          // Додаємо номер донора в форматі (vin-номер) або просто (номер)
          name = `${name} (vin-${part.donorNumber})`;
        }
      }
      
      // Формуємо марку і модель
      const brandModel = part.brand && part.model 
        ? `${part.brand} ${part.model}`.trim()
        : (part.brand || part.model || '');
      
      // Додаємо мітки China, якщо виробник China
      const { name: nameWithChina, brandModel: brandModelWithChina } = addChinaLabels(name, brandModel, part.manufacturer);
      
      // Отримуємо доступну кількість з каталогу
      const availableQuantity = part.availability?.free ?? 0;
      
      return {
      partId: part._id,
      itemNumber: part.itemNumber,
        name: nameWithChina,
        brandModel: brandModelWithChina,
        donorNumber: part.donorNumber || '',
      quantity: 1,
      price: (() => {
        const override = catalogPriceOverrides[getCatalogPartKey(part)];
        const parsed = override !== undefined ? parseFloat(override) : NaN;
        return !Number.isNaN(parsed) && parsed >= 0 ? parsed : (part.price ?? 0);
      })(),
      available: availableQuantity > 0 ? availableQuantity : undefined
      };
    });
    
    // Перевіряємо, чи всі товари мають достатню кількість (тільки для товарів з partId)
    const itemsWithInsufficientQuantity = itemsToAdd.filter(item =>
      item.partId && item.available !== undefined && item.quantity > item.available
    );
    
    if (itemsWithInsufficientQuantity.length > 0) {
      const itemNames = itemsWithInsufficientQuantity.map(item => item.name || item.itemNumber).join(', ');
      alert(`Недостатня кількість на складі для: ${itemNames}`);
      return;
    }
    
    // Додаємо всі товари одночасно
    if (onAdd(itemsToAdd)) {
      setSelectedParts([]);
      setCatalogPriceOverrides({});
    }
  };

  // Кеш інформації про донорів за номером (щоб не дублювати запити)
  const donorInfoCacheRef = useRef<Map<string, { brand?: string; modelName?: string; year?: any } | null>>(new Map());

  const fetchDonorInfo = useCallback(async (donorNumber: string) => {
    const key = donorNumber.trim();
    if (!key) return null;
    if (donorInfoCacheRef.current.has(key)) {
      return donorInfoCacheRef.current.get(key) ?? null;
    }
    try {
      const response = await fetch(`/api/donors?donorNumber=${encodeURIComponent(key)}`, {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        const info = data?.data
          ? { brand: data.data.brand, modelName: data.data.modelName, year: data.data.year }
          : null;
        donorInfoCacheRef.current.set(key, info);
        return info;
      }
    } catch (error) {
      console.error('Помилка завантаження інформації про донора:', error);
    }
    donorInfoCacheRef.current.set(key, null);
    return null;
  }, []);

  const [donorHints, setDonorHints] = useState<{[key: number]: string}>({});

  // Підказка з інформацією про авто донора після вводу номера
  useEffect(() => {
    if (tabValue !== 1) {
      return;
    }
    const timeoutId = setTimeout(async () => {
      const hints: {[key: number]: string} = {};
      await Promise.all(manualItems.map(async (item, index) => {
        const num = (item.donorNumber || '').trim();
        if (!num) return;
        const info = await fetchDonorInfo(num);
        hints[index] = info
          ? [info.brand, info.modelName, info.year].filter(Boolean).join(' ')
          : 'Донор не знайдено';
      }));
      // Оновлюємо стан лише якщо підказки реально змінилися
      setDonorHints(prev => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(hints);
        if (prevKeys.length === nextKeys.length && nextKeys.every(k => prev[Number(k)] === hints[Number(k)])) {
          return prev;
        }
        return hints;
      });
    }, 400);
    return () => clearTimeout(timeoutId);
  }, [manualItems, fetchDonorInfo, tabValue]);

  const handleAddManual = async () => {
    const validItems = manualItems.filter(item => item.name);

    if (validItems.length === 0) {
      return;
    }

    const itemsWithNumbers = await Promise.all(validItems.map(async (item) => {
      let itemNumber = item.itemNumber;

      if (!itemNumber || itemNumber.trim() === '') {
        itemNumber = generateAutoItemNumber();
      }

      const donorNumber = (item.donorNumber || '').trim();
      let name = normalizeFirstLetter(item.name);
      let brandModel = '';

      if (donorNumber) {
        // Додаємо номер донора в кінець назви у форматі (vin-номер), як для товарів з каталогу
        if (!name.includes(`(${donorNumber})`) && !name.includes(`(vin-${donorNumber})`)) {
          name = `${name} (vin-${donorNumber})`;
        }
        // Заповнюємо «Авто» за даними донора
        const donorInfo = await fetchDonorInfo(donorNumber);
        if (donorInfo) {
          brandModel = `${donorInfo.brand || ''} ${donorInfo.modelName || ''}`.trim();
        }
      }

      const lastItemBrandModel = existingItems.length > 0
        ? (existingItems[existingItems.length - 1] as any).brandModel || ''
        : '';

      return {
        itemNumber,
        name,
        brandModel: brandModel || lastItemBrandModel,
        donorNumber,
        quantity: item.quantity,
        price: item.price
      };
    }));

    if (itemsWithNumbers.some((item) => isPrtNumberInvalid(item.itemNumber))) {
      return;
    }
    
    const added = onAdd(itemsWithNumbers);
    if (added) {
      resetManualForm();
    } else {
      const allDuplicates = itemsWithNumbers.every((item) =>
        existingItems.some((existing) => existing.itemNumber === item.itemNumber)
      );
      if (allDuplicates) {
        resetManualForm();
      }
    }
  };

  const handleAddRow = () => {
    // Генеруємо номер одразу при додаванні рядка
    const autoNumber = generateAutoItemNumber();
    
    setManualItems([...manualItems, {
      itemNumber: autoNumber,
      name: '',
      donorNumber: '',
      quantity: 1,
      price: 0,
      priceDisplay: ''
    }]);
  };

  const handleRemoveRow = (index: number) => {
    if (manualItems.length > 1) {
      const newItems = manualItems.filter((_, i) => i !== index);
      setManualItems(newItems);
      // Очищаємо пошуковий запит для видаленого рядка
      const newQueries = { ...nameSearchQueries };
      delete newQueries[index];
      // Переіндексуємо запити
      const reindexedQueries: {[key: number]: string} = {};
      Object.keys(newQueries).forEach(key => {
        const oldIndex = parseInt(key);
        if (oldIndex > index) {
          reindexedQueries[oldIndex - 1] = newQueries[oldIndex];
        } else if (oldIndex < index) {
          reindexedQueries[oldIndex] = newQueries[oldIndex];
        }
      });
      setNameSearchQueries(reindexedQueries);
      // Очищаємо фокус для видаленого рядка
      const newFocusedFields: {[key: string]: boolean} = {};
      Object.keys(focusedFields).forEach(key => {
        const [field, idx] = key.split('-');
        const oldIndex = parseInt(idx);
        if (oldIndex > index) {
          newFocusedFields[`${field}-${oldIndex - 1}`] = focusedFields[key];
        } else if (oldIndex < index) {
          newFocusedFields[key] = focusedFields[key];
        }
      });
      setFocusedFields(newFocusedFields);
      // Переіндексуємо підказки донора
      const newDonorHints: {[key: number]: string} = {};
      Object.keys(donorHints).forEach(key => {
        const oldIndex = parseInt(key);
        if (oldIndex > index) {
          newDonorHints[oldIndex - 1] = donorHints[oldIndex];
        } else if (oldIndex < index) {
          newDonorHints[oldIndex] = donorHints[oldIndex];
        }
      });
      setDonorHints(newDonorHints);
    }
  };

  const handleUpdateItem = async (index: number, field: string, value: any) => {
    const newItems = [...manualItems];
    
    if (field === 'price') {
      // Оновлюємо і числове значення, і рядкове для відображення
      newItems[index] = { 
        ...newItems[index], 
        price: value,
        priceDisplay: value === 0 ? '' : value.toString()
      };
    } else if (field === 'name') {
      // Оновлюємо назву без автоматичної генерації номера (номер вже генерується при додаванні рядка)
      newItems[index] = { ...newItems[index], [field]: value };
    } else {
      newItems[index] = { ...newItems[index], [field]: value };
    }
    
    setManualItems(newItems);
  };

  // Колонки для таблиці каталогу
  const catalogColumns = useMemo(() => [
    { field: 'checkbox', label: '', minWidth: 30 },
    { field: 'itemNumber', label: 'Номер', minWidth: 30 },
    { field: 'name', label: 'Назва', minWidth: 400 },
    { field: 'brand', label: 'Бренд', minWidth: 100 },
    { field: 'model', label: 'Модель', minWidth: 100 },
    { field: 'price', label: 'Ціна', minWidth: 100 }
  ] as const, []);

  // Функція для отримання української назви
  const getNameUa = useCallback((part: any) => {
    if (!part) return '';
    return getPartNameWithCondition(part);
  }, []);

  // Перевірка, чи запчастина вже додана
  const isPartAdded = useCallback((part: any) => {
    if (!part) return false;
    // Перевіряємо по partId (якщо є) або по itemNumber
    if (part._id) {
      return existingItems.some(item => item.partId === part._id);
    }
    return existingItems.some(item => item.itemNumber === part.itemNumber);
  }, [existingItems]);

  // Функція рендерингу комірки
  const renderCatalogCell = useCallback((part: any | null, column: { field: string; label: string; minWidth: number }, colIndex: number, index: number) => {
    if (!part) return null;
    
    const partId = part._id?.toString?.() ?? part._id;
    const isSelected = selectedParts.some(p => (p._id?.toString?.() ?? p._id) === partId);
    const isAdded = isPartAdded(part);
    
    switch (column.field) {
      case 'checkbox':
        return (
          <Checkbox
            size="small"
            checked={isSelected}
            disabled={isAdded}
            onChange={(e) => {
              e.stopPropagation();
              if (!isAdded) {
                handleTogglePartSelection(part);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          />
        );
      case 'itemNumber':
        return (
          <Typography 
            variant="body2" 
            color={isAdded ? "text.disabled" : "primary"}
            sx={isAdded ? { textDecoration: 'line-through', opacity: 0.6 } : {}}
          >
            {part.itemNumber}
          </Typography>
        );
      case 'name':
        return (
          <Typography 
            variant="body2"
            sx={isAdded ? { textDecoration: 'line-through', opacity: 0.6, color: 'text.disabled' } : {}}
          >
            {getNameUa(part)}
          </Typography>
        );
      case 'brand':
        return (
          <Typography 
            variant="body2" 
            color={isAdded ? "text.disabled" : "text.secondary"}
            sx={isAdded ? { textDecoration: 'line-through', opacity: 0.6 } : {}}
          >
            {part.brand}
          </Typography>
        );
      case 'model':
        return (
          <Typography 
            variant="body2" 
            color={isAdded ? "text.disabled" : "text.secondary"}
            sx={isAdded ? { textDecoration: 'line-through', opacity: 0.6 } : {}}
          >
            {part.model}
          </Typography>
        );
      case 'price': {
        if (isAdded) {
          return (
            <Typography
              variant="body2"
              fontWeight={600}
              align="right"
              sx={{ textDecoration: 'line-through', opacity: 0.6, color: 'text.disabled' }}
            >
              {part.price} {part.currency || 'USD'}
            </Typography>
          );
        }
        // Ціна редагована: можна змінити її для замовлення перед додаванням
        const partKey = getCatalogPartKey(part);
        const overridePrice = catalogPriceOverrides[partKey];
        return (
          <TextField
            size="small"
            value={overridePrice ?? (part.price ?? '')}
            onChange={(e) => {
              // Дозволяємо тільки цифри та одну крапку (кома → крапка)
              let input = e.target.value.replace(/,/g, '.').replace(/[^\d.]/g, '');
              const parts = input.split('.');
              if (parts.length > 2) {
                input = parts[0] + '.' + parts.slice(1).join('');
              }
              setCatalogPriceOverrides(prev => {
                const next = { ...prev };
                if (input === '') {
                  delete next[partKey];
                } else {
                  next[partKey] = input;
                }
                return next;
              });
            }}
            onClick={(e) => e.stopPropagation()}
            inputProps={{
              inputMode: 'decimal',
              style: { textAlign: 'right', padding: '2px 6px', fontSize: '0.8rem' }
            }}
            sx={{
              width: 90,
              '& .MuiInputBase-input': { fontWeight: 600 }
            }}
          />
        );
      }
      default:
        return null;
    }
  }, [selectedParts, isPartAdded, handleTogglePartSelection, getNameUa, catalogPriceOverrides, getCatalogPartKey]);

  return (
    <>
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" component="span">Додати товар</Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {tabValue === 0 && selectedParts.length > 0 && (
              <Button
                variant="contained"
                size="small"
                onClick={handleAddSelectedParts}
              >
                Додати ({selectedParts.length})
              </Button>
            )}
            {tabValue === 1 && (
              <Button
                variant="contained"
                size="small"
                onClick={handleAddManual}
                disabled={
                  manualItems.every(item => !item.name) ||
                  manualItems.some(item => isPrtNumberInvalid(item.itemNumber))
                }
              >
                Додати
              </Button>
            )}
            <IconButton
              onClick={onCloseDialog || onClose}
              size="small"
            >
              <CloseIcon />
            </IconButton>
          </Box>
        </Box>
      </DialogTitle>
      <DialogContent sx={{ p: { xs: 2, md: 3 } }}>
      <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ mb: 2 }}>
        <Tab label="З каталогу" />
        <Tab label="Вручну" />
      </Tabs>

      {tabValue === 0 ? (
        <Box>
          <TextField
            fullWidth
            label="Пошук в каталозі"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Введіть номер товару"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
              endAdornment: searchQuery && (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => {
                    setSearchQuery('');
                    loadCatalogPage(0);
                  }}>
                    <ClearIcon />
                  </IconButton>
                </InputAdornment>
              )
            }}
            sx={{ mb: 2 }}
          />
          {catalogTotalCount > 0 || catalogResults.length > 0 ? (
            <TableContainer 
              sx={{ 
                maxHeight: 470, 
                overflow: 'auto',
                position: 'relative'
              }}
            >
              {/* Індикатор завантаження поверх таблиці */}
          {(searching || loadingCatalog) && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    zIndex: 10,
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    bgcolor: 'background.paper',
                    opacity: 0.9,
                    py: 1,
                    borderBottom: '1px solid',
                    borderColor: 'divider'
                  }}
                >
              <CircularProgress size={24} />
            </Box>
          )}
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: '40px' }}></TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Номер</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Назва</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Бренд</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Модель</TableCell>
                    <TableCell sx={{ fontWeight: 600, textAlign: 'right' }}>Ціна</TableCell>
                  </TableRow>
                </TableHead>
                <VirtualizedTable
                  items={catalogResults}
                  totalCount={catalogTotalCount}
                  itemHeight={40}
                  containerHeight={500}
                  columns={catalogColumns}
                  isSimpleView={true}
                  isEditMode={false}
                  isLoading={loadingCatalog || searching}
                  localChanges={{}}
                  activeCell={null}
                  activeCellValue=""
                  setActiveCell={() => {}}
                  setActiveCellValue={() => {}}
                  setLocalChanges={() => {}}
                  savePartField={async () => {}}
                  handleRowClick={(part) => {
                    if (part && !isPartAdded(part)) {
                      handleTogglePartSelection(part);
                    }
                  }}
                  handleNumberClick={() => () => {}}
                  columnWidths={{}}
                  renderCell={renderCatalogCell}
                  onLoadRange={(startIndex: number, stopIndex: number) => {
                    const itemsPerPage = catalogLimit;
                    const startPage = Math.floor(startIndex / itemsPerPage);
                    const stopPage = Math.floor(stopIndex / itemsPerPage);
                    
                    // Завантажуємо сторінки, які ще не завантажені (як в каталозі)
                    // Використовуємо totalCount, якщо він встановлений, інакше завантажуємо принаймні до stopPage + 1
                    const maxPage = catalogTotalCount > 0 
                      ? Math.floor((catalogTotalCount - 1) / itemsPerPage)
                      : stopPage + 2; // Якщо totalCount не встановлений, завантажуємо ще кілька сторінок вперед
                    
                    for (let p = Math.max(0, startPage - 1); p <= Math.min(stopPage + 1, maxPage); p++) {
                      const pageStart = p * itemsPerPage;
                      const pageEnd = catalogTotalCount > 0 
                        ? Math.min((p + 1) * itemsPerPage, catalogTotalCount)
                        : (p + 1) * itemsPerPage;
                      
                      // Перевіряємо чи сторінка вже завантажена (як в каталозі)
                      const isPageLoaded = pageEnd <= catalogResults.length && 
                        catalogResults.slice(pageStart, pageEnd).every(part => part !== null && part !== undefined);
                      
                      // Перевіряємо, чи сторінка вже завантажується
                      const isPageLoading = loadingPagesRef.current.has(p);
                      
                      if (!isPageLoaded && !isPageLoading) {
                        // Викликаємо loadCatalogPage для завантаження сторінки (як в каталозі)
                        // loadCatalogPage сам керує loadingPagesRef
                        loadCatalogPage(p).catch(() => {
                          // Помилка завантаження сторінки
                          loadingPagesRef.current.delete(p);
                        });
                      }
                    }
                  }}
                  itemsPerPage={catalogLimit}
                />
              </Table>
            </TableContainer>
          ) : !searching && !loadingCatalog && catalogResults.length === 0 ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <Typography variant="body2" color="text.secondary">
                Немає даних для відображення
              </Typography>
            </Box>
          ) : null}
          {!searching && !loadingCatalog && searchQuery.length >= 2 && catalogResults.length === 0 && (
            <Alert severity="info">
              Товар не знайдено в каталозі. Перейдіть на вкладку "Вручну" для додавання.
            </Alert>
          )}
          {!searching && !loadingCatalog && !searchQuery && catalogResults.length === 0 && (
            <Alert severity="info">
              Каталог порожній
            </Alert>
          )}
        </Box>
      ) : (
        <Box>
          {manualItems.map((item, index) => (
            <Box key={`${item.itemNumber || 'manual'}-${index}`} sx={{ mb: 2 }}>
              <Grid container spacing={2} sx={{ alignItems: 'flex-start' }}>
                <Grid item xs={1.5}>
          <TextField
            fullWidth
                    label="Номер товару"
                    value={item.itemNumber}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\s/g, '');
                      handleUpdateItem(index, 'itemNumber', value);
                    }}
                    onPaste={(e) => {
                      e.preventDefault();
                      const pastedText = e.clipboardData.getData('text');
                      const value = pastedText.replace(/\s/g, '');
                      handleUpdateItem(index, 'itemNumber', value);
                    }}
                    size="small"
            error={isPrtNumberInvalid(item.itemNumber)}
                    helperText={isPrtNumberInvalid(item.itemNumber)
                      ? `Номер повинен бути більшим за PRT-${getMinAllowedPrtNumber()}` 
                      : ''}
          />
                </Grid>
                <Grid item xs={5.5}>
                  <Autocomplete
                    freeSolo
                    options={partNames}
                    loading={loadingPartNames}
                    value={item.name || null}
                    inputValue={nameSearchQueries[index] || ''}
                    filterOptions={(options) => options}
                    onInputChange={(_, newValue, reason) => {
                      setNameSearchQueries({ ...nameSearchQueries, [index]: newValue });
                      // Оновлюємо значення тільки при введенні тексту, не при виборі зі списку
                      if (reason === 'input') {
                        handleUpdateItem(index, 'name', newValue);
                      }
                    }}
                    onChange={(_, newValue) => {
                      // Обробляємо вибір зі списку або вільний ввід
                      const value = typeof newValue === 'string' ? newValue : (newValue || '');
                      handleUpdateItem(index, 'name', value);
                      setNameSearchQueries({ ...nameSearchQueries, [index]: value });
                    }}
                    renderInput={(params) => (
          <TextField
                        {...params}
                        label="Назва"
            required
                        size="small"
                      />
                    )}
                    noOptionsText="Немає варіантів"
                    forcePopupIcon
                  />
                </Grid>
                <Grid item xs={1.5}>
                  <Tooltip title={donorHints[index] || ''} arrow placement="top">
                    <TextField
                      fullWidth
                      label="# донора"
                      value={item.donorNumber || ''}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, '');
                        handleUpdateItem(index, 'donorNumber', value);
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pastedText = e.clipboardData.getData('text');
                        const value = pastedText.replace(/\D/g, '');
                        handleUpdateItem(index, 'donorNumber', value);
                      }}
                      size="small"
                      error={donorHints[index] === 'Донор не знайдено'}
                      inputProps={{
                        inputMode: 'numeric',
                        pattern: '[0-9]*'
                      }}
                    />
                  </Tooltip>
                </Grid>
                <Grid item xs={1.25}>
              <TextField
                fullWidth
                label="Кількість"
                    value={focusedFields[`quantity-${index}`] && item.quantity === 1 ? '' : item.quantity}
                    onChange={(e) => {
                      // Дозволяємо тільки цифри
                      const value = e.target.value.replace(/\D/g, '');
                      handleUpdateItem(index, 'quantity', value ? parseInt(value) : 1);
                    }}
                    onBlur={(e) => {
                      // Якщо поле порожнє, встановлюємо 1
                      if (!e.target.value || e.target.value === '') {
                        handleUpdateItem(index, 'quantity', 1);
                      }
                      setFocusedFields(prev => ({ ...prev, [`quantity-${index}`]: false }));
                    }}
                    onFocus={(e) => {
                      setFocusedFields(prev => ({ ...prev, [`quantity-${index}`]: true }));
                      // При фокусі, якщо значення 1, виділяємо весь текст для зручності заміни
                      if (e.target.value === '1') {
                        e.target.select();
                      }
                    }}
                    size="small"
                    inputProps={{
                      inputMode: 'numeric',
                      pattern: '[0-9]*'
                    }}
              />
            </Grid>
                <Grid item xs={1.5}>
                  <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5 }}>
              <TextField
                fullWidth
                label="Ціна"
                      value={focusedFields[`price-${index}`] ? (item.priceDisplay || '') : (item.price === 0 ? '' : (item.priceDisplay || item.price.toString()))}
                      onChange={(e) => {
                        let value = e.target.value;
                        
                        // Спочатку замінюємо всі коми на крапки (глобальна заміна)
                        value = value.replace(/,/g, '.');
                        
                        // Дозволяємо тільки цифри та одну крапку
                        value = value.replace(/[^\d.]/g, '');
                        
                        // Перевіряємо, щоб була тільки одна крапка
                        const parts = value.split('.');
                        if (parts.length > 2) {
                          // Якщо більше однієї крапки, залишаємо тільки першу
                          value = parts[0] + '.' + parts.slice(1).join('');
                        }
                        
                        // Оновлюємо рядкове значення для відображення
                        const newItems = [...manualItems];
                        newItems[index] = { 
                          ...newItems[index], 
                          priceDisplay: value
                        };
                        setManualItems(newItems);
                        
                        // Якщо значення порожнє або тільки крапка, встановлюємо 0
                        const numValue = (value === '' || value === '.') ? 0 : parseFloat(value) || 0;
                        const finalItems = [...newItems];
                        finalItems[index] = { 
                          ...finalItems[index], 
                          price: numValue
                        };
                        setManualItems(finalItems);
                      }}
                      onBlur={(e) => {
                        let value = e.target.value;
                        // Якщо поле порожнє або містить тільки крапку, встановлюємо 0
                        if (!value || value === '' || value === '.') {
                          const newItems = [...manualItems];
                          newItems[index] = { 
                            ...newItems[index], 
                            price: 0,
                            priceDisplay: ''
                          };
                          setManualItems(newItems);
                        } else {
                          // Переконуємося, що значення коректне
                          const numValue = parseFloat(value) || 0;
                          const newItems = [...manualItems];
                          newItems[index] = { 
                            ...newItems[index], 
                            price: numValue,
                            priceDisplay: value
                          };
                          setManualItems(newItems);
                        }
                        setFocusedFields(prev => ({ ...prev, [`price-${index}`]: false }));
                      }}
                      onFocus={(e) => {
                        setFocusedFields(prev => ({ ...prev, [`price-${index}`]: true }));
                        // При фокусі, якщо значення 0, виділяємо весь текст для зручності заміни
                        if (e.target.value === '0' || e.target.value === '') {
                          e.target.select();
                        }
                      }}
                      size="small"
                      inputProps={{
                        inputMode: 'decimal'
                      }}
                    />
                    {manualItems.length > 1 && (
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleRemoveRow(index)}
                        sx={{ mt: 0.5 }}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                </Grid>
                <Grid item xs={0.5}>
                  {index === manualItems.length - 1 && (
                    <IconButton
                      size="small"
                      color="primary"
                      onClick={handleAddRow}
                      sx={{ mt: 0.5 }}
                    >
                      <AddIcon fontSize="small" />
                    </IconButton>
                  )}
                </Grid>
              </Grid>
            </Box>
          ))}
        </Box>
      )}
      </DialogContent>
    </>
  );
}

// Функція для парсингу різних форматів запчастин
function parsePartsInput(input: string): Array<{ itemNumber: string; name: string; quantity: number; price: number; priceInUAH?: number }> {
  const items: Array<{ itemNumber: string; name: string; quantity: number; price: number; priceInUAH?: number }> = [];
  const lines = input.split('\n').filter(line => line.trim());
  
  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;
    
    // Формат 0: "59675" - лише номер (ціна буде взята з бази)
    const format0Match = trimmedLine.match(/^#?(\d+[A-Za-z0-9]*)$/);
    if (format0Match) {
      items.push({
        itemNumber: format0Match[1],
        name: '',
        quantity: 1,
        price: 0 // Ціна буде взята з бази
      });
      continue;
    }
    
    // Формат 0a: "59675-150 грн" або "59538 - 1000 грн" або "59675-150грн" - номер і ціна в грн (ціна ігнорується для USD, але зберігається для підсумку)
    const format0aMatch = trimmedLine.match(/^#?(\d+[A-Za-z0-9]*)\s*-\s*(\d+)\s*(грн|uah)?$/i);
    if (format0aMatch) {
      items.push({
        itemNumber: format0aMatch[1],
        name: '',
        quantity: 1,
        price: 0, // Ціна ігнорується для USD, буде взята з бази
        priceInUAH: parseFloat(format0aMatch[2]) // Зберігаємо ціну в грн для підсумку
      });
      continue;
    }
    
    // Формат 0b: "59675-150грн" - номер і ціна в грн без пробілу
    const format0bMatch = trimmedLine.match(/^#?(\d+[A-Za-z0-9]*)-(\d+)(грн|uah)$/i);
    if (format0bMatch) {
      items.push({
        itemNumber: format0bMatch[1],
        name: '',
        quantity: 1,
        price: 0, // Ціна ігнорується для USD, буде взята з бази
        priceInUAH: parseFloat(format0bMatch[2]) // Зберігаємо ціну в грн для підсумку
      });
      continue;
    }
    
    // Формат 0c: "44624- телевізор 6795грн" - номер, назва і ціна в грн без пробілу між назвою та ціною
    const format0cMatch = trimmedLine.match(/^#?(\d+[A-Za-z0-9]*)-(.+?)\s*(\d+)(грн|uah)$/i);
    if (format0cMatch) {
      items.push({
        itemNumber: format0cMatch[1],
        name: format0cMatch[2].trim(),
        quantity: 1,
        price: 0, // Ціна ігнорується для USD, буде взята з бази
        priceInUAH: parseFloat(format0cMatch[3]) // Зберігаємо ціну в грн для підсумку
      });
      continue;
    }
    
    // Формат 0d: "58409- трос 800 грн" - номер, назва і ціна в грн з пробілами
    const format0dMatch = trimmedLine.match(/^#?(\d+[A-Za-z0-9]*)-(.+?)\s+(\d+)\s*(грн|uah)$/i);
    if (format0dMatch) {
      items.push({
        itemNumber: format0dMatch[1],
        name: format0dMatch[2].trim(),
        quantity: 1,
        price: 0, // Ціна ігнорується для USD, буде взята з бази
        priceInUAH: parseFloat(format0dMatch[3]) // Зберігаємо ціну в грн для підсумку
      });
      continue;
    }
    
    // Формат 0e: "Аморт капота -100грн" - назва і ціна в грн без номера (ручне введення)
    const format0eMatch = trimmedLine.match(/^([^\d-]+)\s*-\s*(\d+)\s*(грн|uah)$/i);
    if (format0eMatch) {
      items.push({
        itemNumber: format0eMatch[1].trim(), // Назва як номер для ручного введення
        name: format0eMatch[1].trim(),
        quantity: 1,
        price: 0,
        priceInUAH: parseFloat(format0eMatch[2])
      });
      continue;
    }
    
    // Формат 0f: "Аморт капота -100грн (А7)" - назва, ціна в грн і додаткова інформація в дужках
    const format0fMatch = trimmedLine.match(/^([^\d-]+)\s*-\s*(\d+)\s*(грн|uah)\s*\((.+)\)$/i);
    if (format0fMatch) {
      items.push({
        itemNumber: format0fMatch[1].trim(), // Назва як номер для ручного введення
        name: `${format0fMatch[1].trim()} (${format0fMatch[3]})`, // Додаємо інформацію з дужок до назви
        quantity: 1,
        price: 0,
        priceInUAH: parseFloat(format0fMatch[2])
      });
      continue;
    }
    
    // Формат 0g: "49714 замок задніх дверей правий (vin-5738) 2000грн" - номер, назва, інформація в дужках і ціна в грн
    const format0gMatch = trimmedLine.match(/^(\d+)\s+(.+?)\s+\((.+)\)\s*(\d+)(грн|uah)$/i);
    if (format0gMatch) {
      items.push({
        itemNumber: format0gMatch[1],
        name: `${format0gMatch[2].trim()} (${format0gMatch[3]})`,
        quantity: 1,
        price: 0, // Ціна ігнорується для USD, буде конвертована з грн
        priceInUAH: parseFloat(format0gMatch[4])
      });
      continue;
    }
    
    // Формат 0h: "привідний блок дверей лівий 750грн" - назва і ціна в грн без номера (ручне введення)
    const format0hMatch = trimmedLine.match(/^([^\d]+)\s*(\d+)(грн|uah)$/i);
    if (format0hMatch) {
      items.push({
        itemNumber: format0hMatch[1].trim(), // Назва як номер для ручного введення
        name: format0hMatch[1].trim(),
        quantity: 1,
        price: 0,
        priceInUAH: parseFloat(format0hMatch[2])
      });
      continue;
    }
    
    // Формат 1: "44641-25$" або "44641 - 25$" - номер і ціна в USD
    const format1Match = trimmedLine.match(/^#?(\d+[A-Za-z0-9]*)\s*-\s*(\d+)\s*\$$/);
    if (format1Match) {
      items.push({
        itemNumber: format1Match[1],
        name: '',
        quantity: 1,
        price: parseFloat(format1Match[2])
      });
      continue;
    }
    
    // Формат 1a: "Цапфа#63304-14060 грн" - назва, номер і ціна в грн з #
    const format1aMatch = trimmedLine.match(/^([^\d#]+)\s+#(\d+[A-Za-z0-9]*)-(\d+)\s*(грн|uah)$/i);
    if (format1aMatch) {
      items.push({
        itemNumber: format1aMatch[2],
        name: normalizeFirstLetter(format1aMatch[1].trim()),
        quantity: 1,
        price: 0, // Ціна ігнорується для USD, буде конвертована з грн
        priceInUAH: parseFloat(format1aMatch[3])
      });
      continue;
    }
    
    // Формат 1b: "Ричаг#63296-3650 грн" - назва, номер і ціна в грн з # без пробілу
    const format1bMatch = trimmedLine.match(/^([^\d#]+)\s+#(\d+[A-Za-z0-9]*)-(\d+)(грн|uah)$/i);
    if (format1bMatch) {
      items.push({
        itemNumber: format1bMatch[2],
        name: normalizeFirstLetter(format1bMatch[1].trim()),
        quantity: 1,
        price: 0, // Ціна ігнорується для USD, буде конвертована з грн
        priceInUAH: parseFloat(format1bMatch[3])
      });
      continue;
    }
    
    // Формат 1c: "Ручка #62512-70$" або "Ричаг#63299-180$" або "Наконечник #65032-80$" - назва, номер і ціна в USD з #
    const format1cMatch = trimmedLine.match(/^([^\d#]+)\s+#(\d+[A-Za-z0-9]*)[–-](\d+)\$$/);
    if (format1cMatch) {
      items.push({
        itemNumber: format1cMatch[2],
        name: normalizeFirstLetter(format1cMatch[1].trim()),
        quantity: 1,
        price: parseFloat(format1cMatch[3])
      });
      continue;
    }
    
    // Формат 1d: "Ручка #62512-70" - назва, номер і ціна без $
    const format1dMatch = trimmedLine.match(/^([^\d#]+)\s+#(\d+[A-Za-z0-9]*)-(\d+)$/);
    if (format1dMatch) {
      items.push({
        itemNumber: format1dMatch[2],
        name: normalizeFirstLetter(format1dMatch[1].trim()),
        quantity: 1,
        price: parseFloat(format1dMatch[3])
      });
      continue;
    }
    
    // Формат 1e: "Ручка #62512" - назва і номер з # без ціни
    const format1eMatch = trimmedLine.match(/^([^\d#]+)\s+#(\d+[A-Za-z0-9]*)$/);
    if (format1eMatch) {
      items.push({
        itemNumber: format1eMatch[2],
        name: normalizeFirstLetter(format1eMatch[1].trim()),
        quantity: 1,
        price: 0
      });
      continue;
    }
    
    // Формат 1f: "Ручка 62512-70$" - назва, номер і ціна без #
    const format1fMatch = trimmedLine.match(/^([^\d]+)\s+(\d+[A-Za-z0-9]*)-(\d+)\$$/);
    if (format1fMatch) {
      items.push({
        itemNumber: format1fMatch[2],
        name: normalizeFirstLetter(format1fMatch[1].trim()),
        quantity: 1,
        price: parseFloat(format1fMatch[3])
      });
      continue;
    }
    
    // Формат 1g: "Ручка 62512-70" - назва, номер і ціна без # і без $
    const format1gMatch = trimmedLine.match(/^([^\d]+)\s+(\d+[A-Za-z0-9]*)-(\d+)$/);
    if (format1gMatch) {
      items.push({
        itemNumber: format1gMatch[2],
        name: normalizeFirstLetter(format1gMatch[1].trim()),
        quantity: 1,
        price: parseFloat(format1gMatch[3])
      });
      continue;
    }
    
    // Формат 1h: "Ручка #62512 70$" - назва, номер і ціна без дефісу
    const format1hMatch = trimmedLine.match(/^([^\d#]+)\s+#(\d+[A-Za-z0-9]*)\s+(\d+)\$$/);
    if (format1hMatch) {
      items.push({
        itemNumber: format1hMatch[2],
        name: normalizeFirstLetter(format1hMatch[1].trim()),
        quantity: 1,
        price: parseFloat(format1hMatch[3])
      });
      continue;
    }
    
    // Формат 1i: "Ручка #62512 70" - назва, номер і ціна без дефісу і без $
    const format1iMatch = trimmedLine.match(/^([^\d#]+)\s+#(\d+[A-Za-z0-9]*)\s+(\d+)$/);
    if (format1iMatch) {
      items.push({
        itemNumber: format1iMatch[2],
        name: normalizeFirstLetter(format1iMatch[1].trim()),
        quantity: 1,
        price: parseFloat(format1iMatch[3])
      });
      continue;
    }
    
    // Формат 2: "стоп-20" - текстовий номер і ціна (ручне введення)
    const format2Match = trimmedLine.match(/^([a-zA-Zа-яА-ЯёЁіїІєЄґҐ]+[a-zA-Zа-яА-ЯёЁіїІєЄґҐ0-9-]*)-(\d+)\$$/);
    if (format2Match) {
      items.push({
        itemNumber: format2Match[1],
        name: format2Match[1], // Для ручного введення назва = номер
        quantity: 1,
        price: parseFloat(format2Match[2])
      });
      continue;
    }
    
    // Формат 2a: "молдінг лівий 50" - текст і ціна без $ (ручне введення)
    const format2aMatch = trimmedLine.match(/^([a-zA-Zа-яА-ЯёЁіїІєЄґҐ\s]+)\s+(\d+)$/);
    if (format2aMatch) {
      items.push({
        itemNumber: format2aMatch[1].trim(),
        name: normalizeFirstLetter(format2aMatch[1].trim()),
        quantity: 1,
        price: parseFloat(format2aMatch[2])
      });
      continue;
    }
    
    // Формат 2b: "молдінг" - просто текст без ціни (ручне введення)
    const format2bMatch = trimmedLine.match(/^([a-zA-Zа-яА-ЯёЁіїІєЄґҐ\s]+)$/);
    if (format2bMatch) {
      items.push({
        itemNumber: format2bMatch[1].trim(),
        name: normalizeFirstLetter(format2bMatch[1].trim()),
        quantity: 1,
        price: 0
      });
      continue;
    }
    
    // Формат 3: "Фонарь 53477-50" - назва, номер і ціна
    const format3Match = trimmedLine.match(/^([^\d]+)\s+(\d+[A-Za-z0-9]*)-(\d+)$/);
    if (format3Match) {
      items.push({
        itemNumber: format3Match[2],
        name: normalizeFirstLetter(format3Match[1].trim()),
        quantity: 1,
        price: parseFloat(format3Match[3])
      });
      continue;
    }
    
    // Формат 4: "40547 газовий упор капота Лів. $20" - номер, назва і ціна
    const format4Match = trimmedLine.match(/^(\d+[A-Za-z0-9]*)\s+(.+?)\s+\$(\d+)$/);
    if (format4Match) {
      items.push({
        itemNumber: format4Match[1],
        name: normalizeFirstLetter(format4Match[2].trim()),
        quantity: 1,
        price: parseFloat(format4Match[3])
      });
      continue;
    }
    
    // Формат 5: "57855 докатка / запасне колесо (vin-9872) $70" - номер, назва з дужками і ціна
    const format5Match = trimmedLine.match(/^(\d+[A-Za-z0-9]*)\s+(.+?)\s+\$(\d+)$/);
    if (format5Match) {
      items.push({
        itemNumber: format5Match[1],
        name: normalizeFirstLetter(format5Match[2].trim()),
        quantity: 1,
        price: parseFloat(format5Match[3])
      });
      continue;
    }
    
    // Загальний формат: спроба знайти номер і ціну в рядку
    const numberMatch = trimmedLine.match(/(\d+[A-Za-z0-9]*)/);
    const priceMatch = trimmedLine.match(/\$(\d+)/);
    
    if (numberMatch && priceMatch) {
      const name = trimmedLine
        .replace(numberMatch[0], '')
        .replace(/\$\d+/, '')
        .replace(/\(.*?\)/, '')
        .trim();
      
      items.push({
        itemNumber: numberMatch[1],
        name: normalizeFirstLetter(name),
        quantity: 1,
        price: parseFloat(priceMatch[1])
      });
    }
  }
  
  return items;
}

// Компонент для розпізнавання запчастин
function PartRecognitionDialog({
  open,
  onClose,
  onAddRecognized,
  existingSaleItems = [],
  usdRate = null
}: {
  open: boolean;
  onClose: () => void;
  onAddRecognized: (items: Array<{ itemNumber: string; name: string; quantity: number; price: number; priceInUAH?: number; partId?: string; fromDatabase?: boolean; brandModel?: string; available?: number }>) => void;
  existingSaleItems?: Array<{ itemNumber?: string }>;
  usdRate?: number | null;
}) {
  const [inputText, setInputText] = useState('');
  const [recognizedItems, setRecognizedItems] = useState<Array<{ itemNumber: string; name: string; quantity: number; price: number; priceInUAH?: number; partId?: string; fromDatabase?: boolean; brandModel?: string; available?: number }>>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [prtCounterReady, setPrtCounterReady] = useState(false);
  const nextPrtNumberRef = useRef(0);
  
  // Функція для отримання максимального PRT-номера з існуючих товарів
  const getMaxPrtFromExistingItems = useCallback(() => {
    let max = 0;
    for (const item of existingSaleItems) {
      const match = (item.itemNumber || '').match(/^PRT-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > max) {
          max = num;
        }
      }
    }
    return max;
  }, [existingSaleItems]);
  
  // Функція для генерації PRT-номерів
  const generatePrtNumber = useCallback((): string => {
    nextPrtNumberRef.current += 1;
    return `PRT-${nextPrtNumberRef.current}`;
  }, []);
  
  // Завантаження максимального PRT-номера при відкритті діалогу
  useEffect(() => {
    if (!open) return;
    
    const initializePrtCounter = async () => {
      try {
        // Отримуємо максимальний номер з сервера
        const response = await fetch('/api/sales?maxPrtNumber=true', {
          credentials: 'include'
        });
        let serverMax = 0;
        if (response.ok) {
          const data = await response.json();
          serverMax = data.maxPrtNumber || 0;
        }
        
        // Отримуємо максимальний номер з існуючих товарів у замовленні
        const existingMax = getMaxPrtFromExistingItems();
        
        // Встановлюємо лічильник на максимум з двох джерел
        nextPrtNumberRef.current = Math.max(serverMax, existingMax);
        setPrtCounterReady(true);
      } catch (error) {
        console.error('Помилка при ініціалізації лічильника PRT:', error);
        // У разі помилки використовуємо тільки існуючі товари
        nextPrtNumberRef.current = getMaxPrtFromExistingItems();
        setPrtCounterReady(true);
      }
    };
    
    initializePrtCounter();
  }, [open, getMaxPrtFromExistingItems]);

  const handleRecognize = async () => {
    setIsProcessing(true);
    setRecognizedItems([]); // Очищаємо попередні результати перед новим розпізнаванням
    
    // Парсинг тексту та розпізнавання запчастин
    const parsedItems = parsePartsInput(inputText);
    
    // Розділяємо на номери для пошуку в базі та ручні записи
    const itemsToSearch: string[] = [];
    const manualItems: Array<{ itemNumber: string; name: string; quantity: number; price: number; priceInUAH?: number }> = [];
    
    parsedItems.forEach(item => {
      // Якщо номер починається з цифри - шукаємо в базі
      if (/^\d/.test(item.itemNumber)) {
        itemsToSearch.push(item.itemNumber);
      } else {
        // Ручне введення (наприклад "стоп-20")
        manualItems.push(item);
      }
    });
    
    // Шукаємо запчастини в базі
    const databaseItems: Array<{ itemNumber: string; name: string; quantity: number; price: number; priceInUAH?: number; partId?: string; fromDatabase?: boolean; brandModel?: string; available?: number }> = [];
    
    if (itemsToSearch.length > 0) {
      try {
        // Пошук кожного номера окремо
        const searchPromises = itemsToSearch.map(async (itemNumber) => {
          try {
            const response = await fetch(`/api/parts?itemNumber=${encodeURIComponent(itemNumber)}&limit=1`, {
              credentials: 'include'
            });
            if (response.ok) {
              const data = await response.json();
              const parts = data.parts || [];
              if (parts.length > 0) {
                const part = parts[0];
                // Знаходимо відповідну ціну з парсингу
                const parsedItem = parsedItems.find(p => p.itemNumber === itemNumber);
                
                // Формуємо назву з номером донора
                let name = getPartNameWithCondition(part);
                if (part.donorNumber && part.donorNumber.trim() !== '') {
                  if (!name.includes(`(${part.donorNumber})`) && !name.includes(`(vin-${part.donorNumber})`)) {
                    name = `${name} (vin-${part.donorNumber})`;
                  }
                }
                
                // Формуємо марку і модель
                const brandModel = part.brand && part.model 
                  ? `${part.brand} ${part.model}`.trim()
                  : (part.brand || part.model || '');
                
                // Додаємо мітки China, якщо виробник China
                const { name: nameWithChina, brandModel: brandModelWithChina } = addChinaLabels(name, brandModel, part.manufacturer);
                
                // Отримуємо доступну кількість
                const availableQuantity = part.availability?.free ?? 0;
                
                // Якщо є ціна в грн і курс, конвертуємо в USD
                let finalPrice = parsedItem?.price || part.price || 0;
                if (parsedItem?.priceInUAH && usdRate && usdRate > 0) {
                  const priceInUSD = parsedItem.priceInUAH / usdRate;
                  // Кратність $0.25 - округлюємо до найближчого 0.25
                  finalPrice = Math.round(priceInUSD * 4) / 4;
                }
                
                return {
                  itemNumber: part.itemNumber,
                  name: nameWithChina,
                  quantity: parsedItem?.quantity || 1,
                  price: finalPrice,
                  priceInUAH: parsedItem?.priceInUAH, // Зберігаємо оригінальну ціну в грн
                  partId: part._id,
                  brandModel: brandModelWithChina,
                  available: availableQuantity > 0 ? availableQuantity : undefined,
                  fromDatabase: true
                };
              }
            }
            return null;
          } catch (error) {
            console.error(`Помилка пошуку запчастини ${itemNumber}:`, error);
            return null;
          }
        });
        
        const results = await Promise.all(searchPromises);
        results.forEach(result => {
          if (result) {
            databaseItems.push(result);
          }
        });
      } catch (error) {
        console.error('Помилка пошуку запчастин:', error);
      }
    }
    
    // Додаємо ручні записи, яких не знайдено в базі
    const lastItemBrandModel = existingSaleItems.length > 0 
      ? (existingSaleItems[existingSaleItems.length - 1] as any).brandModel || ''
      : '';
    
    manualItems.forEach(item => {
      // Якщо є ціна в грн і курс, конвертуємо в USD для ручних записів
      let finalPrice = item.price;
      if (item.priceInUAH && usdRate && usdRate > 0) {
        const priceInUSD = item.priceInUAH / usdRate;
        // Кратність $0.25 - округлюємо до найближчого 0.25
        finalPrice = Math.round(priceInUSD * 4) / 4;
      }
      
      databaseItems.push({
        itemNumber: generatePrtNumber(), // Генеруємо PRT-номер для ручних записів
        name: item.itemNumber, // Використовуємо оригінальний текст як назву
        quantity: item.quantity,
        price: finalPrice, // Використовує конвертовану ціну
        priceInUAH: item.priceInUAH, // Зберігаємо оригінальну ціну в грн
        brandModel: lastItemBrandModel,
        fromDatabase: false
      });
    });
    
    setRecognizedItems(databaseItems);
    setIsProcessing(false);
  };

  const handleAddAll = () => {
    if (recognizedItems.length > 0) {
      onAddRecognized(recognizedItems);
      setInputText('');
      setRecognizedItems([]);
      onClose();
    }
  };

  const handleClose = () => {
    setInputText('');
    setRecognizedItems([]);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2
        }
      }}
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6">Розпізнавання запчастин</Typography>
          <IconButton onClick={handleClose} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>
      <DialogContent sx={{ p: 2 }}>
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Вставте список запчастин для розпізнавання:
          </Typography>
          <TextField
            fullWidth
            multiline
            rows={8}
            placeholder="Наприклад:
44641-25$
44642-25$
45358-5$
Кріплення 39400-20"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            sx={{ 
              fontFamily: 'monospace',
              fontSize: '0.875rem'
            }}
          />
        </Box>
        
        <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
          <Button
            variant="contained"
            onClick={handleRecognize}
            disabled={!inputText.trim() || isProcessing}
            startIcon={isProcessing ? <CircularProgress size={20} /> : <SearchIcon />}
          >
            Розпізнати
          </Button>
          <Button
            variant="outlined"
            onClick={() => {
              setInputText('');
              setRecognizedItems([]);
            }}
            disabled={!inputText.trim()}
          >
            Очистити
          </Button>
        </Box>

        {recognizedItems.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Розпізнано {recognizedItems.length} запчастин:
            </Typography>
            <Box sx={{ 
              bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'), 
              borderRadius: 1, 
              p: 1, 
              maxHeight: 300, 
              overflowY: 'auto' 
            }}>
              {recognizedItems.map((item, index) => (
                <Box 
                  key={index} 
                  sx={{ 
                    display: 'flex', 
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    p: 1,
                    borderBottom: index < recognizedItems.length - 1 ? '1px solid' : 'none',
                    borderColor: 'divider',
                    borderRadius: 0.5
                  }}
                >
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="body2" fontWeight={600}>
                      {item.itemNumber}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {item.name}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <Chip 
                      size="small" 
                      label={item.fromDatabase ? 'З бази' : 'Ручне'} 
                      color={item.fromDatabase ? 'success' : 'warning'}
                      variant="outlined"
                    />
                    <Typography variant="body2">
                      {item.quantity} шт
                    </Typography>
                    <Typography variant="body2" fontWeight={600}>
                      ${item.price}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2, pt: 0 }}>
        <Button onClick={handleClose}>
          Скасувати
        </Button>
        <Button
          variant="contained"
          onClick={handleAddAll}
          disabled={recognizedItems.length === 0}
        >
          Додати все ({recognizedItems.length})
        </Button>
      </DialogActions>
    </Dialog>
  );
}