import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  Box,
  Typography,
  CircularProgress,
  IconButton,
  Grid,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ImageGallery from './ImageGallery';

interface DonorCar {
  _id: string;
  images: string[];
  brand: string;
  modelName: string;
  vin?: string;
  year?: string;
  price?: number;
  donorNumber?: string;
  engine?: string;
  body?: string;
  equipment?: string;
  transmissionType?: string;
  driveTrain?: string;
  color?: string;
  steeringWheel?: string;
  mileage?: number;
  supply?: string;
  storage?: string;
  description?: string;
  note?: string;
}

interface CarDetailsModalProps {
  donorNumber: string | null;
  open: boolean;
  onClose: () => void;
}

const CarDetailsModal: React.FC<CarDetailsModalProps> = ({ donorNumber, open, onClose }) => {
  const [car, setCar] = useState<DonorCar | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  useEffect(() => {
    if (!open || !donorNumber) return;

    setLoading(true);
    setCar(null);
    setNotFound(false);

    fetch(`/api/donors?donorNumber=${encodeURIComponent(donorNumber)}`)
      .then(async (res) => {
        if (!res.ok) {
          setNotFound(true);
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.success && data.data) {
          setCar(data.data);
        } else if (data !== null) {
          setNotFound(true);
        }
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [open, donorNumber]);

  const formatMileage = (mileage?: number) => {
    if (!mileage) return '–';
    return `${mileage.toLocaleString()} mi (${Math.round(mileage * 1.60934).toLocaleString()} km)`;
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth fullScreen={isMobile}>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', pb: 1 }}>
        <Typography variant="h5" component="span" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' }, pr: 1, lineHeight: 1.4 }}>
          Донор {donorNumber ? `#${donorNumber}` : ''}
          {car && (
            <>
              {' '}
              {car.brand} {car.modelName} {car.body || ''} {car.year ? `(${car.year})` : ''}
            </>
          )}
        </Typography>
        <IconButton onClick={onClose} edge="end">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ px: { xs: 2, sm: 3 }, pb: 3 }}>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
            <CircularProgress />
          </Box>
        )}
        {!loading && notFound && (
          <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
            Донора з номером {donorNumber} не знайдено
          </Typography>
        )}
        {!loading && car && (
          <Grid container spacing={{ xs: 2, sm: 3 }}>
            <Grid item xs={12} md={6}>
              <Box
                sx={{
                  position: 'relative',
                  aspectRatio: { xs: '4/3', sm: '16/9' },
                  width: '100%',
                  overflow: 'hidden',
                  borderRadius: 1,
                }}
              >
                <ImageGallery images={car.images || []} carId={car._id} status="available" />
              </Box>
            </Grid>
            <Grid item xs={12} md={6}>
              <Box sx={{ p: 1.5, backgroundColor: 'background.paper', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
                {car.engine && <Typography variant="body2" sx={{ mb: 0.5 }}><b>Двигун:</b> {car.engine}</Typography>}
                {car.vin && <Typography variant="body2" sx={{ mb: 0.5 }}><b>VIN:</b> {car.vin}</Typography>}
                {car.color && <Typography variant="body2" sx={{ mb: 0.5 }}><b>Колір:</b> {car.color}</Typography>}
                {car.mileage != null && car.mileage > 0 && (
                  <Typography variant="body2" sx={{ mb: 0.5 }}><b>Пробіг:</b> {formatMileage(car.mileage)}</Typography>
                )}
                {car.equipment && <Typography variant="body2" sx={{ mb: 0.5 }}><b>Комплектація:</b> {car.equipment}</Typography>}
                {car.transmissionType && <Typography variant="body2" sx={{ mb: 0.5 }}><b>КПП:</b> {car.transmissionType}</Typography>}
                {car.driveTrain && <Typography variant="body2" sx={{ mb: 0.5 }}><b>Привід:</b> {car.driveTrain}</Typography>}
                {car.steeringWheel && <Typography variant="body2" sx={{ mb: 0.5 }}><b>Кермо:</b> {car.steeringWheel}</Typography>}
                {(car.supply || car.storage) && (
                  <Typography variant="body2" sx={{ mb: 0.5 }}><b>Поставка:</b> {car.supply || car.storage}</Typography>
                )}
              </Box>
              {car.description && (
                <Typography variant="body2" sx={{ mt: 2 }}><b>Опис:</b> {car.description}</Typography>
              )}
              {car.note && (
                <Typography variant="body2" sx={{ mt: 1 }}><b>Примітка:</b> {car.note}</Typography>
              )}
              {car.price != null && (
                <Typography variant="h5" color="secondary" sx={{ mt: 2, textAlign: 'right' }}>
                  ${car.price.toLocaleString()}
                </Typography>
              )}
            </Grid>
          </Grid>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CarDetailsModal;
