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
  IconButton,
  TablePagination,
  useMediaQuery,
  useTheme,
  Card,
  CardContent,
  Grid,
  Chip,
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import MenuIcon from '@mui/icons-material/Menu';
import { Resizable } from 're-resizable';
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
  partNumber: string;
  name: string;
  brand: string;
  model: string;
  body: string;
  equipment: string;
  engine: string;
  year: string;
  position: string;
  donorNumber: string;
  price: string;
  delivery: string;
  color: string;
  manufacturer: string;
  manufacturerNumber: string;
  condition: string;
}

const initialFilters: Filters = {
  partNumber: '',
  name: '',
  brand: '',
  model: '',
  body: '',
  equipment: '',
  engine: '',
  year: '',
  position: '',
  donorNumber: '',
  price: '',
  delivery: '',
  color: '',
  manufacturer: '',
  manufacturerNumber: '',
  condition: ''
};

// Функція для нормалізації номерів (видалення дефісів)
const normalizeNumber = (number: string) => number.replace(/-/g, '');

export default function CatalogPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [parts, setParts] = useState<Part[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  
  // Фіксований розмір сторінки
  const rowsPerPage = isMobile ? 10 : 25;

  const fetchParts = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/parts?page=${page + 1}&limit=${rowsPerPage}`);
      if (response.ok) {
        const data = await response.json();
        setParts(data.parts);
        setTotalCount(data.total);
      }
    } catch (error) {
      console.error('Помилка при отриманні запчастин:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParts();
  }, [page, rowsPerPage]);

  const handleChangePage = (event: unknown, newPage: number) => {
    setPage(newPage);
  };

  const filteredParts = parts.filter((part: Part) => {
    return Object.keys(filters).every(key => {
      const filterValue = filters[key as keyof Filters].toLowerCase();
      if (!filterValue) return true;

      let partValue = '';
      
      // Спеціальна обробка для номерів запчастин та кросс-номерів
      if (key === 'partNumber') {
        return part.partNumber?.toLowerCase().includes(filterValue);
      }
      
      if (key === 'position') {
        const posStr = `${part.position?.frontRear || ''} ${part.position?.leftRight || ''}`.toLowerCase();
        return posStr.includes(filterValue);
      }

      // Обробка інших полів
      partValue = String(part[key as keyof Part] || '').toLowerCase();
      return partValue.includes(filterValue);
    });
  });

  const handleFilterChange = (field: keyof Filters) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setFilters((prev: Filters) => ({
      ...prev,
      [field]: event.target.value
    }));
  };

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
    { field: 'manufacturer', label: 'Виробник', minWidth: 120 },
    { field: 'manufacturerNumber', label: 'Номер виробника', minWidth: 150 },
    { field: 'condition', label: 'Стан', minWidth: 100 },
  ] as const;

  const renderColumnHeader = (column: typeof columns[number]) => (
    <Resizable
      key={column.field}
      defaultSize={{ width: column.minWidth, height: 'auto' }}
      minWidth={column.minWidth}
      maxWidth={500}
      enable={{ right: true }}
    >
      <TableCell>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="subtitle2">{column.label}</Typography>
          <TextField
            size="small"
            value={filters[column.field as keyof Filters]}
            onChange={handleFilterChange(column.field as keyof Filters)}
            placeholder={`Фільтр...`}
            variant="outlined"
            fullWidth
            sx={{
              '& .MuiOutlinedInput-root': {
                backgroundColor: 'background.paper',
              },
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <FilterListIcon 
                    fontSize="small" 
                    sx={{ 
                      color: filters[column.field as keyof Filters] ? 'primary.main' : 'inherit'
                    }} 
                  />
                </InputAdornment>
              ),
            }}
          />
        </Box>
      </TableCell>
    </Resizable>
  );

  const renderMobileCard = (part: Part) => (
    <Card key={part._id} sx={{ mb: 2 }}>
      <CardContent>
        <Grid container spacing={1}>
          <Grid item xs={12}>
            <Typography variant="h6" component="div">
              {part.name}
            </Typography>
          </Grid>
          <Grid item xs={6}>
            <Typography variant="body2" color="text.secondary">
              Марка: {part.brand}
            </Typography>
          </Grid>
          <Grid item xs={6}>
            <Typography variant="body2" color="text.secondary">
              Модель: {part.model}
            </Typography>
          </Grid>
          {part.year && (
            <Grid item xs={6}>
              <Typography variant="body2" color="text.secondary">
                Рік: {part.year}
              </Typography>
            </Grid>
          )}
          {part.engine && (
            <Grid item xs={6}>
              <Typography variant="body2" color="text.secondary">
                Двигун: {part.engine}
              </Typography>
            </Grid>
          )}
          {(part.position?.frontRear || part.position?.leftRight) && (
            <Grid item xs={12}>
              <Typography variant="body2" color="text.secondary">
                Позиція: {part.position.frontRear} {part.position.leftRight}
              </Typography>
            </Grid>
          )}
          <Grid item xs={6}>
            <Chip 
              label={`${part.price} грн`}
              color="primary"
              sx={{ mt: 1 }}
            />
          </Grid>
          <Grid item xs={6}>
            <Chip 
              label={part.condition || 'Нова'}
              color="secondary"
              sx={{ mt: 1 }}
            />
          </Grid>
          {part.manufacturerNumber && (
            <Grid item xs={12}>
              <Typography variant="body2" color="text.secondary">
                Номер: {part.manufacturerNumber}
              </Typography>
            </Grid>
          )}
        </Grid>
      </CardContent>
    </Card>
  );

  return (
    <Container maxWidth={false} sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3, alignItems: 'center' }}>
        <Typography variant="h4" component="h1">
          Каталог запчастин
        </Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          {isMobile && (
            <IconButton onClick={() => setDrawerOpen(true)}>
              <MenuIcon />
            </IconButton>
          )}
          <AddBrandForm onAdd={fetchParts} />
          <AddPartForm onAdd={fetchParts} />
        </Box>
      </Box>

      {isMobile ? (
        <>
          <Box sx={{ mb: 2 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="Пошук..."
              onChange={(e) => {
                setFilters(prev => ({
                  ...prev,
                  name: e.target.value,
                  brand: e.target.value,
                  model: e.target.value
                }));
              }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <FilterListIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Box>
          <Box>
            {(loading ? Array(rowsPerPage).fill({}) : filteredParts)
              .map((part, index) => part._id ? renderMobileCard(part) : (
                <Card key={index} sx={{ mb: 2, height: '200px' }}>
                  <CardContent>
                    <Typography>Завантаження...</Typography>
                  </CardContent>
                </Card>
              ))}
          </Box>
        </>
      ) : (
        <Paper sx={{ width: '100%', overflow: 'hidden' }}>
          <TableContainer sx={{ maxHeight: 'calc(100vh - 250px)' }}>
            <Table stickyHeader>
              <TableHead>
                <TableRow>
                  {columns.map(renderColumnHeader)}
                </TableRow>
              </TableHead>
              <TableBody>
                {(loading ? Array(rowsPerPage).fill({}) : filteredParts)
                  .map((part, index) => (
                    <TableRow key={part._id || index}>
                      {columns.map(column => (
                        <TableCell key={column.field}>
                          {column.field === 'position' 
                            ? `${part.position?.frontRear || ''} ${part.position?.leftRight || ''}`
                            : part[column.field as keyof Part]}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      <TablePagination
        component="div"
        count={totalCount}
        rowsPerPage={rowsPerPage}
        page={page}
        onPageChange={handleChangePage}
        rowsPerPageOptions={[rowsPerPage]}
        labelDisplayedRows={({ from, to, count }) => 
          `${from}-${to} з ${count !== -1 ? count : `більше ніж ${to}`}`
        }
      />
    </Container>
  );
} 