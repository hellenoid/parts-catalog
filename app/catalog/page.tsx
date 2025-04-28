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
  
  const fetchParts = async (pageNum: number = 0) => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      
      // Додаємо фільтри до запиту
      Object.entries(filters).forEach(([key, value]) => {
        if (value) queryParams.append(key, value);
      });
      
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
  }, [filters]);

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
    return Object.keys(filters).every(key => {
      const filterValue = filters[key as keyof Filters].toLowerCase().trim();
      if (!filterValue) return true;

      let partValue = '';
      const isExactMatch = filterValue.startsWith('"') && filterValue.endsWith('"');
      const searchValue = isExactMatch ? filterValue.slice(1, -1) : filterValue;

      if (key === 'manufacturerNumber') {
        // Порівнюємо без дефісів і пробілів
        const normalizedFilter = normalizeNumber(searchValue);
        const normalizedPart = normalizeNumber(String(part.manufacturerNumber || '').toLowerCase());
        return normalizedPart.includes(normalizedFilter);
      }
      if (key === 'crossNumbers') {
        // Кожен crossNumber — окремий номер, шукаємо частковий збіг з урахуванням символів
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
                    Ціна
                  </Typography>
                  <Typography variant="h6" color="primary.main">
                    ${selectedPart.price}
                  </Typography>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Номер товару
                  </Typography>
                  <Typography variant="body1">{selectedPart.partNumber}</Typography>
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
                {selectedPart.crossNumbers && selectedPart.crossNumbers.length > 0 && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Крос-номери
                    </Typography>
                    <Typography variant="body1">
                      {selectedPart.crossNumbers.join(', ')}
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
                <Box sx={{ display: 'flex', gap: 1, mt: 3 }}>
                  <Chip 
                    label={`$${selectedPart.price}`}
                    color="primary"
                    size="medium"
                  />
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
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2" color="text.secondary">
                  #{part.partNumber}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2" color="text.secondary">
                  Виробник: {part.manufacturer || 'Не вказано'}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2">
                  {part.brand} {part.model} {part.year}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2">
                  {part.body} {part.engine}
                </Typography>
              </Grid>
              {part.equipment && (
                <Grid item xs={12}>
                  <Typography variant="body2">
                    Комплектація: {part.equipment}
                  </Typography>
                </Grid>
              )}
              <Grid item xs={12}>
                <Typography variant="body2">
                  Розташування: {part.position?.frontRear || ''} {part.position?.leftRight || 'Не вказано'}
                </Typography>
              </Grid>
              {part.donorNumber && (
                <Grid item xs={12}>
                  <Typography variant="body2">
                    Донор: {part.donorNumber}
                  </Typography>
                </Grid>
              )}
              <Grid item xs={12}>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Chip 
                    label={`$${part.price}`}
                    color="primary"
                    size="small"
                  />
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
                </Box>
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
          placeholder="Пошук за номером виробника"
          value={filters.manufacturerNumber}
          onChange={async (e) => {
            const value = e.target.value;
            setFilters(prev => ({
              ...prev,
              manufacturerNumber: value
            }));
            await fetchParts(0);
          }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <FilterListIcon />
              </InputAdornment>
            ),
          }}
        />
        <TextField
          fullWidth
          size="small"
          placeholder="Пошук за крос-номером"
          value={filters.crossNumbers}
          onChange={async (e) => {
            const value = e.target.value;
            setFilters(prev => ({
              ...prev,
              crossNumbers: value
            }));
            await fetchParts(0);
          }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <FilterListIcon />
              </InputAdornment>
            ),
          }}
        />
        <TextField
          fullWidth
          size="small"
          placeholder="Пошук за номером деталі"
          value={filters.partNumber}
          onChange={async (e) => {
            const value = e.target.value;
            setFilters(prev => ({
              ...prev,
              partNumber: value
            }));
            await fetchParts(0);
          }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <FilterListIcon />
              </InputAdornment>
            ),
          }}
        />
        <Button
          variant="outlined"
          size="small"
          onClick={clearAllFilters}
          sx={{ minWidth: 'auto', whiteSpace: 'nowrap', color: 'red', borderColor: 'red' }}
        >
          Очистити все
        </Button>
        <Button
          variant="outlined"
          size="small"
          onClick={(e) => setFilterAnchorEl(e.currentTarget)}
          startIcon={<TuneIcon />}
          sx={{ minWidth: 'auto', whiteSpace: 'nowrap' }}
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
                onDelete={async () => {
                  clearFilter(key as keyof Filters);
                  // Оновлюємо дані при видаленні фільтра
                  await fetchParts(0);
                }}
                size="small"
              />
            ) : null
          )}
        </Box>
      )}
      <Menu
        anchorEl={filterAnchorEl}
        open={Boolean(filterAnchorEl)}
        onClose={handleFilterClose}
        PaperProps={{
          sx: { width: '300px', maxHeight: '80vh' }
        }}
      >
        <Box sx={{ p: 2 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Пошук значень..."
            value={filterSearchValue}
            onChange={(e) => setFilterSearchValue(e.target.value)}
            autoFocus
          />
        </Box>
        <Divider />
        <Box sx={{ maxHeight: '50vh', overflow: 'auto' }}>
          {columns.map((column) => (
            <MenuItem 
              key={column.field}
              onClick={() => {
                setActiveFilter(column.field as keyof Filters);
                setFilterSearchValue('');
              }}
              sx={{ 
                display: 'flex', 
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <Typography>{column.label}</Typography>
              {filters[column.field as keyof Filters] && (
                <Chip 
                  label={filters[column.field as keyof Filters]} 
                  size="small" 
                  onDelete={(e) => {
                    e.stopPropagation();
                    clearFilter(column.field as keyof Filters);
                  }}
                />
              )}
            </MenuItem>
          ))}
        </Box>
      </Menu>
      {activeFilter && (
        <Menu
          anchorEl={filterAnchorEl}
          open={Boolean(filterAnchorEl)}
          onClose={handleFilterClose}
          PaperProps={{
            sx: { width: '300px', maxHeight: '80vh' }
          }}
        >
          <Box sx={{ p: 2 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="Пошук значень..."
              value={filterSearchValue}
              onChange={(e) => setFilterSearchValue(e.target.value)}
              autoFocus
            />
          </Box>
          <Divider />
          <Box sx={{ maxHeight: '50vh', overflow: 'auto' }}>
            {filteredValues.map((value: string) => (
              <MenuItem 
                key={value} 
                onClick={() => handleFilterValueSelect(value)}
                selected={filters[activeFilter] === value}
              >
                {value}
              </MenuItem>
            ))}
          </Box>
        </Menu>
      )}
    </Box>
  );

  return (
    <Container maxWidth={false} sx={{ py: 4 }}>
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
            sx={{ maxHeight: 'calc(100vh - 250px)' }}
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