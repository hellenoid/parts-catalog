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
  id: string;
  donorNumber?: string;
  images: string[];
  storage?: string; // Поставка
  brand: string;
  model: string;
  body?: string;
  equipment?: string;
  engine?: string;
  year?: string;
  color?: string;
  status?: string;
  description?: string;
  steeringWheel?: string;
  driveTrain?: string;
  transmissionType?: string;
  transmissionModel?: string;
  vin?: string;
  mileage?: number;
  note?: string;
  price: number; // Додаємо ціну
}

const CarsList = () => {
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCars = async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/parts?limit=100'); // Збільшуємо ліміт, щоб отримати більше даних
        const data = await response.json();
        const filteredCars = data.parts.filter((part: Car) => part.vin);
        setCars(filteredCars);
      } catch (error) {
        console.error("Failed to fetch cars:", error);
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
        <Grid item xs={12} sm={6} md={4} lg={3} key={car.id}>
          <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <ImageWithFallback
              src={car.images && car.images.length > 0 ? car.images[0] : ''}
              alt={`${car.brand} ${car.model}`}
              sx={{ height: 200, objectFit: 'cover' }}
            />
            <CardContent sx={{ flexGrow: 1 }}>
              <Typography gutterBottom variant="h6" component="div">
                {car.brand} {car.model}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {car.year} • {car.engine} • {car.body}
              </Typography>
               <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                VIN: {car.vin || 'N/A'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Пробіг: {car.mileage ? `${car.mileage.toLocaleString()} км` : 'N/A'}
              </Typography>
            </CardContent>
            <Box sx={{ p: 2, pt: 0 }}>
              <Chip label={`${car.price.toLocaleString()} $`} color="primary" sx={{ mr: 1 }} />
              {car.status && <Chip label={car.status} variant="outlined" />}
            </Box>
          </Card>
        </Grid>
      ))}
    </Grid>
  );
};

export default CarsList; 