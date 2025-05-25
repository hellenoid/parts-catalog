'use client';

import { useState, useEffect } from 'react';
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
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import CloseIcon from '@mui/icons-material/Close';
import TuneIcon from '@mui/icons-material/Tune';
import SearchIcon from '@mui/icons-material/Search';
import AddBrandForm from '../components/AddBrandForm';
import AddPartForm from '../components/AddPartForm';
import ProductImageGallery from '../components/ImageGallery';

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
  position: ''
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
  { field: 'availability', label: 'Наявність', minWidth: 100 },
  { field: 'manufacturer', label: 'Виробник', minWidth: 120 },
  { field: 'condition', label: 'Стан', minWidth: 100 },
] as const;

// Додаю компонент для курсу долара
function DollarRateWidget() {
  const [rate, setRate] = useState<number | null>(null);

  useEffect(() => {
    async function fetchRate() {
      try {
        const res = await fetch('/api/dollar-rate');
        const data = await res.json();
        setRate(data.rate);
      } catch (e) {
        setRate(null);
      }
    }
    fetchRate();
  }, []);

  return (
    <Box sx={{ position: 'absolute', top: 8, left: 16, fontSize: 12 }}>
      <Chip label={rate ? `Курс $: ${rate}` : 'Курс $: ...'} sx={{ bgcolor: '#FFD600', color: '#333', fontWeight: 600 }} size="small" />
    </Box>
  );
}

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

// Додаємо функцію для отримання унікальних назв
const fetchAllNameOptions = async () => {
  try {
    const queryParams = new URLSearchParams();
    queryParams.append('field', 'name');
    const response = await fetch(`/api/parts/unique-values?${queryParams}`);
    if (!response.ok) throw new Error('Помилка завантаження даних');
    const data = await response.json();
    return data.values || [];
  } catch (error) {
    console.error('Помилка отримання унікальних назв:', error);
    return [];
  }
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
}> = ({
  universalNumberSearch,
  onUniversalNumberSearchChange,
  filters,
  onFilterChange,
  onClearAll,
  onMobileFilterOpen,
  mobileFilterOpen
}) => (
  <Box sx={{ mb: 2 }}>
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
      <TextField
        fullWidth
        size="small"
        placeholder="Номер запчастини"
        value={universalNumberSearch}
        onChange={(e) => onUniversalNumberSearchChange(e.target.value)}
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
          label="Номер"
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

export default function CatalogPage() {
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
  const [nameOptions, setNameOptions] = useState<string[]>([]);
  
  // Завантажуємо збережені фільтри після монтування компонента
  useEffect(() => {
    const savedFilters = localStorage.getItem('catalogFilters');
    if (savedFilters) {
      setFilters(JSON.parse(savedFilters));
    }
    
    const savedUniversalNumberSearch = localStorage.getItem('universalNumberSearch');
    if (savedUniversalNumberSearch) {
      setUniversalNumberSearch(savedUniversalNumberSearch);
    }
  }, []);

  // Оновлена функція для отримання унікальних значень
  const fetchFieldOptions = async (field: 'brand' | 'model', search?: string) => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append('field', field);
      
      // Додаємо пошуковий запит з точним співпадінням
      if (search) {
        queryParams.append('search', search);
        queryParams.append('exact', 'true');
      }
      
      // Додаємо залежні фільтри
      if (field === 'model' && filters.brand) {
        queryParams.append('brand', filters.brand);
      }
      
      const response = await fetch(`/api/parts/unique-values?${queryParams}`);
      if (!response.ok) throw new Error('Помилка завантаження даних');
      
      const data = await response.json();
      
      // Сортуємо результати за релевантністю
      if (search && field === 'model') {
        return (data.values || []).sort((a: string, b: string) => {
          const aLower = a.toLowerCase();
          const bLower = b.toLowerCase();
          const searchLower = search.toLowerCase();
          
          // Точні збіги мають найвищий пріоритет
          if (aLower === searchLower) return -1;
          if (bLower === searchLower) return 1;
          
          // Потім йдуть збіги на початку слова
          const aStartsWith = aLower.startsWith(searchLower);
          const bStartsWith = bLower.startsWith(searchLower);
          if (aStartsWith && !bStartsWith) return -1;
          if (!aStartsWith && bStartsWith) return 1;
          
          // Потім за алфавітом
          return aLower.localeCompare(bLower);
        });
      }
      
      return data.values || [];
    } catch (error) {
      console.error(`Помилка отримання значень для ${field}:`, error);
      return [];
    }
  };

  // Оновлюємо опції при монтуванні компонента та при зміні марки (якщо це впливає на назви)
  useEffect(() => {
    const updateOptions = async () => {
      const brands = await fetchFieldOptions('brand');
      setBrandOptions(brands);
      
      if (filters.brand) {
        const models = await fetchFieldOptions('model');
        setModelOptions(models);
      } else {
        setModelOptions([]);
      }

      // Завантажуємо всі унікальні назви при монтуванні
      const names = await fetchAllNameOptions();
      setNameOptions(names);
    };
    
    updateOptions();
    
    // Завантажуємо всі унікальні назви при кожному рендері, якщо вони ще не завантажені
    // Це може бути неефективно для дуже великих списків
    if (nameOptions.length === 0) {
      fetchAllNameOptions().then(setNameOptions);
    }

  }, [filters.brand]); // Залежність від filters.brand, якщо моделі залежать від марки

  // Оновлюємо мобільну версію фільтрів
  const renderMobileFilters = () => (
    <Box sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, gap: 1 }}>
      </Box>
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
              
