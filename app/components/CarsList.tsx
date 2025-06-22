'use client';

import { useState, useEffect } from 'react';
import ImageWithFallback from './ImageWithFallback';
import ImageGallery from './ImageGallery';
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Skeleton,
  Dialog,
  IconButton
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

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
}

const PAGE_SIZE = 20;

const CarsList = () => {
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const fetchCars = async (pageNum: number) => {
    const skip = pageNum * PAGE_SIZE;
    const res = await fetch(`/api/cars?skip=${skip}&limit=${PAGE_SIZE}`);
    const data = await res.json();
    return data;
  };

  useEffect(() => {
    setLoading(true);
    fetchCars(0).then(data => {
      setCars(data.cars);
      setHasMore(data.hasMore);
      setLoading(false);
      setPage(0);
    });
  }, []);

  const loadMore = async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);
    const nextPage = page + 1;
    const data = await fetchCars(nextPage);
    setCars(prev => {
      const existingIds = new Set(prev.map(car => car._id));
      const newUnique = data.cars.filter((car: Car) => !existingIds.has(car._id));
      return [...prev, ...newUnique];
    });
    setHasMore(data.hasMore);
    setPage(nextPage);
    setIsLoadingMore(false);
  };

  // Infinite scroll по window
  useEffect(() => {
    const handleScroll = () => {
      if (
        window.innerHeight + window.scrollY >= document.body.offsetHeight - 300 &&
        hasMore &&
        !isLoadingMore
      ) {
        loadMore();
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [hasMore, isLoadingMore, page]);

  if (loading) {
    return (
      <Grid container spacing={2}>
        {Array.from(new Array(PAGE_SIZE)).map((_, index) => (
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
          <Grid item xs={12} key={car._id}>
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
                <ImageGallery images={car.images || []} fullscreen={false} />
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
                <Box sx={{ mt: 1 }}>
                  {car.engine && <Typography variant="body2" color="text.secondary">Двигун: {car.engine}</Typography>}
                  {car.body && <Typography variant="body2" color="text.secondary">Кузов: {car.body}</Typography>}
                  {car.vin && <Typography variant="body2" color="text.secondary">VIN: {car.vin}</Typography>}
                  {car.color && <Typography variant="body2" color="text.secondary">Колір: {car.color}</Typography>}
                  {car.mileage !== undefined && (
                    <Typography variant="body2" color="text.secondary">
                      Пробіг: {car.mileage.toLocaleString()} mi ({Math.round(car.mileage * 1.60934).toLocaleString()} км)
                    </Typography>
                  )}
                </Box>
                {car.price !== undefined && car.price > 0 && (
                  <Typography variant="h5" color="primary" sx={{ mt: 'auto', pt: 1, alignSelf: 'flex-start' }}>
                    ${car.price.toLocaleString()}
                  </Typography>
                )}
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