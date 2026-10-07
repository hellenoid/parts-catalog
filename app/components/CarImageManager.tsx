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
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import ImageWithWatermark from './ImageWithWatermark';

interface CloudinaryImage {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  size?: number;
  format?: string;
}

interface CarImageManagerProps {
  images: CloudinaryImage[];
  onEdit: () => void;
  onDeleteAll: () => void;
  maxVisible?: number;
}

export default function CarImageManager({
  images,
  onEdit,
  onDeleteAll,
  maxVisible = 5,
}: CarImageManagerProps) {
  const [showAll, setShowAll] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const visibleImages = showAll ? images : images.slice(0, maxVisible);
  const hiddenCount = images.length - maxVisible;

  const handleDeleteAll = () => {
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDeleteAll = () => {
    onDeleteAll();
    setDeleteConfirmOpen(false);
  };

  if (images.length === 0) {
    return (
      <Box
        sx={{
          border: '2px dashed',
          borderColor: 'divider',
          borderRadius: 2,
          p: 4,
          textAlign: 'center',
          bgcolor: 'grey.50',
        }}
      >
        <Typography color="text.secondary">Фотографії відсутні</Typography>
      </Box>
    );
  }

  return (
    <Box>
      {/* Кнопки дій */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Button
          variant="outlined"
          size="small"
          startIcon={<EditIcon />}
          onClick={onEdit}
        >
          Редагувати
        </Button>
        <Button
          variant="outlined"
          size="small"
          color="error"
          startIcon={<DeleteIcon />}
          onClick={handleDeleteAll}
        >
          Видалити все
        </Button>
      </Box>

      {/* Горизонтальний скрол фотографій */}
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

      {/* Діалог підтвердження видалення всіх фото */}
      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)}>
        <DialogTitle>Підтвердження видалення</DialogTitle>
        <DialogContent>
          <Typography>
            Ви дійсно хочете видалити всі фотографії? Файли будуть видалені з Cloudinary.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteConfirmOpen(false)}>Скасувати</Button>
          <Button onClick={handleConfirmDeleteAll} variant="contained" color="error">
            Видалити все
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
