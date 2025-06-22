'use client';

import { useState, useEffect } from 'react';
import ImageWithFallback from './ImageWithFallback';
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Chip,
  Box,
  Skeleton,
} from '@mui/material';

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
  note?: string;
}

const CarsList = () => {
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCars = async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/cars');
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        setCars(data.cars);
      } catch (error) {
        console.error('Failed to fetch cars:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchCars();
  }, []);

  if (loading) {
    return (
      <Grid container spacing={2}>
        {Array.from(new Array(8)).map((_, index) => (
          <Grid item xs={12} sm={6} md={4} lg={3} key={index}>
            <Card sx={{ height: '100%' }}>
              <Skeleton variant="rectangular" width="100%" height={225} />
              <CardContent>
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
    <Grid container spacing={2}>
      {cars.map((car) => (
        <Grid item xs={12} sm={6} md={4} lg={3} key={car._id}>
          <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <ImageWithFallback
              src={car.images?.[0]}
              alt={`${car.brand} ${car.modelName}`}
              sx={{
                width: '100%',
                height: '225px',
                objectFit: 'cover',
              }}
            />
            <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
              <Typography gutterBottom variant="h6" component="div" sx={{ flexGrow: 1 }}>
                {car.brand} {car.modelName} {car.year && `(${car.year})`}
              </Typography>
              
              <Box sx={{ mt: 1 }}>
                {car.engine && <Typography variant="body2" color="text.secondary">Двигун: {car.engine}</Typography>}
                {car.body && <Typography variant="body2" color="text.secondary">Кузов: {car.body}</Typography>}
                {car.vin && <Typography variant="body2" color="text.secondary">VIN: {car.vin}</Typography>}
                {car.color && <Typography variant="body2" color="text.secondary">Колір: {car.color}</Typography>}
                {car.donorNumber && <Typography variant="body2" color="text.secondary">Донор: {car.donorNumber}</Typography>}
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
    </Grid>
  );
};

export default CarsList; 