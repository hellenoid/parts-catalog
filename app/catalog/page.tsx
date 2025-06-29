'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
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
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import CloseIcon from '@mui/icons-material/Close';
import TuneIcon from '@mui/icons-material/Tune';
import SearchIcon from '@mui/icons-material/Search';
import AddBrandForm from '../components/AddBrandForm';
import AddPartForm from '../components/AddPartForm';
import ProductImageGallery from '../components/ImageGallery';
import ImageWithFallback from '../components/ImageWithFallback';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ScrollToTop from '../components/ScrollToTop';

interface Part {
  _id: string;
  itemNumber: string;
  name: string;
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
  marking: string | null;
  images: string[];
  availability: {
    free: number;
    reserved: number;
    expected: number;
  };
  createdAt: string;
  updatedAt: string;
}

interface Filters {
  name: string;
  brand: string;
  model: string;
  year: string;
  condition: string;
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
  color: string;
  donorNumber: string;
}

const initialFilters: Filters = {
  name: '',
  brand: '',
  model: '',
  year: '',
  condition: '',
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
  color: '',
  donorNumber: ''
};

// Функція для нормалізації номерів (видалення дефісів)
const normalizeNumber = (number: string) => number.replace(/-/g, '');

const columns = [
  { field: 'itemNumber', label: 'Номер', minWidth: 100 },
  { field: 'name', label: 'Назва', minWidth: 200 },
  { field: 'brand', label: 'Марка', minWidth: 100 },
  { field: 'model', label: 'Модель', minWidth: 100 },
  { field: 'body', label: 'Кузов', minWidth: 100 },
  { field: 'equipment', label: 'Комплектація', minWidth: 150 },
  { field: 'engine', label: 'Двигун', minWidth: 100 },
  { field: 'year', label: 'Рік', minWidth: 80 },
  { field: 'position', label: 'Сторона монтажу', minWidth: 120 },
  { field: 'donorNumber', label: 'Номер донора', minWidth: 120 },
  { field: 'price', label: 'Ціна', minWidth: 100 },
  { field: 'supply', label: 'Поставка', minWidth: 100 },
  { field: 'color', label: 'Колір', minWidth: 100 },
  { field: 'manufacturerNumber', label: 'Номер виробника', minWidth: 150 },
  { field: 'crossNumbers', label: 'Крос-номери', minWidth: 150 },
  { field: 'availability', label: 'Кількість', minWidth: 100 },
  { field: 'manufacturer', label: 'Виробник', minWidth: 120 },
  { field: 'condition', label: 'Стан', minWidth: 100 },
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
        label={label}
        fullWidth
        variant="outlined"
      />
    )}
  />
);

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
    if (!response.ok) throw new Error('Помилка завантаження даних');
    const data = await response.json();
    return data.values || [];
  } catch (error) {
    console.error(`Помилка отримання унікальних значень для ${field}:`, error);
    return [];
  }
};

// Оновлюємо функції для отримання унікальних значень
const fetchAllNameOptions = async (currentFilters: Filters) => {
  return fetchUniqueValues('name', currentFilters);
};

const fetchAllColorOptions = async (currentFilters: Filters) => {
  return fetchUniqueValues('color', currentFilters);
};

const fetchAllBrandOptions = async (currentFilters: Filters) => {
  return fetchUniqueValues('brand', currentFilters);
};

const fetchAllModelOptions = async (currentFilters: Filters) => {
  return fetchUniqueValues('model', currentFilters);
};

