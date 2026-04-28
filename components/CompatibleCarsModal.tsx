import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  IconButton,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Alert
} from '@mui/material';
import {
  Close as CloseIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
  Upload as UploadIcon,
  DirectionsCar as CarIcon,
  Edit as EditIcon,
  ClearAll as ClearAllIcon,
  Save as SaveIcon,
  Cancel as CancelIcon
} from '@mui/icons-material';

interface CompatibleCar {
  id: string;
  year: string;
  make: string;
  model: string;
  trim: string;
  engine: string;
}

interface CompatibleCarsModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (cars: CompatibleCar[]) => void;
  initialCars?: CompatibleCar[];
  editingCar?: CompatibleCar | null;
}

const CompatibleCarsModal: React.FC<CompatibleCarsModalProps> = ({
  open,
  onClose,
  onSave,
  initialCars = [],
  editingCar
}) => {
  const [cars, setCars] = useState<CompatibleCar[]>(initialCars);
  const [newCar, setNewCar] = useState<CompatibleCar>({
    id: '',
    year: '',
    make: '',
    model: '',
    trim: '',
    engine: ''
  });
  const [csvData, setCsvData] = useState('');
  const [isAutoImporting, setIsAutoImporting] = useState(false);
  const [editingCarState, setEditingCarState] = useState<CompatibleCar | null>(null);

  // Оновлюємо стан при зміні пропсів
  useEffect(() => {
    setCars(initialCars);
    // Скидаємо форму тільки при зміні initialCars
    setEditingCarState(null);
    setNewCar({
      id: '',
      year: '',
      make: '',
      model: '',
      trim: '',
      engine: ''
    });
  }, [initialCars]);

  const handleAddCar = () => {
    if (newCar.year && newCar.make && newCar.model) {
      if (editingCarState) {
        // Оновлюємо існуючий автомобіль
        setCars(cars.map(car => 
          car.id === editingCarState.id ? { ...newCar, id: editingCarState.id } : car
        ));
        setEditingCarState(null);
      } else {
        // Додаємо новий автомобіль
        const carToAdd = {
          ...newCar,
          id: Date.now().toString()
        };
        setCars([...cars, carToAdd]);
      }
      setNewCar({
        id: '',
        year: '',
        make: '',
        model: '',
        trim: '',
        engine: ''
      });
    }
  };

  const handleDeleteCar = (id: string) => {
    setCars(cars.filter(car => car.id !== id));
  };

  const handleEditCar = (car: CompatibleCar) => {
    setEditingCarState(car);
    // Заповнюємо форму даними автомобіля для редагування
    setNewCar({
      id: car.id,
      year: car.year,
      make: car.make,
      model: car.model,
      trim: car.trim,
      engine: car.engine
    });
  };

  const handleClearAll = () => {
    setCars([]);
    setEditingCarState(null);
    setNewCar({
      id: '',
      year: '',
      make: '',
      model: '',
      trim: '',
      engine: ''
    });
  };

  const handleCancelEdit = () => {
    setEditingCarState(null);
    setNewCar({
      id: '',
      year: '',
      make: '',
      model: '',
      trim: '',
      engine: ''
    });
  };

  const handleCsvImport = () => {
    try {
      const lines = csvData.trim().split('\n').filter(line => line.trim());
      if (lines.length === 0) return;

      // Визначаємо роздільник
      const firstLine = lines[0];
      const hasTabData = firstLine.includes('\t');
      const hasPipeData = firstLine.includes('|');
      const separator = hasTabData ? '\t' : (hasPipeData ? '|' : '\t');

      // Розумне визначення наявності заголовків
      const firstLineLower = firstLine.toLowerCase();
      
      // Ознаки заголовка:
      // 1. Містить слова Year/Make/Model
      // 2. Містить нечислові значення в перших полях
      // 3. Кількість полів відповідає очікуваному формату
      const hasHeaders = (
        (firstLineLower.includes('year') && firstLineLower.includes('make') && firstLineLower.includes('model')) ||
        (!/^\d{4}/.test(firstLine) && firstLine.split(separator).length >= 3)
      );
      
      let dataLines = lines;
      let startIndex = 0;
      
      if (hasHeaders && lines.length > 1) {
        // Пропускаємо заголовок
        dataLines = lines.slice(1);
        startIndex = 1;
      }

      const importedCars: CompatibleCar[] = [];

      dataLines.forEach((line, index) => {
        const values = line.split(separator).map(v => v.trim());
        if (values.length >= 3) {
          // Перевіряємо чи це дані (перше поле - рік)
          const yearField = values[0];
          if (/^\d{4}/.test(yearField) || yearField.length === 4) {
            const car: CompatibleCar = {
              id: Date.now().toString() + startIndex + index,
              year: values[0] || '',
              make: values[1] || '',
              model: values[2] || '',
              trim: values[3] || '',
              engine: values[4] || ''
            };
            importedCars.push(car);
          }
        }
      });

      setCars([...cars, ...importedCars]);
      setCsvData('');
      
      // Логування для діагностики
      console.log(`Імпорт: ${lines.length} рядків, роздільник: "${separator}", заголовки: ${hasHeaders}, імпортовано: ${importedCars.length} авто`);
    } catch (error) {
      console.error('Error parsing CSV:', error);
    }
  };

  // Автоматичне розпізнавання та імпорт при зміні тексту
  const handleCsvDataChange = (value: string) => {
    setCsvData(value);
    
    const lines = value.trim().split('\n').filter(line => line.trim());
    
    if (lines.length === 0) return;
    
    // Розумне визначення - імпортуємо одразу якщо є дані
    const firstLine = lines[0];
    const hasTabData = firstLine.includes('\t');
    const hasPipeData = firstLine.includes('|');
    
    // Перевіряємо чи це дані (перше поле виглядає як рік)
    // Пробуємо обидва роздільники
    let firstField = '';
    if (hasTabData) {
      firstField = firstLine.split('\t')[0]?.trim();
    } else if (hasPipeData) {
      firstField = firstLine.split('|')[0]?.trim();
    }
    
    const looksLikeData = /^\d{4}/.test(firstField) || firstField?.length === 4;
    
    if ((hasTabData || hasPipeData) && (lines.length === 1 || looksLikeData || lines.length > 1)) {
      setIsAutoImporting(true);
      setTimeout(() => {
        handleCsvImport();
        setIsAutoImporting(false);
      }, 1000);
    }
  };

  const handleSave = () => {
    onSave(cars);
    onClose();
  };

  const formatCarDisplay = (car: CompatibleCar) => {
    const parts = [car.year, car.make, car.model];
    if (car.trim) parts.push(car.trim);
    if (car.engine) parts.push(car.engine);
    return parts.join(' ');
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xl" fullWidth>
      <DialogTitle>
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Typography variant="h6">
            <CarIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
            Сумісні автомобілі
          </Typography>
          <IconButton onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent>
        {/* Форма додавання/редагування нового автомобіля */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ mb: 2 }}>
            {editingCarState ? 'Редагувати автомобіль' : 'Додати автомобіль'}
          </Typography>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={6} md={2}>
              <TextField
                fullWidth
                label="Рік"
                value={newCar.year}
                onChange={(e) => setNewCar({ ...newCar, year: e.target.value })}
                placeholder="2024"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField
                fullWidth
                label="Марка"
                value={newCar.make}
                onChange={(e) => setNewCar({ ...newCar, make: e.target.value })}
                placeholder="Audi"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField
                fullWidth
                label="Модель"
                value={newCar.model}
                onChange={(e) => setNewCar({ ...newCar, model: e.target.value })}
                placeholder="A4"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField
                fullWidth
                label="Комплектація"
                value={newCar.trim}
                onChange={(e) => setNewCar({ ...newCar, trim: e.target.value })}
                placeholder="Premium"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField
                fullWidth
                label="Двигун"
                value={newCar.engine}
                onChange={(e) => setNewCar({ ...newCar, engine: e.target.value })}
                placeholder="2.0L L4"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={1.5}>
              <Button
                fullWidth
                variant="contained"
                startIcon={editingCarState ? <SaveIcon /> : <AddIcon />}
                onClick={handleAddCar}
                sx={{ height: '56px' }}
              >
                {editingCarState ? 'Оновити' : 'Додати'}
              </Button>
            </Grid>
            {editingCarState && (
              <Grid item xs={12} sm={6} md={0.5}>
                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<CancelIcon />}
                  onClick={handleCancelEdit}
                  sx={{ height: '56px' }}
                  title="Скасувати редагування"
                >
                  ×
                </Button>
              </Grid>
            )}
          </Grid>
        </Box>

        {/* Імпорт з тексту */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="h6" sx={{ mb: 2 }}>Імпорт з тексту</Typography>
          <Alert severity="info" sx={{ mb: 2 }}>
            Просто вставте текст з даними про автомобілі. Формат: Рік | Марка | Модель | Комплектація | Двигун (розділено табуляцією або символом |)
            {isAutoImporting && " - Автоматичне розпізнавання..."}
          </Alert>
          <TextField
            fullWidth
            multiline
            rows={6}
            label="Вставте текст з даними"
            value={csvData}
            onChange={(e) => handleCsvDataChange(e.target.value)}
            placeholder="2025&#9;Audi&#9;A4 Quattro&#9;Premium, Premium Plus&#9;2.0L L4 - Electric/Gas&#10;Або:&#10;2025|Audi|A4 Quattro|Premium, Premium Plus|2.0L L4 - Electric/Gas"
            helperText="Автоматичне розпізнавання при вставці даних. Просто скопіюйте та вставте текст з будь-якого джерела."
          />
          <Button
            variant="outlined"
            startIcon={<UploadIcon />}
            onClick={handleCsvImport}
            disabled={!csvData.trim()}
            sx={{ mt: 1 }}
          >
            Імпортувати
          </Button>
        </Box>

        {/* Список доданих автомобілів */}
        <Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">
              Додані автомобілі ({cars.length})
            </Typography>
            {cars.length > 0 && (
              <Button
                variant="outlined"
                color="error"
                startIcon={<ClearAllIcon />}
                onClick={handleClearAll}
                size="small"
              >
                Очистити все
              </Button>
            )}
          </Box>
          {cars.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 4, bgcolor: 'grey.50', borderRadius: 2 }}>
              <CarIcon sx={{ fontSize: 48, color: 'grey.400', mb: 2 }} />
              <Typography color="textSecondary">
                Немає доданих автомобілів
              </Typography>
            </Box>
          ) : (
            <Box sx={{ 
              border: '1px solid',
              borderColor: 'grey.300',
              borderRadius: 2,
              maxHeight: 400,
              overflowY: 'auto'
            }}>
              <Table sx={{ minWidth: 800 }} stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 'bold', bgcolor: 'grey.100', width: '40px' }}>Рік</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', bgcolor: 'grey.100', width: '80px' }}>Марка</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', bgcolor: 'grey.100', width: '120px' }}>Модель</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', bgcolor: 'grey.100', width: '260px' }}>Комплектація</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', bgcolor: 'grey.100', width: '260px' }}>Двигун</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', bgcolor: 'grey.100', width: '40px' }}>Дії</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {cars.map((car) => (
                    <TableRow 
                      key={car.id}
                      sx={{ 
                        '&:hover': { bgcolor: 'grey.50' },
                        '&:last-child td, &:last-child th': { border: 0 },
                        bgcolor: editingCarState?.id === car.id ? 'primary.light' : 'inherit'
                      }}
                    >
                      <TableCell sx={{ py: 1 }}>{car.year}</TableCell>
                      <TableCell sx={{ py: 1 }}>{car.make}</TableCell>
                      <TableCell sx={{ py: 1 }}>{car.model}</TableCell>
                      <TableCell sx={{ py: 1 }}>{car.trim || '-'}</TableCell>
                      <TableCell sx={{ py: 1 }}>{car.engine || '-'}</TableCell>
                      <TableCell sx={{ py: 1 }}>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                          <IconButton
                            color="primary"
                            onClick={() => handleEditCar(car)}
                            size="small"
                          >
                            <EditIcon />
                          </IconButton>
                          <IconButton
                            color="error"
                            onClick={() => handleDeleteCar(car.id)}
                            size="small"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Скасувати</Button>
        <Button onClick={handleSave} variant="contained">
          Зберегти ({cars.length})
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CompatibleCarsModal;
export type { CompatibleCar };
