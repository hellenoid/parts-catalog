'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import ImageWithFallback from './ImageWithFallback';
import ImageGallery from './ImageGallery';
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Skeleton,
} from '@mui/material';
import Link from 'next/link';
import DonorPartsLink from './DonorPartsLink';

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
}

interface CarsListProps {
  cars: Car[];
  loading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;
}

const CarsList: React.FC<CarsListProps> = ({ cars, loading, isLoadingMore, hasMore, loadMore }) => {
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

  if (loading) {
    return (
      <Grid container spacing={2}>
        {Array.from(new Array(10)).map((_, index) => (
          <Grid item xs={12} key={index}>
            <Card sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' } }}>
              <Skeleton variant="rectangular" sx={{ width: { xs: '100%', sm: 320 }, aspectRatio: '4/3', flexShrink: 0 }} />
              <CardContent sx={{ flexGrow: 1 }}>
                <Skeleton variant="text" sx={{ fontSize: '1.25rem' }} />
                <Skeleton variant="text" width="60%" />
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
      <Grid container spacing={2}>
        {cars.map((car) => (
          <Grid item xs={12} key={car._id} id={car._id}>
            <Card sx={{ height: '100%', display: 'flex', flexDirection: { xs: 'column', sm: 'row' } }}>
              {/* Галерея фото ліворуч на sm+, зверху на xs */}
              <Box
                sx={{
                  touchAction: 'pan-y',
                  aspectRatio: '4/3',
                  width: { xs: '100%', sm: 320 },
                  minWidth: { sm: 240 },
                  maxWidth: { sm: 400 },
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ImageGallery 
                  images={car.images || []} 
                  fullscreen={true} 
                  itemNumber={car.donorNumber} 
                />
              </Box>
              <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Typography gutterBottom variant="h6" component="div" sx={{ flexGrow: 1 }}>
                    {car.brand} {car.modelName} {car.year && `(${car.year})`}
                  </Typography>
                  {car.donorNumber && (
                    <Typography variant="body2" sx={{ color: 'error.main', fontWeight: 'bold', whiteSpace: 'nowrap', ml: 2 }}>
                      # {car.donorNumber}
                    </Typography>
                  )}
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mt: 1, gap: 2 }}>
                  <Box>
                    {car.engine && <Typography variant="body2" color="text.secondary">Двигун: {car.engine}</Typography>}
                    {car.body && <Typography variant="body2" color="text.secondary">Кузов: {car.body}</Typography>}
                    {car.vin && <Typography variant="body2" color="text.secondary">VIN: {car.vin}</Typography>}
                    {car.color && <Typography variant="body2" color="text.secondary">Колір: {car.color}</Typography>}
                    {car.mileage !== undefined && (
                      <Typography variant="body2" color="text.secondary">
                        Пробіг: {car.mileage.toLocaleString()} mi ({Math.round(car.mileage * 1.60934).toLocaleString()} км)
                      </Typography>
                    )}
                    {car.supply && <Typography variant="body2" color="text.secondary">Поставка: {car.supply}</Typography>}
                  </Box>
                </Box>

                {/* Блок, притиснутий до низу */}
                <Box sx={{ mt: 'auto', pt: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                  {/* Ціна ліворуч */}
                  {car.price !== undefined && car.price > 0 && (
                    <Typography variant="h5" color="primary">
                      ${car.price.toLocaleString()}
                    </Typography>
                  )}
                  {/* Блок з запчастинами праворуч */}
                  <Box>
                    {car.donorNumber && <DonorPartsLink donorNumber={car.donorNumber} />}
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
        {isLoadingMore && (
          <Grid item xs={12} sx={{ textAlign: 'center', py: 2 }}>
            <Skeleton variant="rectangular" width={200} height={40} sx={{ mx: 'auto' }} />
          </Grid>
        )}
      </Grid>
    </>
  );
};

export default CarsList; 