import React, { useEffect, useState } from 'react';
import {
  Modal,
  Box,
  Typography,
  CircularProgress,
  IconButton,
  Grid,
  Chip,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ImageGallery from './ImageGallery'; // Припускаємо, що у нас є такий компонент

interface Car {
  _id: string;
  images: string[];
  brand: string;
  modelName: string;
  vin?: string;
  year?: string;
  price: number;
  donorNumber?: string;
  engine?: string;
  body?: string;
  equipment?: string;
  transmissionType?: string;
  driveTrain?: string;
  color?: string;
  steeringWheel?: string;
  mileage?: number;
  status?: string;
  description?: string;
  note?: string;
}

interface CarDetailsModalProps {
  donorNumber: string | null;
  open: boolean;
  onClose: () => void;
}

const style = {
  position: 'absolute' as 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: { xs: '95%', sm: '80%' },
  maxWidth: { xs: '100%', sm: 900 },
  bgcolor: 'background.paper',
  boxShadow: 24,
  p: { xs: 2, sm: 4 },
  borderRadius: 2,
  maxHeight: '90vh',
  overflowY: 'auto',
};

const CarDetailsModal: React.FC<CarDetailsModalProps> = ({ donorNumber, open, onClose }) => {
  const [car, setCar] = useState<Car | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && donorNumber) {
      setLoading(true);
      setCar(null);
      fetch(`/api/cars?donorNumber=${donorNumber}`)
        .then((res) => {
          if (!res.ok) {
            throw new Error('Failed to fetch');
          }
          return res.json();
        })
        .then((data) => {
          setCar(data);
        })
        .finally(() => setLoading(false));
    }
  }, [open, donorNumber]);

  return (
    <Modal open={open} onClose={onClose}>
      <Box sx={style}>
        <IconButton
          onClick={onClose}
          sx={{ position: 'absolute', right: 8, top: 8 }}
        >
          <CloseIcon />
        </IconButton>
        {loading && <CircularProgress sx={{ display: 'block', margin: 'auto' }} />}
        {car && (
          <Grid container spacing={{ xs: 2, sm: 3 }}>
            <Grid item xs={12} md={6}>
                <ImageGallery images={car.images} />
            </Grid>
            <Grid item xs={12} md={6}>
              <Typography variant="h4" component="h2" gutterBottom>
                {car.brand} {car.modelName} ({car.year})
              </Typography>
              <Chip label={`Донор №: ${car.donorNumber}`} color="primary" sx={{ mb: 2 }} />
              <Typography variant="h5" color="secondary" sx={{ mb: 2 }}>
                ${car.price.toLocaleString()}
              </Typography>
              <Typography sx={{ mb: 1 }}><b>VIN:</b> {car.vin || '–'}</Typography>
              <Typography sx={{ mb: 1 }}><b>Двигун:</b> {car.engine || '–'}</Typography>
              <Typography sx={{ mb: 1 }}><b>Пробіг:</b> {car.mileage ? `${car.mileage.toLocaleString()} mi (${Math.round(car.mileage * 1.60934).toLocaleString()} km)` : '–'}</Typography>
              <Typography sx={{ mb: 1 }}><b>Комплектація:</b> {car.equipment || '–'}</Typography>
              <Typography sx={{ mb: 1 }}><b>КПП:</b> {car.transmissionType || '–'}</Typography>
              <Typography sx={{ mb: 1 }}><b>Привід:</b> {car.driveTrain || '–'}</Typography>
              <Typography sx={{ mb: 1 }}><b>Кузов:</b> {car.body || '–'}</Typography>
              <Typography sx={{ mb: 1 }}><b>Колір:</b> {car.color || '–'}</Typography>
              <Typography sx={{ mb: 1 }}><b>Кермо:</b> {car.steeringWheel || '–'}</Typography>
              {car.description && <Typography sx={{ mt: 2 }}><b>Опис:</b> {car.description}</Typography>}
              {car.note && <Typography sx={{ mt: 2 }}><b>Примітка:</b> {car.note}</Typography>}
            </Grid>
          </Grid>
        )}
      </Box>
    </Modal>
  );
};

export default CarDetailsModal; 
