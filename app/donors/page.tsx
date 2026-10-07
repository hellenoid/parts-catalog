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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Autocomplete,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
  Button,
  Paper,
  Divider,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ClearIcon from '@mui/icons-material/Clear';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import CarsList from '@/app/components/CarsList';
import SearchIcon from '@mui/icons-material/Search';
import ScrollToTop from '@/app/components/ScrollToTop';
import CarListContainer from '@/app/components/CarListContainer';
import CarImageUpload from '@/app/components/CarImageUpload';
import { useAuth } from '@/app/hooks/useAuth';
import { Buttons } from '@/app/components/buttons';
import { useNotificationContext } from '@/app/contexts/NotificationContext';

const debounce = (func: (...args: any[]) => void, delay: number) => {
  let timeoutId: NodeJS.Timeout;
  return function(this: any, ...args: any[]) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(this, args), delay);
  }
}

export default function DonorsPage() {
  const { isAuthenticated, isLoading, user, hasPermission } = useAuth();

  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Автомобілі донори - Каталог AT';
  }, []);
  
  const [searchInput, setSearchInput] = useState('');
  const [universalSearch, setUniversalSearch] = useState('');
  const [selectedSupply, setSelectedSupply] = useState('all');
  const [selectedSort, setSelectedSort] = useState('date');
  const [supplies, setSupplies] = useState<any[]>([]);
  const [cars, setCars] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCars, setTotalCars] = useState(0);
  const [skipSearchEffect, setSkipSearchEffect] = useState(true);
  const [addCarDialog, setAddCarDialog] = useState(false);
  const [editingCar, setEditingCar] = useState<any>(null);


  const [carForm, setCarForm] = useState({
    donorNumber: '',
    brand: '',
    modelName: '',
    body: '',
    equipment: '',
    engine: '',
    year: '',
    color: '',
    description: '',
    steeringWheel: '',
    driveTrain: '',
    transmissionType: '',
    transmissionModel: '',
    vin: '',
    mileage: '',
    mileageUnit: 'km',
    note: '',
    price: '',
    supply: '',
    images: [] as string[],
    cloudinaryImages: [] as Array<{ url: string; publicId: string; width?: number; height?: number; size?: number; format?: string }>,
  });

  const scrollTargetId = useRef<string | null>(null);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const { showNotification } = useNotificationContext();

  // Auto-generate donor number from VIN
  useEffect(() => {
    if (!editingCar && carForm.vin && carForm.vin.length >= 4) {
      const last4 = carForm.vin.slice(-4);
      const existingWithLast4 = cars.some((car: any) => car.donorNumber === last4);

      if (existingWithLast4 && carForm.vin.length >= 5) {
        setCarForm(prev => ({ ...prev, donorNumber: carForm.vin.slice(-5) }));
      } else if (!existingWithLast4) {
        setCarForm(prev => ({ ...prev, donorNumber: last4 }));
      }
    }
  }, [carForm.vin, cars, editingCar]);

  const debouncedSearch = useCallback(
    debounce((searchValue: string) => {
      setUniversalSearch(searchValue || '');
    }, 800),
    []
  );

  // Ефект для debounce
  useEffect(() => {
    debouncedSearch(searchInput);
  }, [searchInput, debouncedSearch]);

  const handleClearSearch = () => {
    setSearchInput('');
    setUniversalSearch('');
  };

  const handleClearAll = () => {
    setSearchInput('');
    setUniversalSearch('');
    setSelectedSupply('all');
    setSelectedSort('date');
  };

  const handleAddCar = () => {
    setCarForm({
      donorNumber: '',
      brand: '',
      modelName: '',
      body: '',
      equipment: '',
      engine: '',
      year: '',
      color: '',
      description: '',
      steeringWheel: '',
      driveTrain: '',
      transmissionType: '',
      transmissionModel: '',
      vin: '',
      mileage: '',
      mileageUnit: 'km',
      note: '',
      price: '',
      supply: '',
      images: [] as string[],
      cloudinaryImages: [] as Array<{ url: string; publicId: string; width?: number; height?: number; size?: number; format?: string }>,
    });
    setEditingCar(null);
    setAddCarDialog(true);
  };

  const handleEditCar = (car: any) => {
    setCarForm({
      donorNumber: car.donorNumber || '',
      brand: car.brand || '',
      modelName: car.modelName || '',
      body: car.body || '',
      equipment: car.equipment || '',
      engine: car.engine || '',
      year: car.year || '',
      color: car.color || '',
      description: car.description || '',
      steeringWheel: car.steeringWheel || '',
      driveTrain: car.driveTrain || '',
      transmissionType: car.transmissionType || '',
      transmissionModel: car.transmissionModel || '',
      vin: car.vin || '',
      mileage: car.mileage?.toString() || '',
      mileageUnit: car.mileageUnit || 'mi',
      note: car.note || '',
      price: car.price !== undefined && car.price !== null ? car.price.toString() : '',
      supply: car.supply || '',
      images: car.images || [],
      cloudinaryImages: car.cloudinaryImages || [],
    });
    setEditingCar(car);
    setAddCarDialog(true);
  };

  const handleCloseDialog = () => {
    setAddCarDialog(false);
    setEditingCar(null);
  };

  const handleSaveCar = async () => {
    try {
      if (!carForm.brand || !carForm.modelName) {
        showNotification('Марка та модель є обов\'язковими полями', 'error');
        return;
      }

      // Check for duplicate VIN in database
      if (carForm.vin) {
        const checkResponse = await fetch('/api/cars', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            checkDuplicate: true,
            vin: carForm.vin,
            excludeId: editingCar?._id
          }),
        });
        const checkData = await checkResponse.json();
        if (checkData.exists) {
          showNotification('Донор з таким VIN вже існує в базі даних', 'error');
          return;
        }
      }

      // Check for duplicate donor number in database
      if (carForm.donorNumber) {
        const checkResponse = await fetch('/api/cars', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            checkDuplicate: true,
            donorNumber: carForm.donorNumber,
            excludeId: editingCar?._id
          }),
        });
        const checkData = await checkResponse.json();
        if (checkData.exists) {
          showNotification('Донор з таким номером вже існує в базі даних', 'error');
          return;
        }
      }

      const carData = {
        ...carForm,
        mileage: carForm.mileage !== '' ? parseFloat(carForm.mileage) : undefined,
        mileageUnit: carForm.mileageUnit,
        price: carForm.price !== '' ? parseFloat(carForm.price) : 0,
        carType: 'donor',
        images: carForm.images,
        cloudinaryImages: carForm.cloudinaryImages || [],
      };

      console.log('Saving car with cloudinaryImages:', carData.cloudinaryImages);

      const url = editingCar ? `/api/cars?id=${editingCar._id}` : '/api/cars';
      const method = editingCar ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(carData),
      });

      if (response.ok) {
        showNotification(editingCar ? 'Донора успішно оновлено' : 'Донора успішно додано', 'success');
        setAddCarDialog(false);
        setEditingCar(null);
        setPage(0);
        setCars([]);
        setHasMore(true);
        fetchCars(0, universalSearch, selectedSupply, selectedSort);
      } else {
        const error = await response.json();
        showNotification(error.error || 'Помилка при збереженні автомобіля', 'error');
      }
    } catch (error) {
      console.error('Помилка при збереженні автомобіля:', error);
      showNotification('Помилка при збереженні автомобіля', 'error');
    }
  };

  const fetchCars = useCallback(async (pageNum: number, currentSearch: string, currentSupply: string = selectedSupply, sortBy: string = selectedSort) => {
    setIsLoadingMore(pageNum > 0);
    const params = new URLSearchParams({
      skip: (pageNum * 20).toString(),
      limit: '20',
    });
    if (currentSearch) {
      params.append('universalSearch', currentSearch);
    }
    // Фільтр тільки для донорів
    params.append('carType', 'donor');
    // Додаємо фільтр по поставці
    if (currentSupply !== 'all') {
      params.append('supply', currentSupply);
    }

    // Додаємо параметр сортування
    params.append('sortBy', sortBy);

    const res = await fetch(`/api/cars?${params.toString()}`);
    const data = await res.json();

    setTotalCars(data.total);

    setCars(prev => {
      const existingIds = new Set((prev || []).map(c => c._id));
      const newCars = (data.cars || []).filter((c: any) => !existingIds.has(c._id));
      return pageNum === 0 ? (data.cars || []) : [...(prev || []), ...newCars];
    });
    setHasMore(data.hasMore);
    setPage(pageNum);

    setIsLoadingMore(false);
  }, [selectedSupply, selectedSort]);

  const fetchSupplies = async () => {
    try {
      const res = await fetch('/api/supplies');
      const data = await res.json();
      if (data.success && data.data) {
        setSupplies(data.data);
      } else {
        setSupplies([]);
      }
    } catch (error) {
      console.error('Помилка при завантаженні поставок:', error);
      setSupplies([]);
    }
  };

  // Export to CSV
  const exportToCSV = useCallback(async () => {
    try {
      const XLSX = (await import('xlsx')).default;

      let allCars: any[] = [];
      let currentSkip = 0;
      let hasMoreCars = true;

      while (hasMoreCars) {
        try {
          const response = await fetch(`/api/cars?skip=${currentSkip}&limit=100&carType=donor`, {
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            }
          });

          if (response.ok) {
            const data = await response.json();
            allCars = allCars.concat(data.cars || []);
            hasMoreCars = data.hasMore || false;
            currentSkip += 100;
          } else {
            hasMoreCars = false;
          }
        } catch (error) {
          hasMoreCars = false;
        }
      }

      if (allCars.length === 0) {
        showNotification('Немає донорів для експорту.', 'warning');
        return;
      }

      const csvData = allCars.map(car => ({
        'Номер донора': car.donorNumber || '',
        'Поставка': car.supply || '',
        'Марка': car.brand || '',
        'Модель': car.modelName || '',
        'Кузов': car.body || '',
        'Комплектація': car.equipment || '',
        'Двигун': car.engine || '',
        'Рік': car.year || '',
        'Колір': car.color || '',
        'Пробіг': car.mileage || '',
        'Одиниця пробігу': car.mileageUnit || 'km',
        'Привід': car.driveTrain || '',
        'Тип КПП': car.transmissionType || '',
        'Модель КПП': car.transmissionModel || '',
        'Розташування керма': car.steeringWheel || '',
        'VIN': car.vin || '',
        'Ціна': car.price || '',
        'Опис': car.description || '',
        'Примітка': car.note || '',
        'Фото': car.images ? car.images.join('; ') : '',
        'Дата створення': car.createdAt ? new Date(car.createdAt).toLocaleDateString('uk-UA') : '',
      }));

      const worksheet = XLSX.utils.json_to_sheet(csvData);
      const csv = XLSX.utils.sheet_to_csv(worksheet);
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `донори_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showNotification('CSV файл успішно експортовано!', 'success');
    } catch (error) {
      showNotification('Помилка при експорті CSV', 'error');
    }
  }, [showNotification]);

  // Export to XLSX
  const exportToXLSX = useCallback(async () => {
    try {
      const XLSX = (await import('xlsx')).default;

      let allCars: any[] = [];
      let currentSkip = 0;
      let hasMoreCars = true;

      while (hasMoreCars) {
        try {
          const response = await fetch(`/api/cars?skip=${currentSkip}&limit=100&carType=donor`, {
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            }
          });

          if (response.ok) {
            const data = await response.json();
            allCars = allCars.concat(data.cars || []);
            hasMoreCars = data.hasMore || false;
            currentSkip += 100;
          } else {
            hasMoreCars = false;
          }
        } catch (error) {
          hasMoreCars = false;
        }
      }

      if (allCars.length === 0) {
        showNotification('Немає донорів для експорту.', 'warning');
        return;
      }

      const csvData = allCars.map(car => ({
        'Номер донора': car.donorNumber || '',
        'Поставка': car.supply || '',
        'Марка': car.brand || '',
        'Модель': car.modelName || '',
        'Кузов': car.body || '',
        'Комплектація': car.equipment || '',
        'Двигун': car.engine || '',
        'Рік': car.year || '',
        'Колір': car.color || '',
        'Пробіг': car.mileage || '',
        'Одиниця пробігу': car.mileageUnit || 'km',
        'Привід': car.driveTrain || '',
        'Тип КПП': car.transmissionType || '',
        'Модель КПП': car.transmissionModel || '',
        'Розташування керма': car.steeringWheel || '',
        'VIN': car.vin || '',
        'Ціна': car.price || '',
        'Опис': car.description || '',
        'Примітка': car.note || '',
        'Фото': car.images ? car.images.join('; ') : '',
        'Дата створення': car.createdAt ? new Date(car.createdAt).toLocaleDateString('uk-UA') : '',
      }));

      const worksheet = XLSX.utils.json_to_sheet(csvData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Донори');
      XLSX.writeFile(workbook, `донори_${new Date().toISOString().split('T')[0]}.xlsx`);
      showNotification('XLSX файл успішно експортовано!', 'success');
    } catch (error) {
      showNotification('Помилка при експорті XLSX', 'error');
    }
  }, [showNotification]);

  // Import from file
  const handleImport = useCallback(() => {
    const fileInput = document.getElementById('donors-file-upload') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  }, []);

  const handleFileImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const XLSX = (await import('xlsx')).default;
      const reader = new FileReader();

      reader.onload = async (event) => {
        try {
          const content = event.target?.result as string;
          let data: any[] = [];

          if (file.name.endsWith('.csv')) {
            const workbook = XLSX.read(content, { type: 'binary' });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            data = XLSX.utils.sheet_to_json(worksheet);
          } else if (file.name.endsWith('.xlsx')) {
            const workbook = XLSX.read(content, { type: 'binary' });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            data = XLSX.utils.sheet_to_json(worksheet);
          }

          let successCount = 0;
          let errorCount = 0;
          let duplicateCount = 0;

          for (const row of data) {
            try {
              const donorNumber = row['Номер донора'] || '';
              const vin = row['VIN'] || '';

              // Skip if both donorNumber and VIN are empty
              if (!donorNumber && !vin) {
                errorCount++;
                continue;
              }

              // Check for duplicates in database
              const checkResponse = await fetch('/api/cars', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  checkDuplicate: true,
                  vin: vin || undefined,
                  donorNumber: donorNumber || undefined,
                }),
              });
              const checkData = await checkResponse.json();

              if (checkData.exists) {
                duplicateCount++;
                continue;
              }

              const carData = {
                donorNumber,
                supply: row['Поставка'] || '',
                brand: row['Марка'] || '',
                modelName: row['Модель'] || '',
                body: row['Кузов'] || '',
                equipment: row['Комплектація'] || '',
                engine: row['Двигун'] || '',
                year: row['Рік'] || '',
                color: row['Колір'] || '',
                mileage: row['Пробіг'] ? parseFloat(row['Пробіг']) : undefined,
                mileageUnit: row['Одиниця пробігу'] || 'km',
                driveTrain: row['Привід'] || '',
                transmissionType: row['Тип КПП'] || '',
                transmissionModel: row['Модель КПП'] || '',
                steeringWheel: row['Розташування керма'] || '',
                vin,
                price: row['Ціна'] ? parseFloat(row['Ціна']) : undefined,
                description: row['Опис'] || '',
                note: row['Примітка'] || '',
                carType: 'donor',
              };

              const response = await fetch('/api/cars', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(carData),
              });

              if (response.ok) {
                successCount++;
              } else {
                errorCount++;
              }
            } catch (error) {
              errorCount++;
            }
          }

          const message = duplicateCount > 0
            ? `Імпорт завершено! Успішно: ${successCount}, Дублікатів пропущено: ${duplicateCount}, Помилок: ${errorCount}`
            : `Імпорт завершено! Успішно: ${successCount}, Помилок: ${errorCount}`;
          showNotification(message, 'success');

          showNotification(`Імпорт завершено! Успішно: ${successCount}, Помилок: ${errorCount}`, 'success');
          setPage(0);
          setCars([]);
          setHasMore(true);
          fetchCars(0, universalSearch, selectedSupply, selectedSort);
        } catch (error) {
          showNotification('Помилка при обробці файлу', 'error');
        }
      };

      reader.readAsBinaryString(file);
    } catch (error) {
      showNotification('Помилка при імпорті', 'error');
    }

    e.target.value = '';
  }, [showNotification, setPage, setCars, setHasMore, fetchCars, universalSearch, selectedSupply, selectedSort]);

  // Register global functions for Navigation component
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).exportToCSV = exportToCSV;
      (window as any).exportToXLSX = exportToXLSX;
      (window as any).handleImportClick = handleImport;
      (window as any).handleAddCar = handleAddCar;
    }
  }, [exportToCSV, exportToXLSX, handleImport, handleAddCar]);

  const loadMore = useCallback(() => {
    if (!isLoadingMore && hasMore) {
      fetchCars(page + 1, universalSearch);
    }
  }, [isLoadingMore, hasMore, page, universalSearch, fetchCars]);

  // Ефект для керування прокруткою
  useEffect(() => {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }

    // Завантажуємо список поставок
    fetchSupplies();

    const savedTargetId = sessionStorage.getItem('donorScrollTargetId');
    if (savedTargetId) {
      scrollTargetId.current = savedTargetId;
      sessionStorage.removeItem('donorScrollTargetId');
    }

    const handleScroll = () => {
      const carCards = document.querySelectorAll('[id^="6"]');
      let topCarId = null;
      for (const carCard of Array.from(carCards)) {
        const rect = carCard.getBoundingClientRect();
        if (rect.top >= 0) {
          topCarId = carCard.id;
          break;
        }
      }
      if (topCarId) {
        sessionStorage.setItem('donorScrollTargetId', topCarId);
      }
    };
    window.addEventListener('scroll', handleScroll);

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Ефект для збереження пошуку в localStorage
  useEffect(() => {
    if (universalSearch !== undefined) {
      localStorage.setItem('donorUniversalSearch', universalSearch);
    }
  }, [universalSearch]);

  // Ефект для збереження вибору поставки в localStorage
  useEffect(() => {
    if (selectedSupply !== undefined) {
      localStorage.setItem('donorSelectedSupply', selectedSupply);
    }
  }, [selectedSupply]);

  // Ефект для збереження вибору сортування в localStorage
  useEffect(() => {
    if (selectedSort !== undefined) {
      localStorage.setItem('donorSelectedSort', selectedSort);
    }
  }, [selectedSort]);

  // Початкове завантаження даних
  useEffect(() => {
    const savedSearch = localStorage.getItem('donorUniversalSearch');
    const savedSupply = localStorage.getItem('donorSelectedSupply');
    const savedSort = localStorage.getItem('donorSelectedSort');

    let initialSearch = '';
    let initialSupply = 'all';
    let initialSort = 'date';

    if (savedSearch && savedSearch !== 'null') {
      initialSearch = savedSearch;
      setUniversalSearch(savedSearch);
      setSearchInput(savedSearch);
    }

    if (savedSupply && savedSupply !== 'null') {
      initialSupply = savedSupply;
      setSelectedSupply(savedSupply);
    }

    if (savedSort && savedSort !== 'null') {
      initialSort = savedSort;
      setSelectedSort(savedSort);
    }

    setLoading(true);
    setCars([]);
    setPage(0);
    setHasMore(true);

    fetchCars(0, initialSearch, initialSupply, initialSort).then(() => {
      setLoading(false);
      setSkipSearchEffect(false);
    });
  }, [fetchCars]);

  // Ефект для скидання при пошуку
  useEffect(() => {
    if (skipSearchEffect) return;

    setLoading(true);
    setCars([]);
    setPage(0);
    setHasMore(true);

    fetchCars(0, universalSearch, selectedSupply, selectedSort).then(() => {
      setLoading(false);
    });
  }, [universalSearch, selectedSupply, selectedSort, fetchCars, skipSearchEffect]);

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
  }, [loading, cars, hasMore, loadMore]);

  return (
    <CarListContainer>
      <Box 
        sx={{ 
          position: 'sticky', 
          top: 64,
          zIndex: 1101,
          backgroundColor: 'background.paper',
          borderRadius: 1,
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
          p: 2,
          display: 'flex',
          flexDirection: 'column',
          gap: 2
        }}
      >
         {/* Основний рядок з пошуком та чипом */}
         <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
           <TextField
               fullWidth
               variant="outlined"
               label="Пошук (Марка, модель, двигун...)"
               size="small"
               value={searchInput || ''}
               onChange={(e) => setSearchInput(e.target.value)}
               InputProps={{
                 startAdornment: (
                   <InputAdornment position="start">
                     <SearchIcon />
                   </InputAdornment>
                 ),
                 endAdornment: searchInput ? (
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
           {hasPermission('carsDonorsEdit') && (
             <IconButton
               onClick={handleAddCar}
               color="primary"
               sx={{
                 backgroundColor: 'primary.main',
                 color: 'white',
                 '&:hover': {
                   backgroundColor: 'primary.dark',
                 }
               }}
               aria-label="Додати автомобіль"
             >
               <AddIcon />
             </IconButton>
           )}
         </Box>
         
         {/* Фільтр поставки */}
         <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', justifyContent: 'space-between' }}>
           <Autocomplete
             size="small"
             options={supplies || []}
             getOptionLabel={(option) => option?.name || ''}
             value={selectedSupply === 'all' ? null : (supplies || []).find(supply => supply.name === selectedSupply) || null}
             inputValue={selectedSupply === 'all' ? '' : selectedSupply}
             onInputChange={(event, newInputValue) => {
               if (newInputValue === '') {
                 setSelectedSupply('all');
               } else {
                 setSelectedSupply(newInputValue);
               }
             }}
             renderInput={(params) => (
               <TextField
                 {...params}
                 label="Поставка"
                 onChange={(e) => {
                   if (e.target.value === '') {
                     setSelectedSupply('all');
                   } else {
                     setSelectedSupply(e.target.value);
                   }
                 }}
               />
             )}
             sx={{ minWidth: 200 }}
             freeSolo
             clearOnEscape
             disableClearable={false}
             clearOnBlur={false}
           />
           <FormControl size="small" sx={{ minWidth: 150 }}>
             <InputLabel>Сортування</InputLabel>
             <Select
               value={selectedSort}
               label="Сортування"
               onChange={(e) => setSelectedSort(e.target.value)}
             >
               <MenuItem value="date">За датою</MenuItem>
               <MenuItem value="brand">За маркою</MenuItem>
             </Select>
           </FormControl>
           <IconButton
             onClick={handleClearAll}
             color="secondary"
             sx={{
               backgroundColor: 'transparent',
               border: '1px solid',
               borderColor: 'divider',
               ml: 'auto'
             }}
             aria-label="Очистити всі"
           >
             <ClearIcon />
           </IconButton>
         </Box>
      </Box>
      <CarsList
        cars={cars}
        loading={loading}
        isLoadingMore={isLoadingMore}
        hasMore={hasMore}
        loadMore={loadMore}
        onEdit={hasPermission('carsDonorsEdit') ? handleEditCar : undefined}
      />
      <ScrollToTop />

      {/* Прихований input для імпорту */}
      <input
        id="donors-file-upload"
        type="file"
        accept=".csv,.xlsx"
        style={{ display: 'none' }}
        onChange={handleFileImport}
      />

      {/* Діалог додавання/редагування автомобіля-донора */}
      <Dialog
        open={addCarDialog}
        onClose={(event, reason) => {
          if (reason === 'backdropClick') {
            return;
          }
          handleCloseDialog();
        }}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
          }
        }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6" fontWeight={600}>
              {editingCar ? 'Редагування донора' : 'Додати донора'}
            </Typography>
            <IconButton
              onClick={handleCloseDialog}
              sx={{
                color: 'text.secondary',
                '&:hover': {
                  color: 'text.primary',
                  backgroundColor: 'rgba(0, 0, 0, 0.04)'
                }
              }}
            >
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.primary' }}>
              Фотографії
            </Typography>
            {!carForm.donorNumber && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Спочатку введіть номер донора для завантаження фотографій
              </Typography>
            )}
            <CarImageUpload
              carNumber={carForm.donorNumber || ''}
              carType="donor"
              images={carForm.cloudinaryImages}
              onImagesChange={(images) => setCarForm({ ...carForm, cloudinaryImages: images })}
            />
          </Box>

          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.primary' }}>
              Основна інформація
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Марка"
                  value={carForm.brand}
                  onChange={(e) => setCarForm({ ...carForm, brand: e.target.value })}
                  autoComplete="off"
                  size="small"
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Модель"
                  value={carForm.modelName}
                  onChange={(e) => setCarForm({ ...carForm, modelName: e.target.value })}
                  autoComplete="off"
                  size="small"
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Рік випуску"
                  value={carForm.year}
                  onChange={(e) => setCarForm({ ...carForm, year: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="VIN"
                  value={carForm.vin}
                  onChange={(e) => setCarForm({ ...carForm, vin: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Номер донора"
                  value={carForm.donorNumber}
                  onChange={(e) => setCarForm({ ...carForm, donorNumber: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Autocomplete
                  freeSolo
                  options={supplies.map((s: any) => s.name)}
                  value={carForm.supply || null}
                  onChange={(_, newValue) => setCarForm({ ...carForm, supply: newValue || '' })}
                  onInputChange={(_, newInputValue) => setCarForm({ ...carForm, supply: newInputValue || '' })}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      fullWidth
                      label="Поставка"
                      autoComplete="off"
                      size="small"
                    />
                  )}
                  PaperComponent={({ children, ...other }) => (
                    <Paper {...other}>
                      {children}
                      <Divider />
                      <MenuItem
                        onClick={() => setCarForm({ ...carForm, supply: '' })}
                        sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
                      >
                        <AddIcon fontSize="small" />
                        <Typography variant="body2">Додати нову поставку</Typography>
                      </MenuItem>
                    </Paper>
                  )}
                />
              </Grid>
            </Grid>
          </Box>

          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.primary' }}>
              Характеристики
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Кузов"
                  value={carForm.body}
                  onChange={(e) => setCarForm({ ...carForm, body: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Комплектація"
                  value={carForm.equipment}
                  onChange={(e) => setCarForm({ ...carForm, equipment: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Двигун"
                  value={carForm.engine}
                  onChange={(e) => setCarForm({ ...carForm, engine: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Колір"
                  value={carForm.color}
                  onChange={(e) => setCarForm({ ...carForm, color: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <TextField
                    fullWidth
                    label="Пробіг"
                    type="number"
                    value={carForm.mileage}
                    onChange={(e) => setCarForm({ ...carForm, mileage: e.target.value })}
                    autoComplete="off"
                    size="small"
                  />
                  <FormControl size="small" sx={{ minWidth: 100 }}>
                    <InputLabel>Одиниця</InputLabel>
                    <Select
                      value={carForm.mileageUnit}
                      label="Одиниця"
                      onChange={(e) => setCarForm({ ...carForm, mileageUnit: e.target.value })}
                    >
                      <MenuItem value="km">км</MenuItem>
                      <MenuItem value="mi">миль</MenuItem>
                    </Select>
                  </FormControl>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth size="small">
                  <InputLabel>Привід</InputLabel>
                  <Select
                    value={carForm.driveTrain || ''}
                    label="Привід"
                    onChange={(e) => setCarForm({ ...carForm, driveTrain: e.target.value })}
                  >
                    <MenuItem value="">Не задано</MenuItem>
                    <MenuItem value="Передній">Передній</MenuItem>
                    <MenuItem value="Задній">Задній</MenuItem>
                    <MenuItem value="Повний">Повний</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth size="small">
                  <InputLabel>Тип КПП</InputLabel>
                  <Select
                    value={carForm.transmissionType || ''}
                    label="Тип КПП"
                    onChange={(e) => setCarForm({ ...carForm, transmissionType: e.target.value })}
                  >
                    <MenuItem value="">Не задано</MenuItem>
                    <MenuItem value="АКПП">АКПП</MenuItem>
                    <MenuItem value="МКПП">МКПП</MenuItem>
                    <MenuItem value="Варіатор">Варіатор</MenuItem>
                    <MenuItem value="Робот">Робот</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Модель КПП"
                  value={carForm.transmissionModel}
                  onChange={(e) => setCarForm({ ...carForm, transmissionModel: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth size="small">
                  <InputLabel>Розташування керма</InputLabel>
                  <Select
                    value={carForm.steeringWheel || ''}
                    label="Розташування керма"
                    onChange={(e) => setCarForm({ ...carForm, steeringWheel: e.target.value })}
                  >
                    <MenuItem value="">Не задано</MenuItem>
                    <MenuItem value="Лівий">Лівий</MenuItem>
                    <MenuItem value="Правий">Правий</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
          </Box>

          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'text.primary' }}>
              Додаткова інформація
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Ціна"
                  type="number"
                  value={carForm.price}
                  onChange={(e) => setCarForm({ ...carForm, price: e.target.value })}
                  autoComplete="off"
                  size="small"
                  InputProps={{
                    sx: {
                      '& input[type=number]::-webkit-inner-spin-button, & input[type=number]::-webkit-outer-spin-button': {
                        WebkitAppearance: 'none',
                        margin: 0,
                      },
                      '& input[type=number]': {
                        MozAppearance: 'textfield',
                      },
                    },
                  }}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Опис"
                  multiline
                  rows={2}
                  value={carForm.description}
                  onChange={(e) => setCarForm({ ...carForm, description: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Примітка"
                  multiline
                  rows={2}
                  value={carForm.note}
                  onChange={(e) => setCarForm({ ...carForm, note: e.target.value })}
                  autoComplete="off"
                  size="small"
                />
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, pt: 1 }}>
          <Buttons.Cancel onClick={handleCloseDialog} />
          <Buttons.Save
            onClick={handleSaveCar}
            text={editingCar ? 'Зберегти зміни' : 'Додати донора'}
          />
        </DialogActions>
      </Dialog>
    </CarListContainer>
  );
}
