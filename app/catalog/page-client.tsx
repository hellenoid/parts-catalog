'use client';

import React, { useState, useEffect, useLayoutEffect, useRef, Suspense, memo, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNotificationContext } from '../contexts/NotificationContext';
import {
  Box,
  Container,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Typography,
  InputAdornment,
  useMediaQuery,
  useTheme,
  Card,
  CardContent,
  Grid,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogActions,
  IconButton,
  ImageList,
  ImageListItem,
  Button,
  Menu,
  MenuItem,
  Divider,
  CircularProgress,
  Autocomplete,
  Skeleton,
  Switch,
  FormControlLabel,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Tooltip,
  Select,
  FormControl,
  InputLabel,
  Fab,
  Badge,
  Zoom,
  Popover,
  Alert,
  Collapse
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import CloseIcon from '@mui/icons-material/Close';
import TuneIcon from '@mui/icons-material/Tune';
import AddBrandForm from '../components/AddBrandForm';
import AddPartForm from '../components/AddPartForm';
import ProductImageGallery from '../components/ImageGallery';
import ImageGallery from '../components/ImageGallery';
import ImageWithFallback from '../components/ImageWithFallback';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import ScrollToTop from '../components/ScrollToTop';
import ErrorBoundary from '../components/ErrorBoundary';
import { useAuth } from '../hooks/useAuth';
import CatalogDataTable from '../components/CatalogDataTable';
import { formatDate, formatDateTime } from '../lib/date-utils';
import { getPartDisplayName, getPartPositionSideSuffix } from '../lib/part-display-name';
import CompatibilityCarsDisplay from '../components/CompatibilityCarsDisplay';
import CarDetailsModal from '../components/CarDetailsModal';
import ClearIcon from '@mui/icons-material/Clear';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import SearchIcon from '@mui/icons-material/Search';
import FormatQuoteIcon from '@mui/icons-material/FormatQuote';
import ViewListIcon from '@mui/icons-material/ViewList';
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import EditIcon from '@mui/icons-material/Edit';
import ShareIcon from '@mui/icons-material/Share';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import InfoIcon from '@mui/icons-material/Info';
import SyncIcon from '@mui/icons-material/Sync';
import SettingsIcon from '@mui/icons-material/Settings';

// === Універсальний мобільний селектор для фільтрів ===
// (імпорти useState, TextField, Dialog, DialogContent, DialogTitle, IconButton, CloseIcon видалені, бо вже є у груповому імпорті)

interface MobileSelectDialogProps {
  open: boolean;
  onClose: () => void;
  options: string[];
  value: string;
  onChange: (val: string) => void;
  label: string;
  translationsMap?: Record<string, string>; // Додаємо опціональну мапу перекладів для пошуку по обох мовах
  aliasesMap?: Map<string, string[]>; // Мапа "канонічна назва -> альтернативні назви" (OE-довідник)
}

const MobileSelectDialog = ({ open, onClose, options, value, onChange, label, translationsMap = {}, aliasesMap }: MobileSelectDialogProps) => {
  const [search, setSearch] = useState('');
  // Створюємо обернену мапу: ua -> ru (для пошуку)
  const uaToRuMap: Record<string, string> = {};
  Object.entries(translationsMap).forEach(([ru, ua]) => {
    uaToRuMap[ua.toLowerCase().trim()] = ru;
  });
  
  const searchTokens = search.toLowerCase().split(/\s+/).filter(Boolean);
  const filteredOptions = options.filter(opt => {
    const optLower = opt.toLowerCase().trim();
    const searchLower = search.toLowerCase();
    // Перевіряємо українську назву
    if (optLower.includes(searchLower)) return true;
    // Перевіряємо відповідну російську назву
    const ruName = uaToRuMap[optLower];
    if (ruName && ruName.toLowerCase().includes(searchLower)) return true;
    // Збіг з альтернативною назвою з OE-довідника:
    // відображається канонічна назва, навіть якщо збіглась альтернативна
    const aliases = aliasesMap?.get(optLower);
    if (aliases && aliases.length > 0) {
      const aliasText = aliases.join(' ').toLowerCase();
      if (aliasText.includes(searchLower)) return true;
      // Кожне слово запиту може збігатися з назвою або її альтернативами
      if (searchTokens.length > 1) {
        const fullText = `${optLower} ${aliasText}`;
        if (searchTokens.every((token) => fullText.includes(token))) return true;
      }
    }
    return false;
  });
  // Додаю стиль для скролу списку опцій у MobileSelectDialog
  const optionsListStyle = {
    maxHeight: 'calc(100vh - 140px)', // 140px — запас на заголовок і поле пошуку
    overflowY: 'auto',
  };
  return (
    <Dialog open={open} onClose={onClose} fullScreen>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', pr: 4 }}>
        {label}
        <IconButton
          aria-label="close"
          onClick={onClose}
          sx={{ position: 'absolute', right: 8, top: 8 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          label={label}
          placeholder="Введіть для часткового пошуку або виберіть зі списку для точного збігу"
          value={search}
          onChange={e => setSearch(e.target.value)}
          onKeyPress={(e) => {
            if (e.key === 'Enter' && search.trim()) {
              // Якщо значення в лапках, залишаємо як є для точного збігу
              if (search.trim().startsWith('"') && search.trim().endsWith('"')) {
                onChange(search.trim());
              } else {
                // Дозволяємо вводити часткові значення
                onChange(search.trim());
              }
              onClose();
            }
          }}
          sx={{
            mb: 2,
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            }
          }}
        />
        <List sx={optionsListStyle}>
          {filteredOptions.map(opt => {
            // Знаходимо російську назву для відображення
            const ruName = uaToRuMap[opt.toLowerCase().trim()];
            return (
            <ListItemButton
              key={opt}
              selected={value === opt}
              onClick={() => {
                onChange(opt);
                onClose();
              }}
            >
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Typography variant="body2">{opt}</Typography>
                      {ruName && label === 'Назва' && (
                        <Typography 
                          variant="body2" 
                          sx={{ 
                            fontSize: '0.75rem', 
                            color: 'text.secondary',
                            opacity: 0.7
                          }}
                        >
                          ({ruName})
                        </Typography>
                      )}
                    </Box>
                  }
                />
            </ListItemButton>
            );
          })}
          {/* Додаємо опцію для введеного значення, якщо воно не є в списку */}
          {search.trim() && !options.includes(search.trim()) && (
            <ListItemButton
              onClick={() => {
                onChange(search.trim());
                onClose();
              }}
              sx={{ 
                backgroundColor: 'action.hover',
                '&:hover': {
                  backgroundColor: 'action.selected'
                }
              }}
            >
              <Typography variant="body2" color="text.secondary">
                Використати: "{search.trim()}"
              </Typography>
            </ListItemButton>
          )}
        </List>
      </DialogContent>
    </Dialog>
  );
};

interface AvtoproLinkInfo {
  partNumber: string;
  name?: string;
  url: string;
}

export interface Part {
  _id: string;
  itemNumber: string;
  name: string;
  nameUa?: string;
  oeNameApplied?: boolean;
  hasOeCompatibility?: boolean;
  avtoproLink?: AvtoproLinkInfo | null;
  brand: string;
  model: string;
  body: string | null;
  equipment: string | null;
  engine: string | null;
  year: string | null;
  position: string | null;
  side: string | null;
  donorNumber: string | null;
  price: number;
  supply: string | null;
  color: string | null;
  manufacturer: string | null;
  manufacturerNumber: string | null;
  crossNumbers: string[];
  comment: string | null;
  note: string | null;
  condition: string | null;
  conditionAssessment: string | null;
  marking: string | null;
  images: string[];
  availability: {
    free: number;
    reserved: number;
    expected: number;
  };
  createdAt: string;
  priceChangedAt?: string | null;
  updatedAt: string;
}

export interface Filters {
  name: string;
  brand: string;
  model: string;
  year: string;
  condition: string;
  conditionAssessment: string;
  itemNumber: string;
  body: string;
  equipment: string;
  engine: string;
  price: string;
  supply: string;
  manufacturer: string;
  manufacturerNumber: string;
  crossNumbers: string;
  position: string;
  side: string;
  color: string;
  donorNumber: string;
}

const initialFilters: Filters = {
  name: '',
  brand: '',
  model: '',
  year: '',
  condition: '',
  conditionAssessment: '',
  itemNumber: '',
  body: '',
  equipment: '',
  engine: '',
  price: '',
  supply: '',
  manufacturer: '',
  manufacturerNumber: '',
  crossNumbers: '',
  position: '',
  side: '',
  color: '',
  donorNumber: ''
};

type PartGroupsState = Record<string, { parts: Map<string, Part>; name: string }>;
type StoredPartGroup = { parts?: Part[]; name?: string };

const createEmptyPartGroups = (): PartGroupsState => ({
  list_1: { parts: new Map(), name: 'Список 1' },
  list_2: { parts: new Map(), name: 'Список 2' },
  list_3: { parts: new Map(), name: 'Список 3' }
});

const readStoredBoolean = (key: string, fallback = false): boolean => {
  try {
    const saved = localStorage.getItem(key);
    return saved !== null ? Boolean(JSON.parse(saved)) : fallback;
  } catch {
    return fallback;
  }
};

const parseStoredPartGroups = (saved: string | null): PartGroupsState => {
  if (!saved) {
    return createEmptyPartGroups();
  }

  try {
    const parsed = JSON.parse(saved) as Record<string, StoredPartGroup>;
    const groups: PartGroupsState = {};
    const listGroups = Object.entries(parsed)
      .filter(([groupId]) => groupId.startsWith('list_'))
      .slice(0, 3);

    listGroups.forEach(([, groupData], index) => {
      if (groupData?.parts && Array.isArray(groupData.parts)) {
        const partsMap = new Map<string, Part>();
        groupData.parts.forEach((part) => {
          if (part?._id) {
            partsMap.set(part._id, part);
          }
        });
        groups[`list_${index + 1}`] = {
          parts: partsMap,
          name: groupData.name || `Список ${index + 1}`
        };
      }
    });

    for (let i = Object.keys(groups).length; i < 3; i++) {
      groups[`list_${i + 1}`] = { parts: new Map(), name: `Список ${i + 1}` };
    }

    return groups;
  } catch {
    return createEmptyPartGroups();
  }
};

const parseStoredCreatedGroups = (saved: string | null): Set<string> => {
  if (!saved) {
    return new Set(['list_1']);
  }

  try {
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      return new Set(['list_1']);
    }
    return new Set(
      parsed.filter((id): id is string => typeof id === 'string' && ['list_1', 'list_2', 'list_3'].includes(id))
    );
  } catch {
    return new Set(['list_1']);
  }
};

// Функція для нормалізації номерів (видалення дефісів)
const normalizeNumber = (number: string) => number.replace(/-/g, '');

// Функція для генерації URL з параметрами фільтрів
const generateShareUrl = (filters: Filters, universalNumberSearch: string, exactMatch: boolean, inStockOnly: boolean): string => {
  const params = new URLSearchParams();
  
  // Додаємо фільтри
  Object.entries(filters).forEach(([key, value]) => {
    if (value && value.trim()) {
      params.append(key, value.trim());
    }
  });
  
  // Додаємо пошук
  if (universalNumberSearch && universalNumberSearch.trim()) {
    params.append('search', universalNumberSearch.trim());
  }
  
  // Додаємо опції
  if (exactMatch) {
    params.append('exactMatch', 'true');
  }
  if (inStockOnly) {
    params.append('inStockOnly', 'true');
  }
  
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const queryString = params.toString();
  return queryString ? `${baseUrl}/catalog?${queryString}` : `${baseUrl}/catalog`;
};

// Функція для генерації URL для конкретної запчастини за номером товару
const generatePartShareUrl = (itemNumber: string): string => {
  const params = new URLSearchParams();
  params.append('itemNumber', itemNumber);
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  return `${baseUrl}/catalog?${params.toString()}`;
};

// Функція для застосування параметрів з URL до фільтрів
const applyUrlParamsToFilters = (searchParams: URLSearchParams): {
  filters: Filters;
  universalNumberSearch: string;
  exactMatch: boolean;
  inStockOnly: boolean;
  selectedParts?: string[];
  itemNumber?: string;
} => {
  const newFilters = { ...initialFilters };
  let universalNumberSearch = '';
  let exactMatch = false;
  let inStockOnly = false;
  let selectedParts: string[] | undefined = undefined;
  let itemNumber: string | undefined = undefined;
  
  // Застосовуємо фільтри з URL
  Object.keys(initialFilters).forEach((key) => {
    const value = searchParams.get(key);
    if (value) {
      (newFilters as any)[key] = value;
    }
  });
  
  // Застосовуємо пошук
  const search = searchParams.get('search');
  if (search) {
    universalNumberSearch = search;
  }
  
  // Застосовуємо опції
  exactMatch = searchParams.get('exactMatch') === 'true';
  inStockOnly = searchParams.get('inStockOnly') === 'true';
  
  // Застосовуємо відмічені запчастини
  const selectedPartsParam = searchParams.get('selectedParts');
  if (selectedPartsParam) {
    selectedParts = selectedPartsParam.split(',').filter(id => id.trim());
  }
  
  // Застосовуємо номер товару для конкретної запчастини
  const itemNumberParam = searchParams.get('itemNumber');
  if (itemNumberParam) {
    itemNumber = itemNumberParam;
  }
  
  return { filters: newFilters, universalNumberSearch, exactMatch, inStockOnly, selectedParts, itemNumber };
};

// Довідник оцінок стану з /api/condition-assessments/options (заповнюється один раз)
let conditionAssessmentDictionary: Array<{ nameUA: string; nameRU?: string }> = [];

const normalizeAssessmentKey = (value: string) => value.trim().toLowerCase();

// Функція для перекладу conditionAssessment (RU -> UA)
const translateConditionAssessment = (value: string | null | undefined, toUA: boolean = true): string => {
  if (!value) return '';
  const trimmed = value.trim();

  // Спочатку шукаємо в довіднику (канонічні nameUA/nameRU)
  const key = normalizeAssessmentKey(trimmed);
  const entry = conditionAssessmentDictionary.find(
    (item) => normalizeAssessmentKey(item.nameUA) === key ||
      (item.nameRU && normalizeAssessmentKey(item.nameRU) === key)
  );
  if (entry) {
    return toUA ? entry.nameUA : (entry.nameRU || entry.nameUA);
  }

  if (toUA) {
    // Переклад з RU на UA
    if (trimmed === 'С дефектами' || trimmed === 'с дефектами') {
      return 'Має дефекти';
    }
    if (trimmed === 'Требует ремонта' || trimmed === 'требует ремонта') {
      return 'Потребує ремонту';
    }
    // Якщо вже UA, повертаємо як є
    return trimmed;
  } else {
    // Переклад з UA на RU
    if (trimmed === 'Має дефекти' || trimmed === 'має дефекти') {
      return 'С дефектами';
    }
    if (trimmed === 'Потребує ремонту' || trimmed === 'потребує ремонту') {
      return 'Требует ремонта';
    }
    // Якщо вже RU, повертаємо як є
    return trimmed;
  }
};

const columns = [
  { field: 'itemNumber', label: 'Номер', minWidth: 100 },
  { field: 'preview', label: 'Фото', minWidth: 80 },
  { field: 'name', label: 'Назва', minWidth: 200 },
  { field: 'brand', label: 'Марка', minWidth: 100 },
  { field: 'model', label: 'Модель', minWidth: 100 },
  { field: 'body', label: 'Кузов', minWidth: 100 },
  { field: 'equipment', label: 'Комплектація', minWidth: 150 },
  { field: 'engine', label: 'Двигун', minWidth: 100 },
  { field: 'year', label: 'Рік', minWidth: 80 },
  { field: 'position', label: 'Передн./Задн.', minWidth: 100 },
  { field: 'side', label: 'Лів./Прав.', minWidth: 100 },
  { field: 'donorNumber', label: 'Номер донора', minWidth: 120 },
  { field: 'price', label: 'Ціна', minWidth: 100 },
  { field: 'supply', label: 'Поставка', minWidth: 100 },
  { field: 'color', label: 'Колір', minWidth: 100 },
  { field: 'manufacturerNumber', label: 'Номер виробника', minWidth: 150 },
  { field: 'crossNumbers', label: 'Крос-номери', minWidth: 150 },
  { field: 'availability', label: 'Кількість', minWidth: 100 },
  { field: 'manufacturer', label: 'Виробник', minWidth: 120 },
  { field: 'condition', label: 'Стан', minWidth: 100 },
  { field: 'conditionAssessment', label: 'Оцінка стану', minWidth: 120 },
  { field: 'priceChangedAt', label: 'Ціна змінена', minWidth: 150 },
] as const;

// Спрощені колонки для компактного режиму
const simpleColumns = [
  { field: 'itemNumber', label: 'Номер', minWidth: 100 },
  { field: 'preview', label: 'Фото', minWidth: 80 },
  { field: 'name', label: 'Назва', minWidth: 250 },
  { field: 'manufacturerNumber', label: 'Код запчастини', minWidth: 150 },
  { field: 'brand', label: 'Марка Модель', minWidth: 150 },
  { field: 'availability', label: 'Наявність', minWidth: 100 },
] as const;

// Додаю компонент для курсу долара
// function DollarRateWidget() { ... }

// Додаємо типи для фільтрів та функцій
export type FilterField = keyof Filters;

interface FilterProps {
  field: FilterField;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
}

interface FilterMenuProps {
  anchorEl: HTMLElement | null;
  field: FilterField | null;
  onClose: () => void;
  onSelect: (value: string) => void;
  values: string[];
  searchValue: string;
  onSearchChange: (value: string) => void;
}

// Додаємо новий компонент для фільтра з автокомплітом
const FilterWithAutocomplete: React.FC<{
  field: FilterField;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}> = ({ field, label, value, onChange, options }) => (
  <Autocomplete
    freeSolo
    options={options}
    value={value}
    id={`filter-autocomplete-${field}`}
    clearIcon={false}
    onChange={(_, newValue) => {
      // Якщо вибрано зі списку, додаємо лапки для точного пошуку
      if (newValue && options.includes(newValue)) {
        onChange(`"${newValue}"`);
      } else {
        onChange(newValue || '');
      }
    }}
    onInputChange={(_, newValue) => {
      onChange(newValue);
    }}
    renderInput={(params) => (
      <TextField
        {...params}
        size="small"
        placeholder={label}
        fullWidth
        variant="outlined"
        autoFocus
        InputLabelProps={{ shrink: false }}
        sx={{
          '& .MuiInputBase-input': {
            color: 'text.secondary !important',
            '&::placeholder': {
              color: 'text.secondary',
              opacity: 1
            }
          },
          '& .MuiOutlinedInput-root': {
            backgroundColor: 'background.paper'
          }
        }}
      />
    )}
  />
);

// Функція-хелпер для додавання обробки Enter до автокомплітів
const addEnterHandler = (onFilterChange: (field: FilterField, value: string) => void, field: FilterField) => {
  return (e: React.KeyboardEvent<HTMLInputElement>) => {
    const input = e.target as HTMLInputElement;
    if (e.key === 'Enter' && input.value.trim()) {
      onFilterChange(field, input.value.trim());
    }
  };
};

// Оновлюємо функцію для отримання унікальних значень з урахуванням всіх активних фільтрів
const fetchUniqueValues = async (field: string, currentFilters: Filters) => {
  try {
    const queryParams = new URLSearchParams();
    queryParams.append('field', field);
    
    // Додаємо всі активні фільтри, крім того, для якого отримуємо унікальні значення
    Object.entries(currentFilters).forEach(([key, value]) => {
      if (value && key !== field) {
        // Додаємо фільтр тільки якщо він не порожній
        if (typeof value === 'string' && value.trim() !== '') {
          queryParams.append(key, value);
        }
      }
    });
    
    const response = await fetch(`/api/parts/unique-values?${queryParams}`);
    if (response.status === 401) {
      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = `/login?returnUrl=${returnUrl}`;
      return { values: [], valuesWithDescription: null };
    }
    if (!response.ok) throw new Error('Помилка завантаження даних');
    const data = await response.json();
    return data;
  } catch (error) {
    return { values: [], valuesWithDescription: null };
  }
};

// Оновлюємо функції для отримання унікальних значень
const fetchAllNameOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('name', currentFilters);
  return data.values || [];
};

interface PartNameDirectoryEntry {
  nameUA?: string;
  alternativeNameUA?: string;
  nameRU?: string;
  alternativeNameRU?: string;
}

// Завантажуємо довідник найменувань (OE) для пошуку за альтернативними назвами
const fetchPartNameDirectory = async (): Promise<PartNameDirectoryEntry[]> => {
  try {
    const response = await fetch('/api/part-names');
    if (!response.ok) return [];
    const data = await response.json();
    return data.names || [];
  } catch {
    return [];
  }
};

const fetchAllColorOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('color', currentFilters);
  return data.values || [];
};

const fetchAllBrandOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('brand', currentFilters);
  return data.values || [];
};

const fetchAllModelOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('model', currentFilters);
  return data.values || [];
};

const fetchAllBodyOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('body', currentFilters);
  return data.values || [];
};

const fetchAllEngineOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('engine', currentFilters);
  return data.values || [];
};

const fetchAllYearOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('year', currentFilters);
  return data.values || [];
};

const fetchAllPositionOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('position', currentFilters);
  return data.values || [];
};

const fetchAllSideOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('side', currentFilters);
  return data.values || [];
};

const fetchAllSupplyOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('supply', currentFilters);
  return data.values || [];
};

const fetchAllManufacturerOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('manufacturer', currentFilters);
  return data.values || [];
};

const fetchAllConditionOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('condition', currentFilters);
  return data.values || [];
};

const fetchAllConditionAssessmentOptions = async (currentFilters: Filters) => {
  const data = await fetchUniqueValues('conditionAssessment', currentFilters);
  return data.values || [];
};

// Компонент для мобільних фільтрів
const MobileFilters: React.FC<{
  universalNumberSearch: string;
  onUniversalNumberSearchChange: (value: string) => void;
  filters: Filters;
  onFilterChange: (field: FilterField, value: string) => void;
  onClearAll: () => void;
  onMobileFilterOpen: () => void;
  mobileFilterOpen: boolean;
  exactMatch: boolean;
  onExactMatchChange: (value: boolean) => void;
  inStockOnly: boolean;
  onInStockOnlyChange: (value: boolean) => void;
  showNotification: (message: string, severity?: 'success' | 'error' | 'info' | 'warning') => void;
  catalogTextSearch: string;
  onCatalogTextSearchChange: (value: string) => void;
  onCatalogTextSearchSubmit: () => void;
}> = ({
  universalNumberSearch,
  onUniversalNumberSearchChange,
  filters,
  onFilterChange,
  onClearAll,
  onMobileFilterOpen,
  mobileFilterOpen,
  exactMatch,
  onExactMatchChange,
  inStockOnly,
  onInStockOnlyChange,
  showNotification,
  catalogTextSearch,
  onCatalogTextSearchChange,
  onCatalogTextSearchSubmit
}) => {
  const [catalogSearchOpen, setCatalogSearchOpen] = useState(false);
  const hasCatalogSearchText = Boolean(catalogTextSearch?.trim());
  // Після перезавантаження/переходу між сторінками поле з запитом відкривається автоматично,
  // але іконка може його сховати — каталогSearchOpen є єдиним джерелом видимості
  useEffect(() => {
    if (hasCatalogSearchText) {
      setCatalogSearchOpen(true);
    }
  }, [hasCatalogSearchText]);
  const isCatalogSearchVisible = catalogSearchOpen;
  const catalogSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isCatalogSearchVisible) {
      catalogSearchInputRef.current?.focus();
    }
  }, [isCatalogSearchVisible]);

  return (
  <Box sx={{ mb: 2 }}>
    <Collapse in={isCatalogSearchVisible}>
      <TextField
        fullWidth
        size="small"
        inputRef={catalogSearchInputRef}
        placeholder="Пошук"
        value={catalogTextSearch || ''}
        onChange={(e) => onCatalogTextSearchChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onCatalogTextSearchSubmit();
          }
        }}
        InputLabelProps={{ shrink: false }}
        InputProps={{
          endAdornment: (
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              {catalogTextSearch ? (
                <IconButton
                  size="small"
                  onClick={() => onCatalogTextSearchChange('')}
                  aria-label="Очистити пошук"
                >
                  <ClearIcon fontSize="small" />
                </IconButton>
              ) : null}
              <IconButton
                size="small"
                onClick={onCatalogTextSearchSubmit}
                aria-label="Виконати пошук"
              >
                <SearchIcon fontSize="small" />
              </IconButton>
            </Box>
          )
        }}
        sx={{
          mb: 1,
          '& .MuiInputBase-input': {
            color: 'text.secondary !important',
            '&::placeholder': {
              color: 'text.secondary',
              opacity: 1
            }
          },
          '& .MuiOutlinedInput-root': {
            backgroundColor: 'background.paper'
          }
        }}
      />
    </Collapse>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
      <TextField
        fullWidth
        size="small"
        placeholder="Номер запчастини"
        value={universalNumberSearch || ''}
        onChange={(e) => {
          // Дозволяємо введення лише латинських літер, цифр та символів
          const value = e.target.value.replace(/[^a-zA-Z0-9\s\-_.,;:()\[\]\/\\]/g, '');
          onUniversalNumberSearchChange(value);
        }}
        onBlur={() => {
          // Негайно запускаємо пошук при втраті фокусу
          if (universalNumberSearch.trim()) {
            onUniversalNumberSearchChange(universalNumberSearch.trim());
          }
        }}
        onKeyDown={(e) => {
          // Запускаємо пошук при натисканні Enter
          if (e.key === 'Enter') {
            e.preventDefault();
            if (universalNumberSearch.trim()) {
              onUniversalNumberSearchChange(universalNumberSearch.trim());
            }
          }
        }}
        InputLabelProps={{ shrink: false }}
        sx={{
          flexGrow: 1,
          minWidth: 0,
          '& .MuiInputBase-input': {
            color: 'text.secondary !important',
            '&::placeholder': {
              color: 'text.secondary',
              opacity: 1
            }
          },
          '& .MuiOutlinedInput-root': {
            backgroundColor: 'background.paper'
          }
        }}
      />
      <IconButton
        size="small"
        onClick={() => setCatalogSearchOpen((prev) => !prev)}
        color={isCatalogSearchVisible ? 'primary' : 'default'}
        aria-label="Пошук по каталогу"
      >
        <SearchIcon />
      </IconButton>
      <IconButton
          size="small"
        onClick={() => {
          onInStockOnlyChange(!inStockOnly);
          showNotification(!inStockOnly ? 'Фільтр "В наявності" увімкнено' : 'Фільтр "В наявності" вимкнено', 'info');
        }}
        color={inStockOnly ? 'success' : 'default'}
        aria-label="Показати лише в наявності"
      >
        <CheckCircleIcon />
      </IconButton>
      <IconButton
          size="small"
        onClick={() => {
          onExactMatchChange(!exactMatch);
          showNotification(!exactMatch ? 'Фільтр "Повний збіг" увімкнено' : 'Фільтр "Повний збіг" вимкнено', 'info');
        }}
        color={exactMatch ? 'primary' : 'default'}
        aria-label="Повний збіг"
      >
        <FormatQuoteIcon />
      </IconButton>
    </Box>
    <Box sx={{ display: 'flex', gap: 1 }}>
        <TextField
          size="small"
          placeholder="Номер товару"
          value={filters.itemNumber || ''}
          onChange={(e) => onFilterChange('itemNumber', e.target.value)}
          onBlur={() => {
            // Негайно запускаємо пошук при втраті фокусу
            if (filters.itemNumber && filters.itemNumber.trim()) {
              onFilterChange('itemNumber', filters.itemNumber.trim());
            }
          }}
          onKeyDown={(e) => {
            // Запускаємо пошук при натисканні Enter
            if (e.key === 'Enter') {
              e.preventDefault();
              if (filters.itemNumber && filters.itemNumber.trim()) {
                onFilterChange('itemNumber', filters.itemNumber.trim());
              }
            }
          }}
          variant="outlined"
          InputLabelProps={{ shrink: false }}
          sx={{
            flexGrow: 1,
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper'
            }
          }}
        />
        <IconButton
          onClick={onMobileFilterOpen}
          sx={{
            backgroundColor: mobileFilterOpen ? 'action.selected' : 'transparent',
            border: '1px solid',
            borderColor: 'divider',
            ml: 1
          }}
          aria-label="Фільтри"
        >
          <FilterListIcon 
            sx={{
              transition: 'transform 0.3s',
              transform: mobileFilterOpen ? 'rotate(180deg)' : 'rotate(0deg)'
            }}
          />
        </IconButton>
        <IconButton
          onClick={onClearAll}
          color="secondary"
          sx={{
            backgroundColor: 'transparent',
            border: '1px solid',
            borderColor: 'divider',
            ml: 1
          }}
          aria-label="Очистити фільтри"
        >
          <ClearIcon />
        </IconButton>
    </Box>
    {Object.entries(filters).some(([_, value]) => value) && (
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
        {Object.entries(filters).map(([key, value]) => 
          value ? (
            <Chip
              key={`filter-chip-${key}`}
              label={`${columns.find(col => col.field === key)?.label || key}: ${value}`}
              onDelete={() => onFilterChange(key as FilterField, '')}
              size="small"
            />
          ) : null
        )}
      </Box>
    )}
  </Box>
  );
};

// Компонент для фільтра
const Filter: React.FC<FilterProps> = ({ field, label, value, onChange, onClear }) => {
  return (
  <TextField
    size="small"
    value={value}
    onChange={(e) => onChange(e.target.value)}
    onBlur={() => {
      // Негайно запускаємо пошук при втраті фокусу
      if (value && value.trim()) {
        onChange(value.trim());
      }
    }}
    onKeyDown={(e) => {
      // Запускаємо пошук при натисканні Enter
      if (e.key === 'Enter') {
        e.preventDefault();
        if (value && value.trim()) {
          onChange(value.trim());
        }
      }
    }}
    variant="outlined"
    fullWidth
    autoFocus
    InputLabelProps={{ shrink: false }}
    placeholder={
      (field === 'manufacturerNumber' || field === 'crossNumbers')
        ? 'Можна ввести кілька значень через кому'
        : label
    }
    InputProps={{
      endAdornment: value ? (
        <IconButton
          size="small"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClear();
          }}
          aria-label="Очистити фільтр"
        >
          <ClearIcon fontSize="small" />
        </IconButton>
      ) : null
    }}
    sx={{
      '& .MuiInputBase-input': {
        color: 'text.secondary !important',
        '&::placeholder': {
          color: 'text.secondary',
          opacity: 1
        }
      },
      '& .MuiOutlinedInput-root': {
        backgroundColor: 'background.paper'
      }
    }}
  />
  );
};

// Хук для debounce
const useDebounce = (value: string, delay: number) => {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
};

// Хук для debounce об'єкта фільтрів
const useDebouncedFilters = (filters: Filters, delay: number) => {
  const [debouncedFilters, setDebouncedFilters] = useState(filters);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedFilters(filters);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [filters, delay]);

  return debouncedFilters;
};

// Оптимізований компонент для тексту з tooltip (створюється один раз)
const CellText = memo(({ children, color, fontWeight = 'normal', onClick, title, isEditable }: {
  children: React.ReactNode;
  color?: string;
  fontWeight?: string | number;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
  isEditable?: boolean;
}) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const textRef = useRef<HTMLElement>(null);

  const handleMouseEnter = useCallback(() => {
    if (textRef.current) {
      const isOverflowing = textRef.current.scrollWidth > textRef.current.clientWidth;
      setShowTooltip(isOverflowing);
    }
  }, []);

  const childrenStr = String(children ?? '');

  const typographyElement = (
    <Typography
      ref={textRef}
      variant="body2"
      onMouseEnter={handleMouseEnter}
      onClick={onClick}
      sx={{
        color: color || 'inherit',
        fontWeight,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        width: '100%',
        maxWidth: 'none',
        cursor: onClick ? 'pointer' : 'default',
        ...(isEditable ? {
          borderRadius: '4px',
          padding: '7px 8px',
          minHeight: '34px',
          display: 'flex',
          alignItems: 'center',
          border: '1px dashed transparent',
          transition: 'all 0.2s',
          '&:hover': {
            borderColor: 'text.primary',
            backgroundColor: 'action.hover'
          }
        } : {})
      }}
      title={title}
    >
      {childrenStr}
    </Typography>
  );

  return showTooltip ? (
    <Tooltip title={childrenStr} arrow placement="top">
      {typographyElement}
    </Tooltip>
  ) : typographyElement;
});

