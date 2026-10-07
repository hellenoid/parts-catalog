'use client';
import React from 'react';
import { useNotificationContext } from '../contexts/NotificationContext';
import { 
  Card, 
  CardContent, 
  Box, 
  Typography, 
  IconButton,
  Button,
  Chip
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import ImageGallery from './ImageGallery';

// Універсальна функція для перевірки порожніх значень
const isValidValue = (value: any): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') {
    return value.trim() !== '' && value.trim() !== '0';
  }
  if (typeof value === 'number') {
    return value !== 0;
  }
  return true;
};

interface VehicleCardProps {
  vehicle: {
    _id: string;
    images: string[];
    cloudinaryImages?: Array<{ url: string; publicId: string; width?: number; height?: number; size?: number; format?: string }>;
    brand: string;
    modelName: string;
    year?: string;
    bodyType?: string;
    engine?: string;
    vin?: string;
    color?: string;
    mileage?: string | number;
    status?: string;
    supply?: string;
    donorNumber?: string;
    restoredNumber?: string;
    price?: number;
    partsCount?: number;
  };
  type: 'donor' | 'restored';
  onEdit?: (vehicle: any) => void;
  onDelete?: (vehicle: any) => void;
  onPartsClick?: (vehicle: any) => void;
  onCardClick?: (vehicle: any) => void;
  onAddExpense?: (vehicle: any) => void;
}

