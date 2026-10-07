'use client';

import { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import CloseIcon from '@mui/icons-material/Close';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { useCarImageUpload } from '@/hooks/useCarImageUpload';
import ImageWithWatermark from './ImageWithWatermark';

interface CloudinaryImage {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  size?: number;
  format?: string;
}

interface CarImageUploadProps {
  carNumber: string;
  carType: 'donor' | 'restored';
  images: CloudinaryImage[];
  onImagesChange: (images: CloudinaryImage[]) => void;
  maxImages?: number;
}

export default function CarImageUpload({
  carNumber,
  carType,
  images,
  onImagesChange,
  maxImages = Infinity,
}: CarImageUploadProps) {
  const {
    pendingFiles,
    uploading,
    error,
    uploadImages,
    deleteImage,
    addPendingFiles,
    removePendingFile,
    clearError,
    setImages: setImagesDirectly,
    canUploadMore,
  } = useCarImageUpload(carNumber, carType, { maxImages, onImagesChange, initialImages: images });

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [imageToDelete, setImageToDelete] = useState<CloudinaryImage | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [deleteAllConfirmOpen, setDeleteAllConfirmOpen] = useState(false);

  const maxVisible = 5;
  const visibleImages = showAll ? images : images.slice(0, maxVisible);
  const hiddenCount = images.length - maxVisible;

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      addPendingFiles(files);
      event.target.value = '';
    }
  };

  const handleUpload = async () => {
    if (pendingFiles.length === 0) return;

    const filesArray = pendingFiles.map(pf => pf.file);
    await uploadImages(filesArray as any);
  };

  const handleDeleteClick = (image: CloudinaryImage) => {
    setImageToDelete(image);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (imageToDelete) {
      await deleteImage(imageToDelete.publicId);
      setDeleteConfirmOpen(false);
      setImageToDelete(null);
    }
  };

  const handleDeleteAll = () => {
    setDeleteAllConfirmOpen(true);
  };

  const handleConfirmDeleteAll = async () => {
    for (const image of images) {
      await deleteImage(image.publicId);
    }
    setDeleteAllConfirmOpen(false);
  };

  return (
    <Box>
      {error && (
        <Box sx={{ mb: 2, p: 1, bgcolor: 'error.light', borderRadius: 1 }}>
          <Typography variant="body2" color="error">
            {error}
            <Button size="small" onClick={clearError} sx={{ ml: 1 }}>
              Закрити
            </Button>
          </Typography>
        </Box>
      )}

      {/* Кнопки дій */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <input
            type="file"
            id="car-image-upload"
            accept="image/*"
            multiple
            style={{ display: 'none' }}
            onChange={handleFileSelect}
            disabled={!canUploadMore || uploading}
          />
          <Button
            variant="outlined"
            size="small"
            startIcon={<CloudUploadIcon />}
            onClick={() => document.getElementById('car-image-upload')?.click()}
            disabled={!canUploadMore || uploading}
          >
            Додати фото
          </Button>

          {pendingFiles.length > 0 && (
            <Button
              variant="contained"
              size="small"
              onClick={handleUpload}
              disabled={uploading}
              startIcon={uploading ? <CircularProgress size={16} /> : null}
            >
              {uploading ? 'Завантаження...' : `Завантажити (${pendingFiles.length})`}
            </Button>
          )}
        </Box>

        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {maxImages === Infinity ? `${images.length} фото` : `${images.length}/${maxImages}`}
          </Typography>
          {images.length > 0 && (
            <Button
              variant="outlined"
              size="small"
              color="error"
              startIcon={<DeleteIcon />}
              onClick={handleDeleteAll}
            >
              Видалити все
            </Button>
          )}
        </Box>
      </Box>

      {/* Очікуючі файли */}
      {pendingFiles.length > 0 && (
        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1, fontSize: '0.875rem' }}>
            Очікують завантаження:
          </Typography>
          <Box
            sx={{
              display: 'flex',
              gap: 1,
              overflowX: 'auto',
              pb: 1,
              '&::-webkit-scrollbar': {
                height: 6,
              },
              '&::-webkit-scrollbar-track': {
                bgcolor: 'action.disabledBackground',
                borderRadius: 3,
              },
              '&::-webkit-scrollbar-thumb': {
                bgcolor: 'grey.300',
                borderRadius: 3,
                '&:hover': {
                  bgcolor: 'grey.400',
                },
              },
            }}
          >
            {pendingFiles.map((pf) => (
              <Box
                key={pf.id}
                sx={{
                  flexShrink: 0,
                  position: 'relative',
                  width: 120,
                  height: 90,
                  borderRadius: 1,
                  overflow: 'hidden',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <img
                  src={pf.previewUrl}
                  alt={pf.file.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <IconButton
                  size="small"
                  onClick={() => removePendingFile(pf.id)}
                  sx={{
                    position: 'absolute',
                    top: 2,
                    right: 2,
                    backgroundColor: 'rgba(255, 255, 255, 0.9)',
                    '&:hover': {
                      backgroundColor: 'rgba(255, 255, 255, 1)',
                    },
                  }}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {/* Завантажені зображення - горизонтальний скрол */}
      {images.length > 0 && (
        <Box>
          <Box
            sx={{
              display: 'flex',
              gap: 1,
              overflowX: 'auto',
              pb: 1,
              '&::-webkit-scrollbar': {
                height: 6,
              },
              '&::-webkit-scrollbar-track': {
                bgcolor: 'action.disabledBackground',
                borderRadius: 3,
              },
              '&::-webkit-scrollbar-thumb': {
                bgcolor: 'grey.300',
                borderRadius: 3,
                '&:hover': {
                  bgcolor: 'grey.400',
                },
              },
            }}
          >
            {visibleImages.map((image, index) => (
              <Box
                key={image.publicId}
                sx={{
                  position: 'relative',
                  flexShrink: 0,
                  width: 120,
                  height: 90,
                  borderRadius: 1,
                  overflow: 'hidden',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <ImageWithWatermark
                  src={image.url}
                  alt={`Фото ${index + 1}`}
                  variant="thumbnail"
                  sx={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                />
                {index === 0 && (
                  <Box
                    sx={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      bgcolor: 'rgba(0, 0, 0, 0.6)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Typography
                      variant="caption"
                      sx={{
                        color: 'white',
                        fontWeight: 600,
                        fontSize: '10px',
                        letterSpacing: 0.5,
                      }}
                    >
                      ОСНОВНАЯ
                    </Typography>
                  </Box>
                )}
                <IconButton
                  size="small"
                  onClick={() => handleDeleteClick(image)}
                  sx={{
                    position: 'absolute',
                    top: 2,
                    right: 2,
                    backgroundColor: 'rgba(255, 255, 255, 0.9)',
                    '&:hover': {
                      backgroundColor: 'rgba(255, 255, 255, 1)',
                    },
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            ))}
          </Box>

          {/* Кнопка "Показати ще" */}
          {!showAll && hiddenCount > 0 && (
            <Button
              variant="text"
              size="small"
              onClick={() => setShowAll(true)}
              sx={{ mt: 1 }}
              endIcon={<KeyboardArrowDownIcon />}
            >
              Показати ще {hiddenCount} фото
            </Button>
          )}

          {showAll && images.length > maxVisible && (
            <Button
              variant="text"
              size="small"
              onClick={() => setShowAll(false)}
              sx={{ mt: 1 }}
            >
              Показати менше
            </Button>
          )}
        </Box>
      )}

      {/* Діалог підтвердження видалення */}
      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)}>
        <DialogTitle>Підтвердження видалення</DialogTitle>
        <DialogContent>
          <Typography>Ви дійсно хочете видалити це фото? Файл буде видалено з Cloudinary.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteConfirmOpen(false)}>Скасувати</Button>
          <Button onClick={handleConfirmDelete} variant="contained" color="error">
            Видалити
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог підтвердження видалення всіх фото */}
      <Dialog open={deleteAllConfirmOpen} onClose={() => setDeleteAllConfirmOpen(false)}>
        <DialogTitle>Підтвердження видалення</DialogTitle>
        <DialogContent>
          <Typography>
            Ви дійсно хочете видалити всі фотографії? Файли будуть видалені з Cloudinary.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteAllConfirmOpen(false)}>Скасувати</Button>
          <Button onClick={handleConfirmDeleteAll} variant="contained" color="error">
            Видалити все
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
