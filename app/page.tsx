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
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import CloseIcon from '@mui/icons-material/Close';
import TuneIcon from '@mui/icons-material/Tune';
import SearchIcon from '@mui/icons-material/Search';
import AddBrandForm from '../components/AddBrandForm';
import AddPartForm from '../components/AddPartForm';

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

// Компонент для фільтра
const Filter: React.FC<FilterProps> = ({ field, label, value, onChange, onClear }) => (
  <TextField
    size="small"
    value={value}
    onChange={(e) => onChange(e.target.value)}
    placeholder={label}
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
          <IconButton size="small" onClick={onClear}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </InputAdornment>
      ) : null,
    }}
  />
);

// Компонент для меню фільтра
const FilterMenu: React.FC<FilterMenuProps> = ({
  anchorEl,
  field,
  onClose,
  onSelect,
  values,
  searchValue,
  onSearchChange,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  return (
    <Menu
      anchorEl={anchorEl}
      open={Boolean(anchorEl)}
      onClose={onClose}
      PaperProps={{
        sx: { 
          width: isMobile ? '100%' : 250,
          maxHeight: isMobile ? 'calc(100vh - 100px)' : 400,
          position: isMobile ? 'fixed' : 'absolute',
          bottom: isMobile ? 0 : 'auto',
          left: isMobile ? '0 !important' : 'auto',
          right: isMobile ? '0 !important' : 'auto',
          maxWidth: '100%',
        },
      }}
      transformOrigin={{ horizontal: 'center', vertical: 'bottom' }}
      anchorOrigin={{ horizontal: 'center', vertical: 'bottom' }}
    >
      <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="subtitle1" sx={{ mb: 1 }}>
          {columns.find(col => col.field === field)?.label || 'Фільтр'}
        </Typography>
        <TextField
          size="small"
          fullWidth
          placeholder="Пошук..."
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          autoFocus
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
        />
      </Box>
      <Box sx={{ maxHeight: isMobile ? 'calc(100vh - 200px)' : '300px', overflow: 'auto' }}>
        {values.map((value) => (
          <MenuItem 
            key={value} 
            onClick={() => onSelect(value)}
            sx={{ 
              py: 1.5,
              borderBottom: '1px solid',
              borderColor: 'divider',
              '&:last-child': {
                borderBottom: 'none'
              }
            }}
          >
            {value}
          </MenuItem>
        ))}
        {values.length === 0 && (
          <Box sx={{ p: 2, textAlign: 'center' }}>
            <Typography color="text.secondary">
              Немає доступних значень
            </Typography>
          </Box>
        )}
      </Box>
    </Menu>
  );
};

// Компонент для мобільних фільтрів
const MobileFilters: React.FC<{
  numberSearch: string;
  onNumberSearchChange: (value: string) => void;
  filters: Filters;
  onFilterChange: (field: FilterField, value: string) => void;
  onClearAll: () => void;
  onMobileFilterOpen: () => void;
}> = ({
  numberSearch,
  onNumberSearchChange,
  filters,
  onFilterChange,
  onClearAll,
  onMobileFilterOpen,
}) => (
  <Box sx={{ mb: 2 }}>
    <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
      <TextField
        fullWidth
        size="small"
        placeholder="OE номер"
        value={numberSearch}
        onChange={(e) => onNumberSearchChange(e.target.value)}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
        }}
      />
      <Button
        variant="outlined"
        size="small"
        onClick={onClearAll}
        sx={{ minWidth: 'auto', whiteSpace: 'nowrap', color: 'red', borderColor: 'red' }}
      >
        Очистити все
      </Button>
      <Button
        variant="outlined"
        size="small"
        onClick={onMobileFilterOpen}
      >
        Фільтри
      </Button>
    </Box>
    {Object.entries(filters).some(([_, value]) => value) && (
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
        {Object.entries(filters).map(([key, value]) => 
          value ? (
            <Chip
              key={key}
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

export default function CatalogPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [selectedPart, setSelectedPart] = useState<Part | null>(null);
  const [filters, setFilters] = useState<Filters>(() => {
    if (typeof window !== 'undefined') {
      const savedFilters = localStorage.getItem('catalogFilters');
      return savedFilters ? JSON.parse(savedFilters) : initialFilters;
    }
    return initialFilters;
  });
  const [parts, setParts] = useState<Part[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [filterAnchorEl, setFilterAnchorEl] = useState<null | HTMLElement>(null);
  const [activeFilter, setActiveFilter] = useState<keyof Filters | null>(null);
  const [filterSearchValue, setFilterSearchValue] = useState('');
  const [filteredValues, setFilteredValues] = useState<string[]>([]);
  const [numberSearch, setNumberSearch] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('numberSearch') || '';
    }
    return '';
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  
  const fetchParts = async (pageNum: number = 0) => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      
      // Додаємо всі активні фільтри
      Object.entries(filters).forEach(([key, value]) => {
        if (value) queryParams.append(key, value);
      });
      
      // Додаємо пошук по номеру
      if (numberSearch) {
        queryParams.append('numberSearch', numberSearch);
      }
      
      queryParams.append('page', pageNum.toString());
      queryParams.append('limit', '20');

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
      
      setHasMore(data.parts.length === 20);
      setTotalCount(data.total);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Невідома помилка');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchParts(0);
    setPage(0);
  }, [filters, numberSearch]);

  useEffect(() => {
    const loadFilteredValues = async () => {
      if (activeFilter) {
        const values = await getFilteredUniqueValues(activeFilter);
        setFilteredValues(values);
      }
    };
    loadFilteredValues();
  }, [activeFilter, filterSearchValue]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight * 1.5 && !loading && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchParts(nextPage);
    }
  };

  // Типізовані функції для обробки фільтрів
  const handleFilterChange = (field: FilterField) => (value: string) => {
    setFilters(prev => ({ ...prev, [field]: value }));
    setPage(0);
    fetchParts(0);
  };

  const handleClearFilter = (field: FilterField) => {
    setFilters(prev => ({ ...prev, [field]: '' }));
    setPage(0);
    fetchParts(0);
  };

  const handleRowClick = (part: Part) => {
    setSelectedPart(part);
  };

  const handleCloseDialog = () => {
    setSelectedPart(null);
  };

  const filteredParts = parts.filter((part: Part) => {
    // Мобільний універсальний пошук (тільки локально)
    if (isMobile && numberSearch.trim()) {
      const search = numberSearch.trim().toLowerCase();
      const normalizedSearch = search.replace(/-/g, '');
      const manufacturerNumber = String(part.manufacturerNumber || '').toLowerCase();
      const normalizedManufacturer = manufacturerNumber.replace(/-/g, '');
      
      const manufacturerMatch = normalizedManufacturer.includes(normalizedSearch);
      const crossMatch = Array.isArray(part.crossNumbers)
        ? part.crossNumbers.some(num => 
            num.toLowerCase().replace(/-/g, '').includes(normalizedSearch)
          )
        : false;
      
      if (!manufacturerMatch && !crossMatch) return false;
    }

    // Далі стандартна перевірка по іншим фільтрам
    return Object.keys(filters).every(key => {
      const filterValue = filters[key as keyof Filters].toLowerCase().trim();
      if (!filterValue) return true;
      
      const isExactMatch = filterValue.startsWith('"') && filterValue.endsWith('"');
      const searchValue = isExactMatch ? filterValue.slice(1, -1) : filterValue;
      
      if (key === 'manufacturerNumber') {
        const normalizedFilter = searchValue.replace(/-/g, '');
        const normalizedPart = String(part.manufacturerNumber || '').toLowerCase().replace(/-/g, '');
        return normalizedPart.includes(normalizedFilter);
      }
      
      if (key === 'crossNumbers') {
        if (!Array.isArray(part.crossNumbers)) return false;
        const normalizedFilter = searchValue.replace(/-/g, '');
        return part.crossNumbers.some(num => 
          num.toLowerCase().replace(/-/g, '').includes(normalizedFilter)
        );
      }

      if (key === 'itemNumber') {
        const itemNumber = String(part.itemNumber || '').toLowerCase();
        return isExactMatch || filterValue.startsWith('"') 
          ? itemNumber === searchValue
          : itemNumber.includes(searchValue);
      }
      if (key === 'position') {
        const posStr = `${part.position || ''} ${part.side || ''}`.toLowerCase();
        return isExactMatch ? posStr === searchValue : posStr.includes(searchValue);
      }
      let partValue = '';
      partValue = String(part[key as keyof Part] || '').toLowerCase();
      return isExactMatch ? partValue === searchValue : partValue.includes(searchValue);
    });
  });

  const renderColumnHeader = (column: typeof columns[number]) => (
    <TableCell key={column.field} sx={{ minWidth: column.minWidth, p: 1 }}>
      <Typography variant="subtitle2">{column.label}</Typography>
    </TableCell>
  );

  const renderFilterRow = (column: typeof columns[number]) => (
    <TableCell key={column.field} sx={{ minWidth: column.minWidth, p: 1 }}>
      <Filter
        field={column.field as FilterField}
        label={column.label}
        value={filters[column.field as FilterField]}
        onChange={handleFilterChange(column.field as FilterField)}
        onClear={() => handleClearFilter(column.field as FilterField)}
      />
    </TableCell>
  );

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
            <Box display="flex" justifyContent="space-between" alignItems="center">
              <Box>
                <Typography variant="h6" component="span">
                  {selectedPart.name}
                </Typography>
                {(selectedPart.position || selectedPart.side) && (
                  <Typography component="span" color="text.secondary" sx={{ fontWeight: 'bold' }}>
                    {' '}({[selectedPart.position, selectedPart.side].filter(Boolean).join(' ')})
                  </Typography>
                )}
              </Box>
              <IconButton onClick={handleCloseDialog} size="small">
                <CloseIcon />
              </IconButton>
            </Box>
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                {selectedPart.images && selectedPart.images.length > 0 && (
                  <ImageList cols={1} gap={8}>
                    {selectedPart.images.map((image, index) => (
                      <ImageListItem key={index}>
                        <img
                          src={image}
                          alt={`${selectedPart.name} - фото ${index + 1}`}
                          loading="lazy"
                          style={{ width: '100%', height: 'auto' }}
                        />
                      </ImageListItem>
                    ))}
                  </ImageList>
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
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Поставка
                  </Typography>
                  <Typography variant="body1">{selectedPart.supply || 'Не вказано'}</Typography>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Сторона монтажу
                  </Typography>
                  <Typography variant="body1">
                    {[selectedPart.position, selectedPart.side].filter(Boolean).join(' ')}
                  </Typography>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Автомобіль
                  </Typography>
                  <Typography variant="body1">
                    {selectedPart.brand} {selectedPart.model} {selectedPart.year}
                  </Typography>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Модель кузова
                  </Typography>
                  <Typography variant="body1">{selectedPart.body}</Typography>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Двигун
                  </Typography>
                  <Typography variant="body1">{selectedPart.engine}</Typography>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Комплектація
                  </Typography>
                  <Typography variant="body1">{selectedPart.equipment}</Typography>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Номер донора
                  </Typography>
                  <Typography variant="body1">
                    {selectedPart.donorNumber}
                  </Typography>
                </Box>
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
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 3 }}>
                  <Chip 
                    label={`$${selectedPart.price}`}
                    color="primary"
                    size="medium"
                  />
                  <GrnPrice price={selectedPart.price} size="medium" />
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

  const renderMobileCard = (part: Part) => (
    <Card 
      key={part._id} 
      sx={{ mb: 2, cursor: 'pointer' }}
      onClick={() => handleRowClick(part)}
    >
      <CardContent>
        <Grid container spacing={2}>
          {part.images && part.images.length > 0 && (
            <Grid item xs={4}>
              <Box
                component="img"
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
                    Номер запчастини:
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {part.manufacturerNumber}
                  </Typography>
                </Grid>
              )}
              {part.crossNumbers && part.crossNumbers.length > 0 && (
                <Grid item xs={12}>
                  <Typography variant="body2" color="text.secondary">
                    Крос-номери:
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {part.crossNumbers.join(', ')}
                  </Typography>
                </Grid>
              )}
              <Grid item xs={12}>
                <Typography variant="body2">
                  {part.brand} {part.model} {part.body}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2">
                  {part.year} {part.engine}
                </Typography>
              </Grid>
              {part.manufacturer && (
                <Grid item xs={12}>
                  <Typography variant="body2">
                    Виробник: {part.manufacturer}
                  </Typography>
                </Grid>
              )}
              <Grid item xs={12}>
                <Typography variant="body2">
                  Донор: {part.donorNumber}
                </Typography>
              </Grid>
              <Grid item xs={12} sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 1 }}>
                <Chip 
                  label={`$${part.price}`}
                  color="primary"
                  size="small"
                />
                <GrnPrice price={part.price} size="small" />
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
    </Card>
  );

  // Отримання унікальних значень для фільтрів з сервера
  const getUniqueValues = async (field: keyof Filters): Promise<string[]> => {
    try {
      const queryParams = new URLSearchParams();
      queryParams.append('field', field);
      
      // Додаємо поточні фільтри, крім того, для якого отримуємо унікальні значення
      Object.entries(filters).forEach(([key, value]) => {
        if (value && key !== field) {
          queryParams.append(key, value);
        }
      });
      
      const response = await fetch(`/api/parts/unique-values?${queryParams.toString()}`);
      if (response.ok) {
        const data = await response.json();
        return data.values;
      }
      return [];
    } catch (error) {
      console.error('Помилка при отриманні унікальних значень:', error);
      return [];
    }
  };

  // Фільтрація унікальних значень на основі пошуку
  const getFilteredUniqueValues = async (field: keyof Filters | null): Promise<string[]> => {
    if (!field) return [];
    const uniqueValues = await getUniqueValues(field);
    if (!filterSearchValue) return uniqueValues;
    return uniqueValues.filter(value => 
      value.toLowerCase().includes(filterSearchValue.toLowerCase())
    );
  };

  const handleFilterValueSelect = async (value: string) => {
    if (activeFilter) {
      setFilters(prev => ({
        ...prev,
        [activeFilter]: value
      }));
      handleFilterClose();
      // Оновлюємо дані з урахуванням нового фільтра
      await fetchParts(0);
    }
  };

  const handleFilterClose = () => {
    setFilterAnchorEl(null);
    setActiveFilter(null);
    setFilterSearchValue('');
  };

  const clearAllFilters = () => {
    setFilters(initialFilters);
    setNumberSearch('');
    setPage(0);
    localStorage.removeItem('catalogFilters');
    localStorage.removeItem('numberSearch');
    fetchParts(0);
  };

  // Додаю компонент для гривневої ціни
  function GrnPrice({ price, size }: { price: number; size: 'small' | 'medium' }) {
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
    localStorage.setItem('numberSearch', numberSearch);
  }, [numberSearch]);

  const handleNumberClick = (value: string, field: keyof Filters) => (event: React.MouseEvent) => {
    event.stopPropagation();
    handleCloseDialog(); // Закриваємо діалог деталей
    setFilters(initialFilters); // Очищаємо всі фільтри
    if (field === 'manufacturerNumber') {
      setNumberSearch(value);
    } else if (field === 'crossNumbers') {
      setNumberSearch(value);
    } else if (field === 'itemNumber') {
      setNumberSearch(value);
    }
    fetchParts(0);
  };

  const handleDonorClick = (donorNumber: string) => (event: React.MouseEvent) => {
    event.stopPropagation();
    handleCloseDialog(); // Закриваємо діалог деталей
    setFilters(initialFilters); // Очищаємо всі фільтри
    setFilters(prev => ({
      ...prev,
      donorNumber: donorNumber
    }));
    setNumberSearch('');
    fetchParts(0);
  };

  const normalizeSearchValue = (value: string) => {
    return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  };

  const createPartialMatchRegex = (value: string) => {
    return new RegExp(value.replace(/[-\s]/g, '[-\\s]*'), 'i');
  };

  return (
    <Container maxWidth={false} sx={{ py: 4, position: 'relative' }}>
      <DollarRateWidget />
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1">
          Каталог запчастин
        </Typography>
      </Box>

      {isMobile ? (
        <>
          <MobileFilters
            numberSearch={numberSearch}
            onNumberSearchChange={(value) => setNumberSearch(value)}
            filters={filters}
            onFilterChange={handleFilterChange}
            onClearAll={clearAllFilters}
            onMobileFilterOpen={() => setMobileFilterOpen(true)}
          />
          <Box onScroll={handleScroll} sx={{ height: 'calc(100vh - 200px)', overflow: 'auto' }}>
            {isLoading && page === 0 ? (
              Array(10).fill(null).map((_, index) => (
                <Card key={index} sx={{ mb: 2, height: '200px' }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', height: '100%', justifyContent: 'center' }}>
                      <Typography color="text.secondary">Завантаження...</Typography>
                    </Box>
                  </CardContent>
                </Card>
              ))
            ) : (
              filteredParts.map(part => renderMobileCard(part))
            )}
            {isLoading && page > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <Typography color="text.secondary">Завантаження...</Typography>
              </Box>
            )}
          </Box>

          <Dialog 
            open={mobileFilterOpen} 
            onClose={() => setMobileFilterOpen(false)} 
            fullScreen
          >
            <DialogTitle sx={{ px: 2, py: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="h6">Фільтри</Typography>
              <IconButton edge="end" onClick={() => setMobileFilterOpen(false)}>
                <CloseIcon />
              </IconButton>
            </DialogTitle>
            <DialogContent sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {columns.map((column) => (
                  <TextField
                    key={column.field}
                    fullWidth
                    size="small"
                    label={column.label}
                    value={filters[column.field as FilterField] || ''}
                    onChange={(e) => handleFilterChange(column.field as FilterField)(e.target.value)}
                    variant="outlined"
                  />
                ))}
                <Button
                  variant="outlined"
                  color="secondary"
                  onClick={() => {
                    clearAllFilters();
                    setMobileFilterOpen(false);
                  }}
                  sx={{ mt: 2 }}
                >
                  Очистити фільтри
                </Button>
              </Box>
            </DialogContent>
          </Dialog>
        </>
      ) : (
        <Paper sx={{ width: '100%', overflow: 'hidden' }}>
          <TableContainer 
            sx={{ maxHeight: 'calc(100vh - 100px)' }}
            onScroll={handleScroll}
          >
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  {columns.map(column => (
                    <TableCell key={column.field} sx={{ minWidth: column.minWidth, p: 1 }}>
                      <Filter
                        field={column.field as FilterField}
                        label={column.label}
                        value={filters[column.field as FilterField]}
                        onChange={handleFilterChange(column.field as FilterField)}
                        onClear={() => handleClearFilter(column.field as FilterField)}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {(isLoading && page === 0 ? Array(25).fill({}) : filteredParts)
                  .map((part, index) => (
                    <TableRow 
                      key={part._id || index}
                      hover
                      onClick={() => part._id && handleRowClick(part)}
                      sx={{
                        '&:nth-of-type(odd)': {
                          backgroundColor: theme.palette.action.hover,
                        },
                        cursor: 'pointer'
                      }}
                    >
                      {columns.map(column => (
                        <TableCell key={column.field} sx={{ p: 1 }}>
                          {column.field === 'position' 
                            ? `${part.position || ''} ${part.side || ''}`
                            : column.field === 'availability'
                              ? `${part.availability?.free ?? 0}`
                              : column.field === 'crossNumbers'
                                ? part.crossNumbers?.join(', ')
                                : part[column.field as keyof Part]}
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
      )}

      <FilterMenu
        anchorEl={filterAnchorEl}
        field={activeFilter}
        onClose={handleFilterClose}
        onSelect={handleFilterValueSelect}
        values={filteredValues}
        searchValue={filterSearchValue}
        onSearchChange={setFilterSearchValue}
      />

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
              fetchParts(page);
            }}
            sx={{ mt: 1 }}
          >
            Спробувати знову
          </Button>
        </Box>
      )}
    </Container>
  );
} 
