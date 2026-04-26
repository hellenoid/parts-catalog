'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Grid,
  Card,
  CardMedia,
  CardContent,
  CardActions,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Chip,
  IconButton,
  Tooltip
} from '@mui/material';
import {
  Search as SearchIcon,
  Add as AddIcon,
  Image as ImageIcon,
  Close as CloseIcon,
  NavigateBefore as NavigateBeforeIcon,
  NavigateNext as NavigateNextIcon
} from '@mui/icons-material';

interface ExistingImage {
  url: string;
  publicId: string;
  width: number;
  height: number;
  size: number;
  format?: string;
  isMain?: boolean;
  partNumber?: string;
  name?: string;
}

interface ImageGalleryProps {
  open: boolean;
  onClose: () => void;
  onSelectImages: (images: ExistingImage[]) => void;
  maxSelection?: number;
}

// Інтерфейс для ProductImageGallery (використовується в catalog/page.tsx)
interface ProductImageGalleryProps {
  images: ExistingImage[];
  itemNumber: string;
  manufacturerNumber?: string;
}

const ImageGallery: React.FC<ImageGalleryProps> = ({
  open,
  onClose,
  onSelectImages,
  maxSelection = 5
}) => {
  const [images, setImages] = useState<ExistingImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedImages, setSelectedImages] = useState<ExistingImage[]>([]);

  // Завантаження існуючих зображень
  useEffect(() => {
    if (open) {
      fetchExistingImages();
    }
  }, [open]);

  const fetchExistingImages = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/part-references?limit=1000');
      const data = await response.json();
      
      // Витягуємо всі зображення з усіх запчастин
      const allImages: ExistingImage[] = [];
      data.parts?.forEach((part: any) => {
        if (part.images && part.images.length > 0) {
          part.images.forEach((img: any, index: number) => {
            allImages.push({
              ...img,
              partNumber: part.partNumber,
              name: `${part.partNumber} - ${index + 1}`
            });
          });
        }
      });
      
      // Видаляємо дублікати на основі publicId
      const uniqueImages = allImages.filter((image, index, self) => {
        return self.findIndex(img => img.publicId === image.publicId) === index;
      });
      
      console.log(`Знайдено зображень: ${allImages.length}, унікальних: ${uniqueImages.length}`);
      
      setImages(uniqueImages);
    } catch (error) {
      console.error('Error fetching existing images:', error);
    } finally {
      setLoading(false);
    }
  };

  // Функція для нормалізації номера запчастини (видалення дефісів, пробілів)
  const normalizePartNumber = (partNumber: string) => {
    return partNumber
      .replace(/[-\s]/g, '') // Видаляємо дефіси та пробіли
      .toUpperCase(); // Приводимо до верхнього регістру
  };

  const filteredImages = images.filter(img => {
    const normalizedSearchTerm = normalizePartNumber(searchTerm);
    
    if (!normalizedSearchTerm) {
      // Якщо пошуковий термін порожній, використовуємо звичайний пошук
      return img.partNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
             img.name?.toLowerCase().includes(searchTerm.toLowerCase());
    }
    
    // Нормалізуємо номер запчастини для порівняння
    const normalizedPartNumber = img.partNumber ? normalizePartNumber(img.partNumber) : '';
    
    // Перевіряємо чи нормалізований номер містить пошуковий термін
    return normalizedPartNumber.includes(normalizedSearchTerm) ||
           img.name?.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const handleImageSelect = (image: ExistingImage) => {
    const isSelected = selectedImages.some(img => img.publicId === image.publicId);
    
    if (isSelected) {
      setSelectedImages(selectedImages.filter(img => img.publicId !== image.publicId));
    } else if (selectedImages.length < maxSelection) {
      setSelectedImages([...selectedImages, image]);
    }
  };

  const handleConfirm = () => {
    onSelectImages(selectedImages);
    onClose();
    setSelectedImages([]);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Typography variant="h6">
            <ImageIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
            Галерея
          </Typography>
          <IconButton onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>
      
      <DialogContent>
        {/* Пошук */}
        <Box sx={{ mb: 3 }}>
          <TextField
            fullWidth
            placeholder="Пошук за номером запчастини (напр. 06H121601N)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
            }}
          />
        </Box>

        {/* Лічильник */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" color="text.secondary">
            Обрано: {selectedImages.length}/{maxSelection}
          </Typography>
        </Box>

        {/* Сітка зображень */}
        {loading ? (
          <Box textAlign="center" py={4}>
            <Typography>Завантаження...</Typography>
          </Box>
        ) : (
          <Grid container spacing={2}>
            {filteredImages.map((image, index) => {
              const isSelected = selectedImages.some(img => img.publicId === image.publicId);
              
              return (
                <Grid item xs={12} sm={6} md={4} lg={3} key={`${image.partNumber}-${image.publicId}-${index}`}>
                  <Card 
                    sx={{ 
                      cursor: 'pointer',
                      border: isSelected ? 3 : 1,
                      borderColor: isSelected ? 'primary.main' : 'grey.300',
                      position: 'relative'
                    }}
                    onClick={() => handleImageSelect(image)}
                  >
                    <CardMedia
                      component="img"
                      height="160"
                      image={image.url}
                      alt={image.name}
                      sx={{ objectFit: 'cover' }}
                    />
                    
                    {/* Інформація про зображення */}
                    <CardContent sx={{ pb: 1 }}>
                      <Typography variant="body2" noWrap>
                        {image.partNumber}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {(image.size / 1024).toFixed(1)} KB
                      </Typography>
                    </CardContent>

                    {/* Бейдж обраного */}
                    {isSelected && (
                      <Box
                        sx={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          backgroundColor: 'primary.main',
                          color: 'white',
                          borderRadius: '50%',
                          width: 32,
                          height: 32,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        ✓
                      </Box>
                    )}
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        )}

        {!loading && filteredImages.length === 0 && (
          <Box textAlign="center" py={4}>
            <ImageIcon sx={{ fontSize: 64, color: 'grey.400', mb: 2 }} />
            <Typography color="textSecondary">
              {searchTerm ? 'Зображення не знайдено' : 'Немає існуючих зображень'}
            </Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>
          Скасувати
        </Button>
        <Button 
          onClick={handleConfirm}
          variant="contained"
          disabled={selectedImages.length === 0}
        >
          Додати ({selectedImages.length})
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// Компонент ProductImageGallery для відображення зображень в catalog/page.tsx
const ProductImageGallery: React.FC<ProductImageGalleryProps> = ({
  images,
  itemNumber,
  manufacturerNumber
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const handleImageClick = (index: number) => {
    setSelectedIndex(index);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
  };

  if (!images || images.length === 0) {
    return null;
  }

  return (
    <>
      <Box sx={{ position: 'relative' }}>
        {/* Основне зображення */}
        <Box
          sx={{
            position: 'relative',
            width: '100%',
            height: 300,
            cursor: 'pointer',
            overflow: 'hidden',
            borderRadius: 1,
            border: '1px solid',
            borderColor: 'grey.300'
          }}
          onClick={() => handleImageClick(selectedIndex)}
        >
          <img
            src={images[selectedIndex]?.url || ''}
            alt={`${itemNumber} - ${selectedIndex + 1}`}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              backgroundColor: '#f5f5f5'
            }}
          />
          
          {/* Індикатор головного зображення */}
          {images[selectedIndex]?.isMain && (
            <Box
              sx={{
                position: 'absolute',
                top: 8,
                left: 8,
                backgroundColor: 'primary.main',
                color: 'white',
                fontSize: '11px',
                padding: '2px 8px',
                borderRadius: 1,
                fontWeight: 'bold'
              }}
            >
              Головне
            </Box>
          )}
          
          {/* Лічильник зображень */}
          {images.length > 1 && (
            <Box
              sx={{
                position: 'absolute',
                bottom: 8,
                right: 8,
                backgroundColor: 'rgba(0,0,0,0.7)',
                color: 'white',
                fontSize: '12px',
                padding: '2px 8px',
                borderRadius: 1
              }}
            >
              {selectedIndex + 1} / {images.length}
            </Box>
          )}
        </Box>

        {/* Мініатюри */}
        {images.length > 1 && (
          <Box sx={{ display: 'flex', gap: 1, mt: 1, overflowX: 'auto' }}>
            {images.map((image, index) => (
              <Box
                key={`${image.publicId}-${index}`}
                onClick={() => setSelectedIndex(index)}
                sx={{
                  position: 'relative',
                  width: 60,
                  height: 60,
                  flexShrink: 0,
                  cursor: 'pointer',
                  border: '2px solid',
                  borderColor: index === selectedIndex ? 'primary.main' : 'grey.300',
                  borderRadius: 1,
                  overflow: 'hidden',
                  opacity: index === selectedIndex ? 1 : 0.7,
                  transition: 'all 0.2s',
                  '&:hover': {
                    opacity: 1,
                    borderColor: 'primary.main'
                  }
                }}
              >
                <img
                  src={image.url}
                  alt={`Мініатюра ${index + 1}`}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover'
                  }}
                />
                
                {/* Бейдж головного зображення */}
                {image.isMain && (
                  <Box
                    sx={{
                      position: 'absolute',
                      top: 2,
                      left: 2,
                      backgroundColor: 'primary.main',
                      color: 'white',
                      fontSize: '8px',
                      padding: '1px 4px',
                      borderRadius: 1,
                      fontWeight: 'bold'
                    }}
                  >
                    ⭐
                  </Box>
                )}
              </Box>
            ))}
          </Box>
        )}
      </Box>

      {/* Модальне вікно для перегляду */}
      <Dialog
        open={modalOpen}
        onClose={handleCloseModal}
        maxWidth="lg"
        fullWidth
        PaperProps={{
          sx: {
            bgcolor: 'black',
            border: 'none',
            boxShadow: 'none',
            maxHeight: '90vh'
          }
        }}
      >
        <DialogContent sx={{ p: 0, position: 'relative' }}>
          {/* Кнопка закриття */}
          <IconButton
            onClick={handleCloseModal}
            sx={{
              position: 'absolute',
              top: 8,
              right: 8,
              zIndex: 2,
              bgcolor: 'rgba(0,0,0,0.5)', // Темний фон для контрасту
              color: 'white',
              border: '1px solid rgba(255,255,255,0.2)',
              '&:hover': {
                bgcolor: 'rgba(0,0,0,0.7)'
              }
            }}
          >
            <CloseIcon />
          </IconButton>

          {/* Інформація про зображення */}
          <Box
            sx={{
              position: 'absolute',
              top: 8,
              left: 8,
              zIndex: 2,
              bgcolor: 'rgba(0,0,0,0.5)', // Темний фон для контрасту
              padding: 1,
              borderRadius: 1,
              border: '1px solid rgba(255,255,255,0.2)'
            }}
          >
            <Typography variant="h6" sx={{ color: 'white', fontWeight: 'bold' }}>
              {itemNumber} {manufacturerNumber && `- ${manufacturerNumber}`}
            </Typography>
            <Typography variant="caption" sx={{ color: 'white' }}>
              Зображення {selectedIndex + 1} з {images.length}
            </Typography>
          </Box>

          {/* Навігація */}
          {images.length > 1 && (
            <>
              <IconButton
                onClick={() => setSelectedIndex((prev) => (prev - 1 + images.length) % images.length)}
                sx={{
                  position: 'absolute',
                  left: 16,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  zIndex: 2,
                  bgcolor: 'rgba(0,0,0,0.5)', // Темний фон для контрасту
                  color: 'white',
                  border: '1px solid rgba(255,255,255,0.2)',
                  '&:hover': {
                bgcolor: 'rgba(0,0,0,0.7)'
                  }
                }}
              >
                <NavigateBeforeIcon />
              </IconButton>

              <IconButton
                onClick={() => setSelectedIndex((prev) => (prev + 1) % images.length)}
                sx={{
                  position: 'absolute',
                  right: 16,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  zIndex: 2,
                  bgcolor: 'rgba(0,0,0,0.5)', // Темний фон для контрасту
                  color: 'white',
                  border: '1px solid rgba(255,255,255,0.2)',
                  '&:hover': {
                bgcolor: 'rgba(0,0,0,0.7)'
                  }
                }}
              >
                <NavigateNextIcon />
              </IconButton>
            </>
          )}

          {/* Зображення */}
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              minHeight: '60vh',
              p: 2
            }}
          >
            <img
              src={images[selectedIndex]?.url || ''}
              alt={`${itemNumber} - ${selectedIndex + 1}`}
              style={{
                maxWidth: '100%',
                maxHeight: '80vh',
                objectFit: 'contain'
              }}
            />
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ProductImageGallery;
export type { ExistingImage };
export { ProductImageGallery, ImageGallery };