const fetchAllBodyOptions = async (currentFilters: Filters) => {
  return fetchUniqueValues('body', currentFilters);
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
}> = ({
  universalNumberSearch,
  onUniversalNumberSearchChange,
  filters,
  onFilterChange,
  onClearAll,
  onMobileFilterOpen,
  mobileFilterOpen,
  exactMatch,
  onExactMatchChange
}) => (
  <Box sx={{ mb: 2 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
      <TextField
        fullWidth
        size="small"
        placeholder="Номер запчастини"
        value={universalNumberSearch || ''}
        onChange={(e) => onUniversalNumberSearchChange(e.target.value)}
        sx={{ flexGrow: 1 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
          endAdornment: universalNumberSearch ? (
            <InputAdornment position="end">
              <IconButton
                edge="end"
                size="small"
                onClick={() => onUniversalNumberSearchChange('')}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : null,
        }}
      />
      <FormControlLabel
        control={
          <Switch
            checked={exactMatch}
            onChange={(e) => onExactMatchChange(e.target.checked)}
            size="small"
          />
        }
        label="Повний збіг"
        sx={{ mr: 0, ml: 'auto', whiteSpace: 'nowrap', '& .MuiTypography-root': { fontSize: '0.8rem' } }}
      />
    </Box>
    <Box sx={{ display: 'flex', gap: 1 }}>
        <Button
          variant="outlined"
          size="small"
          onClick={onMobileFilterOpen}
          sx={{
            backgroundColor: mobileFilterOpen ? 'action.selected' : 'transparent'
          }}
        >
          {mobileFilterOpen ? 'Згорнути' : 'Фільтри'}
        </Button>
        <Button
          variant="outlined"
          size="small"
          color="secondary"
          onClick={onClearAll}
          sx={{
            minWidth: 'auto',
            whiteSpace: 'nowrap',
            backgroundColor: 'transparent'
          }}
        >
          Очистити
        </Button>
        <TextField
          size="small"
          label="Номер товару"
          value={filters.itemNumber || ''}
          onChange={(e) => onFilterChange('itemNumber', e.target.value)}
          variant="outlined"
          sx={{ flexGrow: 1 }}
          InputProps={{
            endAdornment: filters.itemNumber ? (
              <InputAdornment position="end">
                <IconButton
                  edge="end"
                  size="small"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onFilterChange('itemNumber', '');
                  }}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          }}
        />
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

// Компонент для фільтра
const Filter: React.FC<FilterProps> = ({ field, label, value, onChange, onClear }) => (
  <TextField
    size="small"
    value={value}
    onChange={(e) => onChange(e.target.value)}
    label={label}
    variant="outlined"
    fullWidth
    sx={{
      '& .MuiOutlinedInput-root': {
        backgroundColor: 'background.paper',
      },
    }}
    InputProps={{
      startAdornment: value ? (
        <InputAdornment position="start">
          <IconButton 
            size="small" 
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onClear();
            }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </InputAdornment>
      ) : null,
    }}
  />
);

const CatalogPageContent = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [selectedPart, setSelectedPart] = useState<Part | null>(null);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [parts, setParts] = useState<Part[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [filterAnchorEl, setFilterAnchorEl] = useState<null | HTMLElement>(null);
  const [activeFilter, setActiveFilter] = useState<keyof Filters | null>(null);
  const [filterSearchValue, setFilterSearchValue] = useState('');
  const [filteredValues, setFilteredValues] = useState<string[]>([]);
  const [brandOptions, setBrandOptions] = useState<string[]>([]);
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [universalNumberSearch, setUniversalNumberSearch] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [exactMatch, setExactMatch] = useState(false);
  const [nameOptions, setNameOptions] = useState<string[]>([]);
  const [colorOptions, setColorOptions] = useState<string[]>([]);
  const [bodyOptions, setBodyOptions] = useState<string[]>([]);
  const [rate, setRate] = useState<number | null>(null);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const donorNumberFromQuery = searchParams.get('donorNumber');

  // Рефи для скрол-контейнерів
  const mobileContainerRef = useRef<HTMLDivElement>(null);
  const desktopContainerRef = useRef<HTMLDivElement>(null);
  const activeContainerRef = isMobile ? mobileContainerRef : desktopContainerRef;

  useEffect(() => {
    async function fetchRate() {
      try {
        const res = await fetch('/api/dollar-rate');
        const data = await res.json();
        setRate(data.rate);
        setLastUpdate(data.lastUpdate);
      } catch (e) {
        setRate(null);
        setLastUpdate(null);
      }
    }
    fetchRate();
  }, []);

  // Ефект для ручного керування фільтрами (коли НЕМАЄ номера донора в URL)
  useEffect(() => {
    const isDonorMode = !!searchParams.get('donorNumber');
    if (isDonorMode) {
      // В "режимі донора" цей ефект не працює. Головний — ефект, що слідкує за URL.
      return;
    }
    
    fetchParts(0, filters, universalNumberSearch);
    setPage(0);
  }, [filters, universalNumberSearch, exactMatch]);

  // Ефект, що реагує на URL як на головне джерело істини
  useEffect(() => {
    const donorNumber = searchParams.get('donorNumber');

    if (donorNumber) {
      // "Режим донора": URL є головним. Примусово оновлюємо стан.
      const newFilters = { ...initialFilters, donorNumber };
      setFilters(newFilters);
      setUniversalNumberSearch('');
      setParts([]);
      setPage(0);
      setHasMore(true);
      
      // І негайно завантажуємо дані на основі URL.
      fetchParts(0, newFilters, '');

      // Очищуємо localStorage від попередньої ручної сесії.
      localStorage.removeItem('catalogFilters');
      localStorage.removeItem('universalNumberSearch');
    } else {
      // "Ручний режим": номера донора немає. Завантажуємо стан з localStorage.
      // Подальше завантаження даних ініціює інший useEffect, що слідкує за filters.
      const savedFilters = localStorage.getItem('catalogFilters');
      if (savedFilters) {
        try {
          setFilters(JSON.parse(savedFilters));
        } catch (e) {
          localStorage.removeItem('catalogFilters');
        }
      } else {
        setFilters(initialFilters);
      }
      const savedUniversalSearch = localStorage.getItem('universalNumberSearch');
      if (savedUniversalSearch && savedUniversalSearch !== 'null') {
        setUniversalNumberSearch(savedUniversalSearch);
      } else {
        setUniversalNumberSearch('');
      }
    }
  }, [searchParams]);

  // Оновлюємо опції при монтуванні компонента та при зміні фільтрів
  useEffect(() => {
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
    };
    
    updateOptions();
    fetchParts(0, filters, universalNumberSearch);
  }, [filters, universalNumberSearch, exactMatch]);

  // Оновлюємо мобільну версію фільтрів
  const renderMobileFilters = () => (
    <Box sx={{ p: 2 }}>
      <Box 
        sx={{ 
          display: 'flex', 
          flexDirection: 'column', 
          gap: 2,
          maxHeight: '180px',
          overflowY: 'auto',
          pr: 1,
          '&::-webkit-scrollbar': {
            width: '4px',
          },
          '&::-webkit-scrollbar-track': {
            backgroundColor: 'rgba(0,0,0,0.1)',
            borderRadius: '2px'
          },
          '&::-webkit-scrollbar-thumb': {
            backgroundColor: 'rgba(0,0,0,0.2)',
            borderRadius: '2px'
          }
        }}
      >
        <Autocomplete
          freeSolo
          options={nameOptions}
          value={filters.name}
          id={`filter-autocomplete-name`}
      onChange={(_, newValue) => {
            onFilterChange('name', newValue || '');
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('name', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Назва"
              fullWidth
              variant="outlined"
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllNameOptions(filters).then(setNameOptions);
          }}
        />
        <Autocomplete
          freeSolo
          options={brandOptions}
          value={filters.brand}
          id={`filter-autocomplete-brand`}
          onChange={(_, newValue) => {
            onFilterChange('brand', newValue || '');
            if (!newValue) {
              // Очищаємо модель при зміні марки
              onFilterChange('model', '');
            }
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('brand', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Марка"
              fullWidth
              variant="outlined"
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
        <Autocomplete
          freeSolo
          options={modelOptions}
          value={filters.model}
          id={`filter-autocomplete-model`}
          onChange={(_, newValue) => {
            onFilterChange('model', newValue || '');
            if (!newValue) {
              // Очищаємо марку при зміні моделі
              onFilterChange('brand', '');
            }
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('model', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Модель"
              fullWidth
              variant="outlined"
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
        <Autocomplete
          freeSolo
          options={bodyOptions}
          value={filters.body}
          id={`filter-autocomplete-body`}
          onChange={(_, newValue) => {
            onFilterChange('body', newValue || '');
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('body', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Кузов"
              fullWidth
              variant="outlined"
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
        <Autocomplete
          freeSolo
          options={colorOptions}
          value={filters.color}
          id={`filter-autocomplete-color`}
          onChange={(_, newValue) => {
            onFilterChange('color', newValue || '');
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('color', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Колір"
              fullWidth
              variant="outlined"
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
        {/* Решта полів */}
        {columns.filter(col => !['itemNumber', 'name', 'brand', 'model', 'body', 'color'].includes(col.field)).map((column) => (
          <TextField
            key={`filter-${column.field}`}
            fullWidth
            size="small"
            label={column.label}
            value={filters[column.field as FilterField] || ''}
            onChange={(e) => onFilterChange(column.field as FilterField, e.target.value)}
            variant="outlined"
            InputProps={{
              endAdornment: filters[column.field as FilterField] ? (
                <InputAdornment position="end">
                  <IconButton
                    edge="end"
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation();
                      onFilterChange(column.field as FilterField, '');
                    }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
          />
        ))}
      </Box>
    </Box>
  );

  // Оновлюємо десктопну версію Autocomplete
  const renderFilterComponent = (column: typeof columns[number]) => {
    if (column.field === 'brand') {
      return (
        <Autocomplete
          freeSolo
          options={brandOptions}
          value={filters.brand}
          id={`filter-autocomplete-brand`}
          onChange={(_, newValue) => {
            onFilterChange('brand', newValue || '');
            if (!newValue) {
          // Очищаємо модель при зміні марки
          onFilterChange('model', '');
        }
      }}
          onInputChange={(_, newValue) => {
            onFilterChange('brand', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Марка"
              fullWidth
              variant="outlined"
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
      return (
        <Autocomplete
          freeSolo
          options={modelOptions}
          value={filters.model}
          id={`filter-autocomplete-model`}
          onChange={(_, newValue) => {
            onFilterChange('model', newValue || '');
            if (!newValue) {
              // Очищаємо марку при зміні моделі
              onFilterChange('brand', '');
            }
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('model', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Модель"
              fullWidth
              variant="outlined"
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
      return (
        <Autocomplete
          freeSolo
          options={nameOptions}
          value={filters.name}
          id={`filter-autocomplete-name`}
          onChange={(_, newValue) => {
            onFilterChange('name', newValue || '');
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('name', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Назва"
              fullWidth
              variant="outlined"
            />
          )}
          ListboxProps={{
            style: {
              maxHeight: '200px'
            }
          }}
          onOpen={() => {
            fetchAllNameOptions(filters).then(setNameOptions);
          }}
        />
      );
    } else if (column.field === 'color') {
      return (
        <Autocomplete
          freeSolo
          options={colorOptions}
          value={filters.color}
          id={`filter-autocomplete-color`}
          onChange={(_, newValue) => {
            onFilterChange('color', newValue || '');
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('color', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Колір"
              fullWidth
              variant="outlined"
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
      return (
        <Autocomplete
          freeSolo
          options={bodyOptions}
          value={filters.body}
          id={`filter-autocomplete-body`}
          onChange={(_, newValue) => {
            onFilterChange('body', newValue || '');
          }}
          onInputChange={(_, newValue) => {
            onFilterChange('body', newValue);
          }}
          filterOptions={(options, state) => {
            const inputValue = state.inputValue.toLowerCase();
            return options.filter(option => 
              option.toLowerCase().includes(inputValue)
            ).sort((a, b) => {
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
              label="Кузов"
              fullWidth
              variant="outlined"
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
    } else {
      return (
        <Filter
          field={column.field as FilterField}
          label={column.label}
          value={filters[column.field as FilterField]}
          onChange={(value) => onFilterChange(column.field as FilterField, value)}
          onClear={() => onFilterChange(column.field as FilterField, '')}
        />
  );
    }
  };
  
  const fetchParts = async (
    pageNum: number = 0,
    currentFilters: Filters,
    currentUniversalSearch: string
  ) => {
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
      
      // Оновлюємо параметри пагінації
      const limit = 20;
      const skip = pageNum * limit;
      queryParams.append('skip', skip.toString());
      queryParams.append('limit', limit.toString());

      const response = await fetch(`/api/parts?${queryParams}`);
      
      if (!response.ok) {
        throw new Error('Помилка завантаження даних');
      }
      
      const data = await response.json();
      
      if (pageNum === 0) {
        setParts(data.parts);
      } else {
        setParts(prev => [...prev, ...data.parts]);
      }
      
      setHasMore(data.parts.length === limit);
      setTotalCount(data.total);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Невідома помилка');
    } finally {
      setIsLoading(false);
    }
  };

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight * 1.5 && !loading && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      // Передаємо актуальні фільтри і при довантаженні
      fetchParts(nextPage, filters, universalNumberSearch);
    }
  };

  // Типізовані функції для обробки фільтрів
  const onFilterChange = (field: FilterField, value: string) => {
    const newFilters = { ...filters };
    if (field === 'itemNumber') {
      newFilters[field] = value.replace(/\D/g, '');
    } else {
      newFilters[field] = value;
    }
    if (field === 'brand' && !value) {
      newFilters.model = '';
    }
    setFilters(newFilters);
    setPage(0);
  };

  const handleRowClick = (part: Part) => {
    setSelectedPart(part);
  };

  const handleCloseDialog = () => {
    setSelectedPart(null);
  };

  const renderPartDialog = () => (
    <Dialog
      open={!!selectedPart}
      onClose={handleCloseDialog}
      maxWidth="md"
      fullWidth
    >
      {selectedPart && (
        <>
          <DialogTitle>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography component="div" variant="h5" sx={{ fontWeight: 700, fontSize: { xs: '1.2rem', sm: '1.5rem' } }}>
                {selectedPart.name}
                {(selectedPart.position || selectedPart.side) && (
                  <Typography component="span" color="text.secondary" sx={{ fontWeight: 600, fontSize: { xs: '1rem', sm: '1.2rem' } }}>
                    {' '}({[selectedPart.position, selectedPart.side].filter(Boolean).join(' ')})
                  </Typography>
                )}
              </Typography>
              <IconButton onClick={handleCloseDialog} size="small">
                <CloseIcon />
              </IconButton>
            </Box>
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6} sx={{ width: '100%', height: 'auto' }}>
                {selectedPart.images && selectedPart.images.length > 0 ? (
                  <ProductImageGallery 
                    images={selectedPart.images} 
                    itemNumber={selectedPart.itemNumber}
                    manufacturerNumber={selectedPart.manufacturerNumber || ''}
                  />
                ) : (
                  <Box sx={{ 
                    width: '100%', 
                    height: 200, 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    bgcolor: 'grey.100',
                    borderRadius: 1
                  }}>
                    <Typography color="text.secondary">
                      Зображення відсутні
                    </Typography>
                  </Box>
                )}
              </Grid>
              <Grid item xs={12} md={6}>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Номер товару
                  </Typography>
                  <Typography variant="body1">
                    <Box component="span" sx={{ color: 'error.main', fontWeight: 'bold', mr: 1 }}>#</Box>
                    <Box component="span" sx={{ color: 'error.main', fontWeight: 'bold' }}>{selectedPart.itemNumber}</Box>
                  </Typography>
                  {selectedPart.manufacturerNumber && (
                    <Box sx={{ mt: 2 }}>
                      <Typography variant="body2" color="text.secondary">
                        Номер запчастини:
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {selectedPart.manufacturerNumber}
                      </Typography>
                    </Box>
                  )}
                  {selectedPart.crossNumbers && selectedPart.crossNumbers.length > 0 && (
                    <Box sx={{ mt: 2 }}>
                      <Typography variant="body2" color="text.secondary">
                        Крос-номери:
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {selectedPart.crossNumbers.join(', ')}
                      </Typography>
                    </Box>
                  )}
                </Box>
                {selectedPart.manufacturer && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Виробник
                    </Typography>
                    <Typography variant="body1">{selectedPart.manufacturer}</Typography>
                  </Box>
                )}
                {selectedPart.supply && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Поставка
                        </Typography>
                        <Typography variant="body1">{selectedPart.supply}</Typography>
                    </Box>
                )}
                {(selectedPart.position || selectedPart.side) && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Сторона монтажу
                        </Typography>
                        <Typography variant="body1">
                        {[selectedPart.position, selectedPart.side].filter(Boolean).join(' ')}
                        </Typography>
                    </Box>
                )}
                {(selectedPart.brand || selectedPart.model || selectedPart.year) && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Автомобіль
                        </Typography>
                        <Typography variant="body1">
                        {[selectedPart.brand, selectedPart.model, selectedPart.year].filter(Boolean).join(' ')}
                        </Typography>
                    </Box>
                )}
                {selectedPart.body && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Модель кузова
                        </Typography>
                        <Typography variant="body1">{selectedPart.body}</Typography>
                    </Box>
                )}
                {selectedPart.engine && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Двигун
                        </Typography>
                        <Typography variant="body1">{selectedPart.engine}</Typography>
                    </Box>
                )}
                {selectedPart.equipment && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Комплектація
                        </Typography>
                        <Typography variant="body1">{selectedPart.equipment}</Typography>
                    </Box>
                )}
                {selectedPart.donorNumber && (
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary">
                        Номер донора
                        </Typography>
                        <Typography variant="body1">
                        {selectedPart.donorNumber}
                        </Typography>
                    </Box>
                )}
                {selectedPart.color && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Колір: {selectedPart.color}
                    </Typography>
                  </Box>
                )}
                {selectedPart.comment && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Коментар
                    </Typography>
                    <Typography variant="body1">{selectedPart.comment}</Typography>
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
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Наявність
                  </Typography>
                  <Typography variant="body1">
                    <Box component="span" sx={{ color: 'success.main', fontWeight: 'bold' }}>
                      {selectedPart.availability?.free ?? 0} шт.
                    </Box>
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 3 }}>
                  <Chip 
                    label={`$${selectedPart.price}`}
                    color="primary"
                    size="medium"
                  />
                  <GrnPrice price={selectedPart.price} rate={rate} size="medium" />
                </Box>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 1 }}>
                  {selectedPart.condition && (
                    <Chip 
                      label={selectedPart.condition}
                      color="secondary"
                      size="medium"
                    />
                  )}
                  {selectedPart.supply && (
                    <Chip 
                      label={selectedPart.supply}
                      variant="outlined"
                      size="medium"
                    />
                  )}
                </Box>
              </Grid>
            </Grid>
          </DialogContent>
        </>
      )}
    </Dialog>
  );

  const renderMobileCard = (part: Part) => {
    return (
      <CardContent>
        <Grid container spacing={2}>
          {part.images && part.images.length > 0 && (
            <Grid item xs={4}>
              <ImageWithFallback
                src={part.images[0]}
                alt={part.name}
                sx={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  borderRadius: 1,
                  maxHeight: '120px'
                }}
              />
            </Grid>
          )}
          <Grid item xs={part.images && part.images.length > 0 ? 8 : 12}>
            <Grid container spacing={1}>
              <Grid item xs={12}>
                <Typography variant="subtitle1" component="div" sx={{ fontWeight: 'bold' }}>
                  {part.name}
                  {(part.position || part.side) && (
                    <Typography component="span" color="text.secondary" sx={{ fontWeight: 'bold' }}>
                      {' '}({[part.position, part.side].filter(Boolean).join(' ')})
                    </Typography>
                  )}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2" color="text.secondary">
                <Box component="span" sx={{ color: 'red', fontWeight: 'bold', mr: 1 }}>#</Box>
                <Box component="span" sx={{ color: 'red', fontWeight: 'bold' }}>{part.itemNumber}</Box>
                </Typography>
              </Grid>
              {part.manufacturerNumber && (
                <Grid item xs={12}>
                  <Typography variant="body2" color="text.secondary">
                  Номер запчастини: {part.manufacturerNumber}
                  </Typography>
                </Grid>
              )}
              {part.crossNumbers && part.crossNumbers.length > 0 && (
                <Grid item xs={12}>
                  <Typography variant="body2" color="text.secondary">
                  Крос-номери: {part.crossNumbers.join(', ')}
                  </Typography>
                </Grid>
              )}
              {(part.brand || part.model || part.body) && (
                <Grid item xs={12}>
                    <Typography variant="body2">
                    {[part.brand, part.model, part.body].filter(Boolean).join(' ')}
                    </Typography>
                </Grid>
              )}
              {(part.year || part.engine) && (
                <Grid item xs={12}>
                    <Typography variant="body2">
                    {[part.year, part.engine].filter(Boolean).join(' ')}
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
                    <Typography variant="body2">
                    Донор: {part.donorNumber}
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
              <Grid item xs={12}>
                <Typography variant="body2">
                  <Box component="span" sx={{ color: 'success.main', fontWeight: 'bold' }}>
                    Наявність: {part.availability?.free ?? 0}
                  </Box>
                </Typography>
              </Grid>
              <Grid item xs={12} sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 1 }}>
                <Chip 
                  label={`$${part.price}`}
                  color="primary"
                  size="small"
                />
                <GrnPrice price={part.price} rate={rate} size="small" />
              </Grid>
              <Grid item xs={12} sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 1 }}>
                {part.condition && (
                  <Chip 
                    label={part.condition}
                    color="secondary"
                    size="small"
                  />
                )}
                {part.supply && (
                  <Chip 
                    label={part.supply}
                    variant="outlined"
                    size="small"
                  />
                )}
              </Grid>
            </Grid>
          </Grid>
        </Grid>
      </CardContent>
    );
  };

  // Додаю компонент для гривневої ціни
  function GrnPrice({ price, rate, size }: { price: number; rate: number | null; size: 'small' | 'medium' }) {
    if (!rate) return null;
    const grn = Math.ceil((rate + 0.5) * price / 10) * 10;
    return (
      <Chip
        label={`${grn} грн`}
        color="success"
        size={size}
        sx={{ border: '2px solid #4caf50', fontWeight: 600 }}
      />
    );
  }

  // Зберігаємо фільтри при їх зміні
  useEffect(() => {
    localStorage.setItem('catalogFilters', JSON.stringify(filters));
  }, [filters]);

  useEffect(() => {
    localStorage.setItem('universalNumberSearch', universalNumberSearch || '');
  }, [universalNumberSearch]);

  const handleNumberClick = (value: string, field: keyof Filters) => (event: React.MouseEvent) => {
    event.stopPropagation();
    handleCloseDialog(); // Закриваємо діалог деталей
    setFilters(initialFilters); // Очищаємо всі фільтри
    if (field === 'manufacturerNumber') {
      setUniversalNumberSearch(value);
    } else if (field === 'crossNumbers') {
      setUniversalNumberSearch(value);
    } else if (field === 'itemNumber') {
      setUniversalNumberSearch(value);
    }
    fetchParts(0, filters, universalNumberSearch);
  };

  const handleDonorClick = (donorNumber: string) => (event: React.MouseEvent) => {
    event.stopPropagation();
    handleCloseDialog(); // Закриваємо діалог деталей
    setFilters(initialFilters); // Очищаємо всі фільтри
    setFilters(prev => ({
      ...prev,
      donorNumber: donorNumber
    }));
    setUniversalNumberSearch('');
    fetchParts(0, filters, universalNumberSearch);
  };

  const handleClearAll = () => {
    // Повністю очищуємо всі фільтри і стан
    setFilters(initialFilters);
    setUniversalNumberSearch('');
    setPage(0);
    setParts([]);
    localStorage.removeItem('catalogFilters');
    localStorage.removeItem('universalNumberSearch');
    setMobileFilterOpen(false);
    
    // Якщо ми прийшли з каталогу авто, додатково перенаправляємо на чистий URL
    if (donorNumberFromQuery) {
      router.push('/catalog', { scroll: false });
    }
  };

  let dateStr = '';
  if (lastUpdate) {
    const date = new Date(lastUpdate);
    dateStr = `Оновлено: ${date.toLocaleString('uk-UA', {
      day: '2-digit', month: '2-digit', year: '2-digit',
      hour: '2-digit', minute: '2-digit'
    })}`;
  }

  return (
    <Container maxWidth={false} sx={{ py: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexWrap: 'nowrap', gap: 2 }}>
        <Box>
            <Chip label={rate ? `Курс $: ${rate}` : 'Курс $: ...'} sx={{ bgcolor: '#FFD600', color: '#333', fontWeight: 600 }} size="small" />
            {dateStr && (
              <Typography variant="caption" sx={{ color: '#555', display: 'block', mt: 0.5 }}>
                {dateStr}
              </Typography>
            )}
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1 }}>
            <Chip label={`Знайдено: ${totalCount}`} size="small" sx={{ bgcolor: 'orange', color: 'white', fontWeight: 600 }} />
            {donorNumberFromQuery && (
              <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => router.back()} size="small">
                Повернутись
              </Button>
            )}
        </Box>
      </Box>

      {isMobile ? (
        <>
          <MobileFilters
            universalNumberSearch={universalNumberSearch}
            onUniversalNumberSearchChange={(value) => setUniversalNumberSearch(value)}
            filters={filters}
            onFilterChange={onFilterChange}
            onClearAll={handleClearAll}
            onMobileFilterOpen={() => setMobileFilterOpen(!mobileFilterOpen)}
            mobileFilterOpen={mobileFilterOpen}
            exactMatch={exactMatch}
            onExactMatchChange={(value) => setExactMatch(value)}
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
                maxHeight: '215px',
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
                transform: mobileFilterOpen ? 'translateY(215px)' : 'translateY(0)',
                willChange: 'transform',
                transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
            >
            {isLoading && page === 0 ? (
              Array(10).fill(null).map((_, index) => (
                  <Card key={`mobile-loading-${index}`} sx={{ mb: 2, height: '200px' }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', height: '100%', justifyContent: 'center' }}>
                      <Typography color="text.secondary">Завантаження...</Typography>
                    </Box>
                  </CardContent>
                </Card>
              ))
            ) : (
                parts.map((part, index) => (
                  <Card 
                    key={`mobile-part-${part._id || `loading-${index}`}-${index}`}
                    sx={{ mb: 2, cursor: 'pointer' }}
                    onClick={() => handleRowClick(part)}
                  >
                    {renderMobileCard(part)}
                  </Card>
                ))
            )}
            {isLoading && page > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <Typography color="text.secondary">Завантаження...</Typography>
              </Box>
            )}
            </Box>
          </Box>
        </>
      ) : (
        <>
        <Paper sx={{ width: '100%', overflow: 'hidden' }}>
          <TableContainer 
            ref={desktopContainerRef}
            sx={{ maxHeight: 'calc(100vh - 150px)' }}
            onScroll={handleScroll}
          >
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  {columns.map(column => (
                    <TableCell key={`header-${column.field}`} sx={{ minWidth: column.minWidth, p: 1 }}>
                      {renderFilterComponent(column)}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {(isLoading && page === 0 ? Array(25).fill({}) : parts)
                  .map((part, index) => (
                    <TableRow 
                      key={`row-${part._id || `loading-${index}`}-${index}`}
                      hover
                      onClick={() => part._id && handleRowClick(part)}
                      sx={{
                        '&:nth-of-type(odd)': {
                          backgroundColor: theme.palette.background.default,
                        },
                        '&:hover': {
                          backgroundColor: `${theme.palette.action.hover} !important`,
                        cursor: 'pointer'
                        },
                        cursor: part._id ? 'pointer' : 'default'
                      }}
                    >
                      {columns.map((column, colIndex) => (
                        <TableCell 
                          key={`cell-${part._id || `loading-${index}`}-${column.field}-${colIndex}`} 
                          sx={{ 
                            p: 1,
                            backgroundColor: 'transparent',
                            '&:hover': {
                              backgroundColor: 'transparent'
                            }
                          }}
                        >
                          {isLoading && page === 0 ? (
                            <Skeleton animation="wave" />
                          ) : (
                            column.field === 'position' 
                            ? `${part.position || ''} ${part.side || ''}`
                            : column.field === 'availability'
                              ? (
                                <Typography variant="body2" sx={{ color: 'success.main', fontWeight: 'bold' }}>
                                  {part.availability?.free ?? 0}
                                </Typography>
                              )
                              : column.field === 'crossNumbers'
                                ? part.crossNumbers?.join(', ')
                                  : part[column.field as keyof Part]
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
            {isLoading && page > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <Typography color="text.secondary">Завантаження...</Typography>
              </Box>
            )}
          </TableContainer>
        </Paper>
        </>
      )}

      {renderPartDialog()}
      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}>
          <CircularProgress />
        </Box>
      )}
      {error && (
        <Box sx={{ p: 2, textAlign: 'center' }}>
          <Typography color="error">{error}</Typography>
          <Button 
            variant="contained" 
            onClick={() => {
              setError(null);
              // Передаємо актуальні фільтри і тут
              fetchParts(page, filters, universalNumberSearch);
            }}
            sx={{ mt: 1 }}
          >
            Спробувати знову
          </Button>
        </Box>
      )}
      <ScrollToTop scrollableContainerRef={activeContainerRef} />
    </Container>
  );
}

export default function CatalogPage() {
  return (
    <Suspense fallback={<Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}><CircularProgress /></Box>}>
      <CatalogPageContent />
    </Suspense>
  );
}
