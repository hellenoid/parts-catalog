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
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CarsList from '@/app/components/CarsList';
import SearchIcon from '@mui/icons-material/Search';
import ScrollToTop from '@/app/components/ScrollToTop';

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

export default function CarsPage() {
  const [universalSearch, setUniversalSearch] = useState('');
  const [cars, setCars] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCars, setTotalCars] = useState(0);
  const [isClient, setIsClient] = useState(false);
  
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
    setIsLoadingMore(false);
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

    const savedSearch = localStorage.getItem('carUniversalSearch');
    if (savedSearch) {
      try {
        setUniversalSearch(JSON.parse(savedSearch) || '');
      } catch (e) {
        localStorage.removeItem('carUniversalSearch');
      }
    }
    setIsClient(true);

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // Ефект для початкового завантаження та скидання при пошуку
  useEffect(() => {
    setLoading(true);
    fetchCars(0, universalSearch).then(() => {
      setLoading(false);
    });
  }, [universalSearch]);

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
    if (isClient) {
      localStorage.setItem('carUniversalSearch', JSON.stringify(universalSearch));
    }
  }, [universalSearch, isClient]);

  return (
    <Container maxWidth={false} sx={{ py: 2 }}>
      <Box 
        sx={{ 
          position: 'sticky', 
          top: 64, // Висота AppBar
          zIndex: 1101,
          backgroundColor: 'background.default',
          pt: 2,
          pb: 1,
          mb: 2,
          display: 'flex',
          gap: 2,
          alignItems: 'center'
        }}
      >
        <TextField
            fullWidth
            variant="outlined"
            label="Пошук (Марка, модель, двигун...)"
            size="small"
            value={universalSearch}
            onChange={(e) => setUniversalSearch(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
              endAdornment: isClient && universalSearch ? (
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
      <CarsList 
        cars={cars}
        loading={loading}
        isLoadingMore={isLoadingMore}
        hasMore={hasMore}
        loadMore={loadMore}
      />
      <ScrollToTop />
    </Container>
  );
} 