// Inline-редактор колонки "Назва": autocomplete з повним списком українських
// назв, що відкривається одразу та прокручується до поточного значення
const NameCellEditor: React.FC<{
  initialValue: string;
  options: string[];
  onValueChange: (value: string) => void;
  onSave: (value: string) => void;
  onCancel: () => void;
}> = ({ initialValue, options, onValueChange, onSave, onCancel }) => {
  const theme = useTheme();
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState(initialValue);
  const [inputValue, setInputValue] = useState(initialValue);
  const [query, setQuery] = useState('');
  const [dirty, setDirty] = useState(false);
  const valueRef = useRef(initialValue);

  const applyValue = (newValue: string) => {
    valueRef.current = newValue;
    setSelected(newValue);
    setInputValue(newValue);
    setQuery('');
    setDirty(newValue !== initialValue);
    onValueChange(newValue);
  };

  // Прокручуємо listbox до опції з поточною назвою після відкриття
  useEffect(() => {
    if (!open) return;
    const idx = options.indexOf(initialValue);
    if (idx < 0) return;
    const timer = setTimeout(() => {
      const el = document.querySelector(`.MuiAutocomplete-listbox [data-option-index="${idx}"]`);
      el?.scrollIntoView({ block: 'center' });
    }, 50);
    return () => clearTimeout(timer);
  }, [open, options, initialValue]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Клавіші обробляємо на рівні Box (bubble), щоб Autocomplete
    // спочатку обробив навігацію/вибір опції
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const v = valueRef.current.trim();
      if (!v) return;
      onSave(v);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      // Якщо список відкритий — Escape лише закриває його
      if (open) return;
      onCancel();
    }
  };

  return (
    <Box sx={{ position: 'relative' }} onKeyDown={handleKeyDown}>
      <Autocomplete
        freeSolo
        size="small"
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        options={options}
        value={selected}
        inputValue={inputValue}
        onChange={(_, newValue) => {
          applyValue(typeof newValue === 'string' ? newValue : '');
        }}
        onInputChange={(_, newInputValue, reason) => {
          if (reason === 'input') {
            setInputValue(newInputValue);
            setQuery(newInputValue);
            valueRef.current = newInputValue;
            setDirty(newInputValue !== initialValue);
            onValueChange(newInputValue);
          } else if (reason === 'clear') {
            applyValue('');
          }
        }}
        filterOptions={(opts) =>
          query
            ? opts.filter((o) => o.toLowerCase().includes(query.toLowerCase()))
            : opts
        }
        getOptionLabel={(option) => option}
        renderInput={(params) => (
          <TextField
            {...params}
            variant="outlined"
            autoFocus={true}
            inputProps={{
              ...params.inputProps,
              autoComplete: 'off'
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                height: '34px',
                fontSize: '0.875rem',
                backgroundColor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#f5f5f5',
                '& input': {
                  padding: '8px 12px'
                }
              }
            }}
          />
        )}
        slotProps={{
          popper: {
            sx: { zIndex: 1400 }
          },
          paper: {
            sx: {
              // Лише listbox скролиться — один scrollbar
              maxHeight: 'none',
              overflow: 'visible',
              bgcolor: 'background.paper',
              color: 'text.primary',
              '& .MuiAutocomplete-listbox': {
                maxHeight: 280,
                overflowY: 'auto',
                pb: 0.5,
                '& .MuiAutocomplete-option': {
                  fontSize: '0.875rem'
                }
              }
            }
          }
        }}
        sx={{ width: '100%' }}
      />

      {dirty && (
        <Box
          data-editing-actions
          sx={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 1000,
            backgroundColor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '4px',
            p: 0.5,
            display: 'flex',
            justifyContent: 'center',
            gap: 0.5,
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            mt: 0.5
          }}
        >
          <Button
            variant="contained"
            size="small"
            disabled={!inputValue.trim()}
            onClick={(e) => {
              e.stopPropagation();
              const v = valueRef.current.trim();
              if (!v) return;
              onSave(v);
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            sx={{
              minWidth: 'auto',
              px: 1.5,
              py: 0.5,
              fontSize: '0.75rem'
            }}
          >
            Зберегти
          </Button>
        </Box>
      )}
    </Box>
  );
};