const VehicleCard: React.FC<VehicleCardProps> = ({ 
  vehicle, 
  type, 
  onEdit, 
  onDelete, 
  onPartsClick,
  onCardClick,
  onAddExpense 
}) => {
  const { showNotification } = useNotificationContext();
  const showStatusBadge = (vehicle.supply === 'В дорозі' || vehicle.status === 'in_transit');

  // Функція для копіювання VIN
  const handleVinClick = async (e: React.MouseEvent, vin: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(vin);
      showNotification('VIN скопійовано!', 'success');
    } catch (error) {
      // Fallback для старих браузерів
      const textArea = document.createElement('textarea');
      textArea.value = vin;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      showNotification('VIN скопійовано!', 'success');
    }
  };

  return (
    <Card
      sx={{
        width: '100%',
        borderRadius: 0, // Повне прибрання скруглень
        height: { xs: 'auto', sm: '100%' }, // Автовисота для мобільних
        display: 'flex',
        flexDirection: 'column',
        cursor: onCardClick ? 'pointer' : 'default',
        transition: 'all 0.2s ease-in-out',
        backgroundColor: 'background.paper',
        '&:hover': {
          boxShadow: 3,
          transform: 'translateY(-2px)'
        }
      }}
      onClick={onCardClick ? () => onCardClick(vehicle) : undefined}
    >
      {/* Галерея фото зверху */}
      <Box
        sx={{
          position: 'relative',
          aspectRatio: { xs: '4/3', sm: '16/9' }, // Менша висота для мобільних
          width: '100%',
          overflow: 'hidden'
        }}
      >
        <ImageGallery
          images={vehicle.images}
          cloudinaryImages={vehicle.cloudinaryImages}
          carId={vehicle._id}
          status={type === 'donor' ? 'available' : 'available'}
          onImageClick={onCardClick ? () => onCardClick(vehicle) : undefined}
        />
        
        {/* Номер машини на фото праворуч низу */}
        {(vehicle.donorNumber || vehicle.restoredNumber) && (
          <Box
            sx={{
              position: 'absolute',
              bottom: 8,
              right: 8,
              backgroundColor: '#FFD600',
              color: 'white',
              px: 1,
              py: 0.5,
              borderRadius: 1,
              fontSize: '0.875rem',
              fontWeight: 'bold',
              zIndex: 5,
              textShadow: '0 1px 2px rgba(0,0,0,0.3)'
            }}
          >
            #{vehicle.donorNumber || vehicle.restoredNumber}
          </Box>
        )}
        
        {/* Badge для статусу */}
        {showStatusBadge && (
          <Box
            sx={{
              position: 'absolute',
              top: 8,
              left: 8,
              backgroundColor: 'rgba(76, 175, 80, 0.9)',
              color: 'white',
              px: 1,
              py: 0.5,
              borderRadius: 1,
              fontSize: '0.75rem',
              fontWeight: 'bold',
              zIndex: 5
            }}
          >
            В ДОРОЗІ
          </Box>
        )}
      </Box>

      {/* Контент картки */}
      <CardContent 
        sx={{ 
          flexGrow: 1, 
          display: 'flex', 
          flexDirection: 'column',
          p: { xs: 1, md: 1.5 } // Мінімальні відступи між фото та контентом
        }}
      >
        {/* Заголовок без номера */}
        <Box sx={{ mb: { xs: 0.25, md: 0.5 } }}>
          <Typography 
            variant="h6" 
            component="div" 
            sx={{ 
              fontSize: { xs: '1rem', md: '1.25rem' }
            }}
          >
            {vehicle.brand} {vehicle.modelName} {isValidValue(vehicle.bodyType) && vehicle.bodyType} {vehicle.year && `(${vehicle.year})`}
          </Typography>
        </Box>

        {/* Деталі автомобіля */}
        <Box sx={{
          flexGrow: 1,
          p: { xs: 0.75, md: 1 },
          backgroundColor: 'background.paper',
          borderRadius: 1,
          border: '1px solid',
          borderColor: 'divider'
        }}>
          {isValidValue(vehicle.engine) && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: { xs: 0.25, md: 0.5 } }}>
              Двигун: {vehicle.engine}
            </Typography>
          )}
          {isValidValue(vehicle.vin) && (
            <Typography 
              variant="body2" 
              color="text.secondary" 
              sx={{ 
                mb: { xs: 0.25, md: 0.5 },
                cursor: 'pointer'
              }}
              onClick={(e) => vehicle.vin && handleVinClick(e, vehicle.vin)}
              title="Клік - скопіювати VIN"
            >
              VIN: {vehicle.vin}
            </Typography>
          )}
          {isValidValue(vehicle.color) && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: { xs: 0.25, md: 0.5 } }}>
              Колір: {vehicle.color}
            </Typography>
          )}
          {isValidValue(vehicle.mileage) && !(type === 'donor' && (typeof vehicle.mileage === 'number' ? vehicle.mileage : parseFloat(vehicle.mileage || '0')) === 0) && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: { xs: 0.25, md: 0.5 } }}>
              Пробіг: {type === 'donor' 
                ? `${typeof vehicle.mileage === 'number' ? vehicle.mileage.toLocaleString() : vehicle.mileage} mi (${Math.round((typeof vehicle.mileage === 'number' ? vehicle.mileage : (vehicle.mileage ? parseFloat(vehicle.mileage) : 0)) * 1.60934).toLocaleString()} km)`
                : `${typeof vehicle.mileage === 'number' ? vehicle.mileage.toLocaleString() : vehicle.mileage} mi (${Math.round((typeof vehicle.mileage === 'number' ? vehicle.mileage : (vehicle.mileage ? parseFloat(vehicle.mileage) : 0)) * 1.60934).toLocaleString()} km)`
              }
            </Typography>
          )}          
        </Box>

        {type === 'restored' && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: { xs: 0, md: 0.25 }, mb: { xs: 0, md: 0.25 } }}>
            <Box sx={{ display: 'flex', gap: 1 }}>
              {onAddExpense && (
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddExpense(vehicle);
                  }}
                  color="success"
                  sx={{ fontSize: '1.2rem' }}
                >
                  <AddCircleIcon sx={{ fontSize: '1.2rem' }} />
                </IconButton>
              )}
              {onEdit && (
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(vehicle);
                  }}
                  color="primary"
                  sx={{ fontSize: '1.2rem' }}
                >
                  <EditIcon sx={{ fontSize: '1.2rem' }} />
                </IconButton>
              )}
              {onDelete && (
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(vehicle);
                  }}
                  color="error"
                  sx={{ fontSize: '1.2rem' }}
                >
                  <DeleteIcon sx={{ fontSize: '1.2rem' }} />
                </IconButton>
              )}
            </Box>
            {vehicle.price !== undefined && vehicle.price !== null && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="h6" sx={{ color: 'rgb(46, 125, 50)', fontWeight: 'bold' }}>
                  Вартість:
                </Typography>
                <Typography 
                  variant="h6" 
                  sx={{ 
                    color: 'rgb(46, 125, 50)',
                    fontWeight: 'bold',
                    fontSize: '1.25rem' 
                  }}
                >
                  ${vehicle.price.toLocaleString()}
                </Typography>
              </Box>
            )}
          </Box>
        )}

        {/* Кнопки дій для донорів */}
        {type === 'donor' && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: { xs: 0, md: 0.25 }, mb: { xs: 0, md: 0.25 } }}>
            <Box sx={{ display: 'flex', gap: 1 }}>
              {onEdit && (
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(vehicle);
                  }}
                  color="primary"
                  sx={{ fontSize: '1.2rem' }}
                >
                  <EditIcon sx={{ fontSize: '1.2rem' }} />
                </IconButton>
              )}
              {onDelete && (
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(vehicle);
                  }}
                  color="error"
                  sx={{ fontSize: '1.2rem' }}
                >
                  <DeleteIcon sx={{ fontSize: '1.2rem' }} />
                </IconButton>
              )}
            </Box>
            {vehicle.price !== undefined && vehicle.price !== null && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="h6" sx={{ color: 'rgb(46, 125, 50)', fontWeight: 'bold' }}>
                  Вартість:
                </Typography>
                <Typography 
                  variant="h6" 
                  sx={{ 
                    color: 'rgb(46, 125, 50)',
                    fontWeight: 'bold',
                    fontSize: '1.25rem' 
                  }}
                >
                  ${vehicle.price.toLocaleString()}
                </Typography>
              </Box>
            )}
          </Box>
        )}

        {/* Кнопка запчастин для донорів */}
        {type === 'donor' && (
          <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
            <Button
              variant="contained"
              color="primary"
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                onPartsClick && onPartsClick(vehicle);
              }}
              sx={{ flexGrow: 1 }}
            >
              {vehicle.partsCount || 0} запчастин
            </Button>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};

export default VehicleCard;
