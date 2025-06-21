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
} from '@mui/material';

interface Car {
  _id: string;
  images: string[];
  brand: string;
  modelName: string;
  vin?: string;
  year?: string;
  price: number;
}

const CarsList = () => {
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCars = async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/cars?limit=100');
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
    return <div>Завантаження...</div>;
  }

  return (
    <Grid container spacing={2}>
      {cars.map((car) => (
        <Grid item xs={12} sm={6} md={4} lg={3} key={car._id}>
          <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <ImageWithFallback
              src={car.images[0]}
              alt={`${car.brand} ${car.modelName}`}
              sx={{
                width: '100%',
                height: '225px',
                objectFit: 'cover',
              }}
            />
            <CardContent sx={{ flexGrow: 1 }}>
              <Typography gutterBottom variant="h6" component="div">
                {car.brand} {car.modelName}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                VIN: {car.vin || 'N/A'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Рік: {car.year || 'N/A'}
              </Typography>
              <Typography variant="h5" color="primary" sx={{ mt: 1 }}>
                ${car.price.toLocaleString()}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      ))}
    </Grid>
  );
};

export default CarsList; 