// Inline-редактор колонки "Оцінка стану": Select з довідника, що відкривається
// одразу при активації комірки
const ConditionAssessmentCellEditor: React.FC<{
  initialValue: string;
  options: string[];
  onSave: (value: string) => void;
  onCancel: () => void;
}> = ({ initialValue, options, onSave, onCancel }) => {
  const theme = useTheme();
  // Поточне значення в формі довідника (nameUA як збережено в БД),
  // щоб воно збігалося з опціями списку
  const canonicalInitial = translateConditionAssessment(initialValue, true);
  const currentInitial = canonicalInitial || initialValue;
  const [open, setOpen] = useState(true);
  const [value, setValue] = useState(currentInitial);
  const valueRef = useRef(currentInitial);
  const dirty = value !== currentInitial;

  // Унікальні опції без урахування регістру, відсортовані за алфавітом;
  // поточне значення поза довідником додається, щоб не загубити legacy
  const selectOptions = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    const pushUnique = (opt: string) => {
      const trimmed = opt.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    };
    options.forEach(pushUnique);
    if (canonicalInitial) pushUnique(canonicalInitial);
    result.sort((a, b) => a.localeCompare(b, 'uk'));
    return ['', ...result];
  }, [options, canonicalInitial]);

  const applyValue = (newValue: string) => {
    valueRef.current = newValue;
    setValue(newValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (!dirty) return;
      onSave(valueRef.current);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      // Якщо список відкритий — Escape лише закриває його (обробляє Select)
      if (open) return;
      e.stopPropagation();
      onCancel();
    }
  };

  return (
    <Box sx={{ position: 'relative' }} onKeyDown={handleKeyDown}>
      <FormControl size="small" fullWidth>
        <Select
          value={value}
          open={open}
          onOpen={() => setOpen(true)}
          onClose={() => setOpen(false)}
          onChange={(e) => applyValue(String(e.target.value))}
          renderValue={(selected) => (selected === '' ? '' : String(selected))}
          autoFocus={true}
          sx={{
            height: '34px',
            fontSize: '0.875rem',
            backgroundColor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#f5f5f5',
          }}
        >
          {selectOptions.map((option) => (
            <MenuItem key={option || '__empty__'} value={option}>
              {option || '(Порожньо)'}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {dirty && (
        <Box
          data-editing-actions
          sx={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 1000,
            backgroundColor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '4px',
            p: 0.5,
            display: 'flex',
            justifyContent: 'center',
            gap: 0.5,
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            mt: 0.5
          }}
        >
          <Button
            variant="contained"
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              onSave(valueRef.current);
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            sx={{
              minWidth: 'auto',
              px: 1.5,
              py: 0.5,
              fontSize: '0.75rem'
            }}
          >
            Зберегти
          </Button>
        </Box>
      )}
    </Box>
  );
};

// Компонент для прев'ю зображення з hover-ефектом
const PreviewCell: React.FC<{ part: Part; onRowClick: (part: Part) => void }> = memo(({ part, onRowClick }) => {
  const [hovered, setHovered] = useState(false);
  const isOutOfStock = (part.availability?.free ?? 0) === 0;
  
  if (!part.images || part.images.length === 0) {
    return (
      <Box sx={{ width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.disabledBackground', borderRadius: 1 }}>
        <Typography variant="caption" color="text.secondary">Немає</Typography>
      </Box>
    );
  }
  
  return (
    <Box
      sx={{
        position: 'relative',
        width: 40,
        height: 40,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Box
        component="img"
        src={part.images[0]}
        alt="Прев'ю"
        sx={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          borderRadius: 1,
          cursor: 'pointer',
          border: '1px solid',
          borderColor: 'divider',
          transition: 'transform 0.2s, opacity 0.2s, filter 0.2s',
          opacity: isOutOfStock ? 0.5 : 1,
          filter: isOutOfStock ? 'grayscale(50%)' : 'none',
          '&:hover': {
            transform: 'scale(1.05)'
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          onRowClick(part);
        }}
      />
      
      {/* Hover панель з усіма зображеннями */}
      {hovered && part.images.length > 0 && (
        <Box
          sx={{
            position: 'absolute',
            left: '100%',
            top: 0,
            marginLeft: 1,
            zIndex: 9999,
            bgcolor: 'transparent',
            border: 'none',
            borderRadius: 0,
            p: 0.5,
            boxShadow: 'none',
            display: 'flex',
            flexDirection: 'row',
            gap: 0.25,
            alignItems: 'flex-start',
            whiteSpace: 'nowrap',
            opacity: 1,
          }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          {part.images.map((img, idx) => (
            <Box
              key={idx}
              sx={{
                flex: '0 0 auto',
                width: '250px',
                bgcolor: 'background.paper',
                p: 0.5,
                borderRadius: 1,
                boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: 1,
              }}
            >
              <Box
                component="img"
                src={img}
                alt={`Зображення ${idx + 1}`}
                sx={{
                  width: '100%',
                  height: 'auto',
                  borderRadius: 1,
                  objectFit: 'contain',
                  maxHeight: '250px',
                  display: 'block',
                  opacity: isOutOfStock ? 0.5 : 1,
                  filter: isOutOfStock ? 'grayscale(50%)' : 'none',
                }}
              />
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}, (prevProps, nextProps) => {
  // Мемоізація: перерендер тільки якщо змінився part._id або images
  return prevProps.part._id === nextProps.part._id && 
         JSON.stringify(prevProps.part.images) === JSON.stringify(nextProps.part.images);
});

const AvtoproLinkChip = ({ link }: { link?: AvtoproLinkInfo | null }) => {
  if (!link?.url) return null;

  return (
    <Chip
      label="avtopro"
      size="small"
      onClick={(event) => {
        event.stopPropagation();
        window.open(link.url, '_blank', 'noopener,noreferrer');
      }}
      sx={{
        bgcolor: '#111111',
        color: '#ffffff',
        fontSize: '0.7rem',
        height: '20px',
        cursor: 'pointer',
        '&:hover': {
          bgcolor: '#000000'
        }
      }}
    />
  );
};

const CatalogPageContent = () => {
  const { showNotification } = useNotificationContext();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [selectedPart, setSelectedPart] = useState<Part | null>(null);
  const [editPartDialogOpen, setEditPartDialogOpen] = useState(false);
  const [partToEdit, setPartToEdit] = useState<Part | null>(null);
  const [relatedParts, setRelatedParts] = useState<Part[]>([]);
  const [applyToAll, setApplyToAll] = useState(false);
  const [editData, setEditData] = useState<Partial<Part>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [parts, setParts] = useState<(Part | null)[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [filterAnchorEl, setFilterAnchorEl] = useState<null | HTMLElement>(null);
  const [activeFilter, setActiveFilter] = useState<keyof Filters | null>(null);
  const [filterSearchValue, setFilterSearchValue] = useState('');
  const [filteredValues, setFilteredValues] = useState<string[]>([]);
  const [brandOptions, setBrandOptions] = useState<string[]>([]);
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [universalNumberSearch, setUniversalNumberSearch] = useState('');
  const debouncedUniversalNumberSearch = useDebounce(universalNumberSearch, 800);
  // Мобільний пошук по всьому каталогу (назва/номери, будь-який порядок слів)
  const [catalogTextSearch, setCatalogTextSearch] = useState('');
  const debouncedCatalogTextSearch = useDebounce(
    catalogTextSearch.replace(/\s+/g, ' ').trim(),
    600
  );
  const debouncedFilters = useDebouncedFilters(filters, 400);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [nameOptions, setNameOptions] = useState<string[]>([]);
  const [partNameDirectory, setPartNameDirectory] = useState<PartNameDirectoryEntry[]>([]);
  const [colorOptions, setColorOptions] = useState<string[]>([]);
  const [bodyOptions, setBodyOptions] = useState<string[]>([]);
  const [engineOptions, setEngineOptions] = useState<string[]>([]);
  const [yearOptions, setYearOptions] = useState<string[]>([]);
  const [positionOptions, setPositionOptions] = useState<string[]>([]);
  const [sideOptions, setSideOptions] = useState<string[]>([]);
  const [supplyOptions, setSupplyOptions] = useState<string[]>([]);
  const [manufacturerOptions, setManufacturerOptions] = useState<string[]>([]);
  const [conditionOptions, setConditionOptions] = useState<string[]>([]);
  const [conditionAssessmentOptions, setConditionAssessmentOptions] = useState<string[]>([]);
  // Канонічні назви оцінок стану з довідника (для редагування комірки)
  const [conditionAssessmentNames, setConditionAssessmentNames] = useState<string[]>([]);
  const [donorNumberOptions, setDonorNumberOptions] = useState<Array<{ value: string; description: string }>>([]);
  const [rate, setRate] = useState<number | null>(null);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [currencyRatesDialogOpen, setCurrencyRatesDialogOpen] = useState(false);
  const [allCurrencyRates, setAllCurrencyRates] = useState<any[]>([]);
  // Мапа перекладів: російська назва (lowercase) -> українська назва
  const [translationsMap, setTranslationsMap] = useState<Record<string, string>>({});
  // Мемоізовані мапи перекладів для швидкого пошуку в фільтрі "Назва"
  const nameTranslationMaps = useMemo(() => {
    const uaToRuMap: Record<string, string> = {};
    const ruToUaMapLower: Record<string, string> = {};
    const ruKeysLower: string[] = [];
    Object.entries(translationsMap).forEach(([ru, ua]) => {
      const ruLower = ru.toLowerCase().trim();
      const uaLower = ua.toLowerCase().trim();
      uaToRuMap[uaLower] = ru;
      ruToUaMapLower[ruLower] = uaLower;
      ruKeysLower.push(ruLower);
    });
    return { uaToRuMap, ruToUaMapLower, ruKeysLower };
  }, [translationsMap]);
  // Назви з OE-довідника та мапа "канонічна назва -> альтернативні назви"
  // для відображення канонічної назви при пошуку за альтернативною
  const { oeNameOptions, nameAliasesMap } = useMemo(() => {
    const aliases = new Map<string, string[]>();
    const oeNames = new Set<string>();
    partNameDirectory.forEach((entry) => {
      const canonical = (entry.nameUA || '').trim();
      if (!canonical) return;
      oeNames.add(canonical);
      const key = canonical.toLowerCase();
      const list = aliases.get(key) || [];
      [entry.alternativeNameUA, entry.alternativeNameRU, entry.nameRU].forEach((field) => {
        if (!field) return;
        field.split(',').forEach((variant) => {
          const trimmed = variant.trim();
          if (trimmed) list.push(trimmed);
        });
      });
      aliases.set(key, list);
    });
    return { oeNameOptions: Array.from(oeNames), nameAliasesMap: aliases };
  }, [partNameDirectory]);
  // Об'єднаний список назв: каталог + канонічні назви з OE-довідника
  const allNameOptions = useMemo(
    () => Array.from(new Set([...nameOptions, ...oeNameOptions])),
    [nameOptions, oeNameOptions]
  );
  // Відсортовані унікальні українські назви для редактора колонки "Назва"
  const nameEditorOptions = useMemo(
    () => Array.from(new Set(allNameOptions)).sort((a, b) => a.localeCompare(b, 'uk')),
    [allNameOptions]
  );
  const searchParams = useSearchParams();
  const donorNumberFromQuery = searchParams?.get('donorNumber');

  // Рефи для скрол-контейнерів
  const mobileContainerRef = useRef<HTMLDivElement>(null);
  const desktopContainerRef = useRef<HTMLDivElement>(null);
  const activeContainerRef = isMobile ? mobileContainerRef : desktopContainerRef;
  
  // Ref для відстеження, чи фільтри вже завантажені з localStorage
  const filtersLoadedRef = useRef(false);
  // Ref для відстеження, чи користувач активно вводить дані
  const userInputRef = useRef(false);

  // Кеш для завантажених сторінок
  // Ключ: JSON.stringify({ filters, universalSearch, inStockOnly, pageNum })
  // Значення: { parts: Part[], total: number, timestamp: number }
  // ВАЖЛИВО: Кеш зберігається тільки в RAM (пам'ять JavaScript), не на диску
  // Очищається автоматично при перезавантаженні сторінки
  const partsCacheRef = useRef<Map<string, { parts: Part[]; total: number; timestamp: number }>>(new Map());
  // Лічильник запитів для ігнорування застарілих відповідей fetchParts
  // Для паралельного завантаження сторінок використовуємо Map замість одного лічильника
  const fetchRequestIdsRef = useRef<Map<number, number>>(new Map());
  // Глобальний лічильник запитів: id мають бути унікальними між запитами,
  // інакше перезапис лічильника сторінки 0 при скиданні дає колізії requestId
  const fetchRequestSeqRef = useRef(0);
  // Запобігає повторним початковим завантаженням з резервного ефекту
  const initialFetchTriggeredRef = useRef(false);
  // Відстежує завантажені сторінки для віртуалізації
  const loadedPagesRef = useRef<Set<number>>(new Set());
  const MAX_CACHE_SIZE = 50; // Максимальна кількість сторінок в кеші (зменшено для безпеки)
  const CACHE_TTL = 1 * 60 * 1000; // 1 хвилина (зменшено для швидшого застосування змін сортування)
  const MAX_MEMORY_ESTIMATE = 50 * 1024 * 1024; // ~50MB приблизна оцінка (20 частин * 2KB * 50 сторінок)

  // Додаю стейт для мобільного діалогу кузова
  const [mobileBodyDialogOpen, setMobileBodyDialogOpen] = useState(false);

  // Додаю стейти для діалогів мобільних фільтрів
  const [mobileNameDialogOpen, setMobileNameDialogOpen] = useState(false);
  const [mobileBrandDialogOpen, setMobileBrandDialogOpen] = useState(false);
  const [mobileModelDialogOpen, setMobileModelDialogOpen] = useState(false);
  const [mobileColorDialogOpen, setMobileColorDialogOpen] = useState(false);
  const [mobileEngineDialogOpen, setMobileEngineDialogOpen] = useState(false);
  const [mobileYearDialogOpen, setMobileYearDialogOpen] = useState(false);
  const [mobilePositionDialogOpen, setMobilePositionDialogOpen] = useState(false);
  const [mobileSideDialogOpen, setMobileSideDialogOpen] = useState(false);
  const [mobileSupplyDialogOpen, setMobileSupplyDialogOpen] = useState(false);
  const [mobileManufacturerDialogOpen, setMobileManufacturerDialogOpen] = useState(false);
  const [mobileConditionDialogOpen, setMobileConditionDialogOpen] = useState(false);
  const [mobileConditionAssessmentDialogOpen, setMobileConditionAssessmentDialogOpen] = useState(false);

  // Додаю стейт для фільтра "В наявності"
  const [inStockOnly, setInStockOnly] = useState(false);

  // Додаю стейт для exactMatch
  const [exactMatch, setExactMatch] = useState(false);

  // Додаю стейт для переключення між режимами відображення (повний/спрощений)
  const [isSimpleView, setIsSimpleView] = useState(false);

  // Додаю стейт для переходу між режимами перегляду та редагування (тільки для десктопу)
  const [isEditMode, setIsEditMode] = useState(false);
  
  // Додаю стейт для зберігання локальних змін при редагуванні
  const [localChanges, setLocalChanges] = useState<{[key: string]: {[field: string]: string}}>({});
  
  // Стейти для модального вікна донора
  const [donorDialogOpen, setDonorDialogOpen] = useState(false);
  const [selectedDonorNumber, setSelectedDonorNumber] = useState<string | null>(null);
  
  // Стейт для активної комірки, що редагується
  const [activeCell, setActiveCell] = useState<{
    partId: string;
    field: string;
  } | null>(null);

  // Ref з поточною активною коміркою — щоб ігнорувати пізні виклики
  // onChange/onValueChange редакторів після його деактивації (blur-commit)
  const activeCellRef = useRef<{ partId: string; field: string } | null>(null);
  activeCellRef.current = activeCell;

  // Стейт для збереження значення активної комірки
  const [activeCellValue, setActiveCellValue] = useState<string>('');
  
  // Стейт для перевірки прав доступу
  const [hasEditPermission, setHasEditPermission] = useState(false);
  
  // Стейт для перевірки прав користувача на редагування каталогу
  const [userCanEditCatalog, setUserCanEditCatalog] = useState(false);
  
  // Стейт для відмічених запчастин (тільки для мобільної версії)
  const [selectedParts, setSelectedParts] = useState<Set<string>>(new Set());

  // Стейт для діалогу сумісності
  const [compatibilityDialogOpen, setCompatibilityDialogOpen] = useState(false);
  const [compatibilityData, setCompatibilityData] = useState<any>(null);
  const [compatibilitySearchNumber, setCompatibilitySearchNumber] = useState<string | null>(null);
  const [compatibilityLoading, setCompatibilityLoading] = useState(false);
  // Зберігаємо повну інформацію про відмічені запчастини
  const [selectedPartsData, setSelectedPartsData] = useState<Map<string, Part>>(new Map());
  const [selectedPartsDialogOpen, setSelectedPartsDialogOpen] = useState(false);
  
  // Стейт для груп відмічених запчастин (максимум 3 списки)
  const [partGroups, setPartGroups] = useState<PartGroupsState>(() => createEmptyPartGroups());
  
  // Поточна активна група
  const [currentGroupId, setCurrentGroupId] = useState<string>('list_1');
  
  // Відстеження створених груп (які були активовані хоча б раз)
  const [createdGroups, setCreatedGroups] = useState<Set<string>>(new Set(['list_1']));

  useLayoutEffect(() => {
    const savedSearch = localStorage.getItem('universalNumberSearch');
    setUniversalNumberSearch(savedSearch && savedSearch !== 'null' ? savedSearch : '');
    setInStockOnly(readStoredBoolean('catalogInStockOnly'));
    setExactMatch(readStoredBoolean('catalogExactMatch'));
    setIsSimpleView(readStoredBoolean('catalogSimpleView'));
    setPartGroups(parseStoredPartGroups(localStorage.getItem('catalogPartGroups')));
    const savedCurrentGroupId = localStorage.getItem('catalogCurrentGroupId');
    setCurrentGroupId(
      savedCurrentGroupId === 'list_1' || savedCurrentGroupId === 'list_2' || savedCurrentGroupId === 'list_3'
        ? savedCurrentGroupId
        : 'list_1'
    );
    setCreatedGroups(parseStoredCreatedGroups(localStorage.getItem('catalogCreatedGroups')));
  }, []);

  // Повідомляємо глобальні віджети (іконка відправок, що потребують уваги)
  // про видимість плаваючої кнопки відмічених запчастин, щоб уникнути накладання
  useEffect(() => {
    const totalSelectedCount = ['list_1', 'list_2', 'list_3'].reduce((sum, listId) => {
      const group = partGroups[listId];
      return sum + (group ? group.parts.size : 0);
    }, 0);
    const visible = isMobile && totalSelectedCount > 0;
    window.dispatchEvent(new CustomEvent('catalog-parts-fab-visibility', { detail: { visible } }));
    return () => {
      window.dispatchEvent(new CustomEvent('catalog-parts-fab-visibility', { detail: { visible: false } }));
    };
  }, [partGroups, isMobile]);

  // Стейти для синхронізації
  const [syncSettingsOpen, setSyncSettingsOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState({
    message: '',
    total: 0,
    processed: 0,
    elapsed: 0 // тривалість в секундах
  });
  const [syncConflictDialog, setSyncConflictDialog] = useState({
    open: false,
    syncDuration: 0
  });
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [syncSettings, setSyncSettings] = useState({
    autoSyncEnabled: false,
    syncInterval: 180, // 3 години (180 хвилин)
    sheetUrl: '',
    lastSyncAt: null as Date | null,
    syncInProgress: false,
    syncStartedAt: null as Date | null
  });

  // Refs для таймерів синхронізації
  const syncTimerRef = useRef<NodeJS.Timeout | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Підтвердження видалення
  const [deleteAllConfirmOpen, setDeleteAllConfirmOpen] = useState(false);
  const [deleteGroupConfirmOpen, setDeleteGroupConfirmOpen] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState<string | null>(null);
  
  // Popover для перемикання списків
  const [listsPopoverAnchor, setListsPopoverAnchor] = useState<HTMLElement | null>(null);
  const listsPopoverOpen = Boolean(listsPopoverAnchor);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('catalogSimpleView', JSON.stringify(isSimpleView));
    }
  }, [isSimpleView]);

  // Зберігаємо групи в localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const groupsToSave: Record<string, any> = {};
      // Зберігаємо тільки стандартні списки (list_1, list_2, list_3), виключаємо тимчасові групи share_*
      Object.entries(partGroups).forEach(([groupId, group]) => {
        if (groupId.startsWith('list_')) {
          groupsToSave[groupId] = {
            name: group.name,
            parts: Array.from(group.parts.values())
          };
        }
      });
      localStorage.setItem('catalogPartGroups', JSON.stringify(groupsToSave));
      // Зберігаємо currentGroupId тільки якщо це стандартний список, інакше зберігаємо list_1
      const groupIdToSave = currentGroupId.startsWith('list_') ? currentGroupId : 'list_1';
      localStorage.setItem('catalogCurrentGroupId', groupIdToSave);
      localStorage.setItem('catalogCreatedGroups', JSON.stringify(Array.from(createdGroups)));
    }
  }, [partGroups, currentGroupId, createdGroups]);
  
  // Ініціалізуємо групи, якщо їх немає
  useEffect(() => {
    const groupIds = ['list_1', 'list_2', 'list_3'];
    let needsUpdate = false;
    const updatedGroups = { ...partGroups };
    
    groupIds.forEach((id, index) => {
      if (!updatedGroups[id]) {
        updatedGroups[id] = { parts: new Map(), name: `Список ${index + 1}` };
        needsUpdate = true;
      }
    });
    
    if (needsUpdate) {
      setPartGroups(updatedGroups);
    }
    
    if (!groupIds.includes(currentGroupId)) {
      setCurrentGroupId('list_1');
    }
  }, []);
  
  // Обчислюємо selectedParts та selectedPartsData на основі поточної групи
  // Використовуємо useMemo для синхронізації з partGroups
  const computedSelectedParts = useMemo(() => {
    const currentGroup = partGroups[currentGroupId];
    if (currentGroup && currentGroup.parts) {
      return new Set(currentGroup.parts.keys());
    }
    return new Set<string>();
  }, [currentGroupId, partGroups]);

  const computedSelectedPartsData = useMemo(() => {
    const currentGroup = partGroups[currentGroupId];
    if (currentGroup && currentGroup.parts) {
      return new Map(currentGroup.parts);
    }
    return new Map<string, Part>();
  }, [currentGroupId, partGroups]);

  // Синхронізуємо selectedParts та selectedPartsData з обчисленими значеннями
  useLayoutEffect(() => {
    setSelectedParts(computedSelectedParts);
    setSelectedPartsData(computedSelectedPartsData);
  }, [computedSelectedParts, computedSelectedPartsData]);
  
  // Очищення таймера довгого натискання при розмонтуванні
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);
  
  // Функції для роботи з групами
  const deleteGroup = (groupId: string) => {
    setPartGroups(prev => {
      const newGroups = { ...prev };
      newGroups[groupId] = { parts: new Map(), name: prev[groupId]?.name || `Список ${groupId.replace('list_', '')}` };
      return newGroups;
    });
    // Видаляємо групу зі створених, якщо вона порожня
    setCreatedGroups(prev => {
      const newSet = new Set(prev);
      newSet.delete(groupId);
      // Завжди залишаємо list_1
      if (newSet.size === 0) {
        newSet.add('list_1');
      }
      return newSet;
    });
    if (currentGroupId === groupId) {
      // Переключаємося на першу доступну групу
      const remainingGroups = Array.from(createdGroups).filter(id => id !== groupId);
      if (remainingGroups.length > 0) {
        setCurrentGroupId(remainingGroups[0]);
      } else {
        setCurrentGroupId('list_1');
        setCreatedGroups(new Set(['list_1']));
      }
    }
    showNotification('Список очищено', 'info');
  };
  
  const deleteAllGroups = () => {
    setPartGroups({
      list_1: { parts: new Map(), name: 'Список 1' },
      list_2: { parts: new Map(), name: 'Список 2' },
      list_3: { parts: new Map(), name: 'Список 3' }
    });
    setCurrentGroupId('list_1');
    setCreatedGroups(new Set(['list_1']));
    showNotification('Всі списки очищено', 'info');
  };
  
  const switchGroup = (groupId: string) => {
    setCurrentGroupId(groupId);
    // Додаємо групу до створених, якщо її там немає (тільки для стандартних списків list_*)
    if (groupId.startsWith('list_')) {
      setCreatedGroups(prev => {
        const newSet = new Set(prev);
        newSet.add(groupId);
        return newSet;
      });
    }
  };
  
  // Функції для роботи з відміченими запчастинами
  const togglePartSelection = (partId: string, part?: Part) => {
    const currentGroup = partGroups[currentGroupId] || { parts: new Map(), name: 'За замовчуванням' };
    
    setPartGroups(prev => {
      const newGroups = { ...prev };
      if (!newGroups[currentGroupId]) {
        newGroups[currentGroupId] = { parts: new Map(), name: currentGroup.name };
      }
      
      const groupParts = new Map(newGroups[currentGroupId].parts);
      if (groupParts.has(partId)) {
        groupParts.delete(partId);
      } else {
        if (part) {
          groupParts.set(partId, part);
        }
      }
      
      newGroups[currentGroupId] = {
        ...newGroups[currentGroupId],
        parts: groupParts
      };
      
      return newGroups;
    });
  };
  
  const clearSelectedParts = () => {
    // Очищаємо selectedParts та selectedPartsData спочатку для миттєвого оновлення UI
    setSelectedParts(new Set());
    setSelectedPartsData(new Map());
    
    // Потім оновлюємо partGroups
    setPartGroups(prev => {
      const newGroups = { ...prev };
      if (newGroups[currentGroupId]) {
        newGroups[currentGroupId] = {
          ...newGroups[currentGroupId],
          parts: new Map()
        };
      }
      return newGroups;
    });
    
    showNotification('Список відмічених запчастин очищено', 'info');
  };
  
  // Оновлюємо збережені дані про відмічені запчастини, коли parts змінюються
  useEffect(() => {
    const currentGroup = partGroups[currentGroupId];
    if (!currentGroup || currentGroup.parts.size === 0) return;
    
    const updated = new Map(currentGroup.parts);
    let hasChanges = false;
    
    currentGroup.parts.forEach((_, partId) => {
      // Якщо немає в збережених даних, шукаємо в поточних parts
      const currentPart = parts.find(p => p !== null && p._id === partId);
      if (currentPart && (!updated.has(partId) || JSON.stringify(updated.get(partId)) !== JSON.stringify(currentPart))) {
        updated.set(partId, currentPart);
        hasChanges = true;
      }
    });
    
    if (hasChanges) {
      setPartGroups(prev => ({
        ...prev,
        [currentGroupId]: {
          ...prev[currentGroupId],
          parts: updated
        }
      }));
    }
  }, [parts, currentGroupId, partGroups]);
  
  // Отримуємо відсортовані відмічені запчастини з поточної групи
  const getSelectedPartsList = useMemo(() => {
    const currentGroup = partGroups[currentGroupId];
    if (!currentGroup) return [];
    
    const selectedList: Part[] = Array.from(currentGroup.parts.values());

    // Сортуємо за номером товару у порядку спадання
    return selectedList.sort((a, b) => {
      if (a.itemNumber && b.itemNumber) {
        // Числове порівняння для правильного сортування чисел
        const numA = parseInt(a.itemNumber);
        const numB = parseInt(b.itemNumber);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numB - numA; // Спадання
        }
        // Якщо не числа, використовуємо localeCompare
        return b.itemNumber.localeCompare(a.itemNumber);
      }
      return 0;
    });
  }, [partGroups, currentGroupId]);

  // Перевіряємо автентифікацію та дозволи на доступ до catalog
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      router.push(`/login?returnUrl=${returnUrl}`);
      return;
    }

    // Перевіряємо дозволи на доступ до catalog
    if (isAuthenticated && !authLoading) {
      const checkCatalogAccess = async () => {
        try {
          const response = await fetch('/api/users/verify', {
            method: 'GET',
            credentials: 'include',
          });

          if (response.ok) {
            const userData = await response.json();
            const userPermissions = userData.user?.permissions;

            // Перевіряємо, чи користувач має доступ до catalog
            if (!userPermissions?.catalog) {
              // Знаходимо першу доступну сторінку
              const getFirstAvailableRoute = (permissions: any): string => {
                const routeOrder = [
                  { path: '/catalog', permission: 'catalog' },
                  { path: '/donors', permission: 'carsDonors' },
                  { path: '/restored', permission: 'carsRestored' },
                  { path: '/incoming', permission: 'incoming' },
                  { path: '/admin', permission: 'admin' },
                  { path: '/settings', permission: 'tools' },
                  { path: '/telegram', permission: 'telegram' },
                  { path: '/profile', permission: 'profile' },
                ];

                for (const route of routeOrder) {
                  if (route.permission === 'tools') {
                    if (permissions?.tools) return route.path;
                  } else if (permissions?.[route.permission]) {
                    return route.path;
                  }
                }
                return '/profile';
              };

              const availableRoute = getFirstAvailableRoute(userPermissions);
              router.push(availableRoute);
              return;
            }
          }
        } catch (error) {
          // Якщо помилка, не робимо нічого - middleware обробить це
        }
      };

      checkCatalogAccess();
    }
  }, [authLoading, isAuthenticated, router]);

  // Перевіряємо права користувача на редагування каталогу через API
  useEffect(() => {
    const checkUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/profile', {
          credentials: 'include'
        });
        
        if (response.status === 401) {
          const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
          router.push(`/login?returnUrl=${returnUrl}`);
          return;
        }
        
        if (response.ok) {
          const userData = await response.json();
          const hasPermission = userData.permissions?.catalogEdit === true;
          setUserCanEditCatalog(hasPermission);
          setHasEditPermission(hasPermission);
          
          // Якщо користувач не має прав і знаходиться в режимі редагування - повертаємося до перегляду
          if (!hasPermission && isEditMode) {
            setIsEditMode(false);
            showNotification('У вас немає прав на редагування каталогу', 'warning');
          }
        } else {
          setUserCanEditCatalog(false);
          setHasEditPermission(false);
        }
      } catch (error) {
        setUserCanEditCatalog(false);
        setHasEditPermission(false);
      }
    };
    
    if (isAuthenticated) {
    checkUserPermissions();
    }
  }, [isAuthenticated, isEditMode, router, showNotification]);

  // Права редагування тепер контролюються дозволами користувача через API

  useEffect(() => {
    async function fetchRate() {
      try {
        const res = await fetch('/api/dollar-rate');
        if (res.status === 401) {
          const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
          router.push(`/login?returnUrl=${returnUrl}`);
          return;
        }
        const data = await res.json();
        
        // Якщо курс не завантажений або дорівнює 0, беремо курс на поточну дату з /api/currency-rates/by-date
        if (!data.rate || data.rate === 0) {
          const today = new Date().toISOString().split('T')[0];
          const currencyRes = await fetch(`/api/currency-rates/by-date?date=${today}`);
          if (currencyRes.ok) {
            const currencyData = await currencyRes.json();
            // Приоритет USD sellRate
            if (currencyData.rates && currencyData.rates.USD) {
              setRate(currencyData.rates.USD);
              setLastUpdate(data.lastUpdate);
            } else {
              setRate(null);
              setLastUpdate(null);
            }
          } else {
            setRate(null);
            setLastUpdate(null);
          }
        } else {
          setRate(data.rate);
          setLastUpdate(data.lastUpdate);
        }
      } catch (e) {
        setRate(null);
        setLastUpdate(null);
      }
    }
    if (isAuthenticated) {
    fetchRate();
    }
  }, [isAuthenticated, router]);

  // Ефект для ручного керування фільтрами
  useEffect(() => {
    if (!isAuthenticated) return;
    
    // Не завантажуємо дані, якщо фільтри ще не завантажені з localStorage/URL
    if (!filtersLoadedRef.current) {
      return;
    }

    // Позначаємо, що це зміна від користувача
    userInputRef.current = true;

    loadedPagesRef.current.clear();
    fetchParts(0, debouncedFilters, debouncedUniversalNumberSearch, inStockOnly, debouncedCatalogTextSearch);
    setPage(0);

    // Скидаємо прапорець через невелику затримку
    setTimeout(() => {
      userInputRef.current = false;
    }, 1000);
  }, [debouncedFilters, debouncedUniversalNumberSearch, exactMatch, inStockOnly, isAuthenticated, debouncedCatalogTextSearch]);

  // Ефект для завантаження фільтрів з URL або localStorage при монтуванні (тільки один раз)
  useEffect(() => {
    if (!isAuthenticated || filtersLoadedRef.current) return;
    
    const donorNumber = searchParams?.get('donorNumber');

    // Якщо є номер донора в URL, не завантажуємо фільтри з localStorage
    if (donorNumber) {
      filtersLoadedRef.current = true;
      return;
    }
    
    // Перевіряємо, чи є параметри фільтрації в URL (ігноруємо спеціальні параметри)
    const filterParamKeys = Object.keys(initialFilters);
    const hasFilterParams = searchParams && Array.from(searchParams.keys()).some(key => 
      filterParamKeys.includes(key) || key === 'search' || key === 'exactMatch' || key === 'inStockOnly'
    );
    
    // Перевіряємо, чи фільтри були очищені користувачем
    const filtersCleared = localStorage.getItem('catalogFiltersCleared') === 'true';
    
    // Якщо фільтри були очищені користувачем, завжди використовуємо початкові фільтри
    // Це має пріоритет над localStorage та URL параметрами
    if (filtersCleared) {
      console.log('Фільтри були очищені користувачем, використовуємо початкові фільтри');
      localStorage.removeItem('catalogFiltersCleared');
      filtersLoadedRef.current = true;
      setFilters(initialFilters);
      setUniversalNumberSearch('');
      setExactMatch(false);
      setInStockOnly(false);
      setCatalogTextSearch('');
      loadedPagesRef.current.clear();
      fetchParts(0, initialFilters, '', false, '');
      return;
    }
    
    if (hasFilterParams && searchParams) {
      // Якщо зміна URL викликана введенням користувача (onFilterChange вже оновив фільтри),
      // не застосовуємо параметри повторно — інакше itemNumber з URL відкриє картку товару
      if (userInputRef.current) {
        filtersLoadedRef.current = true;
        return;
      }
      // Перевіряємо, чи фільтри були очищені користувачем перед застосуванням URL параметрів
      // Якщо фільтри були очищені, не застосовуємо параметри з URL навіть якщо вони є
      if (filtersCleared) {
        console.log('Фільтри були очищені користувачем, пропускаємо застосування параметрів з URL');
        // Видаляємо прапорець очищення і продовжуємо з очищеними фільтрами
        localStorage.removeItem('catalogFiltersCleared');
        filtersLoadedRef.current = true;
        return;
      }
      
      // Якщо є параметри в URL, завжди застосовуємо їх (навіть якщо фільтри були очищені)
      // Це дозволяє користувачам переходити за посиланнями з фільтрами
      const urlParams = new URLSearchParams(searchParams.toString());
      const { filters: urlFilters, universalNumberSearch: urlSearch, exactMatch: urlExactMatch, inStockOnly: urlInStockOnly, selectedParts: urlSelectedParts, itemNumber: urlItemNumber } = applyUrlParamsToFilters(urlParams);
      
      // Позначаємо, що це завантаження з URL, а не введення користувача
      userInputRef.current = false;
      
      setFilters(urlFilters);
      setUniversalNumberSearch(urlSearch);
      setExactMatch(urlExactMatch);
      setInStockOnly(urlInStockOnly);
      
      // Якщо є itemNumber в URL, завантажуємо та відкриваємо діалог з деталями запчастини
      if (urlItemNumber) {
        const loadPartByItemNumber = async () => {
          try {
            // Шукаємо запчастину за itemNumber через API
            const response = await fetch(`/api/parts?itemNumber=${encodeURIComponent(urlItemNumber)}&limit=1`);
            if (response.ok) {
              const data = await response.json();
              if (data.parts && data.parts.length > 0) {
                setSelectedPart(data.parts[0]);
              } else {
                showNotification(`Запчастина з номером товару #${urlItemNumber} не знайдена`, 'warning');
              }
            } else {
              showNotification('Помилка завантаження запчастини', 'error');
            }
          } catch (error) {
            showNotification('Помилка при завантаженні запчастини', 'error');
          }
        };
        
        // Запускаємо завантаження після невеликої затримки
        setTimeout(loadPartByItemNumber, 100);
      }
      
      // Застосовуємо відмічені запчастини з URL
      if (urlSelectedParts && urlSelectedParts.length > 0) {
        const groupName = searchParams.get('groupName') || 'З посилання';
        // Використовуємо окремий фіксований ID для групи з посилань
        // Це окремий список, який не впливає на стандартні 3 списки (list_1, list_2, list_3)
        // При кожному новому переході за посиланням ця група просто оновлюється
        const shareGroupId = 'share_current';
        
        // Створюємо або оновлюємо тільки групу share_current, не чіпаючи інші групи
        // Стандартні списки (list_1, list_2, list_3) залишаються незмінними
        setPartGroups(prev => ({
          ...prev,
          [shareGroupId]: {
            parts: new Map<string, Part>(),
            name: groupName
          }
        }));
        setCurrentGroupId(shareGroupId);
        
        // Асинхронно завантажуємо запчастини за ID через API
        const loadPartsByIds = async () => {
          const shareGroupParts = new Map<string, Part>();
          const notFoundIds: string[] = [];
          
          // Завантажуємо кожну запчастину через API
          for (const partId of urlSelectedParts) {
            try {
              const response = await fetch(`/api/parts/${partId}`);
              if (response.ok) {
                const part: Part = await response.json();
                shareGroupParts.set(partId, part);
              } else if (response.status === 404) {
                // Запчастина не знайдена (видалена з бази)
                notFoundIds.push(partId);
              } else {
                // Інша помилка
                notFoundIds.push(partId);
              }
            } catch (error) {
              notFoundIds.push(partId);
            }
          }
          
          // Оновлюємо групу з завантаженими запчастинами
          setPartGroups(prev => ({
            ...prev,
            [shareGroupId]: {
              parts: shareGroupParts,
              name: groupName
            }
          }));
          
          // Показуємо повідомлення про відсутні запчастини
          if (notFoundIds.length > 0) {
            const foundCount = urlSelectedParts.length - notFoundIds.length;
            if (foundCount > 0) {
              showNotification(
                `Завантажено ${foundCount} з ${urlSelectedParts.length} запчастин. ${notFoundIds.length} запчастин не знайдено (можливо, видалені з бази).`,
                'warning'
              );
            } else {
              showNotification(
                `Жодна з ${urlSelectedParts.length} запчастин не знайдена. Можливо, вони були видалені з бази.`,
                'error'
              );
            }
          }
        };
        
        // Запускаємо завантаження після невеликої затримки, щоб не блокувати рендеринг
        setTimeout(loadPartsByIds, 100);
      }

      // Завантажуємо дані з параметрами з URL
      loadedPagesRef.current.clear();
      fetchParts(0, urlFilters, urlSearch, urlInStockOnly);
      filtersLoadedRef.current = true;
      return;
    }
    
    // Встановлюємо прапорець ПЕРЕД завантаженням, щоб уникнути збереження щойно завантажених фільтрів
    filtersLoadedRef.current = true;
    
    // Позначаємо, що це завантаження з localStorage, а не введення користувача
    userInputRef.current = false;
    
    // Завантажуємо фільтри з localStorage
    const savedFilters = localStorage.getItem('catalogFilters');
    const savedSearch = localStorage.getItem('universalNumberSearch');
    const finalSearch = savedSearch && savedSearch !== 'null' ? savedSearch : universalNumberSearch;
    const finalInStockOnly = readStoredBoolean('catalogInStockOnly', inStockOnly);
    const finalExactMatch = readStoredBoolean('catalogExactMatch', exactMatch);
    const finalTextSearch = localStorage.getItem('catalogTextSearch') || '';
    setUniversalNumberSearch(finalSearch);
    setCatalogTextSearch(finalTextSearch);
    
    if (savedFilters) {
      try {
        const parsedFilters = JSON.parse(savedFilters);
        setFilters(parsedFilters);
        setInStockOnly(finalInStockOnly);
        setExactMatch(finalExactMatch);
        loadedPagesRef.current.clear();
        fetchParts(0, parsedFilters, finalSearch, finalInStockOnly, finalTextSearch);
      } catch (e) {
        localStorage.removeItem('catalogFilters');
        setFilters(initialFilters);
        loadedPagesRef.current.clear();
        fetchParts(0, initialFilters, finalSearch, finalInStockOnly, finalTextSearch);
      }
    } else {
      setFilters(initialFilters);
      setInStockOnly(finalInStockOnly);
      setExactMatch(finalExactMatch);
      loadedPagesRef.current.clear();
      fetchParts(0, initialFilters, finalSearch, finalInStockOnly, finalTextSearch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, searchParams]);

  // Додатковий useEffect для початкового завантаження даних
  useEffect(() => {
    // Якщо дані ще не завантажені і є автентифікація, завантажуємо їх
    // initialFetchTriggeredRef запобігає повторним і зацикленим запитам,
    // коли каталог порожній (parts.length === 0 після відповіді)
    if (isAuthenticated && parts.length === 0 && !isLoading && filtersLoadedRef.current && !initialFetchTriggeredRef.current) {
      initialFetchTriggeredRef.current = true;
      loadedPagesRef.current.clear();
      fetchParts(0, filters, universalNumberSearch, inStockOnly);
    }
  }, [isAuthenticated, parts.length, isLoading, filters, universalNumberSearch, inStockOnly]);

  // Завантажуємо довідник оцінок стану один раз для перекладів та редагування
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    fetch('/api/condition-assessments/options')
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => {
        if (cancelled) return;
        const items: Array<{ nameUA: string; nameRU?: string }> = data.items || [];
        conditionAssessmentDictionary = items;
        setConditionAssessmentNames(items.map((item) => item.nameUA).filter(Boolean));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // Ефект, що реагує на URL як на головне джерело істини
  useEffect(() => {
    if (!isAuthenticated) return;
    
    const donorNumber = searchParams?.get('donorNumber');
    const itemNumber = searchParams?.get('itemNumber');
    const selectedParts = searchParams?.get('selectedParts');

    // Перевіряємо, чи фільтри були очищені користувачем
    const filtersCleared = localStorage.getItem('catalogFiltersCleared') === 'true';
    
    // Якщо фільтри були очищені користувачем, ігноруємо всі параметри URL
    if (filtersCleared) {
      console.log('Фільтри були очищені користувачем, ігноруємо параметри URL');
      localStorage.removeItem('catalogFiltersCleared');
      filtersLoadedRef.current = true;
      return;
    }

    // Перевіряємо, чи є параметри фільтрації в URL
    const filterParamKeys = Object.keys(initialFilters);
    const hasFilterParams = searchParams && Array.from(searchParams.keys()).some(key => 
      filterParamKeys.includes(key) || key === 'search' || key === 'exactMatch' || key === 'inStockOnly'
    );

    if (donorNumber) {
      if (userInputRef.current) {
        return;
      }
      
      const urlParams = new URLSearchParams(searchParams.toString());
      const { filters: urlFilters, universalNumberSearch: urlSearch, exactMatch: urlExactMatch, inStockOnly: urlInStockOnly } = applyUrlParamsToFilters(urlParams);

      userInputRef.current = false;
      setFilters(urlFilters);
      setUniversalNumberSearch(urlSearch);
      setExactMatch(urlExactMatch);
      setPage(0);
      setHasMore(true);
      loadedPagesRef.current.clear();

      fetchParts(0, urlFilters, urlSearch, urlInStockOnly);

      localStorage.removeItem('catalogFilters');
      localStorage.removeItem('universalNumberSearch');
      filtersLoadedRef.current = true;
    } else if (hasFilterParams && !filtersLoadedRef.current) {
      // Якщо є параметри фільтрації в URL і фільтри ще не завантажені, застосовуємо їх
      // Це для випадків, коли користувач відкриває посилання з фільтрами
      const urlParams = new URLSearchParams(searchParams.toString());
      const { filters: urlFilters, universalNumberSearch: urlSearch, exactMatch: urlExactMatch, inStockOnly: urlInStockOnly } = applyUrlParamsToFilters(urlParams);

      userInputRef.current = false;
      setFilters(urlFilters);
      setUniversalNumberSearch(urlSearch);
      setExactMatch(urlExactMatch);
      setInStockOnly(urlInStockOnly);
      setPage(0);
      setHasMore(true);
      loadedPagesRef.current.clear();

      fetchParts(0, urlFilters, urlSearch, urlInStockOnly);
      filtersLoadedRef.current = true;
    }
    // Якщо немає параметрів фільтрації, фільтри залишаються з localStorage
  }, [searchParams, isAuthenticated, inStockOnly]);

  // Завантажуємо переклади при монтуванні
  useEffect(() => {
    const loadTranslations = async () => {
      try {
        const response = await fetch('/api/translations?all=true');
        if (response.status === 401) {
          const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
          router.push(`/login?returnUrl=${returnUrl}`);
          return;
        }
        if (response.ok) {
          const translations = await response.json();
          setTranslationsMap(translations);
        }
      } catch (error) {
        // Помилка при завантаженні перекладів
      }
    };
    if (isAuthenticated) {
    loadTranslations();
    }
  }, [isAuthenticated, router]);

  // Завантажуємо довідник найменувань (OE) для пошуку за альтернативними назвами
  useEffect(() => {
    if (isAuthenticated && partNameDirectory.length === 0) {
      fetchPartNameDirectory().then(setPartNameDirectory);
    }
  }, [isAuthenticated, partNameDirectory.length]);

  // Оновлюємо опції при монтуванні компонента та при зміні фільтрів
  useEffect(() => {
    if (!isAuthenticated) return;
    
    const updateOptions = async () => {
      // Завантажуємо всі унікальні значення з урахуванням поточних фільтрів
      const names = await fetchAllNameOptions(filters);
      setNameOptions(names);

      const colors = await fetchAllColorOptions(filters);
      setColorOptions(colors);

      const brands = await fetchAllBrandOptions(filters);
      setBrandOptions(brands);
      
      const models = await fetchAllModelOptions(filters);
        setModelOptions(models);

      const bodies = await fetchAllBodyOptions(filters);
      setBodyOptions(bodies);

      const engines = await fetchAllEngineOptions(filters);
      setEngineOptions(engines);

      const years = await fetchAllYearOptions(filters);
      setYearOptions(years);

      const positions = await fetchAllPositionOptions(filters);
      setPositionOptions(positions);

      const sides = await fetchAllSideOptions(filters);
      setSideOptions(sides);

      const supplies = await fetchAllSupplyOptions(filters);
      setSupplyOptions(supplies);

      const manufacturers = await fetchAllManufacturerOptions(filters);
      setManufacturerOptions(manufacturers);

      const conditions = await fetchAllConditionOptions(filters);
      setConditionOptions(conditions);

      const conditionAssessments = await fetchAllConditionAssessmentOptions(filters);
      setConditionAssessmentOptions(conditionAssessments);
    };
    
    updateOptions();
    // НЕ викликаємо fetchParts тут, бо це робить основний useEffect
    // Це дозволяє уникнути подвійних запитів та конфліктів
  }, [filters, debouncedUniversalNumberSearch, exactMatch, inStockOnly, isAuthenticated]);

  // Оновлюємо мобільну версію фільтрів
  const renderMobileFilters = () => (
    <Box sx={{ 
      p: 2, 
      height: '280px', // Фіксована висота для 5-6 полів
          overflowY: 'auto',
      boxSizing: 'border-box',
          '&::-webkit-scrollbar': {
        width: '6px',
          },
          '&::-webkit-scrollbar-track': {
        background: '#f1f1f1',
        borderRadius: '3px',
          },
          '&::-webkit-scrollbar-thumb': {
        background: '#c1c1c1',
        borderRadius: '3px',
      },
      '&::-webkit-scrollbar-thumb:hover': {
        background: '#a8a8a8',
      }
    }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {/* Основні фільтри з діалогами */}
            <TextField
          label={filters.name && filters.name.startsWith('"') && filters.name.endsWith('"') ? "Назва (точний збіг)" : "Назва"}
          value={filters.name ? (filters.name.startsWith('"') && filters.name.endsWith('"') ? filters.name.slice(1, -1) : filters.name) : ''}
          onClick={() => setMobileNameDialogOpen(true)}
              fullWidth
          size="small"
          placeholder="Введіть назву або виберіть зі списку для точного збігу"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
            endAdornment: filters.name ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={e => { e.stopPropagation(); onFilterChange('name', ''); setMobileNameDialogOpen(false); }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
        <MobileSelectDialog
          key={`name-${filters.name}`}
          open={mobileNameDialogOpen}
          onClose={() => setMobileNameDialogOpen(false)}
          options={allNameOptions}
          value={filters.name ? (filters.name.startsWith('"') && filters.name.endsWith('"') ? filters.name.slice(1, -1) : filters.name) : ''}
          onChange={(val: string) => {
            // Якщо вибрано зі списку опцій, додаємо лапки для точного збігу
            if (allNameOptions.includes(val)) {
              onFilterChange('name', `"${val}"`);
            } else {
              onFilterChange('name', val);
            }
          }}
          label="Назва"
          translationsMap={translationsMap}
          aliasesMap={nameAliasesMap}
        />
        
            <TextField
              label="Марка"
          value={filters.brand || ''}
          onClick={() => setMobileBrandDialogOpen(true)}
              fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
          }}
        />
        <MobileSelectDialog
          key={`brand-${filters.brand}`}
          open={mobileBrandDialogOpen}
          onClose={() => setMobileBrandDialogOpen(false)}
          options={brandOptions}
          value={filters.brand || ''}
          onChange={(val: string) => {
            onFilterChange('brand', val);
            if (!val) onFilterChange('model', '');
          }}
              label="Марка"
          translationsMap={translationsMap}
        />
        
            <TextField
          label="Модель"
          value={filters.model || ''}
          onClick={() => setMobileModelDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
          }}
        />
        <MobileSelectDialog
          open={mobileModelDialogOpen}
          onClose={() => setMobileModelDialogOpen(false)}
          options={modelOptions}
          value={filters.model || ''}
          onChange={(val: string) => {
            onFilterChange('model', val);
            if (!val) onFilterChange('brand', '');
          }}
          label="Модель"
          translationsMap={translationsMap}
        />
        
            <TextField
              label="Кузов"
          value={filters.body || ''}
          onClick={() => setMobileBodyDialogOpen(true)}
              fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
          }}
        />
        <MobileSelectDialog
          key={`body-${filters.body}`}
          open={mobileBodyDialogOpen}
          onClose={() => setMobileBodyDialogOpen(false)}
          options={bodyOptions}
          value={filters.body || ''}
          onChange={(val: string) => onFilterChange('body', val)}
              label="Кузов"
        />
        
            <TextField
              label="Колір"
          value={filters.color || ''}
          onClick={() => setMobileColorDialogOpen(true)}
              fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
          }}
        />
        <MobileSelectDialog
          key={`color-${filters.color}`}
          open={mobileColorDialogOpen}
          onClose={() => setMobileColorDialogOpen(false)}
          options={colorOptions}
          value={filters.color || ''}
          onChange={(val: string) => onFilterChange('color', val)}
              label="Колір"
        />
        
        {/* Двигун */}
        <TextField
          label="Двигун"
          value={filters.engine || ''}
          onClick={() => setMobileEngineDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
          }}
        />
        <MobileSelectDialog
          key={`engine-${filters.engine}`}
          open={mobileEngineDialogOpen}
          onClose={() => setMobileEngineDialogOpen(false)}
          options={engineOptions}
          value={filters.engine || ''}
          onChange={(val: string) => onFilterChange('engine', val)}
          label="Двигун"
        />
        
        {/* Рік */}
        <TextField
          label="Рік"
          value={filters.year || ''}
          onClick={() => setMobileYearDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
            endAdornment: filters.year ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={e => { e.stopPropagation(); onFilterChange('year', ''); setMobileYearDialogOpen(false); }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
        <MobileSelectDialog
          key={`year-${filters.year}`}
          open={mobileYearDialogOpen}
          onClose={() => setMobileYearDialogOpen(false)}
          options={yearOptions}
          value={filters.year || ''}
          onChange={(val: string) => onFilterChange('year', val)}
          label="Рік"
        />
        
        {/* Передн./Задн. */}
        <TextField
          label="Передн./Задн."
          value={filters.position || ''}
          onClick={() => setMobilePositionDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
            endAdornment: filters.position ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={e => { e.stopPropagation(); onFilterChange('position', ''); setMobilePositionDialogOpen(false); }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
        <MobileSelectDialog
          key={`position-${filters.position}`}
          open={mobilePositionDialogOpen}
          onClose={() => setMobilePositionDialogOpen(false)}
          options={positionOptions}
          value={filters.position || ''}
          onChange={(val: string) => onFilterChange('position', val)}
          label="Передн./Задн."
        />
        
        {/* Лів./Прав. */}
        <TextField
          label="Лів./Прав."
          value={filters.side || ''}
          onClick={() => setMobileSideDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
            endAdornment: filters.side ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={e => { e.stopPropagation(); onFilterChange('side', ''); setMobileSideDialogOpen(false); }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
        <MobileSelectDialog
          key={`side-${filters.side}`}
          open={mobileSideDialogOpen}
          onClose={() => setMobileSideDialogOpen(false)}
          options={sideOptions}
          value={filters.side || ''}
          onChange={(val: string) => onFilterChange('side', val)}
          label="Лів./Прав."
        />
        
        {/* Поставка */}
        <TextField
          label="Поставка"
          value={filters.supply || ''}
          onClick={() => setMobileSupplyDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
            endAdornment: filters.supply ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={e => { e.stopPropagation(); onFilterChange('supply', ''); setMobileSupplyDialogOpen(false); }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
        <MobileSelectDialog
          key={`supply-${filters.supply}`}
          open={mobileSupplyDialogOpen}
          onClose={() => setMobileSupplyDialogOpen(false)}
          options={supplyOptions}
          value={filters.supply || ''}
          onChange={(val: string) => onFilterChange('supply', val)}
          label="Поставка"
        />
        
        {/* Виробник */}
        <TextField
          label="Виробник"
          value={filters.manufacturer || ''}
          onClick={() => setMobileManufacturerDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
            endAdornment: filters.manufacturer ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={e => { e.stopPropagation(); onFilterChange('manufacturer', ''); setMobileManufacturerDialogOpen(false); }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
        <MobileSelectDialog
          key={`manufacturer-${filters.manufacturer}`}
          open={mobileManufacturerDialogOpen}
          onClose={() => setMobileManufacturerDialogOpen(false)}
          options={manufacturerOptions}
          value={filters.manufacturer || ''}
          onChange={(val: string) => onFilterChange('manufacturer', val)}
          label="Виробник"
        />
        
        {/* Стан */}
        <TextField
          label="Стан"
          value={filters.condition || ''}
          onClick={() => setMobileConditionDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
            endAdornment: filters.condition ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={e => { e.stopPropagation(); onFilterChange('condition', ''); setMobileConditionDialogOpen(false); }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
        <MobileSelectDialog
          key={`condition-${filters.condition}`}
          open={mobileConditionDialogOpen}
          onClose={() => setMobileConditionDialogOpen(false)}
          options={['-Всі-', ...conditionOptions]}
          value={filters.condition || ''}
          onChange={(val: string) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (val === '-Всі-') {
              onFilterChange('condition', '');
            } else {
              onFilterChange('condition', val);
            }
          }}
          label="Стан"
        />
        
        {/* Оцінка стану */}
        <TextField
          label="Оцінка стану"
          value={filters.conditionAssessment || ''}
          onClick={() => setMobileConditionAssessmentDialogOpen(true)}
          fullWidth
          size="small"
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
            }
          }}
          InputProps={{
            readOnly: true,
            endAdornment: filters.conditionAssessment ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={e => { e.stopPropagation(); onFilterChange('conditionAssessment', ''); setMobileConditionAssessmentDialogOpen(false); }}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null
          }}
        />
        <MobileSelectDialog
          key={`conditionAssessment-${filters.conditionAssessment}`}
          open={mobileConditionAssessmentDialogOpen}
          onClose={() => setMobileConditionAssessmentDialogOpen(false)}
          options={['-Всі-', ...conditionAssessmentOptions]}
          value={filters.conditionAssessment || ''}
          onChange={(val: string) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (val === '-Всі-') {
              onFilterChange('conditionAssessment', '');
            } else {
              onFilterChange('conditionAssessment', val);
            }
          }}
          label="Оцінка стану"
        />
        
        {/* Номер виробника */}
        <TextField
          key="filter-manufacturerNumber"
          fullWidth
          size="small"
          placeholder="Номер виробника"
          value={filters.manufacturerNumber || ''}
          onChange={(e) => onFilterChange('manufacturerNumber', e.target.value)}
          variant="outlined"
          InputLabelProps={{ shrink: false }}
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper'
            }
          }}
        />
        
        {/* Крос-номери */}
        <TextField
          key="filter-crossNumbers"
          fullWidth
          size="small"
          placeholder="Крос-номери"
          value={filters.crossNumbers || ''}
          onChange={(e) => onFilterChange('crossNumbers', e.target.value)}
          variant="outlined"
          InputLabelProps={{ shrink: false }}
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper'
            }
          }}
        />
        
        {/* Номер донора з автокомплітом */}
        <Autocomplete
          freeSolo
          options={donorNumberOptions}
          value={filters.donorNumber || ''}
          id={`filter-autocomplete-donorNumber`}
          getOptionLabel={(option) => typeof option === 'string' ? option : option.value}
          onChange={(_, newValue) => {
            const value = typeof newValue === 'string' ? newValue : newValue?.value || '';
            onFilterChange('donorNumber', value);
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('donorNumber', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => {
              const value = typeof option === 'string' ? option : option.value;
              const desc = typeof option === 'string' ? '' : option.description;
              return value.toLowerCase().includes(inputValue) || desc.toLowerCase().includes(inputValue);
            }).sort((a, b) => {
              const aValue = typeof a === 'string' ? a : a.value;
              const bValue = typeof b === 'string' ? b : b.value;
              const aLower = aValue.toLowerCase();
              const bLower = bValue.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderOption={(props, option) => (
            <li {...props}>
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                <Typography variant="body1">{typeof option === 'string' ? option : option.value}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.875rem' }}>
                  {typeof option === 'string' ? '' : option.description}
                </Typography>
              </Box>
            </li>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Номер донора"
              fullWidth
              variant="outlined"
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper',
                  height: '32px'
                }
              }}
            />
          )}
          onOpen={() => {
            fetchUniqueValues('donorNumber', filters).then((data: any) => {
              if (data.valuesWithDescription) {
                setDonorNumberOptions(data.valuesWithDescription);
              } else {
                setDonorNumberOptions(data.values.map((v: string) => ({ value: v, description: '' })));
              }
            });
          }}
        />
        
        {/* Решта полів як TextField */}
        {columns.filter(col => !['itemNumber', 'name', 'brand', 'model', 'body', 'color', 'engine', 'year', 'position', 'side', 'supply', 'manufacturer', 'condition', 'conditionAssessment', 'manufacturerNumber', 'crossNumbers', 'availability', 'preview', 'donorNumber', 'priceChangedAt'].includes(col.field)).map((column) => (
          <TextField
            key={`filter-${column.field}`}
            fullWidth
            size="small"
            placeholder={column.label}
            value={filters[column.field as FilterField] || ''}
            onChange={(e) => onFilterChange(column.field as FilterField, e.target.value)}
            variant="outlined"
            InputLabelProps={{ shrink: false }}
            sx={{
              ...filterInputStyle,
              '& .MuiOutlinedInput-root': {
                ...filterInputStyle['& .MuiOutlinedInput-root']
              }
            }}
          />
        ))}
      </Box>
    </Box>
  );

  // Спільний стиль для фільтрів у шапці
  const filterInputStyle = {
    '& .MuiInputBase-input': {
      color: 'text.secondary !important',
      '&::placeholder': {
        color: 'text.secondary',
        opacity: 1
      }
    },
    '& .MuiOutlinedInput-root': {
      backgroundColor: 'background.paper',
      height: '32px'
    }
  };

  // Оновлюємо десктопну версію Autocomplete
  const renderFilterComponent = (column: { field: string; label: string; minWidth: number }) => {
    if (column.field === 'brand') {
      // Додаємо опцію "-Всі-" в початок списку
      const brandOptionsWithAll = ['-Всі-', ...brandOptions];
      return (
        <Autocomplete
          freeSolo
          options={brandOptionsWithAll}
          value={filters.brand || null}
          id={`filter-autocomplete-brand`}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('brand', '');
              onFilterChange('model', '');
              setActiveFilter(null);
            } else {
              onFilterChange('brand', newValue || '');
              if (!newValue) {
                // Очищаємо модель при зміні марки
                onFilterChange('model', '');
              }
              // Закриваємо фільтр після вибору зі списку
              if (newValue && brandOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('brand', '');
            } else {
              onFilterChange('brand', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('brand', '');
              } else {
                onFilterChange('brand', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('brand', '');
            } else if (value) {
              onFilterChange('brand', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option =>
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;

              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();

              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;

              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;

              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Марка"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper',
                  height: '32px'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllBrandOptions(filters).then(setBrandOptions);
          }}
        />
      );
    } else if (column.field === 'model') {
      // Додаємо опцію "-Всі-" в початок списку
      const modelOptionsWithAll = ['-Всі-', ...modelOptions];
      return (
        <Autocomplete
          freeSolo
          options={modelOptionsWithAll}
          value={filters.model ? (filters.model.startsWith('"') && filters.model.endsWith('"') ? filters.model.slice(1, -1) : filters.model) : null}
          id={`filter-autocomplete-model`}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('model', '');
              onFilterChange('brand', '');
              setActiveFilter(null);
            } else {
              // Автоматично додаємо лапки для коротких назв моделей (до 4 символів)
              const processedValue = newValue || '';
              const finalValue = processedValue.length <= 4 && processedValue.length > 0 
                ? `"${processedValue}"` 
                : processedValue;
              onFilterChange('model', finalValue);
              if (!newValue) {
                // Очищаємо марку при зміні моделі
                onFilterChange('brand', '');
              }
              // Закриваємо фільтр після вибору зі списку
              if (newValue && modelOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('model', '');
            } else {
              // Автоматично додаємо лапки для коротких назв моделей (до 4 символів)
              const processedValue = newValue || '';
              const finalValue = processedValue.length <= 4 && processedValue.length > 0 
                ? `"${processedValue}"` 
                : processedValue;
              onFilterChange('model', finalValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('model', '');
              } else {
                const finalValue = value.length <= 4 && value.length > 0 
                  ? `"${value}"` 
                  : value;
                onFilterChange('model', finalValue);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('model', '');
            } else if (value) {
              const finalValue = value.length <= 4 && value.length > 0 
                ? `"${value}"` 
                : value;
              onFilterChange('model', finalValue);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            }
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Модель"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllModelOptions(filters).then(setModelOptions);
          }}
        />
      );
    } else if (column.field === 'name') {
      // Об'єднані назви: каталог + канонічні назви з OE-довідника
      const nameOptionsWithAll = ['-Всі-', ...allNameOptions];
      return (
        <Autocomplete
          freeSolo
          options={nameOptionsWithAll}
          value={filters.name ? (filters.name.startsWith('"') && filters.name.endsWith('"') ? filters.name.slice(1, -1) : filters.name) : null}
          id={`filter-autocomplete-name`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('name', '');
              setActiveFilter(null);
            } else if (newValue && allNameOptions.includes(newValue)) {
              // Якщо вибрано зі списку опцій, додаємо лапки для точного збігу
              onFilterChange('name', `"${newValue}"`);
              setActiveFilter(null);
            } else {
              onFilterChange('name', newValue || '');
            }
          }}
          onInputChange={(_, newValue, reason) => {
            // Пропускаємо reset після вибору зі списку — onChange вже встановив
            // значення з лапками для точного збігу
            if (reason === 'reset') return;
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('name', '');
            } else {
              onFilterChange('name', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('name', '');
              } else {
                onFilterChange('name', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('name', '');
            } else if (value) {
              onFilterChange('name', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase().trim();
            const { uaToRuMap, ruToUaMapLower, ruKeysLower } = nameTranslationMaps;
            const inputTokens = inputValue.split(/\s+/).filter(Boolean);

            // Множина українських назв, що відповідають введеному тексту через російську назву
            // (точний збіг + частковий збіг по всіх російських назвах)
            const matchingUaNames = new Set<string>();
            const directUa = ruToUaMapLower[inputValue];
            if (directUa) matchingUaNames.add(directUa);
            for (const ruKey of ruKeysLower) {
              if (ruKey.includes(inputValue)) {
                const correspondingUa = ruToUaMapLower[ruKey];
                if (correspondingUa) matchingUaNames.add(correspondingUa);
              }
            }

            return options.filter(option => {
              // "-Всі-" завжди показуємо
              if (option === '-Всі-') return true;
              const optionLower = option.toLowerCase().trim();

              // 1. Перевіряємо українську назву напряму
              if (optionLower.includes(inputValue)) return true;

              // 2. Перевіряємо відповідну російську назву для цієї опції
              const ruName = uaToRuMap[optionLower];
              if (ruName && ruName.toLowerCase().includes(inputValue)) return true;

              // 3. Введений текст відповідає російській назві цієї опції
              if (matchingUaNames.has(optionLower)) return true;

              // 4. Збіг з альтернативною назвою з OE-довідника:
              // канонічна назва відображається, навіть якщо збіглась альтернативна
              const aliases = nameAliasesMap.get(optionLower);
              if (aliases && aliases.length > 0) {
                const aliasText = aliases.join(' ').toLowerCase();
                if (aliasText.includes(inputValue)) return true;
                // Кожне слово запиту може збігатися з назвою або її альтернативами
                if (inputTokens.length > 1) {
                  const fullText = `${optionLower} ${aliasText}`;
                  if (inputTokens.every((token) => fullText.includes(token))) return true;
                }
              }

              return false;
            }).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              const aRu = uaToRuMap[aLower] || '';
              const bRu = uaToRuMap[bLower] || '';
              
              // Точні збіги мають найвищий пріоритет
              const aMatchUA = aLower === inputValue;
              const aMatchRU = aRu && aRu.toLowerCase() === inputValue;
              const bMatchUA = bLower === inputValue;
              const bMatchRU = bRu && bRu.toLowerCase() === inputValue;
              
              if ((aMatchUA || aMatchRU) && !(bMatchUA || bMatchRU)) return -1;
              if (!(aMatchUA || aMatchRU) && (bMatchUA || bMatchRU)) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue) || (aRu && aRu.toLowerCase().startsWith(inputValue));
              const bStartsWith = bLower.startsWith(inputValue) || (bRu && bRu.toLowerCase().startsWith(inputValue));
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Введіть назву або виберіть зі списку для точного збігу"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper',
                  height: '32px'
                }
              }}
            />
          )}
          renderOption={(props, option) => {
            // Знаходимо російську назву для відображення
            const ruName = nameTranslationMaps.uaToRuMap[option.toLowerCase().trim()];
            
            return (
              <li {...props} key={option}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Typography variant="body2">{option}</Typography>
                  {ruName && (
                    <Typography 
                      variant="body2" 
                      sx={{ 
                        fontSize: '0.75rem', 
                        color: 'text.secondary',
                        opacity: 0.7
                      }}
                    >
                      ({ruName})
                    </Typography>
                  )}
                </Box>
              </li>
            );
          }}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllNameOptions(filters).then(setNameOptions);
            if (partNameDirectory.length === 0) {
              fetchPartNameDirectory().then(setPartNameDirectory);
            }
          }}
        />
      );
    } else if (column.field === 'color') {
      // Додаємо опцію "-Всі-" в початок списку
      const colorOptionsWithAll = ['-Всі-', ...colorOptions];
      return (
        <Autocomplete
          freeSolo
          options={colorOptionsWithAll}
          value={filters.color || null}
          id={`filter-autocomplete-color`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('color', '');
              setActiveFilter(null);
            } else {
              onFilterChange('color', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && colorOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('color', '');
            } else {
              onFilterChange('color', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('color', '');
              } else {
                onFilterChange('color', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('color', '');
            } else if (value) {
              onFilterChange('color', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Колір"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllColorOptions(filters).then(setColorOptions);
          }}
        />
      );
    } else if (column.field === 'body') {
      // Додаємо опцію "-Всі-" в початок списку
      const bodyOptionsWithAll = ['-Всі-', ...bodyOptions];
      return (
        <Autocomplete
          freeSolo
          options={bodyOptionsWithAll}
          value={filters.body || null}
          id={`filter-autocomplete-body`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('body', '');
              setActiveFilter(null);
            } else {
              onFilterChange('body', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && bodyOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('body', '');
            } else {
              onFilterChange('body', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('body', '');
              } else {
                onFilterChange('body', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('body', '');
            } else if (value) {
              onFilterChange('body', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Кузов"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllBodyOptions(filters).then(setBodyOptions);
          }}
        />
      );
    } else if (column.field === 'engine') {
      // Додаємо опцію "-Всі-" в початок списку
      const engineOptionsWithAll = ['-Всі-', ...engineOptions];
      return (
        <Autocomplete
          freeSolo
          options={engineOptionsWithAll}
          value={filters.engine || null}
          id={`filter-autocomplete-engine`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('engine', '');
              setActiveFilter(null);
            } else {
              onFilterChange('engine', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && engineOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('engine', '');
            } else {
              onFilterChange('engine', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('engine', '');
              } else {
                onFilterChange('engine', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('engine', '');
            } else if (value) {
              onFilterChange('engine', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Двигун"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllEngineOptions(filters).then(setEngineOptions);
          }}
        />
      );
    } else if (column.field === 'year') {
      // Додаємо опцію "-Всі-" в початок списку
      const yearOptionsWithAll = ['-Всі-', ...yearOptions];
      return (
        <Autocomplete
          freeSolo
          options={yearOptionsWithAll}
          value={filters.year || null}
          id={`filter-autocomplete-year`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('year', '');
              setActiveFilter(null);
            } else {
              onFilterChange('year', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && yearOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
      }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('year', '');
            } else {
              onFilterChange('year', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('year', '');
              } else {
                onFilterChange('year', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('year', '');
            } else if (value) {
              onFilterChange('year', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Рік"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllYearOptions(filters).then(setYearOptions);
          }}
        />
      );
    } else if (column.field === 'position') {
      // Додаємо опцію "-Всі-" в початок списку
      const positionOptionsWithAll = ['-Всі-', ...positionOptions];
      return (
        <Autocomplete
          freeSolo
          options={positionOptionsWithAll}
          value={filters.position || null}
          id={`filter-autocomplete-position`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('position', '');
              setActiveFilter(null);
            } else {
              onFilterChange('position', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && positionOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('position', '');
            } else {
              onFilterChange('position', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('position', '');
              } else {
                onFilterChange('position', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('position', '');
            } else if (value) {
              onFilterChange('position', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Передн./Задн."
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllPositionOptions(filters).then(setPositionOptions);
          }}
        />
      );
    } else if (column.field === 'side') {
      // Додаємо опцію "-Всі-" в початок списку
      const sideOptionsWithAll = ['-Всі-', ...sideOptions];
      return (
        <Autocomplete
          freeSolo
          options={sideOptionsWithAll}
          value={filters.side || null}
          id={`filter-autocomplete-side`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('side', '');
              setActiveFilter(null);
            } else {
              onFilterChange('side', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && sideOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('side', '');
            } else {
              onFilterChange('side', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('side', '');
              } else {
                onFilterChange('side', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('side', '');
            } else if (value) {
              onFilterChange('side', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Лів./Прав."
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllSideOptions(filters).then(setSideOptions);
          }}
        />
      );
    } else if (column.field === 'supply') {
      // Додаємо опцію "-Всі-" в початок списку
      const supplyOptionsWithAll = ['-Всі-', ...supplyOptions];
      return (
        <Autocomplete
          freeSolo
          options={supplyOptionsWithAll}
          value={filters.supply || null}
          id={`filter-autocomplete-supply`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('supply', '');
              setActiveFilter(null);
            } else {
              onFilterChange('supply', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && supplyOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('supply', '');
            } else {
              onFilterChange('supply', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('supply', '');
              } else {
                onFilterChange('supply', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('supply', '');
            } else if (value) {
              onFilterChange('supply', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Поставка"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllSupplyOptions(filters).then(setSupplyOptions);
          }}
        />
      );
    } else if (column.field === 'manufacturer') {
      // Додаємо опцію "-Всі-" в початок списку
      const manufacturerOptionsWithAll = ['-Всі-', ...manufacturerOptions];
      return (
        <Autocomplete
          freeSolo
          options={manufacturerOptionsWithAll}
          value={filters.manufacturer || null}
          id={`filter-autocomplete-manufacturer`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('manufacturer', '');
              setActiveFilter(null);
            } else {
              onFilterChange('manufacturer', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && manufacturerOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('manufacturer', '');
            } else {
              onFilterChange('manufacturer', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('manufacturer', '');
              } else {
                onFilterChange('manufacturer', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('manufacturer', '');
            } else if (value) {
              onFilterChange('manufacturer', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Виробник"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllManufacturerOptions(filters).then(setManufacturerOptions);
          }}
        />
      );
    } else if (column.field === 'condition') {
      // Додаємо опцію "-Всі-" в початок списку
      const conditionOptionsWithAll = ['-Всі-', ...conditionOptions];
      return (
        <Autocomplete
          freeSolo
          options={conditionOptionsWithAll}
          value={filters.condition || null}
          id={`filter-autocomplete-condition`}
          sx={{
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('condition', '');
              setActiveFilter(null);
            } else {
            onFilterChange('condition', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && conditionOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('condition', '');
            } else {
            onFilterChange('condition', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('condition', '');
              } else {
                onFilterChange('condition', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('condition', '');
            } else if (value) {
              onFilterChange('condition', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Стан"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllConditionOptions(filters).then(setConditionOptions);
          }}
        />
      );
    } else if (column.field === 'availability') {
      // Для availability просто показуємо назву без фільтру (як для preview)
      return (
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {column.label}
        </Typography>
      );
    } else if (column.field === 'conditionAssessment') {
      // Обробка для conditionAssessment з опцією "-Всі-" та реальними значеннями з бази
      const conditionAssessmentOptionsWithAll = ['-Всі-', ...conditionAssessmentOptions];
      return (
        <Autocomplete
          freeSolo
          options={conditionAssessmentOptionsWithAll}
          value={filters.conditionAssessment || null}
          id={`filter-autocomplete-conditionAssessment`}
          sx={{
            '& .MuiInputBase-input': {
              color: 'text.secondary !important',
              '&::placeholder': {
                color: 'text.secondary',
                opacity: 1
              }
            },
            '& .MuiOutlinedInput-root': {
              backgroundColor: 'background.paper',
              height: '32px'
            },
            '& .MuiInputLabel-root': {
              transform: 'translate(14px, 9px) scale(0.75)'
            }
          }}
          onChange={(_, newValue) => {
            // Якщо вибрано "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('conditionAssessment', '');
              setActiveFilter(null);
            } else {
              onFilterChange('conditionAssessment', newValue || '');
              // Закриваємо фільтр після вибору зі списку
              if (newValue && conditionAssessmentOptions.includes(newValue)) {
                setActiveFilter(null);
              }
            }
          }}
          onInputChange={(_, newValue) => {
            // Якщо введено "-Всі-", очищаємо фільтр
            if (newValue === '-Всі-') {
              onFilterChange('conditionAssessment', '');
            } else {
              onFilterChange('conditionAssessment', newValue);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              if (value === '-Всі-') {
                onFilterChange('conditionAssessment', '');
              } else {
                onFilterChange('conditionAssessment', value);
              }
            }
          }}
          onBlur={(e) => {
            // Негайно запускаємо пошук при втраті фокусу
            const value = (e.target as HTMLInputElement).value.trim();
            if (value === '-Всі-') {
              onFilterChange('conditionAssessment', '');
            } else if (value) {
              onFilterChange('conditionAssessment', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
              // "-Всі-" завжди на першому місці
              if (a === '-Всі-') return -1;
              if (b === '-Всі-') return 1;
              
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Оцінка стану"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllConditionAssessmentOptions(filters).then(setConditionAssessmentOptions);
          }}
        />
      );
    } else if (column.field === 'itemNumber') {
      // Спеціальний обробник для itemNumber з можливістю кліку по комірці
      return (
        <Box
          sx={{ position: 'relative' }}
          onMouseDown={(e) => {
            // Зупиняємо поширення події, щоб не спрацював drag контейнера
            e.stopPropagation();
          }}
          onClick={(e) => {
            // Зупиняємо поширення події
            e.stopPropagation();
          }}
        >
          <TextField
            size="small"
            value={filters.itemNumber || ''}
            autoFocus
            onChange={(e) => {
              // Дозволяємо введення цифр та ком для розділення значень
              // Видаляємо все, крім цифр та ком
              const value = e.target.value.replace(/[^\d,]/g, '');
              const newFilters = { ...filters, itemNumber: value };
              setFilters(newFilters);
            }}
            onMouseDown={(e) => {
              // Зупиняємо поширення події, щоб TextField міг отримати фокус
              e.stopPropagation();
            }}
            inputProps={{
              onMouseDown: (e) => {
                // Зупиняємо поширення події для input
                e.stopPropagation();
              },
              onClick: (e) => {
                // Зупиняємо поширення події для input
                e.stopPropagation();
              }
            }}
            InputProps={{
              endAdornment: filters.itemNumber ? (
                <InputAdornment position="end">
                  <IconButton
                    edge="end"
                    size="small"
                    onMouseDown={(e) => {
                      // Запобігаємо blur інпута, щоб не закрився режим фільтра
                      e.preventDefault();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const newFilters = { ...filters, itemNumber: '' };
                      setFilters(newFilters);
                      setPage(0);
                      loadedPagesRef.current.clear();

                      // Видаляємо параметр itemNumber з URL
                      const currentUrl = new URL(window.location.href);
                      if (currentUrl.searchParams.has('itemNumber')) {
                        currentUrl.searchParams.delete('itemNumber');
                        const newUrl = currentUrl.pathname + (currentUrl.search ? currentUrl.search : '');
                        router.replace(newUrl, { scroll: false });
                      }

                      fetchParts(0, newFilters, '', inStockOnly);
                    }}
                    aria-label="Очистити номер товару"
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
              onMouseDown: (e) => {
                // Зупиняємо поширення події для input контейнера
                e.stopPropagation();
              },
              onClick: (e) => {
                // Зупиняємо поширення події для input контейнера
                e.stopPropagation();
              }
            }}
            onBlur={() => {
              // Негайно запускаємо пошук при втраті фокусу з точним збігом
              if (filters.itemNumber && filters.itemNumber.trim()) {
                const trimmedValue = filters.itemNumber.trim();
                const newFilters = { ...filters, itemNumber: trimmedValue };
                setFilters(newFilters);
                setPage(0);
                loadedPagesRef.current.clear();
                fetchParts(0, newFilters, '', inStockOnly);
              }
              // Закриваємо фільтр при втраті фокусу
              setActiveFilter(null);
            }}
            onKeyDown={(e) => {
              // Запускаємо пошук при натисканні Enter з точним збігом
              if (e.key === 'Enter') {
                e.preventDefault();
                const currentValue = (e.target as HTMLInputElement).value.replace(/\D/g, '').trim();
                if (currentValue) {
                  const newFilters = { ...filters, itemNumber: currentValue };
                  setFilters(newFilters);
                  setPage(0);
                  loadedPagesRef.current.clear();
                  fetchParts(0, newFilters, '', inStockOnly);
                }
              }
            }}
            variant="outlined"
            fullWidth
            placeholder="Введіть номер(и) через кому для точного збігу"
            sx={{
              '& .MuiInputBase-input': {
                color: 'text.secondary !important',
                '&::placeholder': {
                  color: 'text.secondary',
                  opacity: 1
                }
              },
              '& .MuiOutlinedInput-root': {
                backgroundColor: 'background.paper',
                height: '32px'
              }
            }}
          />
        </Box>
      );
    } else if (column.field === 'manufacturerNumber' || column.field === 'crossNumbers') {
      // Спеціальна обробка для manufacturerNumber та crossNumbers з можливістю введення кількох значень через кому
      return (
        <Box
          sx={{ position: 'relative' }}
          onMouseDown={(e) => {
            // Зупиняємо поширення події, щоб не спрацював drag контейнера
            e.stopPropagation();
          }}
          onClick={(e) => {
            // Зупиняємо поширення події
            e.stopPropagation();
          }}
        >
          <TextField
            size="small"
            placeholder="Можна ввести кілька значень через кому"
            value={filters[column.field as FilterField] || ''}
            autoFocus
            onChange={(e) => {
              const value = e.target.value;
              onFilterChange(column.field as FilterField, value);
            }}
            onMouseDown={(e) => {
              // Зупиняємо поширення події, щоб TextField міг отримати фокус
              e.stopPropagation();
            }}
            inputProps={{
              onMouseDown: (e) => {
                // Зупиняємо поширення події для input
                e.stopPropagation();
              },
              onClick: (e) => {
                // Зупиняємо поширення події для input
                e.stopPropagation();
              }
            }}
            InputProps={{
              endAdornment: filters[column.field as FilterField] ? (
                <InputAdornment position="end">
                  <IconButton
                    edge="end"
                    size="small"
                    onMouseDown={(e) => {
                      // Запобігаємо blur інпута, щоб не закрився режим фільтра
                      e.preventDefault();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onFilterChange(column.field as FilterField, '');
                    }}
                    aria-label="Очистити фільтр"
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
              onMouseDown: (e) => {
                // Зупиняємо поширення події для input контейнера
                e.stopPropagation();
              },
              onClick: (e) => {
                // Зупиняємо поширення події для input контейнера
                e.stopPropagation();
              }
            }}
            onBlur={() => {
              // Негайно запускаємо пошук при втраті фокусу
              if (filters[column.field as FilterField] && filters[column.field as FilterField].trim()) {
                const trimmedValue = filters[column.field as FilterField].trim();
                onFilterChange(column.field as FilterField, trimmedValue);
              }
              // Закриваємо фільтр при втраті фокусу
              setActiveFilter(null);
            }}
            onKeyDown={(e) => {
              // Запускаємо пошук при натисканні Enter
              if (e.key === 'Enter') {
                e.preventDefault();
                const currentValue = (e.target as HTMLInputElement).value.trim();
                if (currentValue) {
                  onFilterChange(column.field as FilterField, currentValue);
                }
                // Закриваємо фільтр після натискання Enter
                setActiveFilter(null);
              }
            }}
            variant="outlined"
            fullWidth
            InputLabelProps={{ shrink: false }}
            sx={{
              '& .MuiInputBase-input': {
                color: 'text.secondary !important',
                '&::placeholder': {
                  color: 'text.secondary',
                  opacity: 1
                }
              },
              '& .MuiOutlinedInput-root': {
                backgroundColor: 'background.paper',
                height: '32px'
              },
            }}
          />
        </Box>
      );
    } else if (column.field === 'donorNumber') {
      // Спеціальна обробка для donorNumber з автокомплітом
      return (
        <Autocomplete
          freeSolo
          options={donorNumberOptions}
          value={filters.donorNumber || null}
          id={`filter-autocomplete-donorNumber`}
          getOptionLabel={(option) => typeof option === 'string' ? option : option.value}
          onChange={(_, newValue) => {
            const value = typeof newValue === 'string' ? newValue : newValue?.value || '';
            onFilterChange('donorNumber', value);
            // Закриваємо фільтр після вибору зі списку
            if (newValue && typeof newValue !== 'string' && donorNumberOptions.some(o => o.value === newValue.value)) {
              setActiveFilter(null);
            }
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('donorNumber', newValue);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
              const value = (e.target as HTMLInputElement).value.trim();
              onFilterChange('donorNumber', value);
              setActiveFilter(null);
            }
          }}
          onBlur={(e) => {
            const value = (e.target as HTMLInputElement).value.trim();
            if (value) {
              onFilterChange('donorNumber', value);
            }
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => {
              const value = typeof option === 'string' ? option : option.value;
              const desc = typeof option === 'string' ? '' : option.description;
              return value.toLowerCase().includes(inputValue) || desc.toLowerCase().includes(inputValue);
            }).sort((a, b) => {
              const aValue = typeof a === 'string' ? a : a.value;
              const bValue = typeof b === 'string' ? b : b.value;
              const aLower = aValue.toLowerCase();
              const bLower = bValue.toLowerCase();
              
              // Точні збіги мають найвищий пріоритет
              if (aLower === inputValue) return -1;
              if (bLower === inputValue) return 1;
              
              // Потім йдуть збіги на початку слова
              const aStartsWith = aLower.startsWith(inputValue);
              const bStartsWith = bLower.startsWith(inputValue);
              if (aStartsWith && !bStartsWith) return -1;
              if (!aStartsWith && bStartsWith) return 1;
              
              // Потім за алфавітом
              return aLower.localeCompare(bLower);
            });
          }}
          renderOption={(props, option) => (
            <li {...props}>
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                <Typography variant="body1">{typeof option === 'string' ? option : option.value}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.875rem' }}>
                  {typeof option === 'string' ? '' : option.description}
                </Typography>
              </Box>
            </li>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder="Номер донора"
              fullWidth
              variant="outlined"
              autoFocus
              InputLabelProps={{ shrink: false }}
              sx={{
                '& .MuiInputBase-input': {
                  color: 'text.secondary !important',
                  '&::placeholder': {
                    color: 'text.secondary',
                    opacity: 1
                  }
                },
                '& .MuiOutlinedInput-root': {
                  backgroundColor: 'background.paper',
                  height: '32px'
                }
              }}
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchUniqueValues('donorNumber', filters).then((data: any) => {
              if (data.valuesWithDescription) {
                setDonorNumberOptions(data.valuesWithDescription);
              } else {
                setDonorNumberOptions(data.values.map((v: string) => ({ value: v, description: '' })));
              }
            });
          }}
        />
      );
    } else {
      return (
        <Filter
          field={column.field as FilterField}
          label={column.label}
          value={filters[column.field as FilterField] || ''}
          onChange={(value) => onFilterChange(column.field as FilterField, value)}
          onClear={() => onFilterChange(column.field as FilterField, '')}
        />
  );
    }
  };
  
  // Функція для генерації ключа кешу
  const getCacheKey = (
    currentFilters: Filters,
    currentUniversalSearch: string,
    currentInStockOnly: boolean,
    pageNum: number,
    currentTextSearch: string = ''
  ): string => {
    return JSON.stringify({
      filters: currentFilters,
      universalSearch: currentUniversalSearch,
      exactMatch,
      inStockOnly: currentInStockOnly,
      textSearch: currentTextSearch,
      pageNum
    });
  };

  // Функція для очищення старого кешу
  const cleanCache = () => {
    const now = Date.now();
    const cache = partsCacheRef.current;

    // Видаляємо застарілі записи (старіше за TTL)
    for (const [key, value] of cache.entries()) {
      if (now - value.timestamp > CACHE_TTL) {
        cache.delete(key);
      }
    }

    // Якщо кеш все ще занадто великий, видаляємо найстаріші записи
    if (cache.size > MAX_CACHE_SIZE) {
      const entries = Array.from(cache.entries())
        .sort((a, b) => a[1].timestamp - b[1].timestamp);

      // Видаляємо найстаріші записи, залишаючи тільки MAX_CACHE_SIZE найновіших
      const toDelete = entries.slice(0, cache.size - MAX_CACHE_SIZE);
      toDelete.forEach(([key]) => cache.delete(key));
    }

    // Додаткова перевірка: якщо кеш дуже великий, очищаємо половину найстаріших
    if (cache.size > MAX_CACHE_SIZE * 1.5) {
      const entries = Array.from(cache.entries())
        .sort((a, b) => a[1].timestamp - b[1].timestamp);

      const toDelete = entries.slice(0, Math.floor(cache.size / 2));
      toDelete.forEach(([key]) => cache.delete(key));
    }

    // Очищаємо Set завантажених сторінок
    loadedPagesRef.current.clear();
  };

  const fetchPartReference = async (partNumber: string | null) => {
    if (!partNumber) return;
    setCompatibilitySearchNumber(partNumber);
    setCompatibilityData(null);
    setCompatibilityDialogOpen(true);
    setCompatibilityLoading(true);
    try {
      const response = await fetch(`/api/part-references?partNumber=${encodeURIComponent(partNumber)}&limit=1`);
      if (response.ok) {
        const data = await response.json();
        if (data.parts && data.parts.length > 0) {
          setCompatibilityData(data.parts[0]);
        } else {
          setCompatibilityDialogOpen(false);
          showNotification(`Номер запчастини "${partNumber}" не знайдено в OE базі`, 'warning');
        }
      } else {
        setCompatibilityDialogOpen(false);
        showNotification('Помилка пошуку номеру запчастини', 'error');
      }
    } catch (error) {
      console.error('Error fetching part reference:', error);
      setCompatibilityDialogOpen(false);
      showNotification('Помилка пошуку номеру запчастини', 'error');
    } finally {
      setCompatibilityLoading(false);
    }
  };

  const openDonorModal = (donorNumber: string) => (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedDonorNumber(donorNumber);
    setDonorDialogOpen(true);
  };

  const renderDonorInfoIcon = (donorNumber: string) => (
    <Tooltip title="Інформація про донора">
      <IconButton
        size="small"
        onClick={openDonorModal(donorNumber)}
        sx={{ p: 0.25, ml: 0.25, verticalAlign: 'middle' }}
        aria-label="Інформація про донора"
      >
        <InfoIcon sx={{ fontSize: '1rem', color: 'info.main' }} />
      </IconButton>
    </Tooltip>
  );
  
  const fetchParts = async (
    pageNum: number = 0,
    currentFilters: Filters,
    currentUniversalSearch: string,
    currentInStockOnly: boolean = inStockOnly,
    currentTextSearch: string = debouncedCatalogTextSearch,
    bypassCache: boolean = false
  ) => {
    // Якщо це перша сторінка, інвалідовуємо in-flight запити інших сторінок
    // (скидання фільтрів/пошуку). requestId береться з глобального лічильника,
    // щоб старі відповіді завжди відрізнялись від нових
    if (pageNum === 0) {
      fetchRequestIdsRef.current.forEach((_, key) => {
        if (key !== pageNum) {
          fetchRequestIdsRef.current.delete(key);
        }
      });
    }

    // Для паралельного завантаження сторінок відстежуємо запити по pageNum
    const requestId = ++fetchRequestSeqRef.current;
    fetchRequestIdsRef.current.set(pageNum, requestId);

    // Генеруємо ключ кешу
    const cacheKey = getCacheKey(currentFilters, currentUniversalSearch, currentInStockOnly, pageNum, currentTextSearch);
    
    // Перевіряємо кеш
    const cached = bypassCache ? undefined : partsCacheRef.current.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      // Використовуємо дані з кешу
      const limit = 20;

      if (pageNum === 0) {
        setTotalCount(cached.total);
        const newParts: (Part | null)[] = new Array(cached.total).fill(null);
        cached.parts.forEach((part: Part, idx: number) => {
          newParts[idx] = part;
        });
        setParts(newParts);
        loadedPagesRef.current.clear();
        loadedPagesRef.current.add(0);
      } else {
        setParts(prev => {
          const newParts = [...prev];
          const startIndex = pageNum * limit;
          console.log(`[fetchParts CACHED] pageNum=${pageNum}, startIndex=${startIndex}, prev.length=${prev.length}, cached.parts.length=${cached.parts.length}`);
          // Ensure the array is large enough to accommodate new data
          while (newParts.length < startIndex + cached.parts.length) {
            newParts.push(null);
          }
          console.log(`[fetchParts CACHED] After while loop: newParts.length=${newParts.length}`);
          cached.parts.forEach((part: Part, idx: number) => {
            if (startIndex + idx < newParts.length) {
              console.log(`[fetchParts CACHED] Setting parts[${startIndex + idx}] = part`);
              newParts[startIndex + idx] = part;
            } else {
              console.log(`[fetchParts CACHED] SKIP: ${startIndex + idx} >= ${newParts.length}`);
            }
          });
          console.log(`[fetchParts CACHED] Final newParts.length=${newParts.length}`);
          return newParts;
        });
        loadedPagesRef.current.add(pageNum);
      }

      setHasMore(pageNum * 20 + cached.parts.length < cached.total);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      
      // Додаємо всі активні фільтри з аргументів, а не зі стану
      Object.entries(currentFilters).forEach(([key, value]) => {
        if (value) queryParams.append(key, value);
      });
      
      // Додаємо універсальний пошук по номерах з аргументів
      if (currentUniversalSearch) {
        queryParams.append('numberSearch', currentUniversalSearch);
        if (exactMatch) {
          queryParams.append('exactMatch', 'true');
        }
      }

      // Додаємо фільтр "В наявності"
      if (currentInStockOnly) {
        queryParams.append('inStockOnly', 'true');
      }

      // Додаємо мобільний пошук по всьому каталогу
      const normalizedTextSearch = currentTextSearch ? currentTextSearch.replace(/\s+/g, ' ').trim() : '';
      if (normalizedTextSearch) {
        queryParams.append('textSearch', normalizedTextSearch);
      }
      
      // Оновлюємо параметри пагінації
      const limit = 20;
      const skip = pageNum * limit;
      queryParams.append('skip', skip.toString());
      queryParams.append('limit', limit.toString());
      
      // Для курсор-пагінації (skip > 1000) передаємо курсор з попередньої сторінки, якщо є в кеші
      if (skip > 1000 && pageNum > 0) {
        const previousPageNum = pageNum - 1;
        const previousCacheKey = getCacheKey(currentFilters, currentUniversalSearch, currentInStockOnly, previousPageNum, currentTextSearch);
        const previousCached = partsCacheRef.current.get(previousCacheKey);
        if (previousCached && previousCached.parts.length > 0) {
          const lastCreatedAt = previousCached.parts[previousCached.parts.length - 1].createdAt;
          if (lastCreatedAt) {
            queryParams.append('lastCreatedAt', lastCreatedAt);
          }
        }
      }

      const response = await fetch(`/api/parts?${queryParams}`);
      
      if (response.status === 401) {
        const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
        router.push(`/login?returnUrl=${returnUrl}`);
        return;
      }
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage = errorData.error || errorData.details || 'Помилка завантаження даних';
        throw new Error(errorMessage);
      }
      
      const data = await response.json();

      // Зберігаємо в кеш (кеш ключований, тому дані завжди коректні навіть для застарілого запиту)
      partsCacheRef.current.set(cacheKey, {
        parts: data.parts,
        total: data.total,
        timestamp: Date.now()
      });

      // Якщо під час запиту для цієї сторінки почався новіший — ігноруємо застарілу відповідь
      if (requestId !== fetchRequestIdsRef.current.get(pageNum)) {
        return;
      }

      // Очищаємо старий кеш
      cleanCache();

      // Оновлюємо totalCount тільки на першій сторінці
      if (pageNum === 0) {
        setTotalCount(data.total);
        // Створюємо масив з правильними індексами для віртуалізації
        const newParts: (Part | null)[] = new Array(data.total).fill(null);
        data.parts.forEach((part: Part, idx: number) => {
          newParts[idx] = part;
        });
        setParts(newParts);
        // Очищаємо попередні завантажені сторінки та додаємо сторінку 0
        loadedPagesRef.current.clear();
        loadedPagesRef.current.add(0);
      } else {
        // Додаємо дані в правильну позицію
        setParts(prev => {
          const newParts = [...prev];
          const startIndex = pageNum * limit;
          console.log(`[fetchParts] pageNum=${pageNum}, startIndex=${startIndex}, prev.length=${prev.length}, data.parts.length=${data.parts.length}`);
          // Переконаємося, що масив достатньо великий
          while (newParts.length < startIndex + data.parts.length) {
            newParts.push(null);
          }
          console.log(`[fetchParts] After while loop: newParts.length=${newParts.length}`);
          data.parts.forEach((part: Part, idx: number) => {
            if (startIndex + idx < newParts.length) {
              console.log(`[fetchParts] Setting parts[${startIndex + idx}] = part`);
              newParts[startIndex + idx] = part;
            } else {
              console.log(`[fetchParts] SKIP: ${startIndex + idx} >= ${newParts.length}`);
            }
          });
          console.log(`[fetchParts] Final newParts.length=${newParts.length}`);
          return newParts;
        });
        loadedPagesRef.current.add(pageNum);
      }
      
      setHasMore(data.parts.length === limit);
    } catch (error) {
      if (requestId === fetchRequestIdsRef.current.get(pageNum)) {
        setError(error instanceof Error ? error.message : 'Невідома помилка');
      }
    } finally {
      // Знімаємо індикатор завантаження лише для актуального запиту цієї сторінки
      if (requestId === fetchRequestIdsRef.current.get(pageNum)) {
        setIsLoading(false);
      }
    }
  };

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight * 1.5 && !isLoading && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      // Передаємо актуальні фільтри і при довантаженні
      fetchParts(nextPage, filters, debouncedUniversalNumberSearch, inStockOnly);
    }
  };

  // Типізовані функції для обробки фільтрів
  const onFilterChange = (field: FilterField, value: string) => {
    // Скидаємо прапорець очищення фільтрів, оскільки користувач вводить нові дані
    localStorage.removeItem('catalogFiltersCleared');

    // Якщо поле очищено, видаляємо відповідний параметр з URL
    if (!value || value.trim() === '') {
      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.has(field)) {
        currentUrl.searchParams.delete(field);
        const newUrl = currentUrl.pathname + (currentUrl.search ? currentUrl.search : '');
        router.replace(newUrl, { scroll: false });
      }
    } else {
      // Оновлюємо URL з новим значенням фільтра
      const currentUrl = new URL(window.location.href);
      currentUrl.searchParams.set(field, value.trim());
      router.replace(currentUrl.pathname + currentUrl.search, { scroll: false });
    }
    // Позначаємо, що це введення користувача
    userInputRef.current = true;

    const newFilters = { ...filters };
    if (field === 'itemNumber') {
      newFilters[field] = value.replace(/\D/g, '');
    } else {
      newFilters[field] = value;
    }
    setFilters(newFilters);
  };

  // Видаляє чернетку поля з localChanges — комірка повертається до останнього збереженого значення
  const revertCellField = useCallback((partId: string, field: string) => {
    setLocalChanges(prev => {
      if (!prev[partId] || prev[partId][field] === undefined) return prev;
      const newChanges = { ...prev };
      delete newChanges[partId][field];
      if (Object.keys(newChanges[partId]).length === 0) {
        delete newChanges[partId];
      }
      return newChanges;
    });
  }, []);

  const handleRowClick = (part: Part, event?: React.MouseEvent) => {
    // Скидаємо активну комірку перед відкриттям діалогу, повертаючи незбережене значення
    if (isEditMode && activeCell) {
      revertCellField(activeCell.partId, activeCell.field);
    }
    setActiveCell(null);

    // Перевіряємо, чи клік був на елементі з номером товару (копіювання)
    if (event) {
      const target = event.target as HTMLElement;
      // Перевіряємо, чи клік був на елементі з номером товару або його батьківському елементі
      const isItemNumberClick = target.closest('[data-item-number]') !== null ||
                                target.closest('[data-copy-item-number]') !== null ||
                                target.hasAttribute('data-item-number') ||
                                target.hasAttribute('data-copy-item-number');
      if (isItemNumberClick) {
        // Якщо клік був на номері товару, не відкриваємо діалог і не підсвічуємо картку
        return;
      }
    }

    if (isEditMode) {
      // В режимі редагування відкриваємо діалог редагування
      setPartToEdit(part);
      // Знаходимо всі запчастини з однаковим номером виробника
      const related = parts.filter(p =>
        p &&
        p.manufacturerNumber &&
        p.manufacturerNumber === part.manufacturerNumber &&
        p._id !== part._id
      ) as Part[];
      setRelatedParts(related);
      setApplyToAll(false);
      setEditPartDialogOpen(true);
    } else {
      // В режимі перегляду відкриваємо діалог перегляду
      setSelectedPart(part);
    }
  };

  const handleCloseDialog = () => {
    setSelectedPart(null);
    if (isEditMode && activeCell) {
      revertCellField(activeCell.partId, activeCell.field);
    }
    setActiveCell(null);
  };

  // Функція для генерації URL з відміченими запчастинами
  const generateSelectedPartsShareUrl = (): string => {
    const params = new URLSearchParams();
    const currentGroup = partGroups[currentGroupId];
    if (currentGroup) {
      const partIds = Array.from(currentGroup.parts.keys());
      if (partIds.length > 0) {
        params.append('selectedParts', partIds.join(','));
        params.append('groupName', currentGroup.name);
      }
    }
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const queryString = params.toString();
    return queryString ? `${baseUrl}/catalog?${queryString}` : `${baseUrl}/catalog`;
  };

  // Діалог з відсортованими відміченими запчастинами
  const renderSelectedPartsDialog = () => (
    <Dialog
      open={selectedPartsDialogOpen}
      onClose={() => setSelectedPartsDialogOpen(false)}
      fullScreen={isMobile}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, position: 'relative', pt: 3 }}>
        <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', flexWrap: 'wrap', mt: 5 }}>
          {/* Іконки з цифрами для вибору списку - показуємо тільки створені списки */}
          {(() => {
            // Сортуємо створені групи за порядком
            const sortedCreatedGroups = Array.from(createdGroups).sort((a, b) => {
              const numA = parseInt(a.replace('list_', ''));
              const numB = parseInt(b.replace('list_', ''));
              return numA - numB;
            });

            // Знаходимо наступний доступний список для "+"
            const allLists = ['list_1', 'list_2', 'list_3'];
            const nextAvailableList = allLists.find(listId => !createdGroups.has(listId));

            return (
              <>
                {/* Показуємо всі створені списки */}
                {sortedCreatedGroups.map((listId) => {
                  const group = partGroups[listId];
                  const isActive = currentGroupId === listId;
                  const count = group ? group.parts.size : 0;
                  const index = parseInt(listId.replace('list_', '')) - 1;
                  
                  return (
                    <Box key={listId} sx={{ position: 'relative' }}>
                      <Tooltip title={`Список ${index + 1}${count > 0 ? ` (${count})` : ''}`}>
                        <Badge badgeContent={count > 0 ? count : undefined} color="error">
                          <IconButton
                            onClick={() => switchGroup(listId)}
                            size="small"
                            sx={{
                              width: 36,
                              height: 36,
                              border: isActive ? 2 : 1,
                              borderColor: isActive ? 'primary.main' : 'divider',
                              backgroundColor: isActive ? 'primary.light' : 'transparent',
                              color: isActive ? 'primary.contrastText' : 'text.primary',
                              fontWeight: 'bold',
                              fontSize: '0.9rem',
                              '&:hover': {
                                backgroundColor: isActive ? 'primary.main' : 'action.hover'
                              }
                            }}
                          >
                            {index + 1}
                          </IconButton>
                        </Badge>
                      </Tooltip>
                      {/* Хрестик для видалення списку */}
                      {count > 0 && (
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGroupToDelete(listId);
                            setDeleteGroupConfirmOpen(true);
                          }}
                          sx={{
                            position: 'absolute',
                            bottom: -8,
                            left: -8,
                            width: 18,
                            height: 18,
                            minWidth: 18,
                            backgroundColor: 'error.main',
                            color: 'error.contrastText',
                            '&:hover': {
                              backgroundColor: 'error.dark'
                            },
                            fontSize: '0.7rem',
                            zIndex: 10
                          }}
                        >
                          <CloseIcon sx={{ fontSize: 12 }} />
                        </IconButton>
                      )}
                    </Box>
                  );
                })}
                {/* Іконка "+" для додавання нового списку - завжди праворуч */}
                {nextAvailableList && (
                  <Tooltip title="Додати список">
                    <IconButton
                      onClick={() => {
                        // Додаємо групу до створених і переключаємося на неї
                        setCreatedGroups(prev => {
                          const newSet = new Set(prev);
                          newSet.add(nextAvailableList);
                          return newSet;
                        });
                        setCurrentGroupId(nextAvailableList);
                      }}
                      size="small"
                      sx={{
                        width: 36,
                        height: 36,
                        border: 1,
                        borderColor: 'divider',
                        backgroundColor: 'transparent',
                        color: 'text.primary',
                        '&:hover': {
                          backgroundColor: 'action.hover'
                        }
                      }}
                    >
                      <AddIcon />
                    </IconButton>
                  </Tooltip>
                )}
              </>
            );
          })()}
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          {/* Іконка очищення всіх списків */}
          {(() => {
            const totalCount = ['list_1', 'list_2', 'list_3'].reduce((sum, listId) => {
              const group = partGroups[listId];
              return sum + (group ? group.parts.size : 0);
            }, 0);
            return totalCount > 0 ? (
              <Tooltip title="Очистити всі списки">
                <IconButton
                  onClick={() => setDeleteAllConfirmOpen(true)}
                  size="small"
                  color="error"
                  sx={{
                    border: 1,
                    borderColor: 'error.main'
                  }}
                >
                  <DeleteIcon />
                </IconButton>
              </Tooltip>
            ) : null;
          })()}
          {/* Іконка поділу - по правому краю */}
          {getSelectedPartsList.length > 0 && (
            <Tooltip title="Поділитися списком">
              <IconButton
                onClick={async () => {
                  try {
                    const shareUrl = generateSelectedPartsShareUrl();
                    
                    if (navigator.share) {
                      try {
                        await navigator.share({
                          title: 'Відмічені запчастини',
                          url: shareUrl
                        });
                        showNotification('Посилання створено!', 'success');
                      } catch (err: any) {
                        if (err.name !== 'AbortError') {
                          await navigator.clipboard.writeText(shareUrl);
                          showNotification('Посилання скопійовано в буфер обміну!', 'success');
                        }
                      }
                    } else {
                      await navigator.clipboard.writeText(shareUrl);
                      showNotification('Посилання скопійовано в буфер обміну!', 'success');
                    }
                  } catch (error) {
                    showNotification('Помилка при створенні посилання', 'error');
                  }
                }}
              >
                <ShareIcon />
              </IconButton>
            </Tooltip>
          )}
          {/* Хрестик для закривання вікна - праворуч вверх */}
          <IconButton 
            onClick={() => setSelectedPartsDialogOpen(false)}
            sx={{
              position: 'absolute',
              top: 8,
              right: 8
            }}
          >
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        {getSelectedPartsList.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 4 }}>
            <Typography variant="body1" color="text.secondary">
              Немає відмічених запчастин
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {getSelectedPartsList.map((part: Part, index: number) => (
              <Card 
                key={part._id} 
                sx={{ 
                  cursor: 'pointer',
                  pt: index === 0 ? 1 : 0  // Додаємо padding зверху для першої картки
                }} 
                onClick={() => {
                  setSelectedPart(part);
                  setSelectedPartsDialogOpen(false);
                }}
              >
                {isMobile ? (
                  isSimpleView ? renderSimpleMobileCard(part) : renderMobileCard(part)
                ) : (
                  <CardContent>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={3}>
                        {part.images && part.images.length > 0 && (
                          <ImageWithFallback
                            src={part.images[0]}
                            alt={part.nameUa || part.name || ''}
                            sx={{ width: '100%', height: '120px', objectFit: 'cover', borderRadius: 1 }}
                          />
                        )}
                      </Grid>
                      <Grid item xs={12} sm={9}>
                        <Typography variant="h6">{part.nameUa || part.name}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Номер: {part.itemNumber}
                        </Typography>
                        {part.manufacturerNumber && (
                          <Typography variant="body2" color="primary">
                            Код: {part.manufacturerNumber}
                          </Typography>
                        )}
                        <Typography variant="body2">
                          Ціна: {part.price}$ {rate && `(${Math.ceil((rate + 0.5) * part.price / 10) * 10} грн)`}
                        </Typography>
                        <Typography variant="body2" sx={{ color: part.availability?.free ? 'success.main' : '#ef4444', fontWeight: 500 }}>
                          Наявність: {part.availability?.free ?? 0}
                        </Typography>
                      </Grid>
                    </Grid>
                  </CardContent>
                )}
              </Card>
            ))}
          </Box>
        )}
      </DialogContent>
      
      {/* Діалог підтвердження видалення списку */}
      <Dialog
        open={deleteGroupConfirmOpen}
        onClose={() => {
          setDeleteGroupConfirmOpen(false);
          setGroupToDelete(null);
        }}
      >
        <DialogTitle>Підтвердження</DialogTitle>
        <DialogContent>
          <Typography>
            Ви впевнені, що хочете очистити "{groupToDelete && partGroups[groupToDelete]?.name}"?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setDeleteGroupConfirmOpen(false);
            setGroupToDelete(null);
          }}>
            Скасувати
          </Button>
          <Button
            onClick={() => {
              if (groupToDelete) {
                deleteGroup(groupToDelete);
                setDeleteGroupConfirmOpen(false);
                setGroupToDelete(null);
              }
            }}
            variant="contained"
            color="error"
          >
            Очистити
          </Button>
        </DialogActions>
      </Dialog>
      
      {/* Діалог підтвердження видалення всіх списків */}
      <Dialog
        open={deleteAllConfirmOpen}
        onClose={() => setDeleteAllConfirmOpen(false)}
      >
        <DialogTitle>Підтвердження</DialogTitle>
        <DialogContent>
          <Typography>
            Ви впевнені, що хочете очистити всі списки? Це видалить всі відмічені запчастини з усіх трьох списків.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteAllConfirmOpen(false)}>
            Скасувати
          </Button>
          <Button
            onClick={() => {
              deleteAllGroups();
              setDeleteAllConfirmOpen(false);
            }}
            variant="contained"
            color="error"
          >
            Очистити всі
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );

  const renderPartDialog = () => (
    <Dialog
      open={!!selectedPart}
      onClose={(event, reason) => {
        // Закриваємо діалог тільки при натисканні на кнопку закриття
        // Ігноруємо backdrop clicks та Escape key
        if (reason === 'backdropClick' || reason === 'escapeKeyDown') {
          return;
        }
        handleCloseDialog();
      }}
      maxWidth="xl"
      fullWidth
      disableEscapeKeyDown
      sx={{
        '& .MuiDialog-paper': {
          margin: { xs: 1, sm: 1 },
          height: 'calc(100dvh - 16px)',
          maxHeight: 'calc(100dvh - 16px)',
          width: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)' },
          maxWidth: { xs: 'none', sm: 'none' },
          display: 'flex',
          flexDirection: 'column'
        }
      }}
    >
      {selectedPart && (
        <>
          <DialogTitle sx={{ pb: 1.5 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography component="div" variant="h5" sx={{ fontWeight: 700, fontSize: { xs: '1.2rem', sm: '1.5rem' } }}>
                {(() => {
                  const name = selectedPart.nameUa || selectedPart.name || '';
                  const nameFormatted = name && name.length > 0 ? name.charAt(0).toUpperCase() + name.slice(1) : '';
                  const conditionAssessment = translateConditionAssessment(selectedPart.conditionAssessment, true);
                  const positionSide = getPartPositionSideSuffix(selectedPart);
                  return (
                    <>
                      {nameFormatted}
                      {conditionAssessment && (
                        <Box component="span" sx={{ color: 'error.main' }}> {conditionAssessment}</Box>
                      )}
                      {positionSide && ` ${positionSide}`}
                    </>
                  );
                })()}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <Tooltip title="Поділитися запчастиною">
                  <IconButton
                    onClick={async () => {
                      try {
                        const shareUrl = generatePartShareUrl(selectedPart.itemNumber);
                        const partName = selectedPart.nameUa || selectedPart.name || 'Запчастина';
                        const partNumber = selectedPart.manufacturerNumber || '';
                        const brandModel = [selectedPart.brand, selectedPart.model].filter(Boolean).join(' ');
                        const partInfo = partNumber 
                          ? `${partName}${brandModel ? ` ${brandModel}` : ''} (${partNumber}) #${selectedPart.itemNumber}`
                          : `${partName}${brandModel ? ` ${brandModel}` : ''} #${selectedPart.itemNumber}`;
                        
                        let shared = false;
                        
                        // Спроба поділитися з фото, якщо воно є (використовуємо логіку з ImageGallery)
                        if (selectedPart.images && selectedPart.images.length > 0 && navigator.canShare) {
                          try {
                            // Перевіряємо, чи можна поділитися файлами
                            let canShareFiles = false;
                            try {
                              canShareFiles = navigator.canShare({ files: [new File([], 'test')] });
                            } catch (checkError) {
                              // Якщо перевірка не вдалася, продовжуємо без фото
                              canShareFiles = false;
                            }
                            
                            if (canShareFiles) {
                              const imageUrl = selectedPart.images[0];
                              const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
                              const response = await fetch(proxyUrl);
                              
                              if (response.ok) {
                                const blob = await response.blob();
                                const fileName = `${selectedPart.itemNumber}${partNumber ? `_${partNumber}` : ''}.jpg`;
                                const file = new File([blob], fileName, { type: blob.type || 'image/jpeg' });
                                
                                await navigator.share({
                                  files: [file],
                                  title: partInfo,
                                  text: partInfo,
                                  url: shareUrl
                                });
                                shared = true;
                                showNotification(`Посилання створено! ${partInfo}`, 'success');
                              }
                            }
                          } catch (imageError: any) {
                            // Якщо не вдалося завантажити фото або поділитися, продовжуємо без нього
                            if (imageError.name === 'AbortError') {
                              return; // Користувач скасував поділ
                            }
                          }
                        }
                        
                        // Fallback: поділ без фото (якщо ще не поділилися)
                        if (!shared && navigator.share) {
                          try {
                            await navigator.share({
                              title: partInfo,
                              text: partInfo,
                              url: shareUrl
                            });
                            shared = true;
                            showNotification(`Посилання створено! ${partInfo}`, 'success');
                          } catch (err: any) {
                            if (err.name === 'AbortError') {
                              return; // Користувач скасував поділ
                            }
                            // Якщо помилка інша, копіюємо в буфер обміну
                            await navigator.clipboard.writeText(shareUrl);
                            showNotification(`Посилання скопійовано! ${partInfo}`, 'success');
                          }
                        } else if (!shared) {
                          // Якщо Web Share API недоступний, копіюємо в буфер обміну
                          await navigator.clipboard.writeText(shareUrl);
                          showNotification(`Посилання скопійовано! ${partInfo}`, 'success');
                        }
                      } catch (error) {
                        // У випадку будь-якої помилки все одно намагаємося скопіювати посилання
                        try {
                          const shareUrl = generatePartShareUrl(selectedPart.itemNumber);
                          await navigator.clipboard.writeText(shareUrl);
                          showNotification('Посилання скопійовано в буфер обміну', 'success');
                        } catch (clipboardError) {
                          showNotification('Помилка при створенні посилання', 'error');
                        }
                      }
                    }}
                    size="small"
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      backgroundColor: 'transparent',
                      width: { xs: 26, sm: 32 },
                      height: { xs: 26, sm: 32 },
                      minWidth: { xs: 26, sm: 32 },
                      '& .MuiSvgIcon-root': {
                        fontSize: { xs: '0.85rem', sm: '1rem' }
                      }
                    }}
                    aria-label="Поділитися запчастиною"
                  >
                    <ShareIcon />
                  </IconButton>
                </Tooltip>
                <IconButton
                  onClick={handleCloseDialog}
                  size="small"
                  sx={{
                    width: { xs: 30, sm: 'auto' },
                    height: { xs: 30, sm: 'auto' },
                    '& .MuiSvgIcon-root': {
                      fontSize: { xs: '1.1rem', sm: '1.5rem' }
                    }
                  }}
                >
                  <CloseIcon />
                </IconButton>
              </Box>
            </Box>
          </DialogTitle>
          <DialogContent sx={{
            bgcolor: (selectedPart.availability?.free ?? 0) === 0 ? 'action.disabledBackground' : 'background.paper',
            opacity: (selectedPart.availability?.free ?? 0) === 0 ? 0.7 : 1,
            transition: 'background 0.2s, opacity 0.2s',
            pt: 1,
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            <Box sx={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <Grid container spacing={3} sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
              <Grid item xs={12} md={6} sx={{ width: '100%', display: 'flex', flexDirection: 'column', minHeight: 0, height: { xs: 'auto', md: '100%' } }}>
                {selectedPart.images && selectedPart.images.length > 0 ? (
                  <Box sx={{
                    width: '100%',
                    height: { xs: '40dvh', sm: '40dvh', md: '100%' },
                    maxHeight: { xs: '40dvh', sm: '40dvh', md: 'none' },
                    filter: (selectedPart.availability?.free ?? 0) === 0 ? 'grayscale(1) brightness(0.85)' : 'none',
                    transition: 'filter 0.2s',
                    p: 2,
                    bgcolor: 'background.paper',
                    borderRadius: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flex: 1
                  }}>
                  <ProductImageGallery
                    images={selectedPart.images}
                    itemNumber={selectedPart.itemNumber}
                    manufacturerNumber={selectedPart.manufacturerNumber || ''}
                  />
                  </Box>
                ) : (
                  <Box sx={{
                    width: '100%',
                    height: { xs: '40dvh', sm: '40dvh', md: '100%' },
                    maxHeight: { xs: '40dvh', sm: '40dvh', md: 'none' },
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: 'action.disabledBackground',
                    borderRadius: 1,
                    p: 2
                  }}>
                    <Typography color="text.secondary">
                      Зображення відсутні
                    </Typography>
                  </Box>
                )}
              </Grid>
              <Grid item xs={12} md={6} sx={{ mt: { xs: 0, md: 1 }, minHeight: 0, maxHeight: '100%', overflow: 'auto' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Номер товару
                    </Typography>
                    <Typography variant="body1">
                      <Box component="span" sx={{ color: 'error.main', fontWeight: 'bold', mr: 1 }}>#</Box>
                      <Box 
                        component="span" 
                        sx={{ 
                          color: 'error.main', 
                          fontWeight: 'bold',
                          cursor: 'pointer',
                          '&:hover': {
                            color: 'error.dark'
                          }
                        }}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(selectedPart.itemNumber);
                            showNotification('Номер товару скопійовано!', 'success');
                          } catch (error) {
                            // Fallback для старих браузерів
                            const textArea = document.createElement('textarea');
                            textArea.value = selectedPart.itemNumber;
                            document.body.appendChild(textArea);
                            textArea.select();
                            document.execCommand('copy');
                            document.body.removeChild(textArea);
                            showNotification('Номер товару скопійовано!', 'success');
                          }
                        }}
                      >
                        {selectedPart.itemNumber}
                      </Box>
                    </Typography>
                  </Box>
                  {/* Чіпи праворуч зверху - тільки для десктопу */}
                  {!isMobile && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, alignItems: 'flex-end', ml: 2 }}>
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                        <Chip 
                          label={`$${selectedPart.price}`}
                          color="success"
                          size="medium"
                          sx={{ fontSize: '0.9rem', height: '32px', fontWeight: 600 }}
                        />
                        <GrnPrice price={selectedPart.price} rate={rate} size="large" />
                        <AvtoproLinkChip link={selectedPart.avtoproLink} />
                      </Box>
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                        {selectedPart.condition && (
                          <Chip 
                            label={selectedPart.condition}
                            color="secondary"
                            size="medium"
                            sx={{ fontSize: '0.85rem', height: '30px' }}
                          />
                        )}
                        {selectedPart.supply && (
                          <Chip 
                            label={selectedPart.supply}
                            variant="outlined"
                            size="medium"
                            sx={{ fontSize: '0.85rem', height: '30px' }}
                          />
                        )}
                        {selectedPart.hasOeCompatibility && (
                          <Chip
                            label="Сумісність"
                            onClick={() => fetchPartReference(selectedPart.manufacturerNumber)}
                            clickable
                            size="medium"
                            color="error"
                            sx={{ fontSize: '0.85rem', height: '30px' }}
                          />
                        )}
                      </Box>
                    </Box>
                  )}
                </Box>
                  {selectedPart.manufacturerNumber && (
                    <Box sx={{ mt: 2 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                        <Typography variant="body2" sx={{ color: 'text.primary', opacity: 0.8 }}>
                          Номер запчастини:
                        </Typography>
                      </Box>
                      <Typography 
                        variant="body2" 
                        sx={{ 
                          color: 'primary.main', 
                          fontWeight: 'bold',
                          cursor: 'pointer',
                          '&:hover': {
                            color: 'primary.dark'
                          }
                        }}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(selectedPart.manufacturerNumber!);
                            showNotification('Номер запчастини скопійовано!', 'success');
                          } catch (error) {
                            // Fallback для старих браузерів
                            const textArea = document.createElement('textarea');
                            textArea.value = selectedPart.manufacturerNumber!;
                            document.body.appendChild(textArea);
                            textArea.select();
                            document.execCommand('copy');
                            document.body.removeChild(textArea);
                            showNotification('Номер запчастини скопійовано!', 'success');
                          }
                        }}
                      >
                        {selectedPart.manufacturerNumber}
                      </Typography>
                    </Box>
                  )}
                  {selectedPart.crossNumbers && selectedPart.crossNumbers.length > 0 && (
                    <Box sx={{ mt: 2 }}>
                      <Typography variant="subtitle2" color="text.secondary">
                        Крос-номери:
                      </Typography>
                      <Typography variant="body2">
                        <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                          {selectedPart.crossNumbers.map((crossNumber, idx) => (
                            <Box
                              key={`mobile-cross-${selectedPart._id}-${idx}`}
                              component="span"
                              onClick={async (e) => {
                                e.stopPropagation();
                          try {
                                  await navigator.clipboard.writeText(crossNumber);
                                  showNotification(`Крос-номер "${crossNumber}" скопійовано!`, 'success');
                          } catch (error) {
                            // Fallback для старих браузерів
                            const textArea = document.createElement('textarea');
                                  textArea.value = crossNumber;
                            document.body.appendChild(textArea);
                            textArea.select();
                            document.execCommand('copy');
                            document.body.removeChild(textArea);
                                  showNotification(`Крос-номер "${crossNumber}" скопійовано!`, 'success');
                                }
                              }}
                              sx={{
                                cursor: 'pointer',
                                color: 'primary.main',
                                '&:hover': {
                                  color: 'primary.dark'
                          }
                        }}
                      >
                              {crossNumber}{idx < selectedPart.crossNumbers.length - 1 ? ',' : ''}
                            </Box>
                          ))}
                        </Box>
                      </Typography>
                    </Box>
                  )}
                
                {/* Автомобіль - додати кузов після моделі */}
                {(selectedPart.brand || selectedPart.model || selectedPart.body || selectedPart.year) && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Автомобіль
                        </Typography>
                        <Typography variant="body1">
                        {[selectedPart.brand, selectedPart.model, selectedPart.body, selectedPart.year].filter(Boolean).join(' ')}
                        </Typography>
                    </Box>
                )}
                
                {/* Двигун */}
                {selectedPart.engine && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Двигун
                        </Typography>
                        <Typography variant="body1">{selectedPart.engine}</Typography>
                    </Box>
                )}
                
                {/* Колір */}
                {selectedPart.color && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Колір
                        </Typography>
                        <Typography variant="body1">
                        {selectedPart.color}
                    </Typography>
                    </Box>
                )}
                
                {/* Номер донора */}
                {selectedPart.donorNumber && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Номер донора
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Typography 
                          variant="body1" 
                          sx={{ 
                            cursor: 'pointer', 
                            color: 'primary.main', 
                            '&:hover': {
                              color: 'primary.dark'
                            }
                          }}
                          onClick={async (e) => {
                            if (e.ctrlKey || e.metaKey) {
                              // Ctrl+Click або Cmd+Click - копіюємо номер
                              e.preventDefault();
                              try {
                                await navigator.clipboard.writeText(selectedPart.donorNumber!);
                                showNotification('Номер донора скопійовано!', 'success');
                              } catch (error) {
                                // Fallback для старих браузерів
                                const textArea = document.createElement('textarea');
                                textArea.value = selectedPart.donorNumber!;
                                document.body.appendChild(textArea);
                                textArea.select();
                                document.execCommand('copy');
                                document.body.removeChild(textArea);
                                showNotification('Номер донора скопійовано!', 'success');
                              }
                            } else {
                              // Звичайний клік - переходимо до каталогу
                              handleCloseDialog();
                              router.push(`/catalog?donorNumber=${selectedPart.donorNumber}`);
                            }
                          }}
                          title="Клік - перейти до каталогу, Ctrl+Клік - скопіювати номер"
                        >
                        {selectedPart.donorNumber}
                        </Typography>
                        {renderDonorInfoIcon(selectedPart.donorNumber)}
                        </Box>
                    </Box>
                )}
                
                {/* Комплектація */}
                {selectedPart.equipment && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                        Комплектація
                        </Typography>
                        <Typography variant="body1">{selectedPart.equipment}</Typography>
                  </Box>
                )}
                {selectedPart.comment && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Коментар
                    </Typography>
                    <Typography variant="body1" sx={{ color: '#ff9800' }}>{selectedPart.comment}</Typography>
                  </Box>
                )}
                {selectedPart.note && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Примітка
                    </Typography>
                    <Typography variant="body1">{selectedPart.note}</Typography>
                  </Box>
                )}
                {selectedPart.conditionAssessment && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Оцінка стану
                    </Typography>
                    <Typography variant="body1" sx={{ color: 'error.main', fontWeight: 600 }}>
                      {translateConditionAssessment(selectedPart.conditionAssessment, true)}
                    </Typography>
                  </Box>
                )}
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" sx={{ color: 'text.primary', opacity: 0.8 }}>
                    Наявність
                  </Typography>
                  <Typography variant="body1">
                    <Box component="span" sx={{ color: (selectedPart.availability?.free ?? 0) === 0 ? '#ef4444' : 'success.main', fontWeight: 'bold' }}>
                      {selectedPart.availability?.free ?? 0} шт.
                    </Box>
                  </Typography>
                </Box>
                {/* Дати: Внесено та Ціна змінена */}
                {(selectedPart.createdAt || selectedPart.priceChangedAt) && (
                  <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
                    {selectedPart.createdAt && (
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="subtitle2" sx={{ color: 'text.primary', opacity: 0.8 }}>
                          Внесено
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                          {formatDate(selectedPart.createdAt, {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric'
                          })}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.75rem', mt: -0.5, display: 'block' }}>
                          {new Date(selectedPart.createdAt).toLocaleTimeString('uk-UA', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </Typography>
                      </Box>
                    )}
                    {selectedPart.priceChangedAt && (
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="subtitle2" sx={{ color: 'text.primary', opacity: 0.8 }}>
                          Ціна змінена
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                          {formatDate(selectedPart.priceChangedAt, {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric'
                          })}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.75rem', mt: -0.5, display: 'block' }}>
                          {new Date(selectedPart.priceChangedAt).toLocaleTimeString('uk-UA', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </Typography>
                        {/* Попередження якщо ціна змінена більше 45 днів тому (лише для товарів в наявності) */}
                        {(() => {
                          const priceChangedDate = new Date(selectedPart.priceChangedAt);
                          const now = new Date();
                          const daysSinceChange = Math.floor((now.getTime() - priceChangedDate.getTime()) / (1000 * 60 * 60 * 24));
                          const isInStock = (selectedPart.availability?.free ?? 0) > 0;

                          // Функція для правильного відмінювання українських слів
                          const getDayForm = (n: number) => {
                            if (n === 1) return 'день';
                            if (n >= 2 && n <= 4) return 'дні';
                            return 'днів';
                          };

                          const getMonthForm = (n: number) => {
                            if (n === 1) return 'місяць';
                            if (n >= 2 && n <= 4) return 'місяці';
                            return 'місяців';
                          };

                          const getYearForm = (n: number) => {
                            if (n === 1) return 'рік';
                            if (n >= 2 && n <= 4) return 'роки';
                            return 'років';
                          };

                          if (daysSinceChange > 45 && isInStock) {
                            // Розрахунок років, місяців і днів
                            const years = Math.floor(daysSinceChange / 365);
                            const remainingAfterYears = daysSinceChange % 365;
                            const months = Math.floor(remainingAfterYears / 30);
                            const days = remainingAfterYears % 30;

                            // Форматування тексту з правильним відмінюванням
                            const parts = [];
                            if (years > 0) parts.push(`${years} ${getYearForm(years)}`);
                            if (months > 0) parts.push(`${months} ${getMonthForm(months)}`);
                            if (days > 0) parts.push(`${days} ${getDayForm(days)}`);
                            parts.push(`(${daysSinceChange} ${getDayForm(daysSinceChange)})`);

                            return (
                              <Typography variant="caption" sx={{ color: 'warning.main', fontSize: '0.75rem', mt: 0.5, display: 'block', fontWeight: 'bold' }}>
                                ⚠️ Ціна не оновлювалась {parts.join(' ')}
                              </Typography>
                            );
                          }
                          return null;
                        })()}
                      </Box>
                    )}
                  </Box>
                )}
                {/* Чіпи для мобільної версії */}
                {isMobile && (
                  <>
                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center', mt: 3 }}>
                      <Chip 
                        label={`$${selectedPart.price}`}
                        color="success"
                        size="small"
                        sx={{ fontSize: '0.7rem', height: '20px' }}
                      />
                      <GrnPrice price={selectedPart.price} rate={rate} size="small" />
                      <AvtoproLinkChip link={selectedPart.avtoproLink} />
                    </Box>
                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center', mt: 1 }}>
                      {selectedPart.condition && (
                        <Chip 
                          label={selectedPart.condition}
                          color="secondary"
                          size="small"
                          sx={{ fontSize: '0.7rem', height: '20px' }}
                        />
                      )}
                      {selectedPart.supply && (
                        <Chip 
                          label={selectedPart.supply}
                          variant="outlined"
                          size="small"
                          sx={{ fontSize: '0.7rem', height: '20px' }}
                        />
                      )}
                    </Box>
                  </>
                )}
                {isMobile && selectedPart.hasOeCompatibility && (
                  <Box sx={{ mt: 1 }}>
                    <Chip
                      label="Сумісність"
                      onClick={() => fetchPartReference(selectedPart.manufacturerNumber)}
                      clickable
                      size="small"
                      color="error"
                      sx={{ fontSize: '0.7rem', height: '20px' }}
                    />
                  </Box>
                )}
              </Grid>
            </Grid>
            </Box>
          </DialogContent>
        </>
      )}
    </Dialog>
  );

  // Оновлюємо editData коли змінюється partToEdit
  useEffect(() => {
    if (partToEdit) {
      setEditData(partToEdit);
    }
  }, [partToEdit]);

  const renderCompatibilityDialog = () => {
    if (!compatibilityDialogOpen) return null;

    const displayPartNumber = compatibilityData?.partNumber || compatibilitySearchNumber;

    return (
      <Dialog 
        open={compatibilityDialogOpen} 
        onClose={() => setCompatibilityDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        fullScreen={isMobile}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
          <Typography variant="h6" component="span" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, pr: 1 }}>
            Сумісність: {displayPartNumber}
          </Typography>
          <IconButton onClick={() => setCompatibilityDialogOpen(false)} edge="end">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ px: { xs: 2, sm: 3 }, pb: 3 }}>
          {compatibilityLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
              <CircularProgress />
            </Box>
          ) : compatibilityData ? (
            <Box>
              <Typography variant="subtitle1" sx={{ mb: 1.5, fontWeight: 'bold', lineHeight: 1.4 }}>
                {compatibilityData.nameUA}
              </Typography>
              {compatibilityData.descriptionHTMLUA ? (
                <CompatibilityCarsDisplay html={compatibilityData.descriptionHTMLUA} />
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Опис відсутній
                </Typography>
              )}
            </Box>
          ) : null}
        </DialogContent>
      </Dialog>
    );
  };

  const renderEditPartDialog = () => {
    if (!partToEdit) return null;

    const handleSave = async () => {
      setIsSaving(true);
      try {
        const partIds = applyToAll && relatedParts.length > 0
          ? [partToEdit._id, ...relatedParts.map(p => p._id)]
          : [partToEdit._id];

        const fieldsToSave: Record<string, any> = {};
        
        // Збираємо тільки змінені поля
        Object.keys(editData).forEach(key => {
          if (key !== '_id' && key !== 'createdAt' && key !== 'updatedAt' && key !== 'availability') {
            const originalValue = partToEdit[key as keyof Part];
            const newValue = editData[key as keyof Part];
            
            if (JSON.stringify(originalValue) !== JSON.stringify(newValue)) {
              fieldsToSave[key] = newValue;
            }
          }
        });

        if (Object.keys(fieldsToSave).length === 0) {
          showNotification('Немає змін для збереження', 'info');
          setIsSaving(false);
          return;
        }

        const success = await savePartFields(partIds, fieldsToSave);
        if (success) {
          setEditPartDialogOpen(false);
          setPartToEdit(null);
          setRelatedParts([]);
          setApplyToAll(false);
        }
      } catch (error) {
      } finally {
        setIsSaving(false);
      }
    };

    const handleFieldChange = (field: keyof Part, value: any) => {
      setEditData(prev => ({ ...prev, [field]: value }));
    };

    const editableFields = [
      { key: 'name' as keyof Part, label: 'Назва', type: 'text' },
      { key: 'price' as keyof Part, label: 'Ціна', type: 'number' },
      { key: 'manufacturerNumber' as keyof Part, label: 'Номер виробника', type: 'text' },
      { key: 'crossNumbers' as keyof Part, label: 'Крос-номери (через кому)', type: 'text' },
      { key: 'comment' as keyof Part, label: 'Коментар', type: 'text' },
      { key: 'note' as keyof Part, label: 'Примітка', type: 'text' },
      { key: 'condition' as keyof Part, label: 'Стан', type: 'text' },
    ];

    return (
      <Dialog
        open={editPartDialogOpen}
        onClose={() => {
          setEditPartDialogOpen(false);
          setPartToEdit(null);
          setRelatedParts([]);
          setApplyToAll(false);
        }}
        maxWidth="md"
        fullWidth
        sx={{
          '& .MuiDialog-paper': {
            maxHeight: '90vh'
          }
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6" component="span">
              Редагування запчастини
            </Typography>
            <IconButton 
              onClick={() => {
                setEditPartDialogOpen(false);
                setPartToEdit(null);
                setRelatedParts([]);
                setApplyToAll(false);
              }}
              size="small"
            >
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Номер товару: <strong>{partToEdit.itemNumber}</strong>
            </Typography>
            {relatedParts.length > 0 && (
              <Box sx={{ mt: 2, mb: 2, p: 2, bgcolor: 'info.light', borderRadius: 1 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={applyToAll}
                      onChange={(e) => setApplyToAll(e.target.checked)}
                    />
                  }
                  label={
                    <Typography variant="body2">
                      Застосувати зміни до всіх запчастин з номером виробника <strong>{partToEdit.manufacturerNumber}</strong> ({relatedParts.length + 1} запчастин)
                    </Typography>
                  }
                />
              </Box>
            )}
          </Box>

          <Grid container spacing={2}>
            {editableFields.map(({ key, label, type }) => (
              <Grid item xs={12} key={String(key)}>
                <TextField
                  fullWidth
                  label={label}
                  type={type}
                  value={
                    key === 'crossNumbers'
                      ? Array.isArray(editData[key]) 
                        ? (editData[key] as string[]).join(', ')
                        : editData[key] || ''
                      : editData[key] || ''
                  }
                  onChange={(e) => {
                    if (key === 'crossNumbers') {
                      handleFieldChange(key, e.target.value);
                    } else if (key === 'price') {
                      handleFieldChange(key, parseFloat(e.target.value) || 0);
                    } else {
                      handleFieldChange(key, e.target.value);
                    }
                  }}
                  multiline={key === 'comment' || key === 'note'}
                  rows={key === 'comment' || key === 'note' ? 3 : 1}
                  variant="outlined"
                  size="small"
                />
              </Grid>
            ))}
          </Grid>
        </DialogContent>
        <Box sx={{ p: 2, display: 'flex', justifyContent: 'flex-end', gap: 1, borderTop: 1, borderColor: 'divider' }}>
          <Button
            onClick={() => {
              setEditPartDialogOpen(false);
              setPartToEdit(null);
              setRelatedParts([]);
              setApplyToAll(false);
            }}
            disabled={isSaving}
          >
            Скасувати
          </Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? 'Збереження...' : 'Зберегти'}
          </Button>
        </Box>
      </Dialog>
    );
  };

  const renderMobileCard = (part: Part) => {
    const isOutOfStock = (part.availability?.free ?? 0) === 0;
    const currentGroup = partGroups[currentGroupId];
    const isSelected = currentGroup?.parts?.has(part._id) ?? false;
    return (
      <CardContent sx={{
        bgcolor: isOutOfStock ? 'action.disabledBackground' : 'background.paper',
        opacity: isOutOfStock ? 0.7 : 1,
        transition: 'background 0.2s, opacity 0.2s',
        position: 'relative'
      }}>
        {/* Чекбокс для відмітки */}
        <IconButton
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            togglePartSelection(part._id, part);
          }}
          sx={{
            position: 'absolute',
            top: 8,
            right: 8,
            zIndex: 10,
            color: isSelected ? 'primary.main' : 'action.disabled'
          }}
        >
          {isSelected ? <BookmarkIcon /> : <BookmarkBorderIcon />}
        </IconButton>
        <Grid container spacing={2}>
          {part.images && part.images.length > 0 && (
            <Grid item xs={4}>
              <Box sx={{ position: 'relative' }}>
                <ImageWithFallback
                  src={part.images[0]}
                  alt={(() => {
                    const name = part.nameUa || part.name || '';
                    return name && name.length > 0 ? name.charAt(0).toUpperCase() + name.slice(1) : '';
                  })()}
                  sx={{
                    width: '100%',
                    height: '120px',
                    objectFit: 'cover',
                    borderRadius: 1,
                    filter: isOutOfStock ? 'grayscale(1) brightness(0.85)' : 'none',
                    transition: 'filter 0.2s'
                  }}
                />
                {/* Чіп стану на фото */}
                {part.condition && (
                  <Chip 
                    label={part.condition}
                    color="secondary"
                    size="small"
                    sx={{ 
                      position: 'absolute',
                      top: 4,
                      left: 4,
                      fontSize: '0.65rem', 
                      height: '18px',
                      backgroundColor: 'rgba(255, 152, 0, 0.9)',
                      color: 'white',
                      fontWeight: 'bold'
                    }}
                  />
                )}
              </Box>
              {/* Чіпи з цінами під фото */}
              <Grid item xs={12} sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center', mt: 1 }}>
                <Chip 
                  label={`$${part.price}`}
                  color="success"
                  size="small"
                  sx={{ fontSize: '0.7rem', height: '20px' }}
                />
                <GrnPrice price={part.price} rate={rate} size="small" />
                {part.supply && (
                  <Chip 
                    label={part.supply}
                    variant="outlined"
                    size="small"
                    sx={{ fontSize: '0.7rem', height: '20px' }}
                  />
                )}
                <AvtoproLinkChip link={part.avtoproLink} />
              </Grid>
              {/* Чіп сумісності на окремому рядку */}
              {part.hasOeCompatibility && (
                <Grid item xs={12}>
                  <Chip
                    label="Сумісність"
                    size="small"
                    color="error"
                    onClick={(event) => {
                      event.stopPropagation();
                      fetchPartReference(part.manufacturerNumber);
                    }}
                    sx={{ cursor: 'pointer', fontSize: '0.7rem', height: '20px' }}
                  />
                </Grid>
              )}
            </Grid>
          )}
          <Grid item xs={part.images && part.images.length > 0 ? 8 : 12}>
            <Grid container spacing={1}>
              <Grid item xs={12}>
                <Typography variant="subtitle1" component="div" sx={{ fontWeight: 'bold' }}>
                  {(() => {
                    const name = part.nameUa || part.name || '';
                    const nameFormatted = name && name.length > 0 ? name.charAt(0).toUpperCase() + name.slice(1) : '';
                    const conditionAssessment = translateConditionAssessment(part.conditionAssessment, true);
                    const positionSide = getPartPositionSideSuffix(part);
                    return (
                      <>
                        {nameFormatted}
                        {conditionAssessment && (
                          <Box component="span" sx={{ color: 'error.main' }}> {conditionAssessment}</Box>
                        )}
                        {positionSide && ` ${positionSide}`}
                      </>
                    );
                  })()}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2" color="text.secondary">
                <Box component="span" sx={{ color: 'red', fontWeight: 'bold', mr: 1 }}>#</Box>
                <Box 
                  component="span" 
                  data-item-number={part.itemNumber}
                  data-copy-item-number="true"
                  sx={{ 
                    color: 'red', 
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    userSelect: 'none',
                    WebkitUserSelect: 'none',
                    '&:hover': {
                      color: 'error.dark'
                    }
                  }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                  onClick={async (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    try {
                      await navigator.clipboard.writeText(part.itemNumber);
                      showNotification('Номер товару скопійовано!', 'success');
                    } catch (error) {
                      // Fallback для старих браузерів
                      const textArea = document.createElement('textarea');
                      textArea.value = part.itemNumber;
                      document.body.appendChild(textArea);
                      textArea.select();
                      document.execCommand('copy');
                      document.body.removeChild(textArea);
                      showNotification('Номер товару скопійовано!', 'success');
                    }
                  }}
                >
                  {part.itemNumber}
                </Box>
                </Typography>
              </Grid>
              {part.manufacturerNumber && (
                <Grid item xs={12}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <Typography variant="body2" sx={{ color: 'text.primary', opacity: 0.8 }}>
                      Номер запчастини:
                    </Typography>
                  </Box>
                  <Typography 
                    variant="body2" 
                    sx={{ 
                      color: 'primary.main', 
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      display: 'inline-block',
                      width: 'fit-content',
                      userSelect: 'none',
                      WebkitUserSelect: 'none',
                      '&:hover': {
                        color: 'primary.dark'
                      }
                    }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                    }}
                    onClick={async (e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      try {
                        await navigator.clipboard.writeText(part.manufacturerNumber!);
                        showNotification('Номер запчастини скопійовано!', 'success');
                      } catch (error) {
                        // Fallback для старих браузерів
                        const textArea = document.createElement('textarea');
                        textArea.value = part.manufacturerNumber!;
                        document.body.appendChild(textArea);
                        textArea.select();
                        document.execCommand('copy');
                        document.body.removeChild(textArea);
                        showNotification('Номер запчастини скопійовано!', 'success');
                      }
                    }}
                  >
                    {part.manufacturerNumber}
                  </Typography>
                </Grid>
              )}
              {part.crossNumbers && part.crossNumbers.length > 0 && (
                <Grid item xs={12}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Крос-номери:
                  </Typography>
                  <Typography variant="body2">
                    <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {part.crossNumbers.map((crossNumber, idx) => (
                        <Box
                          key={`dialog-cross-${part._id}-${idx}`}
                    component="span"
                    onClick={async (e) => {
                      e.stopPropagation();
                      try {
                              await navigator.clipboard.writeText(crossNumber);
                              showNotification(`Крос-номер "${crossNumber}" скопійовано!`, 'success');
                      } catch (error) {
                        // Fallback для старих браузерів
                        const textArea = document.createElement('textarea');
                              textArea.value = crossNumber;
                        document.body.appendChild(textArea);
                        textArea.select();
                        document.execCommand('copy');
                        document.body.removeChild(textArea);
                              showNotification(`Крос-номер "${crossNumber}" скопійовано!`, 'success');
                            }
                          }}
                          sx={{
                            cursor: 'pointer',
                            color: 'primary.main',
                            '&:hover': {
                              color: 'primary.dark'
                      }
                    }}
                  >
                          {crossNumber}{idx < part.crossNumbers.length - 1 ? ',' : ''}
                        </Box>
                      ))}
                  </Box>
                  </Typography>
                </Grid>
              )}
              {(part.brand || part.model || part.body || part.year) && (
                <Grid item xs={12}>
                    <Typography variant="body2">
                    {[part.brand, part.model, part.body, part.year].filter(Boolean).join(' ')}
                    </Typography>
                </Grid>
              )}
              {(part.engine) && (
                <Grid item xs={12}>
                    <Typography variant="body2">
                    {[part.engine].filter(Boolean).join(' ')}
                    </Typography>
                </Grid>
              )}
              {part.manufacturer && (
                <Grid item xs={12}>
                  <Typography variant="body2">
                    Виробник: {part.manufacturer}
                  </Typography>
                </Grid>
              )}
              {part.donorNumber && (
                <Grid item xs={12}>
                    <Typography variant="body2" component="div" sx={{ display: 'flex', alignItems: 'center' }}>
                    Донор:<Box 
                      component="span" 
                      sx={{ 
                        ml: 0.5,
                        cursor: 'pointer', 
                        color: 'primary.main', 
                        '&:hover': {
                          color: 'primary.dark'
                        }
                      }}
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (e.ctrlKey || e.metaKey) {
                          // Ctrl+Click або Cmd+Click - копіюємо номер
                          try {
                            await navigator.clipboard.writeText(part.donorNumber!);
                            showNotification('Номер донора скопійовано!', 'success');
                          } catch (error) {
                            // Fallback для старих браузерів
                            const textArea = document.createElement('textarea');
                            textArea.value = part.donorNumber!;
                            document.body.appendChild(textArea);
                            textArea.select();
                            document.execCommand('copy');
                            document.body.removeChild(textArea);
                            showNotification('Номер донора скопійовано!', 'success');
                          }
                        } else {
                          // Звичайний клік - переходимо до каталогу
                          router.push(`/catalog?donorNumber=${part.donorNumber}`);
                        }
                      }}
                    >
                      {part.donorNumber}
                    </Box>
                    {renderDonorInfoIcon(part.donorNumber)}
                    </Typography>
                </Grid>
              )}
              {part.color && (
                <Grid item xs={12}>
                  <Typography variant="body2">
                    Колір: {part.color}
                  </Typography>
                </Grid>
              )}
              {part.comment && (
                <Grid item xs={12}>
                  <Typography variant="body2" sx={{ color: '#ff9800', fontWeight: 500 }}>
                    {part.comment}
                  </Typography>
                </Grid>
              )}
              <Grid item xs={12}>
                <Typography variant="body2">
                  <Box component="span" sx={{ color: isOutOfStock ? '#ef4444' : 'success.main', fontWeight: 'bold' }}>
                    Наявність: {part.availability?.free ?? 0}
                  </Box>
                </Typography>
              </Grid>
            </Grid>
          </Grid>
        </Grid>
      </CardContent>
  );
  };

  const renderSimpleMobileCard = (part: Part) => {
    const isOutOfStock = (part.availability?.free ?? 0) === 0;
    const currentGroup = partGroups[currentGroupId];
    const isSelected = currentGroup?.parts?.has(part._id) ?? false;
    return (
      <CardContent sx={{
        bgcolor: isOutOfStock ? 'action.disabledBackground' : 'background.paper',
        opacity: isOutOfStock ? 0.7 : 1,
        transition: 'background 0.2s, opacity 0.2s',
        py: 1, // Зменшуємо вертикальний padding
        position: 'relative'
      }}>
        {/* Чекбокс для відмітки */}
        <IconButton
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            togglePartSelection(part._id, part);
          }}
          sx={{
            position: 'absolute',
            top: 4,
            right: 4,
            zIndex: 10,
            color: isSelected ? 'primary.main' : 'action.disabled'
          }}
        >
          {isSelected ? <BookmarkIcon /> : <BookmarkBorderIcon />}
        </IconButton>
        <Grid container spacing={2}>
          {/* Фото та чіпи під ним */}
          {part.images && part.images.length > 0 && (
            <Grid item xs={12}>
              <Box sx={{ position: 'relative' }}>
                <ImageWithFallback
                  src={part.images[0]}
                  alt={(() => {
                    const name = part.nameUa || part.name || '';
                    return name && name.length > 0 ? name.charAt(0).toUpperCase() + name.slice(1) : '';
                  })()}
                  sx={{
                    width: '100%',
                    height: '120px',
                    objectFit: 'cover',
                    borderRadius: 1,
                    filter: isOutOfStock ? 'grayscale(1) brightness(0.85)' : 'none',
                    transition: 'filter 0.2s'
                  }}
                />
                {/* Чіп стану на фото */}
                {part.condition && (
                  <Chip 
                    label={part.condition}
                    color="secondary"
                    size="small"
                    sx={{ 
                      position: 'absolute',
                      top: 4,
                      left: 4,
                      fontSize: '0.65rem', 
                      height: '18px',
                      backgroundColor: 'rgba(255, 152, 0, 0.9)',
                      color: 'white',
                      fontWeight: 'bold'
                    }}
                  />
                )}
              </Box>
              {/* Чіпи з цінами під фото */}
              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center', mt: 1 }}>
                {/* Ціна в доларах */}
                <Chip 
                  label={`$${part.price}`}
                  color="success"
                  size="small"
                  sx={{ fontSize: '0.7rem', height: '20px' }}
                />
                
                {/* Ціна в гривнях */}
                {rate && (
                  <Chip
                    label={`${Math.ceil((rate + 0.5) * part.price / 10) * 10} грн`}
                    color="primary"
                    size="small"
                    sx={{ fontSize: '0.7rem', height: '20px' }}
                  />
                )}
                <AvtoproLinkChip link={part.avtoproLink} />
              </Box>
              {/* Чіп сумісності на окремому рядку */}
              {part.hasOeCompatibility && (
                <Box sx={{ mt: 1 }}>
                  <Chip
                    label="Сумісність"
                    size="small"
                    color="error"
                    onClick={(event) => {
                      event.stopPropagation();
                      fetchPartReference(part.manufacturerNumber);
                    }}
                    sx={{ cursor: 'pointer', fontSize: '0.7rem', height: '20px' }}
                  />
                </Box>
              )}
            </Grid>
          )}
          
          {/* Інформація про товар */}
          <Grid item xs={12}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
              {/* Номер товару */}
              <Typography 
                variant="body2" 
                color="error.main" 
                data-item-number={part.itemNumber}
                data-copy-item-number="true"
                sx={{ 
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  userSelect: 'none',
                  WebkitUserSelect: 'none',
                  '&:hover': {
                    color: 'error.dark'
                  }
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                }}
                onClick={async (e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  try {
                    await navigator.clipboard.writeText(part.itemNumber);
                    showNotification('Номер товару скопійовано!', 'success');
                  } catch (error) {
                    // Fallback для старих браузерів
                    const textArea = document.createElement('textarea');
                    textArea.value = part.itemNumber;
                    document.body.appendChild(textArea);
                    textArea.select();
                    document.execCommand('copy');
                    document.body.removeChild(textArea);
                    showNotification('Номер товару скопійовано!', 'success');
                  }
                }}
              >
                #{part.itemNumber}
              </Typography>
              
              {/* Назва */}
              <Typography variant="subtitle2" component="div" sx={{ fontWeight: 'bold', lineHeight: 1.2 }}>
                {(() => {
                  const name = part.nameUa || part.name || '';
                  const nameFormatted = name && name.length > 0 ? name.charAt(0).toUpperCase() + name.slice(1) : '';
                  const conditionAssessment = translateConditionAssessment(part.conditionAssessment, true);
                  const positionSide = getPartPositionSideSuffix(part);
                  return (
                    <>
                      {nameFormatted}
                      {conditionAssessment && (
                        <Box component="span" sx={{ color: 'error.main' }}> {conditionAssessment}</Box>
                      )}
                      {positionSide && ` ${positionSide}`}
                    </>
                  );
                })()}
              </Typography>
              
              {/* Код запчастини */}
              {part.manufacturerNumber && (
                <>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <Typography variant="body2" sx={{ color: 'text.primary', opacity: 0.8, fontSize: '0.8rem' }}>
                      Номер запчастини:
                    </Typography>
                  </Box>
                  <Typography 
                    variant="body2" 
                    sx={{ 
                      fontSize: '0.8rem',
                      color: 'primary.main', 
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      display: 'inline-block',
                      width: 'fit-content',
                      userSelect: 'none',
                      WebkitUserSelect: 'none',
                      '&:hover': {
                        color: 'primary.dark'
                      }
                    }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                    }}
                    onClick={async (e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      try {
                        await navigator.clipboard.writeText(part.manufacturerNumber!);
                        showNotification('Номер запчастини скопійовано!', 'success');
                      } catch (error) {
                        // Fallback для старих браузерів
                        const textArea = document.createElement('textarea');
                        textArea.value = part.manufacturerNumber!;
                        document.body.appendChild(textArea);
                        textArea.select();
                        document.execCommand('copy');
                        document.body.removeChild(textArea);
                        showNotification('Номер запчастини скопійовано!', 'success');
                      }
                    }}
                  >
                    {part.manufacturerNumber}
                </Typography>
                </>
              )}
              
              {/* Марка Модель Кузов Рік */}
              {(part.brand || part.model || part.body || part.year) && (
                <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>
                  {[part.brand, part.model, part.body, part.year].filter(Boolean).join(' ')}
                </Typography>
              )}

              {/* Коментар */}
              {part.comment && (
                <Typography variant="body2" sx={{ color: '#ff9800', fontWeight: 500, fontSize: '0.8rem' }}>
                  {part.comment}
                </Typography>
              )}

              {/* Наявність */}
              <Typography variant="body2">
                <Box component="span" sx={{
                  color: isOutOfStock ? '#ef4444' : 'success.main',
                  fontWeight: 'bold',
                  fontSize: '0.8rem'
                }}>
                  Наявність: {part.availability?.free ?? 0}
                </Box>
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </CardContent>
  );
  };

  // Додаю компонент для гривневої ціни
  function GrnPrice({ price, rate, size }: { price: number; rate: number | null; size: 'small' | 'medium' | 'large' }) {
    if (!rate) return null;
    const grn = Math.ceil((rate + 0.5) * price / 10) * 10;
    const isLarge = size === 'large';
    return (
      <Chip
        label={`${grn} грн`}
        color="primary"
        size={isLarge ? 'medium' : size}
        sx={{ 
          fontSize: isLarge ? '0.9rem' : '0.7rem', 
          height: isLarge ? '32px' : '20px',
          fontWeight: isLarge ? 600 : 'normal'
        }}
      />
    );
  }

  // Зберігаємо фільтри при їх зміні (тільки після того, як вони завантажені з localStorage)
  useEffect(() => {
    // Не зберігаємо фільтри, якщо вони ще не завантажені з localStorage
    if (!filtersLoadedRef.current) {
      return;
    }
    
    // Не зберігаємо фільтри, якщо користувач активно вводить дані
    if (userInputRef.current) {
      return;
    }
    
    // Не зберігаємо фільтри, якщо є номер донора в URL
    const donorNumber = searchParams?.get('donorNumber');
    if (donorNumber) {
      return;
    }
    
    // Використовуємо debounce для збереження, щоб не зберігати під час активного введення
    const timeoutId = setTimeout(() => {
      // Перевіряємо ще раз перед збереженням
      if (!userInputRef.current) {
        try {
          const filtersJson = JSON.stringify(filters);
          localStorage.setItem('catalogFilters', filtersJson);
        } catch (e) {
        }
      }
    }, 500); // Затримка 500мс перед збереженням
    
    return () => clearTimeout(timeoutId);
  }, [filters, searchParams]);

  useEffect(() => {
    // Не зберігаємо universalNumberSearch, якщо користувач активно вводить дані
    if (userInputRef.current) {
      return;
    }
    
    // Використовуємо debounce для збереження
    const timeoutId = setTimeout(() => {
      if (!userInputRef.current) {
        localStorage.setItem('universalNumberSearch', universalNumberSearch || '');
      }
    }, 500);
    
    return () => clearTimeout(timeoutId);
  }, [universalNumberSearch]);

  useEffect(() => {
    // Не зберігаємо exactMatch, якщо користувач активно вводить дані
    if (userInputRef.current) {
      return;
    }
    
    // Використовуємо debounce для збереження
    const timeoutId = setTimeout(() => {
      if (!userInputRef.current) {
        localStorage.setItem('catalogExactMatch', JSON.stringify(exactMatch));
      }
    }, 500);
    
    return () => clearTimeout(timeoutId);
  }, [exactMatch]);

  useEffect(() => {
    // Зберігаємо catalogTextSearch з debounce; localStorage-запис безпечний
    // під час вводу, тому userInputRef тут не перевіряємо
    const timeoutId = setTimeout(() => {
      localStorage.setItem('catalogTextSearch', catalogTextSearch);
    }, 500);
    
    return () => clearTimeout(timeoutId);
  }, [catalogTextSearch]);

  const handleNumberClick = (value: string, field: keyof Filters) => (event: React.MouseEvent) => {
    event.stopPropagation();
    handleCloseDialog(); // Закриваємо діалог деталей
    
    // Скидаємо прапорець очищення фільтрів, оскільки користувач вводить нові дані
    localStorage.removeItem('catalogFiltersCleared');
    
    // Зберігаємо поточні фільтри, не очищаємо їх
    const currentFilters = { ...filters };
    if (field === 'manufacturerNumber') {
      setUniversalNumberSearch(value);
    } else if (field === 'crossNumbers') {
      setUniversalNumberSearch(value);
    } else if (field === 'itemNumber') {
      setUniversalNumberSearch(value);
    }
    
    // Оновлюємо URL, зберігаючи поточні фільтри
    const currentUrl = new URL(window.location.href);
    const donorNumber = currentUrl.searchParams.get('donorNumber');
    const newParams = new URLSearchParams();
    
    // Зберігаємо поточні фільтри в URL
    Object.entries(currentFilters).forEach(([key, val]) => {
      if (val && val.trim()) {
        newParams.set(key, val.trim());
      }
    });
    
    if (donorNumber) {
      newParams.set('donorNumber', donorNumber);
    }
    newParams.set('search', value);
    router.push(`/catalog?${newParams.toString()}`, { scroll: false });

    // Використовуємо поточні фільтри разом з новим пошуком
    loadedPagesRef.current.clear();
    fetchParts(0, currentFilters, value, inStockOnly);
  };

  const handleDonorClick = (donorNumber: string) => (event: React.MouseEvent) => {
    event.stopPropagation();
    handleCloseDialog(); // Закриваємо діалог деталей
    setFilters(initialFilters); // Очищаємо всі фільтри
    const newFilters = {
      ...initialFilters,
      donorNumber: donorNumber
    };
    setFilters(newFilters);
    setUniversalNumberSearch('');
    // Використовуємо нові фільтри та порожній пошук безпосередньо
    loadedPagesRef.current.clear();
    fetchParts(0, newFilters, '', inStockOnly);
  };

  const handleClearAll = () => {
    // Повністю очищуємо всі фільтри і стан
    setFilters(initialFilters);
    setUniversalNumberSearch('');
    setExactMatch(false);
    setInStockOnly(false);
    setCatalogTextSearch('');
    setPage(0);
    loadedPagesRef.current.clear();
    localStorage.removeItem('catalogFilters');
    localStorage.removeItem('universalNumberSearch');
    localStorage.removeItem('catalogExactMatch');
    localStorage.removeItem('catalogInStockOnly');
    localStorage.removeItem('catalogTextSearch');
    // Встановлюємо прапорець, що фільтри були очищені користувачем
    localStorage.setItem('catalogFiltersCleared', 'true');
    setMobileFilterOpen(false);

    // Очищаємо URL від всіх параметрів фільтрів
    const currentUrl = new URL(window.location.href);
    const hasUrlParams = currentUrl.searchParams.toString().length > 0;
    
    if (hasUrlParams) {
      // Повністю очищаємо всі параметри з URL, включаючи donorNumber
      // Оскільки користувач скинув фільтри, ми не зберігаємо жодних параметрів
      router.push('/catalog', { scroll: false });
    }
    
    // Скидаємо прапорець завантаження фільтрів, щоб наступне завантаження використовувало очищені фільтри
    filtersLoadedRef.current = false;

    // Показуємо повідомлення про очищення
    showNotification('Всі фільтри очищено', 'info');

    // Завантажуємо дані з очищеними фільтрами
    loadedPagesRef.current.clear();
    fetchParts(0, initialFilters, '', false, '');
  };

  // Примусове оновлення текстового пошуку (кнопка-"запобіжник" у полі пошуку).
  // Працює навіть якщо текст не змінився — debounce у такому разі не спрацьовує.
  const handleCatalogTextSearchSubmit = () => {
    const trimmed = catalogTextSearch.replace(/\s+/g, ' ').trim();
    if (trimmed !== catalogTextSearch) {
      setCatalogTextSearch(trimmed);
    }
    userInputRef.current = true;
    setPage(0);
    loadedPagesRef.current.clear();
    fetchParts(0, debouncedFilters, debouncedUniversalNumberSearch, inStockOnly, trimmed, true);
    setTimeout(() => {
      userInputRef.current = false;
    }, 1500);
  };

  // Функція для запуску ручної синхронізації
  const handleManualSync = async (force: boolean = false) => {
    // Перевіряємо, чи налаштовано URL перед запуском
    if (!syncSettings.sheetUrl || syncSettings.sheetUrl.trim() === '') {
      showNotification('URL для синхронізації не налаштовано. Будь ласка, налаштуйте його в налаштуваннях синхронізації.', 'error');
      setSyncSettingsOpen(true);
      return;
    }

    // Очищаємо старі таймери перед запуском нової синхронізації
    if (syncTimerRef.current) {
      clearInterval(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    const startTime = Date.now();
    setIsSyncing(true);
    setSyncProgress({ message: 'Підключення...', total: 0, processed: 0, elapsed: 0 });

    // Таймер для оновлення тривалості
    syncTimerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      setSyncProgress(prev => ({ ...prev, elapsed }));
    }, 1000);

    try {
      const url = force ? '/api/sync/manual?force=true' : '/api/sync/manual';
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        if (syncTimerRef.current) clearInterval(syncTimerRef.current);
        const error = await response.json();
        
        // Якщо 409 і canForce - показуємо діалог для примусового запуску
        if (response.status === 409 && error.canForce) {
          setSyncConflictDialog({
            open: true,
            syncDuration: error.syncDuration
          });
          setIsSyncing(false);
          return;
        }
        
        const errorMessage = error.details ? `${error.error}: ${error.details}` : error.error;
        showNotification(errorMessage, 'error');
        setIsSyncing(false);
        return;
      }

      // Обробка стрімінгу
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        if (syncTimerRef.current) clearInterval(syncTimerRef.current);
        showNotification('Помилка отримання потоку даних', 'error');
        setIsSyncing(false);
        return;
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.type === 'error') {
                if (syncTimerRef.current) clearInterval(syncTimerRef.current);
                showNotification(`${data.error}: ${data.details}`, 'error');
                setIsSyncing(false);
                return;
              }

              if (data.type === 'warning') {
                showNotification(`${data.message}: ${data.details}`, 'warning');
                // Не зупиняємо синхронізацію, тільки показуємо попередження
              }

              if (data.type === 'cancelled') {
                if (syncTimerRef.current) clearInterval(syncTimerRef.current);
                showNotification('Синхронізацію скасовано', 'info');
                setIsSyncing(false);
                setSyncProgress({ message: '', total: 0, processed: 0, elapsed: 0 });
                return;
              }

              if (data.type === 'completed') {
                if (syncTimerRef.current) clearInterval(syncTimerRef.current);
                const message = `${data.message}. Оновлено ${data.updatedParts} запчастин.`;
                showNotification(message, 'success');

                setSyncSettings(prev => ({
                  ...prev,
                  lastSyncAt: new Date()
                }));

                // Очищаємо кеш після синхронізації
                partsCacheRef.current.clear();
                loadedPagesRef.current.clear();

                // Перезавантажуємо дані
                fetchParts(0, filters, universalNumberSearch, inStockOnly);
                setIsSyncing(false);
                setSyncProgress({ message: '', total: 0, processed: 0, elapsed: 0 });
                return;
              } else {
                console.log('[SYNC CLIENT] Отримано подію:', data);
                setSyncProgress(prev => ({
                  ...prev,
                  message: data.message,
                  total: data.total || 0,
                  processed: data.processed || 0
                }));
              }
            } catch (e) {
              console.error('Помилка парсингу:', e);
            }
          }
        }
      }

      // Якщо стрім завершився без фінальної події (completed/error/cancelled) —
      // з'єднання обірвалося, синхронізація на сервері могла продовжитися.
      if (syncTimerRef.current) {
        clearInterval(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      showNotification('Синхронізація перервана: з\'єднання із сервером втрачено. Перевірте статус у налаштуваннях.', 'warning');
      setIsSyncing(false);
      setSyncProgress({ message: '', total: 0, processed: 0, elapsed: 0 });
    } catch (error: any) {
      if (syncTimerRef.current) clearInterval(syncTimerRef.current);
      console.error('Помилка синхронізації:', error);
      showNotification(`Помилка мережі: ${error.message}`, 'error');
      setIsSyncing(false);
    }
  };

  // Скасування синхронізації при розмонтуванні компонента
  useEffect(() => {
    return () => {
      if (isSyncing) {
        console.log('Component unmounting during sync');
        // Синхронізація продовжиться на сервері, але клієнт більше не очікує відповіді
      }
    };
  }, [isSyncing]);

  // Функція для завантаження налаштувань синхронізації
  const loadSyncSettings = async () => {
    try {
      const response = await fetch('/api/sync/settings');

      if (response.ok) {
        const data = await response.json();
        setSyncSettings({
          autoSyncEnabled: data.autoSyncEnabled,
          syncInterval: data.syncInterval,
          sheetUrl: data.sheetUrl || '',
          lastSyncAt: data.lastSyncAt ? new Date(data.lastSyncAt) : null,
          syncInProgress: data.syncInProgress || false,
          syncStartedAt: data.syncStartedAt ? new Date(data.syncStartedAt) : null,
        });
      }
    } catch (error) {
      console.error('Помилка завантаження налаштувань синхронізації:', error);
    }
  };

  // Функція для збереження налаштувань синхронізації
  const handleSaveSyncSettings = async (newSettings: { autoSyncEnabled: boolean; syncInterval: number; sheetUrl: string }) => {
    // Перевіряємо URL перед відправкою
    if (!newSettings.sheetUrl || newSettings.sheetUrl.trim() === '') {
      showNotification('URL для синхронізації є обов\'язковим полем', 'error');
      return;
    }

    // Валідація формату URL
    if (!newSettings.sheetUrl.includes('docs.google.com') || !newSettings.sheetUrl.includes('output=csv')) {
      showNotification('URL має бути посиланням на Google Sheets з output=csv', 'error');
      return;
    }

    try {
      const response = await fetch('/api/sync/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newSettings),
      });

      if (response.ok) {
        const data = await response.json();
        setSyncSettings(prev => ({
          ...prev,
          ...newSettings,
        }));
        showNotification('Налаштування успішно оновлено', 'success');
        setSyncSettingsOpen(false);
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка оновлення налаштувань', 'error');
      }
    } catch (error) {
      showNotification('Помилка оновлення налаштувань', 'error');
    }
  };

  // Функція для скидання прапора синхронізації
  const handleResetSyncFlag = async () => {
    try {
      const response = await fetch('/api/sync/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          autoSyncEnabled: syncSettings.autoSyncEnabled,
          syncInterval: syncSettings.syncInterval,
          sheetUrl: syncSettings.sheetUrl,
          syncInProgress: false,
          syncStartedAt: null
        }),
      });

      if (response.ok) {
        setSyncSettings(prev => ({
          ...prev,
          syncInProgress: false,
          syncStartedAt: null
        }));
        setIsSyncing(false);
        setSyncProgress({ message: '', total: 0, processed: 0, elapsed: 0 });
        showNotification('Прапор синхронізації скинуто', 'success');
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка скидання прапора', 'error');
      }
    } catch (error) {
      showNotification('Помилка скидання прапора', 'error');
    }
  };

  // Функція для скасування синхронізації
  const handleCancelSync = async () => {
    setCancelDialogOpen(true);
  };

  // Завантажуємо налаштування синхронізації при монтуванні (для авторизованих користувачів)
  useEffect(() => {
    if (isAuthenticated && userCanEditCatalog) {
      loadSyncSettings();
    }
  }, [isAuthenticated, userCanEditCatalog]);

  // Перевіряємо статус активної синхронізації і відновлюємо UI
  useEffect(() => {
    if (syncSettings.syncInProgress && syncSettings.syncStartedAt) {
      const syncDuration = Date.now() - new Date(syncSettings.syncStartedAt).getTime();
      const syncTimeout = 10 * 60 * 1000; // 10 хвилин
      
      if (syncDuration < syncTimeout) {
        const elapsed = Math.floor(syncDuration / 1000);
        setIsSyncing(true);
        setSyncProgress({
          message: 'Синхронізація активна',
          total: 0,
          processed: 0,
          elapsed
        });

        // Таймер для оновлення тривалості
        syncTimerRef.current = setInterval(() => {
          if (syncSettings.syncStartedAt) {
            const syncStartedAt = syncSettings.syncStartedAt instanceof Date ? syncSettings.syncStartedAt : new Date(syncSettings.syncStartedAt);
            const currentElapsed = Math.floor((Date.now() - syncStartedAt.getTime()) / 1000);
            setSyncProgress(prev => ({ ...prev, elapsed: currentElapsed }));
          }
        }, 1000);

        // Polling для перевірки завершення синхронізації
        pollingIntervalRef.current = setInterval(async () => {
          try {
            const response = await fetch('/api/sync/settings');
            if (response.ok) {
              const data = await response.json();
              if (!data.syncInProgress) {
                // Синхронізація завершена
                if (syncTimerRef.current) clearInterval(syncTimerRef.current);
                if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
                syncTimerRef.current = null;
                pollingIntervalRef.current = null;
                setIsSyncing(false);
                setSyncProgress({ message: '', total: 0, processed: 0, elapsed: 0 });
                setSyncSettings(prev => ({
                  ...prev,
                  syncInProgress: false,
                  syncStartedAt: null,
                  lastSyncAt: data.lastSyncAt ? new Date(data.lastSyncAt) : null
                }));
                showNotification('Синхронізацію завершено', 'success');
                loadedPagesRef.current.clear();
                fetchParts(0, filters, universalNumberSearch, inStockOnly);
              }
            }
          } catch (error) {
            console.error('Помилка polling:', error);
          }
        }, 5000); // Перевіряємо кожні 5 секунд

        return () => {
          if (syncTimerRef.current) clearInterval(syncTimerRef.current);
          if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
        };
      } else {
        // Синхронізація зависла - скидаємо прапор
        handleResetSyncFlag();
      }
    }
  }, [syncSettings.syncInProgress, syncSettings.syncStartedAt]);

  // Функція для збереження змін поля запчастини
  // Функція для збереження змін з можливістю групового редагування
  const savePartFields = async (partIds: string[], fields: Record<string, any>) => {
    try {
      const promises = partIds.map(async (partId) => {
        const requestData: any = {};
        
        Object.entries(fields).forEach(([field, value]) => {
          if (field === 'crossNumbers') {
            requestData[field] = typeof value === 'string' 
              ? value.split(',').map((n: string) => n.trim()).filter((n: string) => n)
              : value;
          } else if (field === 'price') {
            requestData[field] = parseFloat(String(value)) || 0;
          } else if (field === 'name') {
            requestData.nameUa = value;
            requestData.name = value;
          } else {
            requestData[field] = value;
          }
        });

        const response = await fetch(`/api/parts/${partId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestData),
        });

        if (response.status === 401) {
          const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
          router.push(`/login?returnUrl=${returnUrl}`);
          throw new Error('Unauthorized');
        }

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(`Помилка збереження: ${errorData.error || response.statusText}`);
        }

        return response.json();
      });

      await Promise.all(promises);

      // Оновлюємо локальні дані
      setParts(prevParts => 
        prevParts.map(p => {
          if (p && partIds.includes(p._id)) {
            const updatedPart = { ...p };
            Object.entries(fields).forEach(([field, value]) => {
              if (field === 'crossNumbers') {
                updatedPart.crossNumbers = typeof value === 'string' 
                  ? value.split(',').map((n: string) => n.trim()).filter((n: string) => n)
                  : value;
              } else if (field === 'name') {
                updatedPart.nameUa = value;
                (updatedPart as any).name = value;
              } else {
                (updatedPart as any)[field] = field === 'price' ? parseFloat(String(value)) || 0 : value;
              }
            });
            return updatedPart;
          }
          return p;
        })
      );

      showNotification(`Зміни збережено для ${partIds.length} запчастин!`, 'success');
      return true;
    } catch (error) {
      showNotification(`Помилка збереження: ${error instanceof Error ? error.message : 'Невідома помилка'}`, 'error');
      return false;
    }
  };

  const savePartField = async (partId: string, field: string, value: string) => {
    try {
      const requestData: any = {};
      if (field === 'crossNumbers') {
        requestData[field] = value.split(',').map(n => n.trim()).filter(n => n);
      } else if (field === 'price') {
        requestData[field] = parseFloat(value) || 0;
      } else if (field === 'name') {
        // Для поля 'name' зберігаємо в nameUa, оскільки воно має пріоритет при відображенні
        // Також зберігаємо в name для сумісності
        requestData.nameUa = value;
        requestData.name = value;
      } else {
        requestData[field] = value;
      }

      const response = await fetch(`/api/parts/${partId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestData),
      });

      if (response.status === 401) {
        const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
        router.push(`/login?returnUrl=${returnUrl}`);
        return;
      }

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Помилка збереження: ${errorData.error || response.statusText}`);
      }

      const result = await response.json();

      // Оновлюємо локальні дані для відображення змін
      // Використовуємо дані з API, щоб отримати priceChangedAt та інші автоматичні оновлення
      setParts(prevParts =>
        prevParts.map(p => {
          if (p && p._id === partId && result.data) {
            // Використовуємо дані з API для повного оновлення
            const updatedPart = { ...p, ...result.data };
            return updatedPart;
          }
          return p;
        })
      );

      // Видаляємо з локальних змін після успішного збереження
      setLocalChanges(prev => {
        const newChanges = { ...prev };
        if (newChanges[partId]) {
          delete newChanges[partId][field];
          if (Object.keys(newChanges[partId]).length === 0) {
            delete newChanges[partId];
          }
        }
        return newChanges;
      });

      showNotification('Зміни збережено!', 'success');

    } catch (error) {
      showNotification(`Помилка збереження: ${error instanceof Error ? error.message : 'Невідома помилка'}`, 'error');
      
      // Якщо збереження не вдалось, повертаємо поле до попереднього стану
      setLocalChanges(prev => {
        const newChanges = { ...prev };
        delete newChanges[partId]?.[field];
        return newChanges;
      });
    }
  };

  // Очищаємо активну комірку при зміні режиму редагування
  // та скасовуємо всі незбережені чернетки полів
  useEffect(() => {
    setActiveCell(null);
    setActiveCellValue('');
    setLocalChanges({});
  }, [isEditMode]);

  // Обробка кліку поза активною коміркою для скасування редагування (після визначення savePartField)
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (activeCell && isEditMode) {
        const target = event.target as HTMLElement;
        
        // Перевіряємо, чи клік був на елементах редагування комірки
        const isEditingCellClick = 
          target.closest('[data-editing-cell]') ||
          target.closest('[data-editing-actions]') ||
          target.closest('.MuiTextField-root') ||
          target.closest('.MuiInputBase-root') ||
          target.closest('.MuiInput-root') ||
          target.closest('.MuiSelect-root') ||
          target.closest('.MuiFormControl-root') ||
          target.closest('.MuiOutlinedInput-root') ||
          target.closest('input') ||
          target.closest('textarea') ||
          target.closest('.MuiMenuItem-root') ||
          target.closest('.MuiAutocomplete-popper') ||
          target.closest('.MuiPopover-root') ||
          target.closest('.MuiMenu-root') ||
          target.closest('.MuiBackdrop-root');
        
        if (!isEditingCellClick) {
          // Скасовуємо редагування - повертаємо останнє збережене значення
          revertCellField(activeCell.partId, activeCell.field);
          setActiveCell(null);
          setActiveCellValue('');
        }
      }
    };

    if (activeCell && isEditMode) {
      // Використовуємо setTimeout, щоб не спрацював одразу при активації комірки
      const timeoutId = setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutside, true); // Використовуємо capture phase
      }, 100);

      return () => {
        clearTimeout(timeoutId);
        document.removeEventListener('mousedown', handleClickOutside, true);
      };
    }
  }, [activeCell, isEditMode, revertCellField]);

  // Обробка кліку поза межами фільтра для закриття фільтра
  useEffect(() => {
    const handleClickOutsideFilter = (event: MouseEvent) => {
      if (activeFilter) {
        const target = event.target as HTMLElement;
        
        // Перевіряємо, чи клік був на вмісті фільтра або на елементах фільтра
        const isFilterClick = 
          target.closest('[data-filter-content]') ||
          target.closest('[data-filter-label]') ||
          target.closest('.MuiAutocomplete-root') || 
          target.closest('.MuiTextField-root') || 
          target.closest('button') ||
          target.closest('.MuiInputBase-root') ||
          target.closest('.MuiInput-root') ||
          target.closest('.MuiPopper-root') ||
          target.closest('[role="listbox"]') ||
          target.closest('.MuiPaper-root') ||
          target.closest('.MuiPopover-root') ||
          target.closest('.MuiMenu-root');
        
        if (!isFilterClick) {
          setActiveFilter(null);
        }
      }
    };

    if (activeFilter) {
      // Використовуємо setTimeout, щоб не спрацював одразу при активації фільтра
      const timeoutId = setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutsideFilter, true); // Використовуємо capture phase
      }, 100);
      
      return () => {
        clearTimeout(timeoutId);
        document.removeEventListener('mousedown', handleClickOutsideFilter, true);
      };
    }
  }, [activeFilter]);

  // Функція для стилізації рядків на основі наявності товару
  const getRowStyle = useCallback((part: Part | null, index: number) => {
    if (!part) return undefined;
    const isOutOfStock = (part.availability?.free ?? 0) === 0;
    if (isOutOfStock) {
      return {
        backgroundColor: 'action.disabledBackground',
        // opacity прибрано, щоб не створювати stacking context для hover-панелей
      };
    }
    return undefined;
  }, []);

  // Мемоізуємо renderCell з правильними залежностями (після визначення savePartField)
  const renderCell = useCallback((part: Part | null, column: { field: string; label: string; minWidth: number }, colIndex: number, index: number) => {
    if (!part) {
      return <Skeleton animation="wave" />;
    }
    
    const partKey = part._id;
    const hasLocalChange = partKey && localChanges[partKey] && localChanges[partKey][column.field] !== undefined;

    // Поля, які ніколи не редагуються в таблиці
    const nonEditableFields = ['itemNumber', 'availability', '_id', 'preview', 'priceChangedAt', 'supply'];
    // Транспортні поля беруть значення з донора — редагуються лише без donorNumber
    const vehicleFields = ['brand', 'model', 'body', 'equipment', 'engine', 'year'];
    const isCellEditable = !nonEditableFields.includes(column.field)
      && !(!!part.donorNumber && vehicleFields.includes(column.field));
    
    // Обробка колонки preview
    if (column.field === 'preview') {
      if (!part.images || part.images.length === 0) {
        return (
          <Box sx={{ width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.disabledBackground', borderRadius: 1 }}>
            <Typography variant="caption" color="text.secondary">Немає</Typography>
          </Box>
        );
      }
      
      return (
        <PreviewCell 
          part={part} 
          onRowClick={handleRowClick}
        />
      );
    }
    
    // У режимі редагування: якщо комірка активна - показуємо TextField, інакше - звичайний текст
    if (isEditMode) {
      const isActiveCell = activeCell?.partId === part._id && activeCell?.field === column.field;
      const isEditable = isCellEditable;
      
      // Якщо комірка активна і редагована - показуємо TextField
      if (isActiveCell && isEditable) {
        // Це активна комірка в режимі редагування - показуємо TextField
        const getCurrentValue = () => {
          if (hasLocalChange) {
            return localChanges[partKey][column.field];
          }
          
          switch (column.field) {
            case 'position':
              return part.position || '';
            case 'side':
              return part.side || '';
            case 'availability':
              return part.availability?.free ?? 0;
            case 'brand':
              return isSimpleView ? `${part.brand} ${part.model} ${part.body}`.trim() : part.brand || '';
            case 'crossNumbers':
              return part.crossNumbers?.join(', ') || '';
            case 'name':
              const nameValue = part.nameUa || part.name || '';
              return nameValue;
            case 'priceChangedAt':
              if (part.priceChangedAt) {
                const dateObj = new Date(part.priceChangedAt);
                const dateStr = dateObj.toLocaleDateString('uk-UA', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric'
                });
                const timeStr = dateObj.toLocaleTimeString('uk-UA', {
                  hour: '2-digit',
                  minute: '2-digit'
                });
                return `${dateStr}\n${timeStr}`;
              }
              return '';
            default:
              return part[column.field as keyof Part] || '';
          }
        };
        
        const value = getCurrentValue();
        const fieldType = column.field === 'price' ? 'number' : 'text';
        const isManufacturerField = column.field === 'manufacturerNumber';
        const isCrossNumbersField = column.field === 'crossNumbers';
        const isConditionAssessmentField = column.field === 'conditionAssessment';
        
        const handleChange = (newValue: string) => {
          let processedValue = newValue;
          
          if (isManufacturerField) {
            processedValue = newValue
              .replace(/[^0-9A-Za-z-]/g, '')
              .replace(/[,]+/g, '')
              .replace(/\s+/g, '')
              .toUpperCase();
            const match = processedValue.match(/^([A-Z0-9]+-[A-Z0-9]+-[A-Z0-9]-[A-Z]+)/);
            if (match) {
              processedValue = match[1];
            } else {
              const withoutCommas = processedValue.split(',')[0];
              processedValue = withoutCommas.substring(0, 20);
            }
          } else if (isCrossNumbersField) {
            let currentValue = '';
            try {
              const partKey = part._id;
              const hasLocalChange = partKey && localChanges[partKey] && localChanges[partKey][column.field] !== undefined;
              if (hasLocalChange) {
                currentValue = localChanges[partKey][column.field];
              } else {
                currentValue = part.crossNumbers?.join(', ') || '';
              }
            } catch (e) {
              currentValue = '';
            }
            
            processedValue = newValue
              .replace(/[^0-9A-Za-z-,\s]/g, '')
              .replace(/\s+/g, ' ')
              .replace(/,+/g, ',')
              .replace(/^,+|,+$/g, '');
            
            if (processedValue.includes(',')) {
              processedValue = processedValue.replace(/\s*,\s*/g, ',');
            }
          } else if (column.field === 'price') {
            // Для ціни дозволяємо тільки цифри та крапку/кому для десяткових чисел
            processedValue = newValue
              .replace(/[^0-9.,]/g, '') // Тільки цифри, крапка, кома
              .replace(/,/g, '.') // Замінюємо кому на крапку
              .replace(/\./g, (match, offset, string) => {
                // Залишаємо тільки першу крапку
                const beforeDot = string.substring(0, offset);
                return beforeDot.includes('.') ? '' : match;
              });
          }
          
          // Ігноруємо пізні виклики після деактивації комірки
          if (partKey && activeCellRef.current?.partId === partKey && activeCellRef.current?.field === column.field) {
            setLocalChanges(prev => ({
              ...prev,
              [partKey]: {
                ...prev[partKey],
                [column.field]: processedValue
              }
            }));

            setActiveCellValue(processedValue);
          }
        };
        
        // Якщо це поле conditionAssessment - показуємо Select з довідника
        if (isConditionAssessmentField) {
          const initialAssessmentValue = activeCellValue !== undefined && activeCellValue !== null
            ? String(activeCellValue)
            : String(value ?? '');

          const cancelAssessmentEdit = () => {
            setActiveCell(null);
            setActiveCellValue('');
            if (partKey && localChanges[partKey] && localChanges[partKey][column.field] !== undefined) {
              setLocalChanges(prev => {
                const newChanges = { ...prev };
                if (newChanges[partKey]) {
                  delete newChanges[partKey][column.field];
                  if (Object.keys(newChanges[partKey]).length === 0) {
                    delete newChanges[partKey];
                  }
                }
                return newChanges;
              });
            }
          };

          return (
            <Box
              sx={{ position: 'relative' }}
              onClick={(e) => {
                e.stopPropagation();
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
              }}
              data-editing-cell="true"
            >
              <ConditionAssessmentCellEditor
                initialValue={initialAssessmentValue}
                options={conditionAssessmentNames}
                onSave={(v) => {
                  if (partKey) {
                    savePartField(partKey, column.field, v);
                  }
                  setActiveCell(null);
                  setActiveCellValue('');
                }}
                onCancel={cancelAssessmentEdit}
              />
            </Box>
          );
        }

        // Поле "Назва" - autocomplete з українськими назвами запчастин
        if (column.field === 'name') {
          const initialNameValue = activeCellValue !== undefined && activeCellValue !== null
            ? String(activeCellValue)
            : String(value ?? '');

          const applyNameValue = (newValue: string) => {
            // Ігноруємо пізні виклики після деактивації комірки (blur-commit Autocomplete)
            if (!partKey || activeCellRef.current?.partId !== partKey || activeCellRef.current?.field !== column.field) return;
            setLocalChanges(prev => ({
              ...prev,
              [partKey]: {
                ...prev[partKey],
                [column.field]: newValue
              }
            }));
            setActiveCellValue(newValue);
          };

          const cancelNameEdit = () => {
            setActiveCell(null);
            setActiveCellValue('');
            if (partKey && localChanges[partKey] && localChanges[partKey][column.field] !== undefined) {
              setLocalChanges(prev => {
                const newChanges = { ...prev };
                if (newChanges[partKey]) {
                  delete newChanges[partKey][column.field];
                  if (Object.keys(newChanges[partKey]).length === 0) {
                    delete newChanges[partKey];
                  }
                }
                return newChanges;
              });
            }
          };

          return (
            <Box
              sx={{ position: 'relative' }}
              onClick={(e) => {
                e.stopPropagation();
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
              }}
              data-editing-cell="true"
            >
              <NameCellEditor
                initialValue={initialNameValue}
                options={nameEditorOptions}
                onValueChange={applyNameValue}
                onSave={(v) => {
                  if (partKey) {
                    savePartField(partKey, column.field, v);
                  }
                  setActiveCell(null);
                  setActiveCellValue('');
                }}
                onCancel={cancelNameEdit}
              />
            </Box>
          );
        }

        return (
          <Box
            sx={{ position: 'relative' }}
            onClick={(e) => {
              // Зупиняємо поширення кліку на Box, щоб не спрацьовував TableRow onClick
              e.stopPropagation();
            }}
            onMouseDown={(e) => {
              // Зупиняємо поширення кліку на Box
              e.stopPropagation();
            }}
            data-editing-cell="true"
          >
            <TextField
              type={fieldType}
              size="small"
              variant="outlined"
              value={activeCellValue !== undefined && activeCellValue !== null ? activeCellValue : (value !== undefined && value !== null ? String(value) : '')}
              onChange={(e) => {
                const newValue = e.target.value;
                handleChange(newValue);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (activeCell) {
                    const valueToSave = activeCellValue !== undefined && activeCellValue !== null ? activeCellValue : String(value);
                    savePartField(activeCell.partId, activeCell.field, valueToSave);
                    setActiveCell(null);
                    setActiveCellValue('');
                  }
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setActiveCell(null);
                  setActiveCellValue('');
                  // Відновлюємо оригінальне значення
                  if (partKey && localChanges[partKey] && localChanges[partKey][column.field] !== undefined) {
                    setLocalChanges(prev => {
                      const newChanges = { ...prev };
                      if (newChanges[partKey]) {
                        delete newChanges[partKey][column.field];
                        if (Object.keys(newChanges[partKey]).length === 0) {
                          delete newChanges[partKey];
                        }
                      }
                      return newChanges;
                    });
                  }
                }
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
              }}
              onFocus={(e) => {
                e.stopPropagation();
              }}
              onBlur={(e) => {
                // Не закриваємо автоматично при blur, щоб користувач міг клікнути на кнопку "Зберегти"
                e.stopPropagation();
              }}
              autoFocus={true}
              inputProps={{
                ...(column.field === 'price' && {
                  inputMode: 'decimal',
                  step: '0.01',
                  min: '0'
                })
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  height: '34px',
                  fontSize: '0.875rem',
                  backgroundColor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : '#f5f5f5',
                  '& input[type=number]': {
                    MozAppearance: 'textfield',
                    WebkitAppearance: 'none',
                  },
                  '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                    WebkitAppearance: 'none',
                    margin: 0,
                  },
                  '& input[type=number]::-moz-number-spin-box': {
                    MozAppearance: 'textfield',
                  }
                }
              }}
            />
            
            <Box 
              data-editing-actions
              sx={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 1000,
                backgroundColor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: '4px',
                p: 0.5,
                display: 'flex',
                justifyContent: 'center',
                gap: 0.5,
                boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                mt: 0.5
              }}
            >
              <Button
                variant="contained"
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  const valueToSave = activeCellValue !== undefined && activeCellValue !== null ? activeCellValue : String(value);
                  savePartField(part._id!, column.field, valueToSave);
                  setActiveCell(null);
                  setActiveCellValue('');
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                }}
                sx={{
                  minWidth: 'auto',
                  px: 1.5,
                  py: 0.5,
                  fontSize: '0.75rem'
                }}
              >
                Зберегти
              </Button>
            </Box>
          </Box>
        );
      }
      
      // Якщо комірка не активна - показуємо звичайний текст (але клікабельний для активації)
      if (!isEditable) {
        let displayValue: string | number | { date: string; time: string } = hasLocalChange ? localChanges[partKey][column.field] : '';

        if (!hasLocalChange) {
          switch (column.field) {
            case 'position':
              displayValue = `${part.position || ''} ${part.side || ''}`;
              break;
            case 'availability':
              displayValue = String(part.availability?.free ?? 0);
              break;
            case 'brand':
              displayValue = isSimpleView ? `${part.brand} ${part.model} ${part.body}`.trim() : part.brand || '';
              break;
            case 'crossNumbers':
              displayValue = part.crossNumbers?.join(', ') || '';
              break;
            case 'name':
              const nameValue = part.nameUa || part.name || '';
              if (part.oeNameApplied) {
                displayValue = nameValue.trim();
              } else {
                const position = part.position || '';
                const side = part.side || '';
                let additionalInfo = '';
                if (position) additionalInfo += position;
                if (side) additionalInfo += (additionalInfo ? ' ' : '') + side;
                displayValue = (nameValue + (additionalInfo ? ' ' + additionalInfo : '')).trim();
              }
              break;
            case 'conditionAssessment':
              displayValue = translateConditionAssessment(part.conditionAssessment, true);
              break;
            case 'priceChangedAt':
              if (part.priceChangedAt) {
                const dateObj = new Date(part.priceChangedAt);
                const dateStr = dateObj.toLocaleDateString('uk-UA', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric'
                });
                const timeStr = dateObj.toLocaleTimeString('uk-UA', {
                  hour: '2-digit',
                  minute: '2-digit'
                });
                displayValue = { date: dateStr, time: timeStr };
              } else {
                displayValue = '';
              }
              break;
            default:
              displayValue = String(part[column.field as keyof Part] || '');
          }
        }

        // Спеціальний рендеринг для priceChangedAt (дата і час на різних рядках)
        if (column.field === 'priceChangedAt' && typeof displayValue === 'object' && displayValue !== null && 'date' in displayValue) {
          return (
            <Box sx={{ textAlign: 'left' }}>
              <Typography variant="body2" sx={{ fontSize: '0.875rem' }}>
                {displayValue.date}
              </Typography>
              <Typography variant="caption" sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
                {displayValue.time}
              </Typography>
            </Box>
          );
        }

        const displayValueStr = String(displayValue);
        return <CellText isEditable={true}>{displayValueStr}</CellText>;
      }
    }

    // Звичайний режим перегляду або неактивна комірка в режимі редагування
    let displayValue: string | number | { date: string; time: string } = hasLocalChange ? localChanges[partKey][column.field] : '';

    if (!hasLocalChange) {
      switch (column.field) {
        case 'position':
          displayValue = part.position || '';
          break;
        case 'side':
          displayValue = part.side || '';
          break;
        case 'availability':
          displayValue = String(part.availability?.free ?? 0);
          break;
        case 'price':
          displayValue = String(part.price ?? '');
          break;
        case 'brand':
          displayValue = isSimpleView ? `${part.brand} ${part.model} ${part.body}`.trim() : part.brand || '';
          break;
        case 'crossNumbers':
          displayValue = part.crossNumbers?.join(', ') || '';
          break;
        case 'name':
          const name = part.nameUa || part.name || '';
          displayValue = name && name.length > 0 ? name.charAt(0).toUpperCase() + name.slice(1) : '';
          break;
        case 'conditionAssessment':
          displayValue = translateConditionAssessment(part.conditionAssessment, true);
          break;
        case 'priceChangedAt':
          if (part.priceChangedAt) {
            const dateObj = new Date(part.priceChangedAt);
            const dateStr = dateObj.toLocaleDateString('uk-UA', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric'
            });
            const timeStr = dateObj.toLocaleTimeString('uk-UA', {
              hour: '2-digit',
              minute: '2-digit'
            });
            displayValue = { date: dateStr, time: timeStr };
          } else {
            displayValue = '';
          }
          break;
        default:
          displayValue = String(part[column.field as keyof Part] || '');
      }
    }

    // Спеціальний рендеринг для priceChangedAt (дата і час на різних рядках)
    if (column.field === 'priceChangedAt' && typeof displayValue === 'object' && displayValue !== null && 'date' in displayValue) {
      return (
        <Box sx={{ textAlign: 'left' }}>
          <Typography variant="body2" sx={{ fontSize: '0.875rem' }}>
            {displayValue.date}
          </Typography>
          <Typography variant="caption" sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
            {displayValue.time}
          </Typography>
        </Box>
      );
    }

    const displayValueStr = String(displayValue ?? '');

    if (column.field === 'donorNumber' && part.donorNumber) {
      return (
        <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
          <Typography
            variant="body2"
            onClick={(e) => {
              e.stopPropagation();
              if (e.ctrlKey || e.metaKey) {
                navigator.clipboard.writeText(part.donorNumber!).then(() => {
                  showNotification('Номер донора скопійовано!', 'success');
                });
              } else {
                router.push(`/catalog?donorNumber=${part.donorNumber}`);
              }
            }}
            sx={{
              color: 'primary.main',
              cursor: 'pointer',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              '&:hover': { color: 'primary.dark' },
            }}
            title="Клік - перейти до каталогу, Ctrl+Клік - скопіювати номер"
          >
            {displayValueStr}
          </Typography>
          {renderDonorInfoIcon(part.donorNumber)}
        </Box>
      );
    }
    
    if (column.field === 'availability') {
      return <CellText color={hasLocalChange ? 'warning.main' : 'inherit'}>{displayValueStr}</CellText>;
    }
    
    const TypographyWithTooltip = ({ children }: { children: React.ReactNode }) => {
      const [showTooltip, setShowTooltip] = useState(false);
      const textRef = useRef<HTMLElement>(null);

      const handleMouseEnter = () => {
        if (textRef.current) {
          const isOverflowing = textRef.current.scrollWidth > textRef.current.clientWidth;
          setShowTooltip(isOverflowing);
        }
      };

      const typographyElement = (
        <Typography 
          ref={textRef}
          variant="body2" 
          onMouseEnter={handleMouseEnter}
          onClick={(e) => {
            // У режимі редагування при кліку на комірку - активуємо її для редагування
            if (isEditMode && isCellEditable) {
              e.stopPropagation();
              setActiveCell({
                partId: part._id!,
                field: column.field
              });
              setActiveCellValue(displayValueStr);
              return;
            }
            // В режимі перегляду не зупиняємо подію, щоб клік на рядок відкривав діалог
          }}
          sx={{ 
            color: hasLocalChange ? 'warning.main' : 'inherit',
            fontStyle: hasLocalChange ? 'italic' : 'normal',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            width: '100%',
            maxWidth: 'none',
            minHeight: '1.5em',
            display: 'block',
            lineHeight: '1.5',
            // Стилі для режиму редагування - рамка тільки при hover
            ...(isEditMode && isCellEditable ? {
              borderRadius: '4px',
              padding: '7px 8px',
              minHeight: '34px',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
              border: '1px dashed transparent',
              transition: 'all 0.2s',
              '&:hover': {
                borderColor: 'text.primary',
                backgroundColor: 'action.hover'
              }
            } : {}),
          }}
        >
          {children}
        </Typography>
      );

      return showTooltip ? (
        <Tooltip title={displayValueStr} arrow placement="top">
          {typographyElement}
        </Tooltip>
      ) : typographyElement;
    };

    const handleClick = (e: React.MouseEvent) => {
      if (isEditMode && isCellEditable) {
        e.stopPropagation();
        setActiveCell({
          partId: part._id!,
          field: column.field
        });
        setActiveCellValue(displayValueStr);
      }
    };

    const isEditable = isEditMode && isCellEditable;

    return <CellText
      color={hasLocalChange ? 'warning.main' : 'inherit'}
      onClick={isEditable ? handleClick : undefined}
      isEditable={isEditable}
    >
      {displayValueStr}
    </CellText>;
  }, [isEditMode, localChanges, activeCell, activeCellValue, isSimpleView, handleRowClick, handleNumberClick, savePartField, setActiveCell, setActiveCellValue, setLocalChanges, nameEditorOptions]);

  let dateStr = '';
  if (lastUpdate) {
    dateStr = `Оновлено: ${formatDateTime(lastUpdate, {
      day: '2-digit', month: '2-digit', year: '2-digit',
      hour: '2-digit', minute: '2-digit'
    })}`;
  }

  // Якщо перевірка автентифікації ще триває, показуємо завантаження
  if (authLoading) {
    return (
      <Container maxWidth={false} sx={{ py: 2, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
        <CircularProgress />
      </Container>
    );
  }

  // Якщо користувач не авторизований, не рендеримо контент (редирект вже виконано в useEffect)
  if (!isAuthenticated) {
    return null;
  }

  return (
    <Container maxWidth={false} sx={{ py: 2 }}>
      {/* Панель прогресу синхронізації */}
      {isSyncing && syncProgress.message && (
        <Paper
          elevation={3}
          sx={{
            mb: 2,
            p: 2,
            bgcolor: 'info.light',
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            border: '1px solid',
            borderColor: 'info.main'
          }}
        >
          <CircularProgress size={24} />
          <Box sx={{ flex: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {syncProgress.message}
            </Typography>
            {syncProgress.total > 0 && (
              <Typography variant="caption" color="text.secondary">
                {syncProgress.processed} / {syncProgress.total} ({Math.round((syncProgress.processed / syncProgress.total) * 100)}%)
              </Typography>
            )}
            {syncProgress.elapsed > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                · {Math.floor(syncProgress.elapsed / 60)}:{(syncProgress.elapsed % 60).toString().padStart(2, '0')}
              </Typography>
            )}
          </Box>
          <Button
            size="small"
            variant="contained"
            color="error"
            onClick={handleCancelSync}
            sx={{
              minWidth: 100,
              fontWeight: 600
            }}
          >
            Скасувати
          </Button>
        </Paper>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexWrap: 'nowrap', gap: 2 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {/* Курс долара та дата */}
        <Box>
            <Chip
              label={rate ? `Курс $: ${rate.toFixed(2)}` : 'Курс $: ...'}
              sx={{ bgcolor: '#FFD600', color: '#333', fontWeight: 600, cursor: 'pointer' }}
              size="small"
              onClick={async () => {
                const today = new Date().toISOString().split('T')[0];
                try {
                  const res = await fetch(`/api/currency-rates?dateFrom=${today}T00:00:00.000Z&dateTo=${today}T23:59:59.999Z`);
                  if (res.ok) {
                    const data = await res.json();
                    setAllCurrencyRates(data.rates || []);
                    setCurrencyRatesDialogOpen(true);
                  }
                } catch (e) {
                  showNotification('Помилка завантаження курсів валют', 'error');
                }
              }}
            />
            {dateStr && (
              <Typography variant="caption" sx={{ color: '#555', display: 'block', mt: 0.5 }}>
                {dateStr}
              </Typography>
            )}
          </Box>
          
          {/* Пошук по каталогу та кнопка скинути фільтри (тільки для десктопу) */}
          {!isMobile && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TextField
                size="small"
                placeholder="Пошук"
                value={catalogTextSearch || ''}
                onChange={(e) => {
                  // Позначаємо, що це введення користувача
                  userInputRef.current = true;
                  setCatalogTextSearch(e.target.value);
                  setTimeout(() => {
                    userInputRef.current = false;
                  }, 1500);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCatalogTextSearchSubmit();
                  }
                }}
                InputLabelProps={{ shrink: false }}
                InputProps={{
                  endAdornment: (
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      {catalogTextSearch ? (
                        <IconButton
                          size="small"
                          onClick={() => {
                            userInputRef.current = true;
                            setCatalogTextSearch('');
                            setTimeout(() => {
                              userInputRef.current = false;
                            }, 1500);
                          }}
                          aria-label="Очистити пошук"
                        >
                          <ClearIcon fontSize="small" />
                        </IconButton>
                      ) : null}
                      <IconButton
                        size="small"
                        onClick={handleCatalogTextSearchSubmit}
                        aria-label="Виконати пошук"
                      >
                        <SearchIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  )
                }}
                sx={{
                  width: 260,
                  '& .MuiInputBase-input': {
                    color: 'text.secondary !important',
                    '&::placeholder': {
                      color: 'text.secondary',
                      opacity: 1
                    }
                  },
                  '& .MuiOutlinedInput-root': {
                    backgroundColor: 'background.paper'
                  }
                }}
              />
              <Button
                variant="outlined"
                size="small"
                onClick={handleClearAll}
                startIcon={<ClearIcon />}
                sx={{
                  color: 'primary.main',
                  borderColor: 'primary.main',
                  flexShrink: 0,
                  '&:hover': {
                    backgroundColor: 'primary.light',
                    color: 'white',
                    borderColor: 'primary.main'
                  }
                }}
              >
                Скинути фільтри
              </Button>
            </Box>
            )}
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Chip label={`Знайдено: ${totalCount}`} size="small" sx={{ bgcolor: 'orange', color: 'white', fontWeight: 600 }} />
              {isMobile && (
                <Tooltip title="Поділитися посиланням з фільтрами">
                  <IconButton
                    size="small"
                    onClick={async () => {
                      try {
                        const shareUrl = generateShareUrl(filters, universalNumberSearch, exactMatch, inStockOnly);
                        
                        // Спробуємо використати Web Share API, якщо доступний
                        if (navigator.share) {
                          try {
                            await navigator.share({
                              title: 'Запчастини',                              
                              url: shareUrl
                            });
                            showNotification('Посилання створено!', 'success');
                            return;
                          } catch (err: any) {
                            // Користувач скасував поділ або сталася помилка
                            if (err.name !== 'AbortError') {
                              // Якщо не скасування, копіюємо в буфер обміну
                              await navigator.clipboard.writeText(shareUrl);
                              showNotification('Посилання скопійовано в буфер обміну!', 'success');
                            }
                            return;
                          }
                        }
                        
                        // Якщо Web Share API недоступний, копіюємо в буфер обміну
                        await navigator.clipboard.writeText(shareUrl);
                        showNotification('Посилання скопійовано в буфер обміну!', 'success');
                      } catch (error) {
                        showNotification('Помилка при поділі посилання', 'error');
                      }
                    }}
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      backgroundColor: 'transparent'
                    }}
                    aria-label="Поділитися посиланням"
                  >
                    <ShareIcon />
                  </IconButton>
                </Tooltip>
              )}
              <IconButton 
                size="small"
                onClick={() => {
                  setIsSimpleView(!isSimpleView);
                  showNotification(!isSimpleView ? 'Увімкнено спрощений режим' : 'Увімкнено повний режим', 'info');
                }}
                color={isSimpleView ? 'primary' : 'default'}
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  backgroundColor: isSimpleView ? 'action.selected' : 'transparent'
                }}
                aria-label={isSimpleView ? 'Перемкнути на повний режим' : 'Перемкнути на спрощений режим'}
              >
                {isSimpleView ? <ViewModuleIcon /> : <ViewListIcon />}
              </IconButton>
            </Box>
            
              {/* Кнопки управління для десктопу */}
              {!isMobile && (
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  
                  {/* Кнопки переключення режимів */}
                  <Button
                  variant={!isEditMode ? "contained" : "outlined"}
                  size="small"
                  onClick={() => {
                    setActiveCell(null);
                    setActiveCellValue('');
                    setIsEditMode(false);
                  }}
                  sx={{
                    backgroundColor: !isEditMode ? 'primary.main' : 'transparent',
                    color: !isEditMode ? 'white' : 'primary.main',
                    fontWeight: !isEditMode ? 'bold' : 'normal'
                  }}
                >
                  Перегляд
                </Button>
                <Button
                  variant={isEditMode ? "contained" : "outlined"}
                  size="small"
                  onClick={() => {
                    if (userCanEditCatalog) {
                      setActiveCell(null);
                      setActiveCellValue('');
                      setIsEditMode(true);
                    }
                  }}
                  disabled={!userCanEditCatalog}
                  sx={{
                    backgroundColor: isEditMode ? 'primary.main' : 'transparent',
                    color: isEditMode ? 'white' : (userCanEditCatalog ? 'primary.main' : 'text.disabled'),
                    fontWeight: isEditMode ? 'bold' : 'normal',
                    position: 'relative'
                  }}
                  title={!userCanEditCatalog ? 'Зверніться до адміністратора для отримання дозволу на редагування каталогу' : ''}
                >
                  Редагувати
                  {!userCanEditCatalog && (
                    <Box
                      component="span"
                      sx={{
                        position: 'absolute',
                        top: -2,
                        right: -2,
                        width: 8,
                        height: 8,
                        bgcolor: 'warning.main',
                        borderRadius: '50%'
                      }}
                    />
                  )}
                </Button>

                {/* Кнопки синхронізації - тільки в режимі редагування */}
                {isEditMode && userCanEditCatalog && (
                  <>
                    <Tooltip title={syncSettings.sheetUrl ? "Синхронізувати зараз" : "Спочатку налаштуйте URL синхронізації"}>
                      <IconButton
                        onClick={() => handleManualSync()}
                        disabled={isSyncing}
                        size="small"
                        sx={{
                          ml: 1,
                          bgcolor: isSyncing ? 'action.disabledBackground' : (syncSettings.sheetUrl ? 'info.light' : 'action.disabledBackground'),
                          '&:hover': {
                            bgcolor: isSyncing ? 'action.disabledBackground' : (syncSettings.sheetUrl ? 'info.main' : 'action.disabledBackground'),
                          },
                        }}
                      >
                        {isSyncing ? (
                          <CircularProgress size={20} />
                        ) : (
                          <SyncIcon />
                        )}
                      </IconButton>
                    </Tooltip>

                    <Tooltip title="Налаштування синхронізації">
                      <IconButton
                        onClick={() => setSyncSettingsOpen(true)}
                        size="small"
                        sx={{
                          ml: 0.5,
                          bgcolor: 'secondary.light',
                          '&:hover': {
                            bgcolor: 'secondary.main',
                          },
                        }}
                      >
                        <SettingsIcon />
                      </IconButton>
                    </Tooltip>
                  </>
                )}
              </Box>
            )}
            
        </Box>
      </Box>

      {isMobile ? (
        <>
          <MobileFilters
            universalNumberSearch={universalNumberSearch}
            onUniversalNumberSearchChange={(value) => {
              // Скидаємо прапорець очищення фільтрів, оскільки користувач вводить нові дані
              localStorage.removeItem('catalogFiltersCleared');
              
              // Позначаємо, що це введення користувача
              userInputRef.current = true;
              setUniversalNumberSearch(value);
              
              // Оновлюємо URL
              const currentUrl = new URL(window.location.href);
              if (!value || value.trim() === '') {
                // Якщо поле очищено, видаляємо параметр search з URL
                if (currentUrl.searchParams.has('search')) {
                  currentUrl.searchParams.delete('search');
                  const newUrl = currentUrl.pathname + (currentUrl.search ? currentUrl.search : '');
                  router.replace(newUrl, { scroll: false });
                }
              } else {
                // Додаємо або оновлюємо параметр search в URL
                currentUrl.searchParams.set('search', value.trim());
                router.replace(currentUrl.pathname + currentUrl.search, { scroll: false });
              }
              
              // Скидаємо прапорець через затримку
              setTimeout(() => {
                userInputRef.current = false;
              }, 1500);
            }}
            filters={filters}
            onFilterChange={onFilterChange}
            onClearAll={handleClearAll}
            onMobileFilterOpen={() => setMobileFilterOpen(!mobileFilterOpen)}
            mobileFilterOpen={mobileFilterOpen}
            exactMatch={exactMatch}
            onExactMatchChange={(value) => {
              // Скидаємо прапорець очищення фільтрів, оскільки користувач змінює налаштування
              localStorage.removeItem('catalogFiltersCleared');
              
              setExactMatch(value);
              
              // Оновлюємо URL
              const currentUrl = new URL(window.location.href);
              if (value) {
                currentUrl.searchParams.set('exactMatch', 'true');
              } else {
                currentUrl.searchParams.delete('exactMatch');
              }
              router.replace(currentUrl.pathname + currentUrl.search, { scroll: false });
            }}
            inStockOnly={inStockOnly}
            onInStockOnlyChange={(value) => {
              // Скидаємо прапорець очищення фільтрів, оскільки користувач змінює налаштування
              localStorage.removeItem('catalogFiltersCleared');
              
              setInStockOnly(value);
              
              // Оновлюємо URL
              const currentUrl = new URL(window.location.href);
              if (value) {
                currentUrl.searchParams.set('inStockOnly', 'true');
              } else {
                currentUrl.searchParams.delete('inStockOnly');
              }
              router.replace(currentUrl.pathname + currentUrl.search, { scroll: false });
            }}
            showNotification={showNotification}
            catalogTextSearch={catalogTextSearch}
            onCatalogTextSearchChange={(value) => {
              // Позначаємо, що це введення користувача
              userInputRef.current = true;
              setCatalogTextSearch(value);
              setTimeout(() => {
                userInputRef.current = false;
              }, 1500);
            }}
            onCatalogTextSearchSubmit={handleCatalogTextSearchSubmit}
          />
          <Box
            sx={{
              position: 'relative',
              height: 'calc(100vh - 200px)',
              overflow: 'hidden'
            }}
          >
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                transform: mobileFilterOpen ? 'translateY(0)' : 'translateY(-100%)',
                backgroundColor: 'background.paper',
                zIndex: 1,
                borderRadius: '0 0 16px 16px',
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
                height: '320px', // Фіксована висота
                overflow: 'hidden',
                willChange: 'transform',
                transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
            >
              {renderMobileFilters()}
            </Box>
            <Box 
              ref={mobileContainerRef}
              onScroll={handleScroll} 
              sx={{ 
                height: '100%',
                overflow: 'auto',
                transform: mobileFilterOpen ? 'translateY(320px)' : 'translateY(0)',
                willChange: 'transform',
                transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
            >
            {isLoading && page === 0 ? (
              Array(10).fill(null).map((_, index) => (
                  <Card key={`mobile-loading-${index}`} sx={{ mb: 2, height: isSimpleView ? '100px' : '200px' }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', height: '100%', justifyContent: 'center' }}>
                      <CircularProgress size={24} sx={{ mr: 2 }} />
                      <Typography color="text.secondary">Завантаження...</Typography>
                    </Box>
                  </CardContent>
                </Card>
              ))
            ) : parts.length === 0 && !isLoading ? (
              <Box sx={{ 
                display: 'flex', 
                flexDirection: 'column', 
                alignItems: 'center', 
                justifyContent: 'center', 
                py: 8,
                textAlign: 'center'
              }}>
                <Typography variant="h6" color="text.secondary" sx={{ mb: 2 }}>
                  Нічого не знайдено
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Спробуйте змінити фільтри або пошуковий запит
                </Typography>
              </Box>
            ) : (
                parts.filter(part => part !== null).map((part, index) => (
                  <Card 
                    key={`mobile-part-${part!._id || `loading-${index}`}-${index}`}
                    sx={{ mb: isSimpleView ? 1 : 2, cursor: 'pointer' }}
                    onClick={(e) => handleRowClick(part!, e)}
                  >
                    {isSimpleView ? renderSimpleMobileCard(part!) : renderMobileCard(part!)}
                  </Card>
                ))
            )}
            {isLoading && page > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <CircularProgress size={24} sx={{ mr: 2 }} />
                <Typography color="text.secondary">Завантаження...</Typography>
              </Box>
            )}
            </Box>
          </Box>
        </>
      ) : (
        <CatalogDataTable
          parts={parts}
          totalCount={totalCount}
          isLoading={isLoading}
          page={page}
          columns={isSimpleView ? simpleColumns : columns}
          isEditMode={isEditMode}
          filters={filters}
          activeFilter={activeFilter}
          setActiveFilter={setActiveFilter}
          setActiveCell={setActiveCell}
          activeCell={activeCell}
          renderFilterComponent={renderFilterComponent}
          renderCell={renderCell}
          getRowStyle={getRowStyle}
          handleRowClick={handleRowClick}
          onVisibleRangeChange={(startIndex, stopIndex) => {
            const itemsPerPage = 20;
            const startPage = Math.floor(startIndex / itemsPerPage);
            const stopPage = Math.floor(stopIndex / itemsPerPage);

            for (let p = Math.max(0, startPage - 1); p <= Math.min(stopPage + 1, Math.floor(totalCount / itemsPerPage)); p++) {
              const isPageLoaded = loadedPagesRef.current.has(p);

              if (!isPageLoaded) {
                fetchParts(p, filters, debouncedUniversalNumberSearch, inStockOnly).catch(() => {});
              }
            }
          }}
          onScroll={handleScroll}
          scrollContainerRef={desktopContainerRef}
        />
      )}

      {renderSelectedPartsDialog()}
      {renderPartDialog()}
      {renderEditPartDialog()}
      {renderCompatibilityDialog()}

      {/* Модальне вікно налаштувань синхронізації */}
      <Dialog
        open={syncSettingsOpen}
        onClose={() => setSyncSettingsOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6" component="span">Налаштування синхронізації</Typography>
            <IconButton onClick={() => setSyncSettingsOpen(false)} size="small">
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={syncSettings.autoSyncEnabled}
                  onChange={(e) => setSyncSettings(prev => ({ ...prev, autoSyncEnabled: e.target.checked }))}
                />
              }
              label="Автоматична синхронізація"
            />

            <Box sx={{ mt: 3 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                URL Google Sheets (CSV) <span style={{ color: 'red' }}>*</span>
              </Typography>
              <TextField
                fullWidth
                value={syncSettings.sheetUrl}
                onChange={(e) => {
                  setSyncSettings(prev => ({ ...prev, sheetUrl: e.target.value }));
                }}
                placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
                helperText="Публічне посилання на Google Sheets з output=csv (обов'язкове поле)"
                error={!syncSettings.sheetUrl}
                required
              />
            </Box>

            <Box sx={{ mt: 3 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Інтервал синхронізації (хвилин)
              </Typography>
              <TextField
                type="number"
                fullWidth
                value={syncSettings.syncInterval}
                onChange={(e) => {
                  const value = parseInt(e.target.value) || 180;
                  setSyncSettings(prev => ({ ...prev, syncInterval: Math.min(Math.max(value, 1), 1440) }));
                }}
                inputProps={{ min: 1, max: 1440 }}
                helperText="Від 1 до 1440 хвилин (24 години)"
                disabled={!syncSettings.autoSyncEnabled}
              />
            </Box>

            {syncSettings.lastSyncAt && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Остання синхронізація: {formatDateTime(syncSettings.lastSyncAt.getTime(), {
                    day: '2-digit',
                    month: '2-digit',
                    year: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </Typography>
              </Box>
            )}

            {syncSettings.syncInProgress && (
              <Box sx={{ mt: 2 }}>
                <Alert severity="warning" sx={{ mb: 2 }}>
                  <Typography variant="body2">
                    Синхронізація зараз активна. Почата: {syncSettings.syncStartedAt ? new Date(syncSettings.syncStartedAt).toLocaleString('uk-UA') : 'невідомо'}
                  </Typography>
                </Alert>
                <Button
                  onClick={handleResetSyncFlag}
                  variant="outlined"
                  color="warning"
                  size="small"
                  fullWidth
                >
                  Скинути прапор синхронізації
                </Button>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSyncSettingsOpen(false)}>Скасувати</Button>
          <Button
            onClick={() => handleSaveSyncSettings({
              autoSyncEnabled: syncSettings.autoSyncEnabled,
              syncInterval: syncSettings.syncInterval,
              sheetUrl: syncSettings.sheetUrl
            })}
            variant="contained"
          >
            Зберегти
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог підтвердження зупинки активної синхронізації */}
      <Dialog
        open={syncConflictDialog.open}
        onClose={() => setSyncConflictDialog({ open: false, syncDuration: 0 })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Активна синхронізація
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body1" sx={{ mb: 2 }}>
              Синхронізація вже триває {syncConflictDialog.syncDuration} секунд.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Бажаєте зупинити поточну синхронізацію і запустити нову?
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSyncConflictDialog({ open: false, syncDuration: 0 })}>
            Скасувати
          </Button>
          <Button
            onClick={() => {
              setSyncConflictDialog({ open: false, syncDuration: 0 });
              handleManualSync(true);
            }}
            variant="contained"
            color="warning"
          >
            Зупинити і запустити нову
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог підтвердження скасування синхронізації */}
      <Dialog
        open={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Скасування синхронізації
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body1" sx={{ mb: 2 }}>
              Ви впевнені, що хочете скасувати синхронізацію?
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Це призведе до зупинки процесу на сервері.
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelDialogOpen(false)}>
            Ні, продовжити
          </Button>
          <Button
            onClick={async () => {
              setCancelDialogOpen(false);
              await handleResetSyncFlag();
            }}
            variant="contained"
            color="error"
          >
            Так, скасувати
          </Button>
        </DialogActions>
      </Dialog>

      <CarDetailsModal
        donorNumber={selectedDonorNumber}
        open={donorDialogOpen}
        onClose={() => {
          setDonorDialogOpen(false);
          setSelectedDonorNumber(null);
        }}
      />
      {error && (
        <Box sx={{ p: 2, textAlign: 'center' }}>
          <Typography color="error">{error}</Typography>
          <Button 
            variant="contained" 
            onClick={() => {
              setError(null);
              // Передаємо актуальні фільтри і тут
              fetchParts(page, filters, debouncedUniversalNumberSearch, inStockOnly);
            }}
            sx={{ mt: 1 }}
          >
            Спробувати знову
          </Button>
        </Box>
      )}
      
      <ScrollToTop scrollableContainerRef={activeContainerRef} />
      
      {/* Плаваюча кнопка для відмічених запчастин (тільки для мобільної версії) */}
      {isMobile && (() => {
        // Перевіряємо всі три списки на наявність відмічених запчастин
        const totalSelectedCount = ['list_1', 'list_2', 'list_3'].reduce((sum, listId) => {
          const group = partGroups[listId];
          return sum + (group ? group.parts.size : 0);
        }, 0);
        
        const currentGroup = partGroups[currentGroupId];
        const currentGroupSize = currentGroup ? currentGroup.parts.size : 0;
        
        // Отримуємо номер поточного списку (тільки для груп типу list_X)
        const currentListNumber = currentGroupId.startsWith('list_') 
          ? parseInt(currentGroupId.replace('list_', '')) 
          : NaN;
        
        // Сортуємо створені групи за порядком (тільки для груп типу list_X)
        const sortedCreatedGroups = Array.from(createdGroups).sort((a, b) => {
          if (!a.startsWith('list_') || !b.startsWith('list_')) {
            // Якщо одна з груп не list_X, сортуємо за назвою
            return a.localeCompare(b);
          }
          const numA = parseInt(a.replace('list_', ''));
          const numB = parseInt(b.replace('list_', ''));
          return numA - numB;
        });
        
        // Обробники для довгого натискання
        const handleLongPressStart = (e: React.MouseEvent<HTMLButtonElement> | React.TouchEvent<HTMLButtonElement>) => {
          const target = e.currentTarget;
          longPressTimerRef.current = setTimeout(() => {
            setListsPopoverAnchor(target);
          }, 500); // 500ms для довгого натискання
        };
        
        const handleLongPressEnd = () => {
          if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
          }
        };
        
        const handlePopoverClose = () => {
          setListsPopoverAnchor(null);
        };
        
        return (
          <>
            <Zoom in={totalSelectedCount > 0}>
              <Fab
                color="primary"
                size="small"
                aria-label="Відмічені запчастини"
                onClick={() => {
                  if (!listsPopoverOpen) {
                    setSelectedPartsDialogOpen(true);
                  }
                }}
                onMouseDown={handleLongPressStart}
                onMouseUp={handleLongPressEnd}
                onMouseLeave={handleLongPressEnd}
                onTouchStart={handleLongPressStart}
                onTouchEnd={handleLongPressEnd}
                sx={{
                  position: 'fixed',
                  bottom: 80,
                  right: 16,
                  zIndex: 1000,
                  boxShadow: 3,
                  opacity: totalSelectedCount > 0 ? 0.9 : 0,
                  width: 40,
                  height: 40,
                  minHeight: 40
                }}
              >
                <Badge 
                  badgeContent={currentGroupSize > 0 ? currentGroupSize : undefined} 
                  color="error"
                  sx={{
                    '& .MuiBadge-badge': {
                      right: -10,
                      top: 0
                    }
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: '1.1rem',
                      fontWeight: 'bold',
                      color: 'primary.contrastText'
                    }}
                  >
                    {!isNaN(currentListNumber) ? currentListNumber : '✓'}
                  </Typography>
                </Badge>
              </Fab>
            </Zoom>
            
            {/* Popover для перемикання списків */}
            <Popover
              open={listsPopoverOpen}
              anchorEl={listsPopoverAnchor}
              onClose={handlePopoverClose}
              anchorOrigin={{
                vertical: 'top',
                horizontal: 'right'
              }}
              transformOrigin={{
                vertical: 'bottom',
                horizontal: 'right'
              }}
              sx={{
                '& .MuiPopover-paper': {
                  minWidth: 80,
                  mt: -0.5,
                  ml: -0.5,
                  backgroundColor: 'transparent',
                  boxShadow: 'none',
                  border: 'none',
                  background: 'transparent',
                  overflow: 'visible'
                }
              }}
            >
              <Box sx={{ p: 0.5, display: 'flex', flexDirection: 'column', gap: 0.5, overflow: 'visible' }}>
                {['list_1', 'list_2', 'list_3'].map((listId) => {
                  const group = partGroups[listId];
                  const isActive = currentGroupId === listId;
                  const count = group ? group.parts.size : 0;
                  const index = parseInt(listId.replace('list_', '')) - 1;
                  const isCreated = createdGroups.has(listId);
                  
                  return (
                    <Box key={listId} sx={{ position: 'relative', overflow: 'visible' }}>
                      <Tooltip title={`Список ${index + 1}${count > 0 ? ` (${count})` : isCreated ? '' : ' - створити'}`}>
                        <Badge 
                          badgeContent={count > 0 ? count : undefined} 
                          color="error"
                          sx={{
                            '& .MuiBadge-badge': {
                              right: 0,
                              top: 0
                            }
                          }}
                        >
                          <IconButton
                            onClick={() => {
                              // Якщо список не створений, додаємо його до createdGroups
                              if (!isCreated) {
                                setCreatedGroups(prev => {
                                  const newSet = new Set(prev);
                                  newSet.add(listId);
                                  return newSet;
                                });
                              }
                              switchGroup(listId);
                              handlePopoverClose();
                            }}
                            size="small"
                            sx={{
                              width: 36,
                              height: 36,
                              border: isActive ? 2 : 1,
                              borderColor: isActive ? 'primary.main' : isCreated ? 'divider' : 'action.disabled',
                              backgroundColor: isActive ? 'primary.light' : isCreated ? 'transparent' : 'action.disabledBackground',
                              color: isActive ? 'primary.contrastText' : isCreated ? 'text.primary' : 'action.disabled',
                              fontWeight: 'bold',
                              fontSize: '0.9rem',
                              opacity: isCreated ? 1 : 0.6,
                              '&:hover': {
                                backgroundColor: isActive ? 'primary.main' : isCreated ? 'action.hover' : 'action.hover',
                                opacity: 1
                              }
                            }}
                          >
                            {index + 1}
                          </IconButton>
                        </Badge>
                      </Tooltip>
                    </Box>
                  );
                })}
              </Box>
            </Popover>
          </>
        );
      })()}

      {/* Модальне вікно з курсами валют */}
      <Dialog
        open={currencyRatesDialogOpen}
        onClose={() => setCurrencyRatesDialogOpen(false)}
        maxWidth={isMobile ? false : 'sm'}
        fullWidth={isMobile}
        PaperProps={{
          sx: {
            borderRadius: 2,
            ...(isMobile && { width: '90%', maxWidth: '90%' })
          }
        }}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 2 }}>
          <Typography variant="body1" sx={{ fontWeight: 600, fontSize: '1.25rem' }}>
            Курси валют на {new Date().toLocaleDateString('uk-UA')}
          </Typography>
          <IconButton
            onClick={() => setCurrencyRatesDialogOpen(false)}
            sx={{ position: 'absolute', right: 8, top: 8 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          {allCurrencyRates.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
              Немає курсів валют на сьогодні
            </Typography>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Валюта</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Купівля</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Продаж</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {allCurrencyRates
                    .sort((a, b) => {
                      const order = ['USD', 'EUR', 'EUR/USD'];
                      return order.indexOf(a.currency) - order.indexOf(b.currency);
                    })
                    .map((rate) => (
                      <TableRow key={rate._id}>
                        <TableCell sx={{ fontWeight: 500 }}>{rate.currency}</TableCell>
                        <TableCell>{rate.buyRate.toFixed(2)}</TableCell>
                        <TableCell>{rate.sellRate.toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DialogContent>
      </Dialog>
    </Container>
  );
};

export default function CatalogPage() {

  return (
    <ErrorBoundary>
      <Suspense fallback={
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }} suppressHydrationWarning>
          <CircularProgress />
        </Box>
      }>
        <CatalogPageContent />
      </Suspense>
    </ErrorBoundary>
  );
}
