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
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import CloseIcon from '@mui/icons-material/Close';
import TuneIcon from '@mui/icons-material/Tune';
import SearchIcon from '@mui/icons-material/Search';
import AddBrandForm from '../components/AddBrandForm';
import AddPartForm from '../components/AddPartForm';

interface Part {
  _id: string;
  partNumber: string;
  name: string;
  brand: string;
  model: string;
  body?: string;
  equipment?: string;
  engine?: string;
  year?: string;
  position?: {
    frontRear?: string;
    leftRight?: string;
  };
  donorNumber?: string;
  price: number;
  delivery?: string;
  color?: string;
  manufacturer?: string;
  manufacturerNumber?: string;
  crossNumbers?: string[];
  comment?: string;
  note?: string;
  condition?: string;
  marking?: string;
  images?: string[];
  availability?: {
    free: number;
    reserved: number;
    expected: number;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

interface Filters {
  name: string;
  brand: string;
  model: string;
  year: string;
  condition: string;
  partNumber: string;
  body: string;
  equipment: string;
  engine: string;
  price: string;
  delivery: string;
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
  partNumber: '',
  body: '',
  equipment: '',
  engine: '',
  price: '',
  delivery: '',
  manufacturer: '',
  manufacturerNumber: '',
  crossNumbers: '',
  position: ''
};

// Функція для нормалізації номерів (видалення дефісів)
const normalizeNumber = (number: string) => number.replace(/-/g, '');

const columns = [
  { field: 'partNumber', label: 'Номер', minWidth: 100 },
  { field: 'name', label: 'Назва', minWidth: 200 },
  { field: 'brand', label: 'Марка', minWidth: 100 },
  { field: 'model', label: 'Модель', minWidth: 100 },
  { field: 'body', label: 'Кузов', minWidth: 100 },
  { field: 'equipment', label: 'Комплектація', minWidth: 150 },
  { field: 'engine', label: 'Двигун', minWidth: 100 },
  { field: 'year', label: 'Рік', minWidth: 80 },
  { field: 'position', label: 'Позиція', minWidth: 120 },
  { field: 'donorNumber', label: 'Номер донора', minWidth: 120 },
  { field: 'price', label: 'Ціна', minWidth: 100 },
  { field: 'delivery', label: 'Поставка', minWidth: 100 },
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
  const [numberSearch, setNumberSearch] = useState('');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  
  const fetchParts = async (pageNum: number = 0) => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      
      // Додаємо фільтри до запиту
      Object.entries(filters).forEach(([key, value]) => {
        if (value) queryParams.append(key, value);
      });
      
      // Додаємо пошук по номеру (універсальний)
      if (numberSearch.trim()) queryParams.append('numberSearch', numberSearch.trim());
      
      // Додаємо параметри пагінації
      queryParams.append('limit', '20');
      queryParams.append('skip', (pageNum * 20).toString());
      
      const response = await fetch(`/api/parts?${queryParams.toString()}`);
      if (response.ok) {
        const data = await response.json();
        if (pageNum === 0) {
          setParts(data.parts);
        } else {
          setParts(prev => [...prev, ...data.parts]);
        }
        setHasMore(data.hasMore);
      }
    } catch (error) {
      console.error('Помилка при отриманні запчастин:', error);
    } finally {
      setLoading(false);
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

  const handleFilterChange = (field: keyof Filters) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setFilters(prev => ({
      ...prev,
      [field]: event.target.value
    }));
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
      const normalizedSearch = normalizeNumber(search);
      const manufacturerMatch = normalizeNumber(String(part.manufacturerNumber || '').toLowerCase()).includes(normalizedSearch);
      const crossMatch = Array.isArray(part.crossNumbers)
        ? part.crossNumbers.some(num => num.toLowerCase().includes(search))
        : false;
      if (!manufacturerMatch && !crossMatch) return false;
    }
    // Далі стандартна перевірка по іншим фільтрам
    return Object.keys(filters).every(key => {
      const filterValue = filters[key as keyof Filters].toLowerCase().trim();
      if (!filterValue) return true;
      let partValue = '';
      const isExactMatch = filterValue.startsWith('"') && filterValue.endsWith('"');
      const searchValue = isExactMatch ? filterValue.slice(1, -1) : filterValue;
      if (key === 'manufacturerNumber') {
        const normalizedFilter = normalizeNumber(searchValue);
        const normalizedPart = normalizeNumber(String(part.manufacturerNumber || '').toLowerCase());
        return normalizedPart.includes(normalizedFilter);
      }
      if (key === 'crossNumbers') {
        if (!Array.isArray(part.crossNumbers)) return false;
        return part.crossNumbers.some(num => num.toLowerCase().includes(searchValue));
      }
      if (key === 'partNumber') {
        const partNumber = String(part.partNumber || '').toLowerCase();
        return isExactMatch || filterValue.startsWith('"') 
          ? partNumber === searchValue
          : partNumber.includes(searchValue);
      }
      if (key === 'position') {
        const posStr = `${part.position?.frontRear || ''} ${part.position?.leftRight || ''}`.toLowerCase();
        return isExactMatch ? posStr === searchValue : posStr.includes(searchValue);
      }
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
      <TextField
        size="small"
        value={filters[column.field as keyof Filters]}
        onChange={handleFilterChange(column.field as keyof Filters)}
        placeholder={column.label}
        variant="outlined"
        fullWidth
        sx={{
          '& .MuiOutlinedInput-root': {
            backgroundColor: 'background.paper',
          },
        }}
        InputProps={{
          startAdornment: filters[column.field as keyof Filters] ? (
            <InputAdornment position="start">
              <FilterListIcon fontSize="small" sx={{ color: 'primary.main' }} />
            </InputAdornment>
          ) : null,
        }}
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
              <Typography variant="h6">{selectedPart.name}</Typography>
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
                    {selectedPart.partNumber}
                  </Typography>
                  {selectedPart.manufacturerNumber && (
                    <Typography variant="body2" color="text.secondary">
                      Номер запчастини: {selectedPart.manufacturerNumber}
                    </Typography>
                  )}
                  {selectedPart.crossNumbers && selectedPart.crossNumbers.length > 0 && (
                    <Box sx={{ mt: 1 }}>
                      <Typography variant="subtitle2" color="text.secondary">
                        Крос-номери
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {selectedPart.crossNumbers.join(', ')}
                      </Typography>
                    </Box>
                  )}
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Поставка
                  </Typography>
                  <Typography variant="body1">{selectedPart.delivery || 'Не вказано'}</Typography>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Розташування
                  </Typography>
                  <Typography variant="body1">
                    {selectedPart.position?.frontRear} {selectedPart.position?.leftRight}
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
                  <Typography variant="body1">{selectedPart.donorNumber}</Typography>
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
                  {selectedPart.delivery && (
                    <Chip 
                      label={selectedPart.delivery}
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
                  {(part.position && (part.position.frontRear || part.position.leftRight)) && (
                    <> ({[part.position.frontRear, part.position.leftRight].filter(Boolean).join(' ')})</>
                  )}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2" color="text.secondary">
                  №{part.partNumber}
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
                {part.delivery && (
                  <Chip 
                    label={part.delivery}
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

  const clearFilter = (field: keyof Filters) => {
    setFilters(prev => ({
      ...prev,
      [field]: ''
    }));
  };

  // Додаю функцію для очищення всіх фільтрів
  const clearAllFilters = () => {
    setFilters(initialFilters);
  };

  const renderMobileFilters = () => (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
        <TextField
          fullWidth
          size="small"
          placeholder="OE номер"
          value={numberSearch}
          onChange={(e) => setNumberSearch(e.target.value)}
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
          onClick={() => { setNumberSearch(''); clearAllFilters(); fetchParts(0); }}
          sx={{ minWidth: 'auto', whiteSpace: 'nowrap', color: 'red', borderColor: 'red' }}
        >
          Очистити все
        </Button>
        <Button
          variant="outlined"
          size="small"
          onClick={() => setMobileFilterOpen(true)}
        >
          Фільтр
        </Button>
      </Box>
      {Object.entries(filters).some(([_, value]) => value) && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
          {Object.entries(filters).map(([key, value]) => 
            value ? (
              <Chip
                key={key}
                label={`${columns.find(col => col.field === key)?.label || key}: ${value}`}
                onDelete={async () => {
                  clearFilter(key as keyof Filters);
                  await fetchParts(0);
                }}
                size="small"
              />
            ) : null
          )}
        </Box>
      )}
      <Dialog open={mobileFilterOpen} onClose={() => setMobileFilterOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Фільтри</span>
          <IconButton onClick={() => setMobileFilterOpen(false)} size="small"><CloseIcon /></IconButton>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {columns.filter(col => col.field !== 'availability').map(col => (
              <TextField
                key={col.field}
                label={col.label}
                size="small"
                value={filters[col.field as keyof Filters]}
                onChange={handleFilterChange(col.field as keyof Filters)}
                variant="outlined"
                fullWidth
              />
            ))}
            <Button
              variant="outlined"
              color="secondary"
              onClick={() => { clearAllFilters(); fetchParts(0); }}
            >
              Очистити фільтри
            </Button>
          </Box>
        </DialogContent>
      </Dialog>
    </Box>
  );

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
          {renderMobileFilters()}
          <Box onScroll={handleScroll} sx={{ height: 'calc(100vh - 200px)', overflow: 'auto' }}>
            {loading && page === 0 ? (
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
            {loading && page > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <Typography color="text.secondary">Завантаження...</Typography>
              </Box>
            )}
          </Box>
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
                  {columns.map(renderFilterRow)}
                </TableRow>
              </TableHead>
              <TableBody>
                {(loading && page === 0 ? Array(25).fill({}) : filteredParts)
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
                            ? `${part.position?.frontRear || ''} ${part.position?.leftRight || ''}`
                            : column.field === 'availability'
                              ? `${part.availability?.free ?? 0}/${part.availability?.reserved ?? 0}/${part.availability?.expected ?? 0}`
                              : column.field === 'crossNumbers'
                                ? part.crossNumbers?.join(', ')
                                : part[column.field as keyof Part]}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
            {loading && page > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <Typography color="text.secondary">Завантаження...</Typography>
              </Box>
            )}
          </TableContainer>
        </Paper>
      )}
      {renderPartDialog()}
    </Container>
  );
} 