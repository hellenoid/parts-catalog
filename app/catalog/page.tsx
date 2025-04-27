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
  'item.number': string;
  preview: string[];
  name: string;
  'brand.name': string;
  model: string;
  body?: string;
  kit?: string;
  engine?: string;
  year?: number;
  position?: string;
  side?: string;
  'donor.number'?: string;
  price: number;
  supply?: string;
  color?: string;
  manufacturer?: string;
  oenumber?: string;
  crossnumber?: string;
  comment?: string;
  note?: string;
  condition?: string;
  marking?: string;
  section?: string;
  text?: string;
  'record.date'?: Date;
  quantity: number;
  createdAt?: Date;
  updatedAt?: Date;
}

interface Filters {
  id: string;
  name: string;
  brand: string;
  model: string;
  body: string;
  kit: string;
  engine: string;
  year: string;
  position: string;
  side: string;
  'donor.number': string;
  price: string;
  supply: string;
  color: string;
  manufacturer: string;
  oenumber: string;
  crossnumber: string;
  condition: string;
  quantity: string;
}

const initialFilters: Filters = {
  id: '',
  name: '',
  brand: '',
  model: '',
  body: '',
  kit: '',
  engine: '',
  year: '',
  position: '',
  side: '',
  'donor.number': '',
  price: '',
  supply: '',
  color: '',
  manufacturer: '',
  oenumber: '',
  crossnumber: '',
  condition: '',
  quantity: ''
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
      if (key === 'partNumber' || key === 'crossNumber') {
        const value = key === 'partNumber' ? part['item.number'] || '' : part.crossnumber || '';
        return normalizeNumber(value.toLowerCase()).includes(normalizeNumber(filterValue));
      }
      
      // Обробка інших полів
      if (key === 'brand') {
        partValue = part['brand.name'].toLowerCase();
      } else {
        partValue = String(part[key as keyof Part] || '').toLowerCase();
      }
      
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
                {renderColumnHeader('id', '№')}
                {renderColumnHeader('name', 'Назва')}
                {renderColumnHeader('brand', 'Марка')}
                {renderColumnHeader('model', 'Модель')}
                {renderColumnHeader('body', 'Кузов')}
                {renderColumnHeader('kit', 'Комплект')}
                {renderColumnHeader('engine', 'Двигун')}
                {renderColumnHeader('year', 'Рік')}
                {renderColumnHeader('position', 'Позиція')}
                {renderColumnHeader('side', 'Сторона')}
                {renderColumnHeader('donor.number', 'Номер донора')}
                {renderColumnHeader('price', 'Ціна')}
                {renderColumnHeader('supply', 'Поставка')}
                {renderColumnHeader('color', 'Колір')}
                {renderColumnHeader('manufacturer', 'Виробник')}
                {renderColumnHeader('oenumber', 'OE номер')}
                {renderColumnHeader('crossnumber', 'Крос номер')}
                {renderColumnHeader('condition', 'Стан')}
                {renderColumnHeader('quantity', 'Кількість')}
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredParts.map((part: Part) => (
                <TableRow
                  key={part._id}
                  hover
                  sx={{ '&:last-child td, &:last-child th': { border: 0 } }}
                >
                  <TableCell>{part._id}</TableCell>
                  <TableCell>{part.name}</TableCell>
                  <TableCell>{part['brand.name']}</TableCell>
                  <TableCell>{part.model}</TableCell>
                  <TableCell>{part.body}</TableCell>
                  <TableCell>{part.kit}</TableCell>
                  <TableCell>{part.engine}</TableCell>
                  <TableCell>{part.year}</TableCell>
                  <TableCell>{part.position}</TableCell>
                  <TableCell>{part.side}</TableCell>
                  <TableCell>{part['donor.number']}</TableCell>
                  <TableCell>{part.price}</TableCell>
                  <TableCell>{part.supply}</TableCell>
                  <TableCell>{part.color}</TableCell>
                  <TableCell>{part.manufacturer}</TableCell>
                  <TableCell>{part.oenumber}</TableCell>
                  <TableCell>{part.crossnumber}</TableCell>
                  <TableCell>{part.condition}</TableCell>
                  <TableCell>{part.quantity}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Container>
  );
} 