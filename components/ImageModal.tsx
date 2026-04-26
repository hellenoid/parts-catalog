'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogActions,
  Button,
  Menu,
  MenuItem,
  ListItemText,
  IconButton,
  Box,
  Typography,
  Chip
} from '@mui/material';
import {
  Close as CloseIcon,
  ZoomIn as ZoomInIcon,
  ZoomOut as ZoomOutIcon,
  Download as DownloadIcon,
  Save as SaveIcon
} from '@mui/icons-material';

interface ImageModalProps {
  open: boolean;
  onClose: () => void;
  imageUrl: string;
  title?: string;
  size?: number;
  format?: string;
  index?: number;
  partNameUA?: string; // Назва запчастини UA
  partNumber?: string; // Номер запчастини
}

const ImageModal: React.FC<ImageModalProps> = ({
  open,
  onClose,
  imageUrl,
  title = 'Перегляд зображення',
  size,
  format,
  index = 1,
  partNameUA,
  partNumber
}) => {
  const [zoom, setZoom] = React.useState(1);
  const [formatMenuAnchor, setFormatMenuAnchor] = React.useState<null | HTMLElement>(null);

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 0.2, 3));
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 0.2, 0.5));
  };

  const handleFormatMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setFormatMenuAnchor(event.currentTarget);
  };

  const handleFormatMenuClose = () => {
    setFormatMenuAnchor(null);
  };

  const handleFormatSelect = async (selectedFormat: string) => {
    handleFormatMenuClose();
    
    try {
      // Створюємо fetch для отримання файлу
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      
      // Формуємо назву файлу: Назва_UA_Номер_ІндексЗображення
      const cleanPartName = partNameUA ? partNameUA.replace(/[^a-z0-9а-яёіїґє\s]/gi, '').trim() : '';
      const cleanPartNumber = partNumber ? partNumber.replace(/[^a-z0-9\-]/gi, '').trim() : '';
      
      let fileName = '';
      if (cleanPartName && cleanPartNumber) {
        fileName = `${cleanPartName}_${cleanPartNumber}_${index}.${selectedFormat}`;
      } else if (cleanPartNumber) {
        fileName = `${cleanPartNumber}_${index}.${selectedFormat}`;
      } else {
        fileName = `image_${index}.${selectedFormat}`;
      }
      
      // Створюємо URL для blob
      const url = window.URL.createObjectURL(blob);
      
      // Створюємо елемент <a> для завантаження
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      
      // Очищуємо
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Помилка завантаження зображення:', error);
      // Як fallback, відкриваємо в новій вкладці
      window.open(imageUrl, '_blank');
    }
  };

  const handleDownload = async () => {
    try {
      // Створюємо fetch для отримання файлу
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      
      // Визначаємо розширення файлу
      const extension = format || 'jpg';
      
      // Формуємо назву файлу: Назва_UA_Номер_ІндексЗображення
      const cleanPartName = partNameUA ? partNameUA.replace(/[^a-z0-9а-яёіїґє\s]/gi, '').trim() : '';
      const cleanPartNumber = partNumber ? partNumber.replace(/[^a-z0-9\-]/gi, '').trim() : '';
      
      let fileName = '';
      if (cleanPartName && cleanPartNumber) {
        fileName = `${cleanPartName}_${cleanPartNumber}_${index}.${extension}`;
      } else if (cleanPartNumber) {
        fileName = `${cleanPartNumber}_${index}.${extension}`;
      } else {
        fileName = `image_${index}.${extension}`;
      }
      
      // Створюємо URL для blob
      const url = window.URL.createObjectURL(blob);
      
      // Створюємо елемент <a> для завантаження
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      
      // Очищуємо
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Помилка завантаження зображення:', error);
      // Як fallback, відкриваємо в новій вкладці
      window.open(imageUrl, '_blank');
    }
  };

  const handleClose = () => {
    setZoom(1);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: {
          bgcolor: 'black',
          border: 'none',
          boxShadow: 'none',
          maxHeight: '90vh',
          m: 2
        }
      }}
    >
      <DialogContent sx={{ p: 0, position: 'relative', overflow: 'hidden' }}>
        {/* Кнопка закриття */}
        <IconButton
          onClick={handleClose}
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
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
            bgcolor: 'rgba(0,0,0,0.5)', // Темний фон для контрасту
            padding: 1,
            borderRadius: 1,
            border: '1px solid rgba(255,255,255,0.2)'
          }}
        >
          <Typography variant="h6" sx={{ color: 'white', fontWeight: 'bold' }}>
            {title}
          </Typography>
          {(size || format) && (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {size && (
                <Chip
                  label={`${(size / 1024).toFixed(1)} KB`}
                  size="small"
                  sx={{
                    bgcolor: 'rgba(255,255,255,0.2)',
                    color: 'white',
                    fontSize: '11px'
                  }}
                />
              )}
              {format && (
                <Chip
                  label={format.toUpperCase()}
                  size="small"
                  sx={{
                    bgcolor: 'rgba(255,255,255,0.2)',
                    color: 'white',
                    fontSize: '11px'
                  }}
                />
              )}
            </Box>
          )}
        </Box>

        {/* Кнопки управління */}
        <Box
          sx={{
            position: 'absolute',
            bottom: 16,
            right: 16,
            zIndex: 2,
            display: 'flex',
            gap: 1,
            bgcolor: 'rgba(0,0,0,0.5)', // Темний фон для контрасту
            padding: 1,
            borderRadius: 1,
            border: '1px solid rgba(255,255,255,0.2)'
          }}
        >
          <IconButton
            onClick={handleZoomOut}
            disabled={zoom <= 0.5}
            sx={{
              bgcolor: 'rgba(255,255,255,0.2)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.3)',
              '&:hover': {
                bgcolor: 'rgba(255,255,255,0.3)'
              },
              '&:disabled': {
                bgcolor: 'rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.5)'
              }
            }}
          >
            <ZoomOutIcon />
          </IconButton>
          
          <IconButton
            onClick={handleZoomIn}
            disabled={zoom >= 3}
            sx={{
              bgcolor: 'rgba(255,255,255,0.2)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.3)',
              '&:hover': {
                bgcolor: 'rgba(255,255,255,0.3)'
              },
              '&:disabled': {
                bgcolor: 'rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.5)'
              }
            }}
          >
            <ZoomInIcon />
          </IconButton>
          
          <IconButton
            onClick={handleFormatMenuOpen}
            sx={{
              bgcolor: 'rgba(255,255,255,0.2)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.3)',
              '&:hover': {
                bgcolor: 'rgba(255,255,255,0.3)'
              }
            }}
          >
            <SaveIcon />
          </IconButton>
        </Box>

        {/* Меню вибору формату */}
        <Menu
          anchorEl={formatMenuAnchor}
          open={Boolean(formatMenuAnchor)}
          onClose={handleFormatMenuClose}
          PaperProps={{
            sx: {
              bgcolor: 'rgba(0,0,0,0.9)',
              color: 'white'
            }
          }}
        >
          <MenuItem onClick={() => handleFormatSelect('jpg')}>
            <ListItemText primary="JPG" />
          </MenuItem>
          <MenuItem onClick={() => handleFormatSelect('png')}>
            <ListItemText primary="PNG" />
          </MenuItem>
          <MenuItem onClick={() => handleFormatSelect('webp')}>
            <ListItemText primary="WebP" />
          </MenuItem>
          <MenuItem onClick={() => handleFormatSelect('jpeg')}>
            <ListItemText primary="JPEG" />
          </MenuItem>
        </Menu>

        {/* Зображення */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: '60vh',
            overflow: 'auto',
            p: 2
          }}
        >
          <img
            src={imageUrl}
            alt={title}
            style={{
              maxWidth: '100%',
              maxHeight: '80vh',
              transform: `scale(${zoom})`,
              transition: 'transform 0.3s ease',
              cursor: zoom > 1 ? 'move' : 'default'
            }}
            draggable={false}
          />
        </Box>

        {/* Індикатор масштабу */}
        <Box
          sx={{
            position: 'absolute',
            bottom: 16,
            left: 16,
            zIndex: 2,
            bgcolor: 'rgba(0,0,0,0.7)', // Темний фон для контрасту
            px: 1,
            py: 0.5,
            borderRadius: 1,
            border: '1px solid rgba(255,255,255,0.2)'
          }}
        >
          <Typography
            variant="caption"
            sx={{
              color: 'white',
              bgcolor: 'rgba(0,0,0,0.5)',
              px: 1,
              py: 0.5,
              borderRadius: 1
            }}
          >
            {Math.round(zoom * 100)}%
          </Typography>
        </Box>
      </DialogContent>
    </Dialog>
  );
};

export default ImageModal;
