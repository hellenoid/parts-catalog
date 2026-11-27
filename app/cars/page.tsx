'use client';

import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import {
  Box,
  Container,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
  Chip,
  InputAdornment,
  IconButton,
  Tabs,
  Tab,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Fab,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import CarsList from '../components/CarsList';
import CarListContainer from '../components/CarListContainer';
import ErrorBoundary from '../components/ErrorBoundary';

// Імпортуємо єдині налаштування
const TILE_CONFIG = {
  container: {
    px: { xs: 1, sm: 2 }, // 8px mobile, 16px desktop
  }
} as const;

import SearchIcon from '@mui/icons-material/Search';
import ScrollToTop from '@/app/components/ScrollToTop';
import { useNotificationContext } from '../contexts/NotificationContext';

const throttle = (func: () => void, limit: number) => {
  let inThrottle: boolean;
  return function() {
    if (!inThrottle) {
      func();
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  }
}

function CarsPageContent() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Автомобілі - Каталог AT';
  }, []);
  
  const { showNotification } = useNotificationContext();
  const [universalSearch, setUniversalSearch] = useState('');
  const [cars, setCars] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCars, setTotalCars] = useState(0);
  const [activeTab, setActiveTab] = useState(0); // 0 - Донори, 1 - На продаж
  const [isTabSwitching, setIsTabSwitching] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [addCarDialog, setAddCarDialog] = useState(false);
  const [editingCar, setEditingCar] = useState<any>(null);
  const [carForm, setCarForm] = useState({
    brand: '',
    modelName: '',
    carType: 'donor',
    donorNumber: '',
    year: '',
    engine: '',
    color: '',
    price: '',
    description: ''
  });
  
  const scrollTargetId = useRef<string | null>(null);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const handleClearSearch = () => {
    setUniversalSearch('');
  };


  const fetchCars = async (pageNum: number, currentSearch: string) => {
    setIsLoadingMore(pageNum > 0);
    const params = new URLSearchParams({
      skip: (pageNum * 20).toString(),
      limit: '20',
    });
    if (currentSearch) {
      params.append('universalSearch', currentSearch);
    }
    // Додаємо фільтр по типу автомобіля
    const carType = activeTab === 0 ? 'donor' : 'restored';
    params.append('carType', carType);

    const res = await fetch(`/api/cars?${params.toString()}`);
    const data = await res.json();
    setTotalCars(data.total);
    
    setCars(prev => {
      const existingIds = new Set(prev.map(c => c._id));
      const newCars = data.cars.filter((c: any) => !existingIds.has(c._id));
      return pageNum === 0 ? data.cars : [...prev, ...newCars];
    });
    setHasMore(data.hasMore);
    setPage(pageNum);
    
    // Додаємо мінімальний час для індикатора завантаження
    if (pageNum > 0) {
      setTimeout(() => setIsLoadingMore(false), 300);
    } else {
      setIsLoadingMore(false);
    }
    return data;
  };
  
  const loadMore = () => {
    if (!isLoadingMore && hasMore) {
      fetchCars(page + 1, universalSearch);
    }
  };

  // Ефект для керування прокруткою
  useEffect(() => {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }

    const savedSearch = localStorage.getItem('carUniversalSearch');
    if (savedSearch && savedSearch !== 'null') {
      setUniversalSearch(savedSearch);
    }

    const savedTargetId = sessionStorage.getItem('carCatalogScrollTargetId');
    if (savedTargetId) {
      scrollTargetId.current = savedTargetId;
      sessionStorage.removeItem('carCatalogScrollTargetId');
    }

    const handleScroll = () => {
      const carCards = document.querySelectorAll('[id^="6"]'); // Простий селектор для ID, що починаються з 6
      let topCarId = null;
      for (const carCard of Array.from(carCards)) {
        const rect = carCard.getBoundingClientRect();
        if (rect.top >= 0) {
          topCarId = carCard.id;
          break;
        }
      }
      if (topCarId) {
        sessionStorage.setItem('carCatalogScrollTargetId', topCarId);
      }
    };
    window.addEventListener('scroll', handleScroll);

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Ефект для початкового завантаження та скидання при пошуку
  useEffect(() => {
    
    // Очищуємо список одразу при зміні вкладки або пошуку
    setCars([]);
    setTotalCars(0);
    setLoading(true);
    setDataLoaded(false);
    setPage(0); // Скидаємо сторінку
    setHasMore(true); // Скидаємо прапорець "більше даних"
    
    // Додаємо мінімальний час завантаження щоб скелетони встигли відобразитися
    Promise.all([
      fetchCars(0, universalSearch),
      new Promise(resolve => setTimeout(resolve, 500)) // Мінімум 500мс
    ]).then(() => {
      setLoading(false);
      setIsTabSwitching(false);
      setDataLoaded(true);
    });
  }, [universalSearch, activeTab]); // Додаємо activeTab до залежностей

  // Додатковий useEffect для початкового завантаження даних
  useEffect(() => {
    // Якщо дані ще не завантажені і є автентифікація, завантажуємо їх
    if (cars.length === 0 && !loading && !isTabSwitching && dataLoaded) {
      fetchCars(0, universalSearch);
    }
  }, [cars.length, loading, isTabSwitching, dataLoaded, universalSearch]);

  // Ефект для відновлення скролу по ID
  useLayoutEffect(() => {
    if (loading || scrollTargetId.current === null) {
      return;
    }

    const targetElement = document.getElementById(scrollTargetId.current);

    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'instant', block: 'start' });
      scrollTargetId.current = null;
    } else if (hasMore) {
      loadMore();
    } else {
      scrollTargetId.current = null;
    }
  }, [loading, cars, hasMore]);

  useEffect(() => {
    localStorage.setItem('carUniversalSearch', universalSearch || '');
  }, [universalSearch]);


  // Отримуємо дозволи користувача
  useEffect(() => {
    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          credentials: 'include'
        });
        if (response.ok) {
          const data = await response.json();
          setUserPermissions(data.permissions);
        }
      } catch (error) {
      }
    };
    fetchUserPermissions();
  }, []);

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    
    // Одразу очищуємо список і показуємо скелетони при перемиканні вкладок
    setIsTabSwitching(true);
    setCars([]);
    setTotalCars(0);
    setLoading(true);
    setDataLoaded(false);
    
    setActiveTab(newValue);
  };

  const handleAddCar = () => {
    setCarForm({
      brand: '',
      modelName: '',
      carType: activeTab === 0 ? 'donor' : 'restored',
      donorNumber: '',
      year: '',
      engine: '',
      color: '',
      price: '',
      description: ''
    });
    setEditingCar(null);
    setAddCarDialog(true);
  };

  const handleEditCar = (car: any) => {
    setCarForm({
      brand: car.brand || '',
      modelName: car.modelName || '',
      carType: car.carType || 'donor',
      donorNumber: car.donorNumber || '',
      year: car.year || '',
      engine: car.engine || '',
      color: car.color || '',
      price: car.price || '',
      description: car.description || ''
    });
    setEditingCar(car);
    setAddCarDialog(true);
  };

  const handleSaveCar = async () => {
    try {
      const url = editingCar ? `/api/cars/${editingCar._id}` : '/api/cars';
      const method = editingCar ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(carForm),
      });

      if (response.ok) {
        setAddCarDialog(false);
        // Оновлюємо список автомобілів
        setLoading(true);
        setCars([]);
        setPage(0);
        setHasMore(true);
        fetchCars(0, universalSearch).then(() => {
          setLoading(false);
        });
      } else {
        const error = await response.json();
        showNotification(`Помилка збереження: ${error.error}`, 'error');
      }
    } catch (error) {
      showNotification('Помилка збереження автомобіля', 'error');
    }
  };

  const handleDeleteCar = async (carId: string) => {
    if (!confirm('Ви впевнені, що хочете видалити цей автомобіль?')) {
      return;
    }

    try {
      const response = await fetch(`/api/cars/${carId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (response.ok) {
        // Оновлюємо список автомобілів
        setLoading(true);
        setCars([]);
        setPage(0);
        setHasMore(true);
        fetchCars(0, universalSearch).then(() => {
          setLoading(false);
        });
      } else {
        const error = await response.json();
        showNotification(`Помилка видалення: ${error.error}`, 'error');
      }
    } catch (error) {
      showNotification('Помилка видалення автомобіля', 'error');
    }
  };

  return (
    <CarListContainer>
      {/* Вкладки та пошук в одному блоці */}
      <Box 
        sx={{ 
          borderBottom: 1, 
          borderColor: 'divider', 
          mb: 2,
          position: 'sticky', 
          top: 64, // Висота AppBar
          zIndex: 1101,
          backgroundColor: 'background.default',
          py: 1
        }}
      >
        {/* Вкладки */}
        <Tabs 
          value={activeTab} 
          onChange={handleTabChange} 
          aria-label="car type tabs"
          variant="fullWidth"
          sx={{ minHeight: 'auto', mb: 2 }}
        >
          <Tab 
            label="Донори" 
            disabled={!userPermissions?.carsDonors}
            sx={{ minHeight: 'auto', py: 1 }}
          />
          <Tab 
            label="На продаж" 
            disabled={!userPermissions?.carsRestored}
            sx={{ minHeight: 'auto', py: 1 }}
          />
        </Tabs>
        
        {/* Пошук */}
        <Box 
          sx={{ 
            display: 'flex',
            gap: 2,
            alignItems: 'center',
            px: 1
          }}
        >
          <TextField
              fullWidth
              variant="outlined"
              label="Пошук (Марка, модель, двигун...)"
              size="small"
              value={universalSearch || ''}
              onChange={(e) => setUniversalSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
                endAdornment: universalSearch ? (
                  <InputAdornment position="end">
                    <IconButton
                      edge="end"
                      size="small"
                      onClick={handleClearSearch}
                    >
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              }}
          />
          <Chip label={`Знайдено: ${totalCars}`} sx={{ bgcolor: '#FFD600', color: '#333', fontWeight: 600, whiteSpace: 'nowrap' }} />
        </Box>
      </Box>

      {/* Список автомобілів */}
      <CarsList 
        cars={cars}
        loading={loading}
        isLoadingMore={isLoadingMore}
        hasMore={hasMore}
        loadMore={loadMore}
        isTabSwitching={isTabSwitching}
        dataLoaded={dataLoaded}
      />

      {/* Кнопка додавання автомобіля */}
      {(userPermissions?.carsDonors || userPermissions?.carsRestored) && (
        <Fab
          color="primary"
          aria-label="add car"
          sx={{ position: 'fixed', bottom: 16, right: 16 }}
          onClick={handleAddCar}
        >
          <AddIcon />
        </Fab>
      )}

      {/* Діалог додавання/редагування автомобіля */}
      <Dialog 
        open={addCarDialog} 
        onClose={() => setAddCarDialog(false)} 
        maxWidth="lg" 
        fullWidth
        sx={{
          '& .MuiDialog-paper': {
            margin: { xs: 1, sm: 2 }, // Зменшені відступи з боків
            maxHeight: '90vh', // Максимальна висота
            width: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)' }, // Ширина з урахуванням відступів
            maxWidth: { xs: 'none', sm: '1000px' } // Максимальна ширина для великих екранів
          }
        }}
      >
        <DialogTitle>
          {editingCar ? 'Редагувати автомобіль' : 'Додати автомобіль'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Марка"
                value={carForm.brand}
                onChange={(e) => setCarForm({ ...carForm, brand: e.target.value })}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Модель"
                value={carForm.modelName}
                onChange={(e) => setCarForm({ ...carForm, modelName: e.target.value })}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Тип автомобіля</InputLabel>
                <Select
                  value={carForm.carType}
                  onChange={(e) => setCarForm({ ...carForm, carType: e.target.value })}
                  label="Тип автомобіля"
                >
                  <MenuItem value="donor">Донор</MenuItem>
                  <MenuItem value="restored">На продаж</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Номер донора"
                value={carForm.donorNumber}
                onChange={(e) => setCarForm({ ...carForm, donorNumber: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Рік"
                value={carForm.year}
                onChange={(e) => setCarForm({ ...carForm, year: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Двигун"
                value={carForm.engine}
                onChange={(e) => setCarForm({ ...carForm, engine: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Колір"
                value={carForm.color}
                onChange={(e) => setCarForm({ ...carForm, color: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Ціна"
                type="number"
                value={carForm.price}
                onChange={(e) => setCarForm({ ...carForm, price: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Опис"
                multiline
                rows={3}
                value={carForm.description}
                onChange={(e) => setCarForm({ ...carForm, description: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddCarDialog(false)}>Скасувати</Button>
          <Button onClick={handleSaveCar} variant="contained">
            {editingCar ? 'Оновити' : 'Додати'}
          </Button>
        </DialogActions>
      </Dialog>

      <ScrollToTop />
    </CarListContainer>
  );
}

export default function CarsPage() {
  return (
    <ErrorBoundary>
      <CarsPageContent />
    </ErrorBoundary>
  );
} 
