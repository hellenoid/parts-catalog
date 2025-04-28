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
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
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
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [parts, setParts] = useState<Part[]>([]);

  const fetchParts = async () => {
    try {
      const response = await fetch('/api/parts');
      if (response.ok) {
        const data = await response.json();
        setParts(data);
      }
    } catch (error) {
      console.error('Помилка при отриманні запчастин:', error);
    }
  };

  useEffect(() => {
    fetchParts();
  }, []);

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

  const renderColumnHeader = (field: keyof Filters, label: string) => (
    <TableCell sx={{ minWidth: 120 }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <TextField
          size="small"
          value={filters[field]}
          onChange={handleFilterChange(field)}
          placeholder={label}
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
                    color: filters[field] ? 'primary.main' : 'inherit'
                  }} 
                />
              </InputAdornment>
            ),
          }}
        />
      </Box>
    </TableCell>
  );

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Каталог запчастин
        </Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <AddBrandForm onAdd={fetchParts} />
          <AddPartForm onAdd={fetchParts} />
        </Box>
      </Box>

      <Paper sx={{ width: '100%', overflow: 'hidden' }}>
        <TableContainer sx={{ maxHeight: 'calc(100vh - 200px)' }}>
          <Table stickyHeader>
            <TableHead>
              <TableRow>
                {renderColumnHeader('partNumber', 'Номер')}
                {renderColumnHeader('name', 'Назва')}
                {renderColumnHeader('brand', 'Марка')}
                {renderColumnHeader('model', 'Модель')}
                {renderColumnHeader('body', 'Кузов')}
                {renderColumnHeader('equipment', 'Комплектація')}
                {renderColumnHeader('engine', 'Двигун')}
                {renderColumnHeader('year', 'Рік')}
                {renderColumnHeader('position', 'Позиція')}
                {renderColumnHeader('price', 'Ціна')}
                {renderColumnHeader('condition', 'Стан')}
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredParts.map((part) => (
                <TableRow key={part._id}>
                  <TableCell>{part.partNumber}</TableCell>
                  <TableCell>{part.name}</TableCell>
                  <TableCell>{part.brand}</TableCell>
                  <TableCell>{part.model}</TableCell>
                  <TableCell>{part.body}</TableCell>
                  <TableCell>{part.equipment}</TableCell>
                  <TableCell>{part.engine}</TableCell>
                  <TableCell>{part.year}</TableCell>
                  <TableCell>
                    {part.position?.frontRear} {part.position?.leftRight}
                  </TableCell>
                  <TableCell>{part.price}</TableCell>
                  <TableCell>{part.condition}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Container>
  );
} 