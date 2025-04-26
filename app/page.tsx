'use client';

import { useState } from 'react';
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
import SearchIcon from '@mui/icons-material/Search';

// Приклад даних для таблиці
const initialParts = [
  {
    id: '47601',
    image: '/parts/brake-disk.jpg',
    name: 'Тормозной диск',
    brand: 'Ford',
    model: 'Edge',
    year: '2020',
    engine: '2.0L',
    partNumber: '2589',
    price: '120',
    stock: '5',
    manufacturer: 'Ford',
    oeNumber: 'BY-123-456',
    crossNumber: 'BY-123-456, BY-321-456',
  },
  {
    id: '47599',
    name: 'Компрессор кондиционера',
    brand: 'Audi',
    model: 'A6',
    year: '2011',
    engine: '3.0L CWGC',
    partNumber: '4F0-260-805-AF',
    price: '250',
    stock: '2',
    manufacturer: 'Audi',
    oeNumber: '4F0-260-805-AG',
    crossNumber: '4F0-260-805-AG, 4F0-260-805-AF',
  },
];

export default function CatalogPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [parts, setParts] = useState(initialParts);

  const handleSearch = (event: React.ChangeEvent<HTMLInputElement>) => {
    const term = event.target.value.toLowerCase();
    setSearchTerm(term);
    
    if (!term) {
      setParts(initialParts);
      return;
    }

    const filtered = initialParts.filter(part => 
      Object.values(part).some(value => 
        value.toString().toLowerCase().includes(term)
      )
    );
    setParts(filtered);
  };

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" component="h1" gutterBottom>
          Каталог запчастин
        </Typography>
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Пошук по номеру, назві, марці..."
          value={searchTerm}
          onChange={handleSearch}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
          sx={{ mb: 2 }}
        />
      </Box>

      <TableContainer component={Paper}>
        <Table sx={{ minWidth: 650 }} aria-label="parts table">
          <TableHead>
            <TableRow>
              <TableCell>№</TableCell>
              <TableCell>Назва</TableCell>
              <TableCell>Марка</TableCell>
              <TableCell>Модель</TableCell>
              <TableCell>Рік</TableCell>
              <TableCell>Двигун</TableCell>
              <TableCell>Номер</TableCell>
              <TableCell>Ціна</TableCell>
              <TableCell>Наявність</TableCell>
              <TableCell>Виробник</TableCell>
              <TableCell>Номер виробника</TableCell>
              <TableCell>Кросс-номер</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {parts.map((part) => (
              <TableRow
                key={part.id}
                sx={{ '&:last-child td, &:last-child th': { border: 0 } }}
              >
                <TableCell>{part.id}</TableCell>
                <TableCell>{part.name}</TableCell>
                <TableCell>{part.brand}</TableCell>
                <TableCell>{part.model}</TableCell>
                <TableCell>{part.year}</TableCell>
                <TableCell>{part.engine}</TableCell>
                <TableCell>{part.partNumber}</TableCell>
                <TableCell>{part.price}</TableCell>
                <TableCell>{part.stock}</TableCell>
                <TableCell>{part.manufacturer}</TableCell>
                <TableCell>{part.oeNumber}</TableCell>
                <TableCell>{part.crossNumber}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Container>
  );
} 
