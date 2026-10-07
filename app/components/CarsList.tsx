'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ImageWithFallback from './ImageWithFallback';
import ImageGallery from './ImageGallery';
import VehicleCard from './VehicleCard';
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Skeleton,
  CircularProgress,
  Snackbar,
  Alert,
} from '@mui/material';
import Link from 'next/link';
import DonorPartsLink from './DonorPartsLink';

// Єдині налаштування для відступів плиток
const TILE_CONFIG = {
  container: {
    px: { xs: 2, sm: 3 }, // Стандартні відступи контейнера
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center' // Центрування контейнера по горизонталі
  },
  grid: {
    spacing: { xs: 2, sm: 4 }, // Стандартні відступи між плитками
    px: { xs: 1, sm: 2 }, // Стандартні бічні відступи
    justifyContent: 'center' // Центрування сітки по горизонталі
  },
  gridItem: {
    px: { xs: 0.5, sm: 0.5 }, // 4px для кожної плитки
  },
  card: {
    borderRadius: { xs: 1, sm: 1 }, // 8px скруглення
  }
} as const;

interface Car {
  _id: string;
  images: string[];
  brand: string;
  modelName: string;
  vin?: string;
  year?: string;
  price?: number;
  donorNumber: string;
  engine?: string;
  body?: string;
  color?: string;
  mileage?: number;
  note?: string;
  supply?: string;
  driveTrain?: string;
  partsCount?: number; // Додано поле partsCount
}

interface CarsListProps {
  cars: Car[];
  loading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;
  onCarClick?: (car: Car) => void;
  onEdit?: (car: Car) => void;
  isTabSwitching?: boolean;
  dataLoaded?: boolean;
}

const CarsList: React.FC<CarsListProps> = ({ cars, loading, isLoadingMore, hasMore, loadMore, onCarClick, onEdit, isTabSwitching, dataLoaded }) => {
  const router = useRouter();
  const [copySuccess, setCopySuccess] = useState(false);

  // Infinite scroll по window
  useEffect(() => {
    const handleScroll = () => {
      if (
        window.innerHeight + window.scrollY >= document.body.offsetHeight - 500 &&
        hasMore &&
        !isLoadingMore
      ) {
        loadMore();
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [hasMore, isLoadingMore, loadMore]);

  const handleCopyVIN = async (vin: string, event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(vin);
      setCopySuccess(true);
    } catch (error) {
      // Fallback для старих браузерів
      const textArea = document.createElement('textarea');
      textArea.value = vin;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopySuccess(true);
    }
  };

  if (loading || isTabSwitching || (dataLoaded !== undefined && !dataLoaded)) {
    return (
      <Grid container spacing={TILE_CONFIG.grid.spacing} sx={{ pt: 2 }}>
        {Array.from(new Array(12)).map((_, index) => (
          <Grid item xs={12} sm={6} lg={4} xl={3} key={index} sx={{ 
              width: { xs: 'calc(100% - 32px)', sm: '100%', md: '100%', lg: '100%', xl: '100%' },
              mx: { xs: 'auto', sm: 0, md: 0, lg: 0, xl: 0 } // Центрування на мобільних коли одна плитка
            }}>
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <Skeleton variant="rectangular" sx={{ aspectRatio: '16/9' }} />
              <CardContent sx={{ flexGrow: 1, p: 2 }}>
                <Skeleton variant="text" sx={{ fontSize: '1.25rem', mb: 1 }} />
                <Skeleton variant="text" width="80%" sx={{ mb: 1 }} />
                <Skeleton variant="text" width="60%" sx={{ mb: 2 }} />
                <Skeleton variant="text" width="40%" />
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    );
  }

  return (
    <>
      <Snackbar 
        open={copySuccess} 
        autoHideDuration={2000} 
        onClose={() => setCopySuccess(false)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        sx={{ top: 16 }}
      >
        <Alert onClose={() => setCopySuccess(false)} severity="success" sx={{ width: '100%' }}>
          VIN скопійовано в буфер обміну!
        </Alert>
      </Snackbar>
      {cars.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Typography variant="h6" color="text.secondary">
            Автомобілі не знайдено
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Спробуйте змінити критерії пошуку
          </Typography>
        </Box>
      ) : (
        <Grid container spacing={TILE_CONFIG.grid.spacing} sx={{ pt: 2 }}>
          {cars.map((car) => (
          <Grid item xs={12} sm={6} lg={4} xl={3} key={car._id} id={car._id} sx={{ 
              width: { xs: 'calc(100% - 32px)', sm: '100%', md: '100%', lg: '100%', xl: '100%' },
              mx: { xs: 'auto', sm: 0, md: 0, lg: 0, xl: 0 } // Центрування на мобільних коли одна плитка
            }}>
            <VehicleCard
              vehicle={{
                ...car,
                bodyType: car.body, // Маппінг body -> bodyType
                images: car.images || [],
                cloudinaryImages: (car as any).cloudinaryImages || [],
                brand: car.brand,
                modelName: car.modelName,
                year: car.year,
                engine: car.engine,
                vin: car.vin,
                color: car.color,
                mileage: car.mileage,
                status: car.supply === 'В дорозі' ? 'in_transit' : 'available',
                supply: car.supply,
                donorNumber: car.donorNumber,
                price: car.price,
                partsCount: car.partsCount || 0 // Додано partsCount
              }}
              type="donor"
              onCardClick={onCarClick}
              onEdit={onEdit}
              onPartsClick={(car) => {
                // Перехід до каталогу запчастин за номером донора
                if (car.donorNumber) {
                  router.push(`/catalog?donorNumber=${car.donorNumber}`);
                }
              }}
            />
          </Grid>
          ))}
          {isLoadingMore && (
            <Grid item xs={12} sx={{ textAlign: 'center', py: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2 }}>
                <CircularProgress 
                  size={32} 
                  thickness={4}
                  sx={{ color: 'primary.main' }}
                />
                <Typography color="text.secondary" variant="body1">
                  Завантаження...
                </Typography>
              </Box>
            </Grid>
          )}
        </Grid>
      )}
    </>
  );
};

export default CarsList; 
