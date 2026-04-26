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
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ClearIcon from '@mui/icons-material/Clear';
import CarsList from '@/app/components/CarsList';
import SearchIcon from '@mui/icons-material/Search';
import ScrollToTop from '@/app/components/ScrollToTop';
import CarListContainer from '@/app/components/CarListContainer';

const debounce = (func: (...args: any[]) => void, delay: number) => {
  let timeoutId: NodeJS.Timeout;
  return function(this: any, ...args: any[]) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(this, args), delay);
  }
}

export default function DonorsPage() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Автомобілі донори - Каталог AT';
  }, []);
  
  const [searchInput, setSearchInput] = useState('');
  const [universalSearch, setUniversalSearch] = useState('');
  const [selectedSupply, setSelectedSupply] = useState('all');
  const [supplies, setSupplies] = useState<any[]>([]);
  const [cars, setCars] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCars, setTotalCars] = useState(0);
  
  const scrollTargetId = useRef<string | null>(null);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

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
  };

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

  const fetchCars = useCallback(async (pageNum: number, currentSearch: string, currentSupply: string = selectedSupply, sortBy: string = 'date') => {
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
    
    // Додаємо мінімальний час для індикатора завантаження
    if (pageNum > 0) {
      setTimeout(() => setIsLoadingMore(false), 300);
    } else {
      setIsLoadingMore(false);
    }
    return data;
  }, [selectedSupply]);
  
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

    const savedSearch = localStorage.getItem('donorUniversalSearch');
    const savedSupply = localStorage.getItem('donorSelectedSupply');
    
    let initialSearch = '';
    let initialSupply = 'all';
    
    if (savedSearch && savedSearch !== 'null') {
      initialSearch = savedSearch;
      setUniversalSearch(savedSearch);
      setSearchInput(savedSearch);
    }

    if (savedSupply && savedSupply !== 'null') {
      initialSupply = savedSupply;
      setSelectedSupply(savedSupply);
    }

    // Завантажуємо список поставок
    fetchSupplies();
    
    // Завантажуємо дані з відновленими параметрами
    fetchCars(0, initialSearch, initialSupply);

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

  // Ефект для початкового завантаження та скидання при пошуку
  useEffect(() => {
    setLoading(true);
    setCars([]);
    setPage(0);
    setHasMore(true);
    
    // Додаємо мінімальний час завантаження щоб скелетони встигли відобразитися
    Promise.all([
      fetchCars(0, universalSearch, selectedSupply),
      new Promise(resolve => setTimeout(resolve, 500)) // Мінімум 500мс
    ]).then(() => {
      setLoading(false);
    });
  }, [universalSearch, selectedSupply, fetchCars]);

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

  useEffect(() => {
    localStorage.setItem('donorUniversalSearch', universalSearch || '');
  }, [universalSearch]);

  useEffect(() => {
    localStorage.setItem('donorSelectedSupply', selectedSupply || 'all');
  }, [selectedSupply]);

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
      />
      <ScrollToTop />
    </CarListContainer>
  );
}
