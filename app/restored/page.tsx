'use client';

import { useState, useEffect, useCallback, useRef, useLayoutEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNotificationContext } from '../contexts/NotificationContext';
import ErrorBoundary from '../components/ErrorBoundary';

// Оголошення для глобальної змінної
declare global {
  interface Window {
    _isDragging?: boolean;
  }
}

// Універсальні налаштування для відступів плиток
const TILE_CONFIG = {
  container: {
    px: { xs: 1, sm: 2 }, // 8px mobile, 16px desktop
  },
  grid: {
    spacing: { xs: 2, sm: 3 }, // 16px mobile, 24px desktop між плитками
    px: { xs: 1, sm: 2 }, // 8px mobile, 16px desktop
  },
  gridItem: {
    px: { xs: 1, sm: 1 }, // 8px для кожної плитки
  },
  card: {
    borderRadius: { xs: 1, sm: 1 }, // 8px скруглення
  }
} as const;

const debounce = (func: (...args: any[]) => void, delay: number) => {
  let timeoutId: NodeJS.Timeout;
  return function(this: any, ...args: any[]) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(this, args), delay);
  }
}

// Опції для фільтра статусу
interface StatusOption {
  value: string;
  label: string;
}

const statusOptions: StatusOption[] = [
  { value: 'all', label: 'Всі' },
  { value: 'available', label: 'Доступні' },
  { value: 'in_transit', label: 'В дорозі' },
  { value: 'sold', label: 'Продані' }
];

interface ReportData {
  userId: string;
  userName: string;
  totalRewardUSD: number;
  totalCars: number;
  cars: any[];
}
import {
  Box,
  Container,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
  Chip,
  InputAdornment,
  IconButton,
  Card,
  CardContent,
  CardActions,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Snackbar,
  Alert,
  CircularProgress,
  Autocomplete,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ClearIcon from '@mui/icons-material/Clear';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';
import SearchIcon from '@mui/icons-material/Search';
import ScrollToTop from '@/app/components/ScrollToTop';
import ImageWithFallback from '@/app/components/ImageWithFallback';
import ImageWithWatermark from '@/app/components/ImageWithWatermark';
import CarListContainer from '@/app/components/CarListContainer';
import ImageGallery from '@/app/components/ImageGallery';
import VehicleCard from '@/app/components/VehicleCard';
import ArrowBackIosIcon from '@mui/icons-material/ArrowBackIos';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import DownloadIcon from '@mui/icons-material/Download';
import UploadIcon from '@mui/icons-material/Upload';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import ShareIcon from '@mui/icons-material/Share';
import LinearProgress from '@mui/material/LinearProgress';
import VideoIcon from '@mui/icons-material/VideoLibrary';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import {
  DndContext,
  closestCenter,
  rectIntersection,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import * as XLSX from 'xlsx';
import { formatDate } from '../lib/date-utils';
const throttle = (func: () => void, limit: number) => {
  let inThrottle: boolean;
  return function() {
    if (!inThrottle) {
      func();
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  }
}

// Helper function to ensure expenses have unique IDs
const ensureExpenseIds = (expenses: any[]): any[] => {
  return expenses.map(expense => {
    if (!expense.id) {
      // Generate a unique ID for expenses without one
      return {
        ...expense,
        id: `${new Date(expense.date).getTime()}-${Math.random().toString(36).substr(2, 9)}`
      };
    }
    return expense;
  });
}

// Компонент для відображення файлів в черзі завантаження з drag-and-drop
const SortablePendingFileItem = ({ fileData, index, onPreview, onDelete }: {
  fileData: {file: File, previewUrl: string, id: number};
  index: number;
  onPreview: () => void;
  onDelete: () => void;
}) => {
  const [hovered, setHovered] = useState(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: `pending-${index}` });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <Box
      ref={setNodeRef}
      style={style}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        mb: 1,
        p: 1,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1
      }}
    >
      <Box {...attributes} {...listeners} sx={{ cursor: 'grab', display: 'flex', alignItems: 'center' }}>
        <DragIndicatorIcon />
      </Box>
      <Box
        sx={{
          position: 'relative',
          cursor: 'pointer',
          transition: 'transform 0.2s ease',
          '&:hover': {
            transform: 'scale(1.05)'
          }
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={onPreview}
      >
        <img
          src={fileData.previewUrl}
          alt={fileData.file.name}
          style={{
            width: 60,
            height: 60,
            objectFit: 'cover',
            borderRadius: 4
          }}
        />
      </Box>
      <Typography variant="body2" sx={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {fileData.file.name}
      </Typography>
      <IconButton
        size="small"
        onClick={onDelete}
      >
        <DeleteIcon fontSize="small" />
      </IconButton>
    </Box>
  );
};

// Sortable Cloudinary Image Item Component
function SortableCloudinaryImageItem({ image, index, onPreview, onDelete }: {
  image: { url: string; publicId: string; width?: number; height?: number; size?: number; format?: string };
  index: number;
  onPreview: () => void;
  onDelete: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  const {
    attributes,
    listeners,
    isDragging,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: `cloudinary-${index}` });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? 'none' : 'none',
    opacity: isDragging ? 0.8 : 1,
    zIndex: isDragging ? 1000 : 'auto',
    scale: isDragging ? 1.05 : 1,
  };

  return (
    <Box
      ref={setNodeRef}
      style={style}
      sx={{
        display: 'flex',
        alignItems: 'center',
        mb: 1,
        p: 1,
        border: '1px solid #ddd',
        borderRadius: 1,
        backgroundColor: isDragging ? '#e3f2fd' : 'transparent',
        transition: 'none',
        cursor: isDragging ? 'grabbing' : 'grab',
        position: 'relative',
        boxShadow: isDragging ? '0 8px 25px rgba(0,0,0,0.15)' : 'none',
        '&:hover': {
          backgroundColor: isDragging ? '#e3f2fd' : '#f5f5f5',
          borderColor: '#999',
          boxShadow: isDragging ? '0 8px 25px rgba(0,0,0,0.15)' : '0 2px 8px rgba(0,0,0,0.1)'
        }
      }}
    >
      {/* Іконка перетягування */}
      <Box
        {...attributes}
        {...listeners}
        sx={{ 
          color: 'text.secondary', 
          mr: 1,
          opacity: 0.6,
          fontSize: 20,
          cursor: 'grab',
          display: 'flex',
          alignItems: 'center',
          padding: '8px',
          borderRadius: '4px',
          minWidth: '32px',
          minHeight: '32px',
          justifyContent: 'center',
          userSelect: 'none',
          touchAction: 'none',
          '&:hover': {
            backgroundColor: 'rgba(0,0,0,0.1)',
            opacity: 1
          },
          '&:active': {
            cursor: 'grabbing',
            backgroundColor: 'rgba(0,0,0,0.2)'
          }
        }}
        title="Перетягніть для зміни порядку"
      >
        <DragIndicatorIcon />
      </Box>
      
      {/* Превью фото */}
      <Box 
        sx={{ 
          width: 50, 
          height: 50, 
          mr: 1,
          borderRadius: 1,
          overflow: 'hidden',
          border: '1px solid #ddd',
          flexShrink: 0,
          position: 'relative',
          cursor: 'pointer'
        }}
        onClick={onPreview}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <Box
          component="img"
          src={image.url}
          alt={`Фото ${index + 1}`}
          sx={{
            width: '100%',
            height: '100%',
            objectFit: 'cover'
          }}
        />
        {/* Номер фото */}
        <Box sx={{
          position: 'absolute',
          top: 2,
          left: 2,
          backgroundColor: 'rgba(0, 0, 0, 0.7)',
          color: 'white',
          borderRadius: '50%',
          width: 16,
          height: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '10px',
          fontWeight: 'bold',
          zIndex: 2
        }}>
          {index + 1}
        </Box>
      </Box>
      
      {/* Інформація про фото */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="caption" sx={{ 
          display: 'block', 
          overflow: 'hidden', 
          textOverflow: 'ellipsis', 
          whiteSpace: 'nowrap',
          color: 'text.secondary'
        }}>
          {image.format?.toUpperCase() || 'IMG'}
        </Typography>
        <Typography variant="caption" sx={{ 
          display: 'block', 
          color: 'text.secondary',
          fontSize: '10px'
        }}>
          {image.width && image.height ? `${image.width}x${image.height}` : ''}
        </Typography>
      </Box>
      
      {/* Кнопка видалення */}
      <IconButton
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        onMouseDown={(e) => {
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        onTouchStart={(e) => {
          e.stopPropagation();
        }}
        sx={{ 
          ml: 1, 
          color: 'error.main',
          flexShrink: 0
        }}
      >
        <CloseIcon />
      </IconButton>
    </Box>
  );
}

// Sortable Media Item Component (підтримує фото та відео)
function SortableMediaItem({ media, index, onUpdate, onDelete, status }: {
  media: string;
  index: number;
  onUpdate: (value: string) => void;
  onDelete: () => void;
  status?: 'available' | 'sold' | 'in_transit';
}) {
  const [hovered, setHovered] = useState(false);
  const [previewPosition, setPreviewPosition] = useState({ top: 0, left: 0 });
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [localMedia, setLocalMedia] = useState(media);
  const previewRef = useRef<HTMLDivElement>(null);
  
  // Оновлюємо локальний стан при зміні пропсу
  useEffect(() => {
    setLocalMedia(media);
  }, [media]);
  
  // Визначаємо тип медіа на основі URL - покращена логіка
  const mediaType = (() => {
    const lowerUrl = localMedia.toLowerCase();
    
    // Перевіряємо розширення відео файлів
    if (lowerUrl.includes('.mp4') || 
        lowerUrl.includes('.mov') || 
        lowerUrl.includes('.avi') || 
        lowerUrl.includes('.webm') ||
        lowerUrl.includes('.m4v') ||
        lowerUrl.includes('.mkv')) {
      return 'video';
    }
    
    // Перевіряємо Azure Blob Storage для відео
    if (lowerUrl.includes('blob.core.windows.net')) {
      // Якщо в URL є вказівники на відео або це контейнер з відео
      if (lowerUrl.includes('video') || 
          lowerUrl.includes('mp4') || 
          lowerUrl.includes('mov') ||
          lowerUrl.includes('avi') ||
          lowerUrl.includes('movies') ||
          lowerUrl.includes('media')) {
        return 'video';
      }
      
      // Додаткова перевірка: якщо це відомий контейнер для відео
      if (lowerUrl.includes('car-videos') || 
          lowerUrl.includes('vehicle-videos') ||
          lowerUrl.includes('autovideos')) {
        return 'video';
      }
    }
    
    return 'photo';
  })();
  
  // Перевіряємо чи URL виглядає як пряме посилання на відео
  const isValidVideoUrl = (() => {
    if (mediaType !== 'video') return false;
    if (!localMedia.startsWith('http://') && !localMedia.startsWith('https://')) return false;
    
    const lowerUrl = localMedia.toLowerCase();
    return lowerUrl.includes('.mp4') || 
           lowerUrl.includes('.mov') || 
           lowerUrl.includes('.avi') || 
           lowerUrl.includes('.webm') ||
           lowerUrl.includes('.m4v') ||
           lowerUrl.includes('.mkv') ||
           lowerUrl.includes('blob.core.windows.net');
  })();
  
  const {
    attributes,
    listeners,
    isDragging,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: `media-${index}` });


  const style = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? 'none' : 'none',
    opacity: isDragging ? 0.8 : 1,
    zIndex: isDragging ? 1000 : 'auto',
    scale: isDragging ? 1.05 : 1,
  };

  return (
    <Box
      ref={setNodeRef}
      style={style}
      sx={{
        display: 'flex',
        alignItems: 'center',
        mb: 1,
        p: 1,
        border: '1px solid #ddd',
        borderRadius: 1,
        backgroundColor: isDragging ? '#e3f2fd' : 'transparent',
        transition: 'none',
        cursor: isDragging ? 'grabbing' : 'grab',
        position: 'relative',
        boxShadow: isDragging ? '0 8px 25px rgba(0,0,0,0.15)' : 'none',
        '&:hover': {
          backgroundColor: isDragging ? '#e3f2fd' : '#f5f5f5',
          borderColor: '#999',
          boxShadow: isDragging ? '0 8px 25px rgba(0,0,0,0.15)' : '0 2px 8px rgba(0,0,0,0.1)'
        }
      }}
    >
      {/* Іконка перетягування - тільки на ній можна перетягувати */}
      <Box
        {...attributes}
        {...listeners}
        sx={{ 
          color: 'text.secondary', 
          mr: 1,
          opacity: 0.6,
          fontSize: 20,
          cursor: 'grab',
          display: 'flex',
          alignItems: 'center',
          padding: '8px',
          borderRadius: '4px',
          minWidth: '32px',
          minHeight: '32px',
          justifyContent: 'center',
          userSelect: 'none',
          touchAction: 'none',
          '&:hover': {
            backgroundColor: 'rgba(0,0,0,0.1)',
            opacity: 1
          },
          '&:active': {
            cursor: 'grabbing',
            backgroundColor: 'rgba(0,0,0,0.2)'
          }
        }}
        title="Перетягніть для зміни порядку"
      >
        <DragIndicatorIcon />
      </Box>
      
      {/* Превью медіа */}
      {localMedia && (
        <Box 
          ref={previewRef}
          sx={{ 
            width: 50, 
            height: 50, 
            mr: 1,
            borderRadius: 1,
            overflow: 'visible',
            border: '1px solid #ddd',
            flexShrink: 0,
            position: 'relative'
          }}
          onMouseEnter={(e) => {
            if (previewRef.current) {
              const rect = previewRef.current.getBoundingClientRect();
              const previewWidth = 350;
              const offset = 8;
              const spaceRight = window.innerWidth - rect.right;
              const spaceLeft = rect.left;
              
              let left: number;
              if (spaceRight >= previewWidth + offset) {
                // Показуємо справа
                left = rect.right + offset;
              } else if (spaceLeft >= previewWidth + offset) {
                // Показуємо зліва
                left = rect.left - previewWidth - offset;
              } else {
                // Якщо немає місця, показуємо справа
                left = rect.right + offset;
              }
              
              setPreviewPosition({
                top: rect.top,
                left: left
              });
            }
            setHovered(true);
          }}
          onMouseMove={(e) => {
            if (hovered && previewRef.current) {
              const rect = previewRef.current.getBoundingClientRect();
              const previewWidth = 350;
              const offset = 8;
              const spaceRight = window.innerWidth - rect.right;
              const spaceLeft = rect.left;
              
              let left: number;
              if (spaceRight >= previewWidth + offset) {
                left = rect.right + offset;
              } else if (spaceLeft >= previewWidth + offset) {
                left = rect.left - previewWidth - offset;
              } else {
                left = rect.right + offset;
              }
              
              setPreviewPosition({
                top: rect.top,
                left: left
              });
            }
          }}
          onMouseLeave={() => setHovered(false)}
        >
          <Box
            sx={{
              width: '100%',
              height: '100%',
              borderRadius: 1,
              overflow: 'hidden',
              position: 'relative',
              backgroundColor: mediaType === 'video' ? '#f5f5f5' : 'transparent'
            }}
          >
            {mediaType === 'photo' ? (
              <>
                <ImageWithWatermark
                  src={localMedia} 
                  alt={`Фото ${index + 1}`}
                  variant="thumbnail"
                  sx={{ 
                    width: '100%', 
                    height: '100%', 
                    objectFit: 'cover',
                    cursor: 'pointer'
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    window.open(localMedia, '_blank');
                  }}
                />
                {/* Номер фото в лівому верхньому куті */}
                <Box sx={{
                  position: 'absolute',
                  top: 2,
                  left: 2,
                  backgroundColor: 'rgba(0, 0, 0, 0.7)',
                  color: 'white',
                  borderRadius: '50%',
                  width: 16,
                  height: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '10px',
                  fontWeight: 'bold',
                  zIndex: 2
                }}>
                  {index + 1}
                </Box>
              </>
            ) : (
              <>
                {/* Прев'ю відео */}
                <Box sx={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  position: 'relative'
                  // Прибираємо pointerEvents: 'none' щоб дозволити drop
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  window.open(localMedia, '_blank');
                }}
                onDragStart={(e) => e.preventDefault()}>
                  {!isValidVideoUrl ? (
                    // Показуємо іконку якщо URL не валідний
                    <Box sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '100%',
                      height: '100%',
                      backgroundColor: '#f5f5f5',
                      flexDirection: 'column',
                      padding: 1,
                      textAlign: 'center'
                    }}>
                      <VideoIcon sx={{ fontSize: 24, color: '#666', mb: 0.5 }} />
                      <Typography variant="caption" sx={{ color: '#666', fontSize: '8px' }}>
                        Недійсний URL
                      </Typography>
                    </Box>
                  ) : videoError ? (
                    // Показуємо іконку якщо є помилка
                    <Box sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '100%',
                      height: '100%',
                      backgroundColor: '#f5f5f5'
                    }}>
                      <VideoIcon sx={{ fontSize: 24, color: '#666' }} />
                    </Box>
                  ) : (
                    <video
                      src={localMedia}
                      draggable={false}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        borderRadius: 1,
                        backgroundColor: '#f5f5f5',
                        opacity: videoLoading ? 0.5 : 1,
                        pointerEvents: 'auto' // Дозволяємо events але не drag
                      }}
                      muted
                      playsInline
                      preload="metadata"
                      onDragStart={(e) => e.preventDefault()} // Блокуємо drag на video
                      onLoadStart={() => {
                        setVideoLoading(true);
                        setVideoError(false);
                      }}
                      onLoadedData={() => {
                        setVideoLoading(false);
                        setVideoError(false);
                      }}
                      onError={() => {
                        setVideoLoading(false);
                        setVideoError(true);
                      }}
                    />
                  )}
                  
                  {/* Індикатор завантаження */}
                  {videoLoading && isValidVideoUrl && (
                    <Box sx={{
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                      backgroundColor: 'rgba(0, 0, 0, 0.7)',
                      color: 'white',
                      borderRadius: '50%',
                      width: 24,
                      height: 24,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: 2
                    }}>
                      <Box sx={{
                        width: 12,
                        height: 12,
                        border: '2px solid white',
                        borderTop: '2px solid transparent',
                        borderRadius: '50%',
                        animation: 'spin 1s linear infinite'
                      }} />
                    </Box>
                  )}
                  
                  {/* Іконка відтворення (показується тільки якщо не завантажується і URL валідний) */}
                  {!videoLoading && !videoError && isValidVideoUrl && (
                    <Box sx={{
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                      backgroundColor: 'rgba(0, 0, 0, 0.7)',
                      color: 'white',
                      borderRadius: '50%',
                      width: 20,
                      height: 20,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: 2,
                      pointerEvents: 'none'
                    }}>
                      <PlayArrowIcon sx={{ fontSize: 12 }} />
                    </Box>
                  )}
                </Box>
                {/* Номер відео в лівому верхньому куті */}
                <Box sx={{
                  position: 'absolute',
                  top: 2,
                  left: 2,
                  backgroundColor: 'rgba(0, 0, 0, 0.7)',
                  color: 'white',
                  borderRadius: '50%',
                  width: 16,
                  height: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '10px',
                  fontWeight: 'bold',
                  zIndex: 2
                }}>
                  {index + 1}
                </Box>
              </>
            )}
          </Box>
          
          {/* Hover прев'ю */}
          {hovered && typeof window !== 'undefined' && createPortal(
            <Box
              sx={{
                position: 'fixed',
                top: `${previewPosition.top}px`,
                left: `${previewPosition.left}px`,
                zIndex: 10000,
                pointerEvents: 'auto'
              }}
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
            >
              <Box
                sx={{
                  width: '350px',
                  bgcolor: 'background.paper',
                  p: 0.5,
                  borderRadius: 1,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {mediaType === 'photo' ? (
                  <Box
                    component="img"
                    src={media}
                    alt={`Зображення ${index + 1}`}
                    sx={{
                      width: '100%',
                      height: 'auto',
                      borderRadius: 1,
                      objectFit: 'contain',
                      maxHeight: '350px',
                      display: 'block'
                    }}
                  />
                ) : isValidVideoUrl ? (
                  // Показуємо відео в hover preview
                  <video
                    src={media}
                    style={{
                      width: '100%',
                      height: 'auto',
                      borderRadius: 1,
                      objectFit: 'contain',
                      maxHeight: '350px',
                      display: 'block',
                      backgroundColor: '#f5f5f5'
                    }}
                    controls
                    muted
                    playsInline
                    preload="metadata"
                  />
                ) : (
                  <Box sx={{ p: 2, textAlign: 'center' }}>
                    <VideoIcon sx={{ fontSize: 48, color: '#666', mb: 1 }} />
                    <Typography variant="body2" color="text.secondary">
                      Відео {index + 1}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                      Клікніть для відкриття
                    </Typography>
                  </Box>
                )}
              </Box>
            </Box>,
            document.body
          )}
        </Box>
      )}
      
      {/* Поле для URL медіа */}
      <TextField
        fullWidth
        size="small"
        value={localMedia}
        onChange={(e) => {
          const newValue = e.target.value;
          setLocalMedia(newValue);
          onUpdate(newValue);
        }}
        onBlur={() => {
          if (localMedia !== media) {
            onUpdate(localMedia);
          }
        }}
        placeholder={mediaType === 'video' ? "Введіть посилання на відео" : "Введіть посилання на фото/відео"}
        onMouseDown={(e) => {
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        onTouchStart={(e) => {
          e.stopPropagation();
        }}
      />
      
      {/* Кнопка видалення */}
      <IconButton
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        onMouseDown={(e) => {
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        onTouchStart={(e) => {
          e.stopPropagation();
        }}
        sx={{ 
          ml: 1, 
          color: 'error.main',
          flexShrink: 0
        }}
      >
        <CloseIcon />
      </IconButton>
    </Box>
  );
}

export default function RestoredPage() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Автомобілі на продаж - Каталог AT';
  }, []);
  
  const { showNotification } = useNotificationContext();
  const [searchInput, setSearchInput] = useState('');
  const [universalSearch, setUniversalSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [cars, setCars] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCars, setTotalCars] = useState(0);
  
  const debouncedSearch = useCallback(
    debounce((searchValue: string) => {
      setUniversalSearch(searchValue || '');
    }, 800),
    []
  );

  // Ефект для debounce
  useEffect(() => {
    debouncedSearch(searchInput);
  }, [searchInput, debouncedSearch]);
  
  const [userPermissions, setUserPermissions] = useState<any>(null);
  const [addCarDialog, setAddCarDialog] = useState(false);
  const [editingCar, setEditingCar] = useState<any>(null);
  const [expenseDialog, setExpenseDialog] = useState(false);
  const [selectedCar, setSelectedCar] = useState<any>(null);
  const [detailDialog, setDetailDialog] = useState(false);
  const [carExpenses, setCarExpenses] = useState<any[]>([]);
  const [carForm, setCarForm] = useState({
    brand: '',
    model: '',
    bodyType: '',
    restoredNumber: '',
    equipment: '',
    engine: '',
    year: '',
    mileage: '',
    mileageUnit: 'km',
    color: '',
    vin: '',
    note: '',
    photos: [] as string[],
    videos: [] as string[],
    cloudinaryImages: [] as Array<{ url: string; publicId: string; width?: number; height?: number; size?: number; format?: string }>,
    status: 'available' as 'available' | 'sold' | 'in_transit',
    responsible: '',
    rewardAmount: ''
  });
  const [expenseForm, setExpenseForm] = useState({
    date: '',
    amount: '',
    currency: 'USD',
    description: ''
  });
  const [editingExpense, setEditingExpense] = useState<any>(null);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [exchangeRates, setExchangeRates] = useState({ EUR: 1.05, UAH: 0.025, USD: 1 });
  const [exchangeRateInput, setExchangeRateInput] = useState({ EUR: '1,05', UAH: '40,00', USD: '' });
  const [users, setUsers] = useState<any[]>([]);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [reportData, setReportData] = useState<ReportData[]>([]);
  const [carsDialogOpen, setCarsDialogOpen] = useState(false);
  const [selectedReportUser, setSelectedReportUser] = useState<ReportData | null>(null);

  // Стани для автодоповнення
  const [carBrands, setCarBrands] = useState<string[]>([]);
  const [carModels, setCarModels] = useState<string[]>([]);
  const [bodyTypes, setBodyTypes] = useState<string[]>([]);
  const [carYears, setCarYears] = useState<string[]>([]);
  const [carColors, setCarColors] = useState<string[]>([]);
  const [engines, setEngines] = useState<string[]>([]);
  const [equipments, setEquipments] = useState<string[]>([]);

  // Завантаження збережених курсів валют при ініціалізації
  useEffect(() => {
    const savedRates = localStorage.getItem('exchangeRates');
    const savedInputs = localStorage.getItem('exchangeRateInputs');
    if (savedRates) {
      try {
        const parsedRates = JSON.parse(savedRates);
        setExchangeRates(parsedRates);
      } catch (error) {
      }
    }
    if (savedInputs) {
      try {
        const parsedInputs = JSON.parse(savedInputs);
        setExchangeRateInput(parsedInputs);
      } catch (error) {
      }
    }
  }, []);

  // Збереження курсів валют при їх зміні
  useEffect(() => {
    localStorage.setItem('exchangeRates', JSON.stringify(exchangeRates));
  }, [exchangeRates]);

  // Функція для отримання курсу валют за датою та валютою
  const fetchCurrencyRate = async (date: string, currency: string) => {
    if (!date || currency === 'USD') {
      // Для USD курс завжди 1
      if (currency === 'USD') {
        setExchangeRates(prev => ({ ...prev, USD: 1 }));
        return;
      }
      return;
    }

    try {
      // Форматуємо дату для запиту
      const dateObj = new Date(date);
      const dateStr = dateObj.toISOString().split('T')[0];
      
      // Визначаємо яку валюту шукати в базі
      let searchCurrency = currency;
      if (currency === 'EUR') {
        searchCurrency = 'EUR/USD'; // Для EUR шукаємо курс EUR/USD
      } else if (currency === 'UAH') {
        searchCurrency = 'USD'; // Для UAH шукаємо USD курс
      }

      // Запит до API для отримання курсу за датою
      const response = await fetch(
        `/api/currency-rates?currency=${searchCurrency}&dateFrom=${dateStr}&dateTo=${dateStr}`,
        { credentials: 'include' }
      );

      if (response.ok) {
        const data = await response.json();
        if (data.rates && data.rates.length > 0) {
          // Беремо найближчий курс (перший в списку, оскільки вони відсортовані за датою)
          const rate = data.rates[0];
          
          if (currency === 'EUR') {
            // Для EUR/USD використовуємо курс купівлі (buyRate) як курс EUR до USD
            const eurToUsd = rate.buyRate;
            setExchangeRates(prev => ({ ...prev, EUR: eurToUsd }));
            setExchangeRateInput(prev => ({ 
              ...prev, 
              EUR: eurToUsd.toFixed(2).replace('.', ',') 
            }));
          } else if (currency === 'UAH') {
            // Для UAH використовуємо курс продажу (sellRate) USD до UAH
            const usdToUah = rate.sellRate;
            const uahToUsd = 1 / usdToUah;
            setExchangeRates(prev => ({ ...prev, UAH: uahToUsd }));
            setExchangeRateInput(prev => ({ 
              ...prev, 
              UAH: usdToUah.toFixed(2).replace('.', ',') 
            }));
          }
        } else {
          // Якщо курс не знайдено, використовуємо значення за замовчуванням
          console.warn(`Курс для ${currency} на дату ${dateStr} не знайдено`);
        }
      }
    } catch (error) {
      console.error('Помилка отримання курсу валют:', error);
    }
  };

  // Збереження введених значень курсів при їх зміні
  useEffect(() => {
    localStorage.setItem('exchangeRateInputs', JSON.stringify(exchangeRateInput));
  }, [exchangeRateInput]);

  // Автоматичне завантаження курсу валют при зміні дати або валюти (тільки якщо діалог відкритий)
  useEffect(() => {
    if (expenseDialog && expenseForm.date && expenseForm.currency && expenseForm.currency !== 'USD') {
      fetchCurrencyRate(expenseForm.date, expenseForm.currency);
    }
  }, [expenseForm.date, expenseForm.currency, expenseDialog]);

  // Функція для завантаження користувачів
  const fetchUsers = async () => {
    try {
      const response = await fetch('/api/users', {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      }
    } catch (error) {
      console.error('Помилка завантаження користувачів:', error);
    }
  };

  // Завантажуємо користувачів при відкритті діалогу додавання/редагування
  useEffect(() => {
    if (addCarDialog) {
      fetchUsers();
    }
  }, [addCarDialog]);
  const [deleteConfirmDialog, setDeleteConfirmDialog] = useState(false);
  const [carToDelete, setCarToDelete] = useState<any>(null);
  const [carExpensesToDelete, setCarExpensesToDelete] = useState<any[]>([]);
  const [photoDeleteConfirmDialog, setPhotoDeleteConfirmDialog] = useState(false);
  const [photoToDelete, setPhotoToDelete] = useState<{index: number, photo: string} | null>(null);
  const [videoDeleteConfirmDialog, setVideoDeleteConfirmDialog] = useState(false);
  const [videoToDelete, setVideoToDelete] = useState<{index: number, video: string} | null>(null);
  const [expenseDeleteConfirmDialog, setExpenseDeleteConfirmDialog] = useState(false);
  const [expenseToDelete, setExpenseToDelete] = useState<any>(null);
  const [cloudinaryImageDeleteConfirmDialog, setCloudinaryImageDeleteConfirmDialog] = useState(false);
  const [cloudinaryImageToDelete, setCloudinaryImageToDelete] = useState<{index: number, image: any} | null>(null);
  const [imagePreviewDialog, setImagePreviewDialog] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [pendingUploadFiles, setPendingUploadFiles] = useState<Array<{file: File, previewUrl: string, id: number}>>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [allMediaState, setAllMediaState] = useState<any[]>([]); // Додано стан для allMedia
  const [closeConfirmDialog, setCloseConfirmDialog] = useState(false);
  const [initialFormState, setInitialFormState] = useState<any>(null);
  const [importProgress, setImportProgress] = useState<{
    isImporting: boolean;
    current: number;
    total: number;
    currentItem: string;
  }>({
    isImporting: false,
    current: 0,
    total: 0,
    currentItem: ''
  });

  // Функція для закриття детального модалу з відновленням скролу
  const handleCloseDetailDialog = () => {
    setDetailDialog(false);
    // Відновлюємо позицію скролу після закриття модалу
    const savedScrollPosition = sessionStorage.getItem('detailModalScrollPosition');
    if (savedScrollPosition) {
      setTimeout(() => {
        window.scrollTo(0, parseInt(savedScrollPosition));
        sessionStorage.removeItem('detailModalScrollPosition');
      }, 100);
    }
  };

  const scrollTargetId = useRef<string | null>(null);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  
  // Drag & Drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 0,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end for photos
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) {
      return;
    }
    
    if (active.id !== over.id) {
      // Парсимо індекси з ID
      const activeIndex = parseInt(active.id.toString().replace('photo-', ''));
      const overIndex = parseInt(over.id.toString().replace('photo-', ''));
      
      if (!isNaN(activeIndex) && !isNaN(overIndex) && activeIndex !== overIndex) {
        const newPhotos = arrayMove(carForm.photos, activeIndex, overIndex);
        
        // Оновлюємо стан одразу
        setCarForm({
          ...carForm,
          photos: newPhotos
        });
        handleFormChange();
        // НЕ оновлюємо початковий стан після drag & drop
        // setInitialFormState({...carForm, photos: newPhotos});
      }
    }
  };

  // Об'єднаний масив медіа для drag & drop
  const allMedia = allMediaState;

  // Оновлюємо стан allMedia при зміні carForm (крім drag & drop)
  useEffect(() => {
    // Перевіряємо, чи це не оновлення після drag & drop
    if (!window['_isDragging']) {
      const newAllMedia = [
        ...carForm.photos.map((photo, index) => ({ 
          type: 'photo', 
          url: photo, 
          originalIndex: index,
        })),
        ...carForm.videos.map((video, index) => ({ 
          type: 'video', 
          url: video, 
          originalIndex: index,
        }))
      ].map((item, globalIndex) => ({ ...item, globalIndex }));
      setAllMediaState(newAllMedia);
    }
  }, [carForm.photos, carForm.videos]);

  // Функція drag & drop для Cloudinary фотографій
  const handleCloudinaryImagesDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over) return;
    
    if (active.id !== over.id) {
      const activeId = active.id.toString();
      const overId = over.id.toString();
      
      const activeIndex = parseInt(activeId.replace('cloudinary-', ''));
      const overIndex = parseInt(overId.replace('cloudinary-', ''));
      
      if (activeIndex !== overIndex) {
        const newImages = arrayMove(carForm.cloudinaryImages, activeIndex, overIndex);
        setCarForm(prev => ({
          ...prev,
          cloudinaryImages: newImages
        }));
        handleFormChange();
      }
    }
  };

  // Функція drag & drop для файлів в черзі завантаження
  const handlePendingFilesDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over) return;
    
    if (active.id !== over.id) {
      const activeId = active.id.toString();
      const overId = over.id.toString();
      
      const activeIndex = parseInt(activeId.replace('pending-', ''));
      const overIndex = parseInt(overId.replace('pending-', ''));
      
      if (activeIndex !== overIndex) {
        const newFiles = arrayMove(pendingUploadFiles, activeIndex, overIndex);
        setPendingUploadFiles(newFiles);
        handleFormChange();
      }
    }
  };

  // Функція додавання фотографій до черги завантаження
  const handleCloudinaryImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const newFiles = Array.from(files).map(file => ({
      file,
      previewUrl: URL.createObjectURL(file),
      id: Date.now() + Math.random()
    }));

    setPendingUploadFiles(prev => [...prev, ...newFiles]);
    handleFormChange();
    
    // Очищаємо input для можливості повторного завантаження тих самих файлів
    event.target.value = '';
  };

  // Єдина функція drag & drop для всіх медіа
  const handleAllMediaDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    // Встановлюємо флаг, що йде drag & drop операція
    window['_isDragging'] = true;
    
    if (!over) {
      window['_isDragging'] = false;
      return;
    }
    
    if (active.id !== over.id) {
      const activeId = active.id.toString();
      const overId = over.id.toString();
      
      // Знаходимо індекси елементів в масиві allMediaState
      const activeIndex = allMediaState.findIndex(media => `media-${media.globalIndex}` === activeId);
      const overIndex = allMediaState.findIndex(media => `media-${media.globalIndex}` === overId);
      
      if (activeIndex !== -1 && overIndex !== -1 && activeIndex !== overIndex) {
        // Визначаємо тип медіа
        const activeMedia = allMediaState[activeIndex];
        const overMedia = allMediaState[overIndex];
        
        if (activeMedia.type === 'photo' && overMedia.type === 'photo') {
          // Обидва елементи - фото
          const currentPhotos = [...carForm.photos];
          
          const activePhotoIndex = allMediaState.slice(0, activeIndex + 1).filter(m => m.type === 'photo').length - 1;
          const overPhotoIndex = allMediaState.slice(0, overIndex + 1).filter(m => m.type === 'photo').length - 1;
          
          const newPhotos = arrayMove(currentPhotos, activePhotoIndex, overPhotoIndex);
          
          setCarForm(prev => ({
            ...prev,
            photos: newPhotos
          }));
        } else if (activeMedia.type === 'video' && overMedia.type === 'video') {
          // Обидва елементи - відео
          const currentVideos = [...carForm.videos];
          
          const activeVideoIndex = allMediaState.slice(0, activeIndex + 1).filter(m => m.type === 'video').length - 1;
          const overVideoIndex = allMediaState.slice(0, overIndex + 1).filter(m => m.type === 'video').length - 1;
          
          const newVideos = arrayMove(currentVideos, activeVideoIndex, overVideoIndex);
          
          setCarForm(prev => ({
            ...prev,
            videos: newVideos
          }));
        } else {
          // Переміщення між фото і відео - складніший випадок
          const currentPhotos = [...carForm.photos];
          const currentVideos = [...carForm.videos];
          
          const activePhotoIndex = activeMedia.type === 'photo' ? 
            allMediaState.slice(0, activeIndex + 1).filter(m => m.type === 'photo').length - 1 : -1;
          const overPhotoIndex = overMedia.type === 'photo' ? 
            allMediaState.slice(0, overIndex + 1).filter(m => m.type === 'photo').length - 1 : -1;
          
          const activeVideoIndex = activeMedia.type === 'video' ? 
            allMediaState.slice(0, activeIndex + 1).filter(m => m.type === 'video').length - 1 : -1;
          const overVideoIndex = overMedia.type === 'video' ? 
            allMediaState.slice(0, overIndex + 1).filter(m => m.type === 'video').length - 1 : -1;
          
          let newPhotos = [...currentPhotos];
          let newVideos = [...currentVideos];
          
          if (activeMedia.type === 'photo' && overVideoIndex !== -1) {
            // Переміщуємо фото в позицію відео
            const photoToMove = currentPhotos[activePhotoIndex];
            newPhotos.splice(activePhotoIndex, 1);
            newVideos.splice(overVideoIndex, 0, photoToMove);
          } else if (activeMedia.type === 'video' && overPhotoIndex !== -1) {
            // Переміщуємо відео в позицію фото
            const videoToMove = currentVideos[activeVideoIndex];
            newVideos.splice(activeVideoIndex, 1);
            newPhotos.splice(overPhotoIndex, 0, videoToMove);
          }
          
          setCarForm(prev => ({
            ...prev,
            photos: newPhotos,
            videos: newVideos
          }));
        }
        
        window['_isDragging'] = false;
      } else {
        window['_isDragging'] = false;
      }
    } else {
      window['_isDragging'] = false;
    }
  };

  const handleVideoDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) {
      return;
    }
    
    if (active.id !== over.id) {
      // Парсимо індекси з ID
      const activeIndex = parseInt(active.id.toString().replace('video-', ''));
      const overIndex = parseInt(over.id.toString().replace('video-', ''));
      
      if (!isNaN(activeIndex) && !isNaN(overIndex) && activeIndex !== overIndex) {
        const newVideos = arrayMove(carForm.videos, activeIndex, overIndex);
        
        // Оновлюємо стан одразу
        setCarForm({
          ...carForm,
          videos: newVideos
        });
        handleFormChange();
        // НЕ оновлюємо початковий стан після drag & drop
        // setInitialFormState({...carForm, videos: newVideos});
      }
    }
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setUniversalSearch('');
  };
  const fetchCars = useCallback(async (pageNum: number, currentSearch: string, currentStatusFilter: string = 'all') => {
    setIsLoadingMore(pageNum > 0);
    const params = new URLSearchParams({
      skip: (pageNum * 20).toString(),
      limit: '20',
    });
    
    // Додаємо пошуковий текст
    if (currentSearch) {
      params.append('universalSearch', currentSearch);
    }
    
    // Додаємо фільтр статусу
    if (currentStatusFilter && currentStatusFilter !== 'all') {
      params.append('status', currentStatusFilter);
    }
    const res = await fetch(`/api/cars-restored?${params.toString()}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json'
      }
    });
    const data = await res.json();
    setTotalCars(data.total);
    setCars(prev => {
      const existingIds = new Set(prev.map(c => c._id));
      const newCars = data.cars.filter((c: any) => !existingIds.has(c._id));
      
      // Оновлюємо масиви для автодоповнення при завантаженні нових даних
      if (pageNum === 0) {
        const brands = [...new Set(data.cars.map((c: any) => c.brand).filter(Boolean))] as string[];
        const models = [...new Set(data.cars.map((c: any) => c.modelName).filter(Boolean))] as string[];
        const bodyTypesList = [...new Set(data.cars.map((c: any) => c.bodyType).filter(Boolean))] as string[];
        const years = [...new Set(data.cars.map((c: any) => String(c.year)).filter(Boolean))] as string[];
        const colors = [...new Set(data.cars.map((c: any) => c.color).filter(Boolean))] as string[];
        const enginesList = [...new Set(data.cars.map((c: any) => c.engine).filter(Boolean))] as string[];
        const equipmentsList = [...new Set(data.cars.map((c: any) => c.equipment).filter(Boolean))] as string[];
        
        setCarBrands(brands.sort());
        setCarModels(models.sort());
        setBodyTypes(bodyTypesList.sort());
        setCarYears(years.sort());
        setCarColors(colors.sort());
        setEngines(enginesList.sort());
        setEquipments(equipmentsList.sort());
      } else {
        // Для додаткових сторінок додаємо нові знчення до існуючих
        const existingBrands = new Set(carBrands);
        const existingModels = new Set(carModels);
        const existingBodyTypes = new Set(bodyTypes);
        const existingYears = new Set(carYears);
        const existingColors = new Set(carColors);
        const existingEngines = new Set(engines);
        const existingEquipments = new Set(equipments);
        
        data.cars.forEach((c: any) => {
          if (c.brand && !existingBrands.has(c.brand)) existingBrands.add(c.brand);
          if (c.modelName && !existingModels.has(c.modelName)) existingModels.add(c.modelName);
          if (c.bodyType && !existingBodyTypes.has(c.bodyType)) existingBodyTypes.add(c.bodyType);
          if (c.year && !existingYears.has(String(c.year))) existingYears.add(String(c.year));
          if (c.color && !existingColors.has(c.color)) existingColors.add(c.color);
          if (c.engine && !existingEngines.has(c.engine)) existingEngines.add(c.engine);
          if (c.equipment && !existingEquipments.has(c.equipment)) existingEquipments.add(c.equipment);
        });
        
        setCarBrands(Array.from(existingBrands).sort());
        setCarModels(Array.from(existingModels).sort());
        setBodyTypes(Array.from(existingBodyTypes).sort());
        setCarYears(Array.from(existingYears).sort());
        setCarColors(Array.from(existingColors).sort());
        setEngines(Array.from(existingEngines).sort());
        setEquipments(Array.from(existingEquipments).sort());
      }
      
      return pageNum === 0 ? data.cars : [...prev, ...newCars];
    });
    setHasMore(data.hasMore);
    setTotalCars(data.total);
    setPage(pageNum);
    setIsLoadingMore(false);
    return data;
  }, []);

  const loadMore = () => {
    if (!isLoadingMore && hasMore) {
      fetchCars(page + 1, universalSearch, selectedStatus);
    }
  };

  // Отримуємо дозволи користувача
  useEffect(() => {
    const fetchUserPermissions = async () => {
      try {
        const response = await fetch('/api/users/verify', {
          credentials: 'include'
        });
        if (response.ok) {
          const data = await response.json();
          setUserPermissions(data.user.permissions);
        }
      } catch (error) {
      }
    };
    fetchUserPermissions();
  }, []);
  // Ефект для керування прокруткою
  useEffect(() => {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }
    const savedSearch = localStorage.getItem('restoredUniversalSearch');
    if (savedSearch && savedSearch !== 'null') {
      setUniversalSearch(savedSearch);
      setSearchInput(savedSearch);
    }
    const savedTargetId = sessionStorage.getItem('restoredScrollTargetId');
    if (savedTargetId) {
      scrollTargetId.current = savedTargetId;
      sessionStorage.removeItem('restoredScrollTargetId');
    }
    const handleScroll = () => {
      // Збереження позиції скролу для кожної картки
      const carCards = document.querySelectorAll('[id^="car-"]');
      let topCarId = null;
      for (const carCard of Array.from(carCards)) {
        const rect = carCard.getBoundingClientRect();
        if (rect.top >= 0) {
          topCarId = carCard.id;
          break;
        }
      }
      if (topCarId) {
        sessionStorage.setItem('restoredScrollTargetId', topCarId);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);
  // Ефект для збереження пошуку в localStorage
  useEffect(() => {
    if (universalSearch !== undefined) {
      localStorage.setItem('restoredUniversalSearch', universalSearch);
    }
  }, [universalSearch]);

  // Ефект для початкового завантаження та скидання при пошуку
  useEffect(() => {
    setLoading(true);
    setCars([]);
    setPage(0);
    setHasMore(true);
    fetchCars(0, universalSearch, selectedStatus).then(() => {
      setLoading(false);
    });
  }, [universalSearch, selectedStatus, fetchCars]);

  // Автоматичне завантаження при скролі (як у Донорах)
  useEffect(() => {
    const handleScroll = () => {
      if (
        window.innerHeight + window.scrollY >= document.body.offsetHeight - 500 &&
        hasMore &&
        !isLoadingMore
      ) {
        loadMore();
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [hasMore, isLoadingMore, loadMore]);

  // Прокрутка до елемента після завантаження
  useLayoutEffect(() => {
    if (loading || scrollTargetId.current === null) {
      return;
    }
    const targetElement = document.getElementById(scrollTargetId.current);
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'instant', block: 'start' });
      scrollTargetId.current = null;
    }
  }, [loading, cars]);
  useEffect(() => {
    localStorage.setItem('restoredUniversalSearch', universalSearch || '');
  }, [universalSearch]);

  const generateReport = () => {
    if (!reportStartDate || !reportEndDate) {
      showNotification('Будь ласка, оберіть початкову та кінцеву дату', 'warning');
      return;
    }

    const start = new Date(reportStartDate);
    const end = new Date(reportEndDate);
    end.setHours(23, 59, 59, 999);

    // Фільтруємо автомобілі за періодом створення
    const filteredCars = cars.filter(car => {
      if (!car.createdAt) return false;
      const createdDate = new Date(car.createdAt);
      return createdDate >= start && createdDate <= end;
    });

    // Групуємо за відповідальними
    const groupedByUser = new Map<string, ReportData>();

    filteredCars.forEach(car => {
      const userId = car.responsible || 'unknown';
      const user = users.find(u => u._id === userId);

      // Пріоритет: ім'я з users, потім з car.responsibleName (якщо є), потім ID, потім 'Не вказано'
      const userName = user?.name || car.responsibleName || (car.responsible ? car.responsible : 'Не вказано');

      if (!groupedByUser.has(userId)) {
        groupedByUser.set(userId, {
          userId,
          userName,
          totalRewardUSD: 0,
          totalCars: 0,
          cars: []
        });
      }

      const userData = groupedByUser.get(userId)!;
      userData.totalCars += 1;
      userData.cars.push(car);

      if (car.rewardAmount) {
        userData.totalRewardUSD += car.rewardAmount;
      }
    });

    setReportData(Array.from(groupedByUser.values()));
  };

  const handleOpenReportDialog = () => {
    // Встановлюємо поточний місяць за замовчуванням
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    setReportStartDate(firstDay.toISOString().split('T')[0]);
    setReportEndDate(lastDay.toISOString().split('T')[0]);
    setReportData([]);
    setReportDialogOpen(true);
  };

  const handleShowCars = (userData: ReportData) => {
    setSelectedReportUser(userData);
    setCarsDialogOpen(true);
  };

  const handleAddCar = () => {
    setCarForm({
      brand: '',
      model: '',
      bodyType: '',
      restoredNumber: '',
      equipment: '',
      engine: '',
      year: '',
      mileage: '',
      mileageUnit: 'km',
      color: '',
      vin: '',
      note: '',
      photos: [],
      videos: [],
      cloudinaryImages: [],
      status: 'available',
      responsible: '',
      rewardAmount: ''
    });
    setEditingCar(null);
    const newFormState = {
      brand: '',
      model: '',
      bodyType: '',
      restoredNumber: '',
      equipment: '',
      engine: '',
      year: '',
      mileage: '',
      mileageUnit: 'km',
      color: '',
      vin: '',
      note: '',
      photos: [],
      videos: [],
      cloudinaryImages: [],
      status: 'available',
      responsible: '',
      rewardAmount: ''
    };
    // НЕ встановлюємо початковий стан - кнопка завжди активна
    // setInitialFormState(newFormState);
    // НЕ скидаємо hasUnsavedChanges - кнопка завжди активна
    // setHasUnsavedChanges(false);
    setAddCarDialog(true);
  };
  const handleEditCar = (car: any) => {
    setCarForm({
      brand: car.brand || '',
      model: car.modelName || '',
      bodyType: car.bodyType || '',
      restoredNumber: car.restoredNumber || '',
      equipment: car.equipment || '',
      engine: car.engine || '',
      year: car.year || '',
      mileage: car.mileage !== undefined && car.mileage !== null ? car.mileage.toString() : '',
      mileageUnit: car.mileageUnit || 'km',
      color: car.color || '',
      vin: car.vin || '',
      note: car.note || '',
      photos: car.images || [],
      videos: car.videos || [],
      cloudinaryImages: car.cloudinaryImages || [],
      status: car.status || 'available',
      responsible: car.responsible || '',
      rewardAmount: car.rewardAmount?.toString() || ''
    });
    setEditingCar(car);
    const newFormState = {
      brand: car.brand || '',
      model: car.modelName || '',
      bodyType: car.bodyType || '',
      restoredNumber: car.restoredNumber || '',
      equipment: car.equipment || '',
      engine: car.engine || '',
      year: car.year || '',
      mileage: car.mileage !== undefined && car.mileage !== null ? car.mileage.toString() : '',
      mileageUnit: car.mileageUnit || 'km',
      color: car.color || '',
      vin: car.vin || '',
      note: car.note || '',
      photos: car.images || [],
      videos: car.videos || [],
      cloudinaryImages: car.cloudinaryImages || [],
      status: car.status || 'available',
      responsible: car.responsible || '',
      rewardAmount: car.rewardAmount?.toString() || ''
    };
    // НЕ встановлюємо початковий стан - кнопка завжди активна
    // setInitialFormState(newFormState);
    // НЕ скидаємо hasUnsavedChanges - кнопка завжди активна
    // setHasUnsavedChanges(false);
    setAddCarDialog(true);
  };
  const handleShowDetails = async (car: any) => {
    try {
      // Отримуємо свіжі дані з сервера
      const response = await fetch(`/api/cars-restored/${car._id}`, {
        credentials: 'include'
      });
      
      if (response.ok) {
        const freshCar = await response.json();
        setSelectedCar({
          ...freshCar,
          cloudinaryImages: freshCar.cloudinaryImages?.length
            ? freshCar.cloudinaryImages
            : (car.cloudinaryImages || []),
          images: freshCar.images?.length ? freshCar.images : (car.images || []),
        });
        setCarExpenses(ensureExpenseIds(freshCar.expenses || []));
      } else {
        // Fallback до локальних даних якщо сервер недоступний
        setSelectedCar(car);
        setCarExpenses(ensureExpenseIds(car.expenses || []));
      }
    } catch (error) {
      // Fallback до локальних даних
      setSelectedCar(car);
      setCarExpenses(ensureExpenseIds(car.expenses || []));
    }
    
    
    // Зберігаємо поточну позицію скролу перед відкриттям модалу тільки якщо ми не в модалі
    const currentScrollY = window.scrollY;
    if (!detailDialog) {
      sessionStorage.setItem('detailModalScrollPosition', currentScrollY.toString());
    }
    
    setDetailDialog(true);
  };
  const handleSaveCar = async () => {
    try {
      // Перевірка обов'язкових полів
      if (!carForm.brand || !carForm.model || !carForm.restoredNumber) {
        showNotification('Марка, модель та номер є обов\'язковими полями', 'error');
        return;
      }

      // Перевірка наявності номеру автомобіля для завантаження фотографій
      if (pendingUploadFiles.length > 0 && !carForm.restoredNumber) {
        showNotification('Спочатку введіть номер автомобіля для завантаження фотографій', 'error');
        return;
      }

      // Завантажуємо фотографії на Cloudinary перед збереженням
      let uploadedImages = [...carForm.cloudinaryImages];
      
      if (pendingUploadFiles.length > 0) {
        setUploadingImages(true);
        
        
        try {
          const uploadPromises = pendingUploadFiles.map(async (fileData, index) => {
            const imageIndex = uploadedImages.length + index + 1;
            
            const formData = new FormData();
            formData.append('file', fileData.file);
            formData.append('carNumber', carForm.restoredNumber);
            formData.append('carType', 'restored');
            formData.append('imageIndex', String(imageIndex));

            const response = await fetch('/api/upload-image', {
              method: 'POST',
              credentials: 'include',
              body: formData,
            });

            if (!response.ok) {
              throw new Error(`Помилка завантаження файлу ${fileData.file.name}`);
            }

            return response.json();
          });

          const results = await Promise.all(uploadPromises);

          const newImages = results.map((result: any) => ({
            url: result.imageUrl,
            publicId: result.publicId,
            width: result.width,
            height: result.height,
            size: result.size,
            format: result.format,
          }));

          uploadedImages = [...uploadedImages, ...newImages];
          
          // Оновлюємо локальний стан cloudinaryImages
          setCarForm(prev => ({
            ...prev,
            cloudinaryImages: uploadedImages
          }));
          
          // Очистаємо чергу завантаження
          setPendingUploadFiles([]);
          
          showNotification(`Успішно завантажено ${results.length} фотографій`, 'success');
        } catch (error) {
          console.error('Помилка завантаження фотографій:', error);
          showNotification('Помилка завантаження фотографій. Автомобіль не збережено.', 'error');
          setUploadingImages(false);
          return;
        } finally {
          setUploadingImages(false);
        }
      }

      const url = editingCar ? `/api/cars-restored/${editingCar._id}` : '/api/cars-restored';
      const method = editingCar ? 'PUT' : 'POST';
      
      // При редагуванні зберігаємо існуючі витрати
      let existingExpenses = [];
      if (editingCar && editingCar.expenses) {
        existingExpenses = editingCar.expenses;
      }
      
      // Функція для валідації URL
      const isValidUrl = (url: string) => {
        if (!url || typeof url !== 'string') return false;
        try {
          new URL(url);
          return true;
        } catch {
          return false;
        }
      };

      const requestData = {
        brand: carForm.brand?.trim() || '',
        modelName: carForm.model?.trim() || '',
        bodyType: carForm.bodyType?.trim() || undefined,
        restoredNumber: carForm.restoredNumber?.trim() || '',
        equipment: carForm.equipment?.trim() || undefined,
        engine: carForm.engine?.trim() || undefined,
        year: carForm.year?.trim() || undefined,
        mileage: carForm.mileage && !isNaN(Number(carForm.mileage)) ? Number(carForm.mileage) : undefined,
        mileageUnit: carForm.mileageUnit || 'km',
        color: carForm.color?.trim() || undefined,
        vin: carForm.vin?.trim() || undefined,
        note: carForm.note?.trim() || undefined,
        images: Array.isArray(carForm.photos) ? carForm.photos.filter(photo => {
          const trimmed = photo?.trim();
          return trimmed && isValidUrl(trimmed);
        }) : [],
        videos: Array.isArray(carForm.videos) ? carForm.videos.filter(video => {
          const trimmed = video?.trim();
          return trimmed && isValidUrl(trimmed);
        }) : [],
        cloudinaryImages: uploadedImages,
        status: carForm.status || 'available',
        responsible: carForm.responsible?.trim() || undefined,
        rewardAmount: carForm.rewardAmount && !isNaN(Number(carForm.rewardAmount)) ? Number(carForm.rewardAmount) : undefined,
        expenses: existingExpenses // Зберігаємо існуючі витрати
      };
      
      
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(requestData),
      });
      if (response.ok) {
        const responseData = await response.json();
        
        
        // НЕ скидаємо hasUnsavedChanges - кнопка завжди активна
        // НЕ закриваємо діалог після збереження
        
        if (editingCar) {
          // При редагуванні - оновлюємо тільки поточний автомобіль, не скидаючи сторінку
          const updatedCars = cars.map(car => 
            car._id === editingCar._id ? { ...car, ...requestData } : car
          );
          setCars(updatedCars);
          showNotification('Автомобіль успішно оновлено!', 'success');
        } else {
          // При додаванні нового - встановлюємо editingCar на створений автомобіль
          setEditingCar(responseData);
          
          // Оновлюємо список автомобілів
          setLoading(true);
          setCars([]);
          setPage(0);
          setHasMore(true);
          fetchCars(0, universalSearch, selectedStatus).then(() => {
            setLoading(false);
          });
          showNotification('Автомобіль успішно збережено!', 'success');
        }
      } else {
        const errorText = await response.text();
        try {
          const error = JSON.parse(errorText);
          showNotification(`Помилка збереження: ${error.error}`, 'error');
        } catch {
          showNotification(`Помилка збереження: ${errorText}`, 'error');
        }
      }
    } catch (error) {
      showNotification('Помилка збереження автомобіля', 'error');
    }
  };
  const handleDeleteCar = async (car: any) => {
    try {
      
      // Спочатку перевіряємо чи є витрати для цього автомобіля
      const expensesResponse = await fetch(`/api/expenses?carId=${car._id}`, {
        credentials: 'include'
      });
      let expenses = [];
      if (expensesResponse.ok) {
        expenses = await expensesResponse.json();
      }
      
      // Перевіряємо витрати всередині об'єкта автомобіля
      const carExpenses = car.expenses && Array.isArray(car.expenses) ? car.expenses : [];
      const totalExpenses = expenses.length + carExpenses.length;
      
      
      // Якщо є витрати - забороняємо видалення
      if (totalExpenses > 0) {
        showNotification(
          `Неможливо видалити автомобіль. У нього є ${totalExpenses} записів витрат. Спочатку видаліть всі витрати.`,
          'error'
        );
        return;
      }
      
      // Встановлюємо дані для модалу підтвердження
      setCarToDelete(car);
      setCarExpensesToDelete([]);
      setDeleteConfirmDialog(true);
    } catch (error) {
      showNotification('Помилка при підготовці до видалення', 'error');
    }
  };
  const handleConfirmDelete = async () => {
    if (!carToDelete) return;
    try {
      
      const response = await fetch(`/api/cars-restored/${carToDelete._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (response.ok) {
        setDeleteConfirmDialog(false);
        setCarToDelete(null);
        setCarExpensesToDelete([]);
        setLoading(true);
        setCars([]);
        setPage(0);
        setHasMore(true);
        fetchCars(0, universalSearch, selectedStatus).then(() => {
          setLoading(false);
        });
        showNotification(carExpensesToDelete.length > 0
          ? `Автомобіль та ${carExpensesToDelete.length} витрат успішно видалено`
          : 'Автомобіль успішно видалено',
          'success'
        );
      } else {
        const error = await response.json();
        console.error('🗑️ Помилка видалення:', error);
        showNotification(`Помилка видалення: ${error.error}`, 'error');
      }
    } catch (error) {
      console.error('🗑️ Помилка видалення автомобіля:', error);
      showNotification('Помилка видалення автомобіля', 'error');
    }
  };

  const handleConfirmPhotoDelete = () => {
    if (!photoToDelete) return;
    const newPhotos = carForm.photos.filter((_, i) => i !== photoToDelete.index);
    setCarForm({ ...carForm, photos: newPhotos });
    handleFormChange();
    setPhotoDeleteConfirmDialog(false);
    setPhotoToDelete(null);
    showNotification('Фото успішно видалено', 'success');
  };

  const handleConfirmCloudinaryImageDelete = async () => {
    if (!cloudinaryImageToDelete) return;

    try {
      // Видаляємо з Cloudinary
      const response = await fetch(`/api/upload-image?publicId=${cloudinaryImageToDelete.image.publicId}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Помилка видалення з Cloudinary');
      }

      // Видаляємо з локального стану
      const newImages = carForm.cloudinaryImages.filter((_, i) => i !== cloudinaryImageToDelete.index);
      setCarForm(prev => ({
        ...prev,
        cloudinaryImages: newImages
      }));
      handleFormChange();

      setCloudinaryImageDeleteConfirmDialog(false);
      setCloudinaryImageToDelete(null);
      showNotification('Фотографію успішно видалено', 'success');
    } catch (error) {
      console.error('Помилка видалення фотографії:', error);
      showNotification('Помилка видалення фотографії', 'error');
    }
  };

  const handleConfirmVideoDelete = () => {
    if (!videoToDelete) return;
    const newVideos = carForm.videos.filter((_, i) => i !== videoToDelete.index);
    setCarForm({ ...carForm, videos: newVideos });
    handleFormChange();
    setVideoDeleteConfirmDialog(false);
    setVideoToDelete(null);
    showNotification('Відео успішно видалено', 'success');
  };
  const handleSaveExpense = async () => {
    try {
      let dateWasFixed = false; // Флаг для відстеження чи була виправлена дата
      
      const amount = parseFloat(expenseForm.amount);
      if (isNaN(amount)) {
        showNotification('Введіть коректну суму витрати', 'error');
        return;
      }
      const amountInUSD = Math.ceil(amount * exchangeRates[expenseForm.currency as keyof typeof exchangeRates]);
      
      
      // Оновлюємо вбудовані витрати в автомобілі
      const updatedExpenses = [...(selectedCar.expenses || [])];
      
      if (editingExpense) {
        // Редагуємо існуючу витрату
        const expenseIndex = updatedExpenses.findIndex(exp => 
          exp.id === editingExpense.id
        );
        if (expenseIndex !== -1) {
          // Перевіряємо чи дата валідна
          let expenseDate = new Date(expenseForm.date);
          if (isNaN(expenseDate.getTime()) || expenseDate.getFullYear() === 1970) {
            // Якщо дата невалідна або 01.01.1970, використовуємо поточну дату
            expenseDate = new Date();
            dateWasFixed = true;
            // Оновлюємо поле дати в формі
            setExpenseForm(prev => ({ ...prev, date: expenseDate.toISOString().split('T')[0] }));
          }
          updatedExpenses[expenseIndex] = {
            id: editingExpense.id,
            date: expenseDate,
            amount: amount,
            currency: expenseForm.currency,
            amountInUSD: amountInUSD,
            description: expenseForm.description?.trim() || undefined
          };
        }
      } else {
        // Додаємо нову витрату
        // Перевіряємо чи дата валідна
        let expenseDate = new Date(expenseForm.date);
        if (isNaN(expenseDate.getTime()) || expenseDate.getFullYear() === 1970) {
          // Якщо дата невалідна або 01.01.1970, використовуємо поточну дату
          expenseDate = new Date();
          dateWasFixed = true;
          // Оновлюємо поле дати в формі
          setExpenseForm(prev => ({ ...prev, date: expenseDate.toISOString().split('T')[0] }));
        }
        // Генеруємо унікальний ID для нової витрати
        const uniqueId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        updatedExpenses.push({
          id: uniqueId,
          date: expenseDate,
          amount: amount,
          currency: expenseForm.currency,
          amountInUSD: amountInUSD,
          description: expenseForm.description?.trim() || undefined
        });
      }
      
      
      // Оновлюємо автомобіль з новими витратами
      const response = await fetch(`/api/cars-restored/${selectedCar._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          ...selectedCar,
          expenses: updatedExpenses
        }),
      });
      
      
      if (response.ok) {
        const updatedCar = await response.json();
        setSelectedCar(updatedCar);
        setCarExpenses(ensureExpenseIds(updatedCar.expenses || []));

        // Оновлюємо автомобіль в основному списку
        setCars(prevCars =>
          prevCars.map(car =>
            car._id === updatedCar._id ? updatedCar : car
          )
        );
        
        setExpenseDialog(false);
        setEditingExpense(null);
        // Очищаємо форму витрат
        setExpenseForm({
          date: '',
          amount: '',
          currency: 'USD',
          description: ''
        });
        
        // Показуємо повідомлення з затримкою, якщо дата була виправлена
        if (dateWasFixed) {
          showNotification('Поле з датою заповнено автоматично поточною', 'info', 3000);
          setTimeout(() => {
            showNotification(editingExpense ? 'Витрату успішно оновлено!' : 'Витрату успішно додано!', 'success');
          }, 3000); // Змінюю затримку з 2 на 3 секунди
        } else {
          showNotification(editingExpense ? 'Витрату успішно оновлено!' : 'Витрату успішно додано!', 'success');
        }
      } else {
        const errorText = await response.text();
        showNotification(`Помилка збереження витрати: ${response.status} ${response.statusText}`, 'error');
      }
    } catch (error) {
      showNotification('Помилка збереження витрати', 'error');
    }
  };
  const handleEditExpense = (expense: any) => {
    // Ensure expense has an ID before editing
    const expenseWithId = expense.id ? expense : { ...expense, id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}` };
    setEditingExpense(expenseWithId);

    const date = expense.date ? (() => {
      const dateObj = new Date(expense.date);
      return !isNaN(dateObj.getTime()) ? dateObj.toISOString().split('T')[0] : '';
    })() : '';
    
    setExpenseForm({
      date: date,
      amount: expense.amount.toString(),
      currency: expense.currency,
      description: expense.description || ''
    });

    // Встановлюємо курс, який був використаний при створенні витрати
    if (expense.currency !== 'USD' && expense.amount && expense.amountInUSD) {
      const savedRate = expense.amountInUSD / expense.amount;
      
      if (expense.currency === 'EUR') {
        // Для EUR зберігається курс EUR до USD
        setExchangeRates(prev => ({ ...prev, EUR: savedRate }));
        setExchangeRateInput(prev => ({ 
          ...prev, 
          EUR: savedRate.toFixed(2).replace('.', ',') 
        }));
      } else if (expense.currency === 'UAH') {
        // Для UAH зберігається курс UAH до USD (savedRate)
        // Але для відображення потрібен курс USD до UAH
        const usdToUah = expense.amount / expense.amountInUSD;
        const uahToUsd = savedRate;
        setExchangeRates(prev => ({ ...prev, UAH: uahToUsd }));
        setExchangeRateInput(prev => ({ 
          ...prev, 
          UAH: usdToUah.toFixed(2).replace('.', ',') 
        }));
      }
    } else if (expense.currency === 'USD') {
      setExchangeRates(prev => ({ ...prev, USD: 1 }));
    }
    
    setExpenseDialog(true);
  };
  const handleDeleteExpense = (expense: any) => {
    setExpenseToDelete(expense);
    setExpenseDeleteConfirmDialog(true);
  };

  // Функції для відстеження змін
  const handleFormChange = () => {
    // Відстеження змін вимкнено
    // setHasUnsavedChanges(true);
  };

  const handleCloseDialog = () => {
    if (hasUnsavedChanges || pendingUploadFiles.length > 0) {
      setCloseConfirmDialog(true);
    } else {
      setAddCarDialog(false);
    }
  };

  const handleForceClose = () => {
    setHasUnsavedChanges(false);
    setCloseConfirmDialog(false);
    setAddCarDialog(false);
    // Очищуємо чергу завантаження при закритті без збереження
    setPendingUploadFiles([]);
  };

  const handleConfirmDeleteExpense = async () => {
    if (!expenseToDelete) return;
    
    try {
      // Видаляємо витрату з вбудованого масиву
      const updatedExpenses = (selectedCar.expenses || []).filter((expense: any) => 
        expense.id !== expenseToDelete.id
      );
      
      // Оновлюємо автомобіль з видаленою витратою
      const response = await fetch(`/api/cars-restored/${selectedCar._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          ...selectedCar,
          expenses: updatedExpenses
        }),
      });
      
      if (response.ok) {
        const updatedCar = await response.json();
        setSelectedCar(updatedCar);
        setCarExpenses(ensureExpenseIds(updatedCar.expenses || []));

          // Оновлюємо автомобіль в основному списку
          setCars(prevCars =>
            prevCars.map(car =>
              car._id === updatedCar._id ? updatedCar : car
            )
          );
          
        showNotification('Витрату успішно видалено!', 'success');
      } else {
        const error = await response.json();
        showNotification(`Помилка видалення витрати: ${error.error}`, 'error');
      }
    } catch (error) {
      showNotification('Помилка видалення витрати', 'error');
    }
    
    setExpenseDeleteConfirmDialog(false);
    setExpenseToDelete(null);
  };



  // Функції експорту/імпорту
  const exportToCSV = async () => {
    try {
      
      // Завантажуємо ВСІ автомобілі з сервера для експорту
      let allCars: any[] = [];
      let currentSkip = 0;
      let hasMoreCars = true;
      
      while (hasMoreCars) {
        try {
          const response = await fetch(`/api/cars-restored?skip=${currentSkip}&limit=100`, {
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            }
          });
          
          if (response.ok) {
            const data = await response.json();
            allCars = allCars.concat(data.cars || []);
            hasMoreCars = data.hasMore || false;
            currentSkip += 100;
          } else {
            hasMoreCars = false;
          }
        } catch (error) {
          hasMoreCars = false;
        }
      }
      
      if (allCars.length === 0) {
        showNotification('Немає автомобілів для експорту.', 'warning');
        return;
      }
      
      
      const csvData = allCars.map(car => {
        // Використовуємо вбудовані витрати з автомобіля
        const carExpenses = car.expenses || [];
        
        // Створюємо єдину структуру з правильним порядком полів
      return {
      'Марка': car.brand,
      'Модель': car.modelName,
      'Кузов': car.bodyType || '',
      'Номер': car.restoredNumber,
      'Рік': car.year || '',
      'Двигун': car.engine || '',
      'Комплектація': car.equipment || '',
      'Пробіг': car.mileage || '',
      'Одиниця пробігу': car.mileageUnit || 'km',
      'Колір': car.color || '',
      'VIN': car.vin || '',
      'Примітка': car.note || '',
      'Статус': car.status || 'available',
      'Фото': car.images ? car.images.join('; ') : '',
          'Дата витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => 
            formatDate(expense.date)
          ).join('; ') : '',
          'Сума витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => 
            expense.amount.toString()
          ).join('; ') : '',
          'Валюта витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => 
            expense.currency
          ).join('; ') : '',
          'Курс витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => {
            // Розраховуємо курс на основі amountInUSD та amount
            if (expense.currency === 'USD') return '1.00';
            // Для UAH курс показує скільки UAH за 1 USD
            // Для EUR курс показує скільки USD за 1 EUR
            if (expense.currency === 'UAH') {
              return (expense.amount / expense.amountInUSD).toFixed(4);
            } else if (expense.currency === 'EUR') {
              return (expense.amountInUSD / expense.amount).toFixed(4);
            }
            return (expense.amountInUSD / expense.amount).toFixed(4);
          }).join('; ') : '',
          'Назва витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => 
            expense.description || 'без опису'
          ).join('; ') : '',
      'Дата створення': formatDate(car.createdAt)
      };
    });
    const csvContent = [
      Object.keys(csvData[0]).join(','),
      ...csvData.map(row => Object.values(row).map(val =>
        typeof val === 'string' && val.includes(',') ? `"${val}"` : val
      ).join(','))
    ].join('\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `на_продаж_автомобілі_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotification('CSV файл успішно експортовано!', 'success')
  } catch (error) {
    showNotification('Помилка при експорті CSV', 'error');
  }
  };

  const exportToXLSX = async () => {
    try {

      // Завантажуємо ВСІ автомобілі з сервера для експорту
      let allCars: any[] = [];
      let currentSkip = 0;
      let hasMoreCars = true;

      while (hasMoreCars) {
        try {
          const response = await fetch(`/api/cars-restored?skip=${currentSkip}&limit=100`, {
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            }
          });

          if (response.ok) {
            const data = await response.json();
            allCars = allCars.concat(data.cars || []);
            hasMoreCars = data.hasMore || false;
            currentSkip += 100;
          } else {
            hasMoreCars = false;
          }
        } catch (error) {
          hasMoreCars = false;
        }
      }

      if (allCars.length === 0) {
        showNotification('Немає автомобілів для експорту.', 'warning');
        return;
      }

      
      const xlsxData = allCars.map(car => {
        // Використовуємо вбудовані витрати з автомобіля
        const carExpenses = car.expenses || [];
        
        // Створюємо єдину структуру з правильним порядком полів
        return {
          'Марка': car.brand,
          'Модель': car.modelName,
          'Кузов': car.bodyType || '',
          'Номер': car.restoredNumber,
          'Рік': car.year || '',
          'Двигун': car.engine || '',
          'Комплектація': car.equipment || '',
          'Пробіг': car.mileage || '',
          'Одиниця пробігу': car.mileageUnit || 'km',
          'Колір': car.color || '',
          'VIN': car.vin || '',
          'Примітка': car.note || '',
          'Статус': car.status || 'available',
          'Фото': car.images ? car.images.join('; ') : '',
          'Дата витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => 
            formatDate(expense.date)
          ).join('; ') : '',
          'Сума витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => 
            expense.amount.toString()
          ).join('; ') : '',
          'Валюта витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => 
            expense.currency
          ).join('; ') : '',
          'Курс витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => {
            // Розраховуємо курс на основі amountInUSD та amount
            if (expense.currency === 'USD') return '1.00';
            // Для UAH курс показує скільки UAH за 1 USD
            // Для EUR курс показує скільки USD за 1 EUR
            if (expense.currency === 'UAH') {
              return (expense.amount / expense.amountInUSD).toFixed(4);
            } else if (expense.currency === 'EUR') {
              return (expense.amountInUSD / expense.amount).toFixed(4);
            }
            return (expense.amountInUSD / expense.amount).toFixed(4);
          }).join('; ') : '',
          'Назва витрати': carExpenses.length > 0 ? carExpenses
            .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
            .map((expense: any) => 
            expense.description || 'без опису'
          ).join('; ') : '',
          'Дата створення': car.createdAt ? formatDate(car.createdAt) : ''
        };
      });
      const worksheet = XLSX.utils.json_to_sheet(xlsxData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'На продаж автомобілі');
      XLSX.writeFile(workbook, `на_продаж_автомобілі_${new Date().toISOString().split('T')[0]}.xlsx`);
      showNotification('XLSX файл успішно експортовано!', 'success');
    } catch (error) {
      showNotification('Помилка при експорті XLSX', 'error');
    }
  };
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    // Запускаємо імпорт одразу в режимі заміни
    handleImportWithMode('replace', file);
    
    // Очищуємо input
    event.target.value = '';
  };

  const handleClearAll = () => {
    setSearchInput('');
    setUniversalSearch('');
    setSelectedStatus('all');
  };

  const handleImportWithMode = async (importMode: 'safe' | 'replace', file?: File) => {
    const fileToImport = file;
    if (!fileToImport) return;
    
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        let data: any[] = [];
        if (file.name.endsWith('.csv')) {
          // Парсинг CSV з правильним обробленням ком у значеннях
          const lines = content.split('\n');
          
          // Визначаємо роздільник (кома або табуляція)
          const firstLine = lines[0];
          const hasTabs = firstLine.includes('\t');
          const delimiter = hasTabs ? '\t' : ',';
          
          
          // Функція для правильного парсингу CSV рядка
          const parseCSVLine = (line: string, delimiter: string): string[] => {
            const result: string[] = [];
            let current = '';
            let inQuotes = false;
            let i = 0;
            
            while (i < line.length) {
              const char = line[i];
              
              if (char === '"') {
                if (inQuotes && line[i + 1] === '"') {
                  // Подвійні лапки - екранована лапка
                  current += '"';
                  i += 2;
                } else {
                  // Початок або кінець лапок
                  inQuotes = !inQuotes;
                  i++;
                }
              } else if (char === delimiter && !inQuotes) {
                // Роздільник поза лапками
                result.push(current.trim());
                current = '';
                i++;
              } else {
                // Звичайний символ
                current += char;
                i++;
              }
            }
            
            // Додаємо останнє значення
            result.push(current.trim());
            
            return result;
          };
          
          const headers = parseCSVLine(lines[0], delimiter).map(h => h.replace(/"/g, ''));
          
          for (let i = 1; i < lines.length; i++) {
            if (lines[i].trim()) {
              const values = parseCSVLine(lines[i], delimiter).map(v => v.replace(/"/g, ''));
              const row: any = {};
              headers.forEach((header, index) => {
                row[header] = values[index] || '';
              });
              data.push(row);
            }
          }
        } else if (file.name.endsWith('.xlsx')) {
          // Парсинг XLSX
          const workbook = XLSX.read(content, { type: 'binary' });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          data = XLSX.utils.sheet_to_json(worksheet);
        }
        // Імпорт даних
        let successCount = 0;
        let errorCount = 0;
        let expenseErrorCount = 0;
        
        
        // Показуємо індикатор прогресу
        setImportProgress({
          isImporting: true,
          current: 0,
          total: data.length,
          currentItem: 'Початок імпорту...'
        });
        
        for (let i = 0; i < data.length; i++) {
          const row = data[i];
          try {
            // Обробка дати з файлу
            let createdAt = new Date();
            
            if (row['Дата створення']) {
              const dateStr = row['Дата створення']?.toString().trim();
              
              if (dateStr) {
                let parsedDate: Date | null = null;
                
                // Спробуємо різні формати дат
                // Формат DD.MM.YYYY (01.09.2025)
                if (dateStr.match(/^\d{1,2}\.\d{1,2}\.\d{4}$/)) {
                  const [day, month, year] = dateStr.split('.');
                  // Створюємо дату в UTC, щоб уникнути проблем з часовими поясами
                  parsedDate = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)));
                }
                // Формат MM/DD/YYYY
                else if (dateStr.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
                  const [month, day, year] = dateStr.split('/');
                  // Створюємо дату в UTC, щоб уникнути проблем з часовими поясами
                  parsedDate = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)));
                }
                // Формат YYYY-MM-DD
                else if (dateStr.match(/^\d{4}-\d{1,2}-\d{1,2}$/)) {
                  parsedDate = new Date(dateStr);
                }
                // Стандартний парсинг
                else {
                  parsedDate = new Date(dateStr);
                }
                
                
                if (parsedDate && !isNaN(parsedDate.getTime())) {
                  createdAt = parsedDate;
                } else {
                }
              }
            }
            // Функція для перевірки чи поле порожнє (null, undefined, порожній рядок)
            const isEmpty = (value: any) => {
              return value === null || value === undefined || value === '' || value.toString().trim() === '';
            };

            const carData: any = {
              brand: row['Марка']?.toString().trim() || '',
              modelName: row['Модель']?.toString().trim() || '',
              bodyType: row['Кузов']?.toString().trim() || '',
              restoredNumber: row['Номер']?.toString().trim() || '',
              createdAt: createdAt
            };

            // Оновлюємо поля тільки якщо вони не порожні
            if (!isEmpty(row['Рік'])) {
              carData.year = row['Рік']?.toString().trim();
            }
            if (!isEmpty(row['Двигун'])) {
              carData.engine = row['Двигун']?.toString().trim();
            }
            if (!isEmpty(row['Комплектація'])) {
              carData.equipment = row['Комплектація']?.toString().trim();
            }
            if (!isEmpty(row['Пробіг'])) {
              carData.mileage = Number(row['Пробіг']);
            }
            if (!isEmpty(row['Одиниця пробігу'])) {
              carData.mileageUnit = row['Одиниця пробігу']?.toString().trim();
            }
            if (!isEmpty(row['Колір'])) {
              carData.color = row['Колір']?.toString().trim();
            }
            if (!isEmpty(row['VIN'])) {
              carData.vin = row['VIN']?.toString().trim();
            }
            if (!isEmpty(row['Примітка'])) {
              carData.note = row['Примітка']?.toString().trim();
            }
            if (!isEmpty(row['Статус'])) {
              const statusValue = row['Статус']?.toString().trim().toLowerCase();
              // Перевіряємо чи статус валідний
              if (statusValue === 'available' || statusValue === 'sold' || statusValue === 'in_transit') {
                carData.status = statusValue;
              } else {
                // Якщо статус не валідний, встановлюємо дефолтний
                carData.status = 'available';
              }
            }
            if (!isEmpty(row['Фото'])) {
              carData.images = row['Фото'].toString().split(';').map((img: string) => img.trim()).filter((img: string) => img);
            }
            
            
            // Парсинг витрат з файлу (нова структура)
            const expensesData: any[] = [];
            
            // Перевіряємо чи є нові поля витрат
            const hasNewExpenseFields = row['Дата витрати'] || row['Сума витрати'] || row['Валюта витрати'] || row['Курс витрати'] || row['Назва витрати'];
            
            if (hasNewExpenseFields) {
              // Нова структура: окремі поля для кожної витрати
              const expenseDates = row['Дата витрати'] ? row['Дата витрати'].toString().split(';').map((d: string) => d.trim()) : [];
              const expenseAmounts = row['Сума витрати'] ? row['Сума витрати'].toString().split(';').map((a: string) => a.trim()) : [];
              const expenseCurrencies = row['Валюта витрати'] ? row['Валюта витрати'].toString().split(';').map((c: string) => c.trim().toUpperCase()) : [];
              const expenseRates = row['Курс витрати'] ? row['Курс витрати'].toString().split(';').map((r: string) => r.trim()) : [];
              const expenseNames = row['Назва витрати'] ? row['Назва витрати'].toString().split(';').map((n: string) => n.trim()) : [];
              
              // Перевіряємо чи колонки не переплуталися
              const ratesLookLikeCurrencies = expenseRates.some((rate: string) => ['USD', 'EUR', 'UAH'].includes(rate));
              const currenciesLookLikeNumbers = expenseCurrencies.every((curr: string) => /^\d+$/.test(curr));
              
              
              // Знаходимо максимальну кількість витрат
              const maxExpenses = Math.max(
                expenseDates.length,
                expenseAmounts.length,
                expenseCurrencies.length,
                expenseRates.length,
                expenseNames.length
              );
              
              for (let i = 0; i < maxExpenses; i++) {
                const dateStr = expenseDates[i];
                const amountStr = expenseAmounts[i];
                const currency = expenseCurrencies[i];
                const rateStr = expenseRates[i];
                const description = expenseNames[i];
                
                if (dateStr && amountStr && currency) {
                  // Перевіряємо чи колонки валют та курсів не переплуталися
                  const validCurrencies = ['USD', 'EUR', 'UAH'];
                  let finalCurrency = currency;
                  let finalRate = rateStr;
                  
                  // Якщо валюта невалідна, але курс виглядає як валюта
                  if (!validCurrencies.includes(currency) && validCurrencies.includes(rateStr)) {
                    finalCurrency = rateStr;
                    finalRate = currency;
                  }
                  
                  // Валідуємо фінальний код валюти
                  if (!validCurrencies.includes(finalCurrency)) {
                    continue;
                  }
                  
                  // Парсимо дату
                  let expenseDate: Date | null = null;
                  
                  // Спробуємо різні формати дат
                  if (dateStr.match(/^\d{1,2}\.\d{1,2}\.\d{4}$/)) {
                    const [day, month, year] = dateStr.split('.');
                    expenseDate = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)));
                  } else if (dateStr.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
                    const [month, day, year] = dateStr.split('/');
                    expenseDate = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)));
                  } else if (dateStr.match(/^\d{4}-\d{1,2}-\d{1,2}$/)) {
                    expenseDate = new Date(dateStr);
                  } else {
                    expenseDate = new Date(dateStr);
                  }
                  
                  if (expenseDate && !isNaN(expenseDate.getTime())) {
                    const amount = parseFloat(amountStr);
                    if (!isNaN(amount)) {
                      // Розраховуємо amountInUSD на основі курсу
                      let amountInUSD = amount;
                      if (finalRate && !isNaN(parseFloat(finalRate))) {
                        const rate = parseFloat(finalRate);
                        
                        if (finalCurrency === 'USD') {
                          amountInUSD = amount;
                        } else if (finalCurrency === 'EUR') {
                          // Для EUR курс показує скільки USD за 1 EUR
                          amountInUSD = amount * rate;
                        } else if (finalCurrency === 'UAH') {
                          // Для UAH курс показує скільки UAH за 1 USD, тому ділимо
                          amountInUSD = amount / rate;
                        }
                        
                      } else {
                        // Fallback: спрощена логіка конвертації
                        if (finalCurrency === 'EUR') {
                          amountInUSD = amount * 1.05;
                        } else if (finalCurrency === 'UAH') {
                          amountInUSD = amount * 0.025;
                        }
                      }
                      
                      // Перевіряємо чи amountInUSD є валідним числом
                      if (isNaN(amountInUSD) || !isFinite(amountInUSD)) {
                        continue;
                      }
                      
                      // Якщо опис порожній або undefined, використовуємо значення за замовчуванням
                      const finalDescription = description && description.trim() !== '' ? description.trim() : 'без опису';
                      
                      const expenseData = {
                        date: expenseDate.toISOString().split('T')[0],
                        amount: amount,
                        currency: finalCurrency,
                        rate: finalRate,
                        amountInUSD: Math.ceil(amountInUSD),
                        description: finalDescription,
                        conversionDetails: {
                          originalAmount: amount,
                          rate: finalRate,
                          calculation: finalCurrency === 'USD' ? 'no conversion' : 
                                     finalCurrency === 'EUR' ? `${amount} * ${finalRate} = ${amountInUSD}` :
                                     `${amount} / ${finalRate} = ${amountInUSD}`
                        }
                      };
                      
                      const expenseToSave = {
                        date: expenseDate.toISOString().split('T')[0],
                        amount: amount,
                        currency: finalCurrency,
                        amountInUSD: Math.ceil(amountInUSD),
                        description: finalDescription
                      };
                      
                      
                      expensesData.push(expenseToSave);
                    }
                  }
                }
              }
            } else if (row['Витрати']) {
              // Стара структура: одне поле "Витрати" (для зворотної сумісності)
              const expensesText = row['Витрати'].toString().trim();
              if (expensesText && expensesText !== 'Немає витрат') {
                // Розділяємо витрати по ";"
                const expenseEntries = expensesText.split(';').map((entry: string) => entry.trim()).filter((entry: string) => entry);
                
                for (const entry of expenseEntries) {
                  // Формат: "29.08.2025: 312 USD (4%)"
                  const match = entry.match(/^(\d{1,2}\.\d{1,2}\.\d{4}):\s*(\d+(?:\.\d+)?)\s*([A-Z]{3})\s*\(([^)]+)\)$/);
                  if (match) {
                    const [, dateStr, amountStr, currency, description] = match;
                    
                    // Парсимо дату
                    const [day, month, year] = dateStr.split('.');
                    const expenseDate = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, parseInt(day)));
                    
                    if (!isNaN(expenseDate.getTime())) {
                      const amount = parseFloat(amountStr);
                      if (!isNaN(amount)) {
                        // Конвертуємо в USD (спрощена логіка)
                        let amountInUSD = amount;
                        if (currency === 'EUR') {
                          amountInUSD = amount * 1.05; // Приблизний курс
                        } else if (currency === 'UAH') {
                          amountInUSD = amount * 0.025; // Приблизний курс
                        }
                        
                        // Перевіряємо чи amountInUSD є валідним числом
                        if (isNaN(amountInUSD) || !isFinite(amountInUSD)) {
                          continue;
                        }
                        
                        expensesData.push({
                          date: expenseDate.toISOString().split('T')[0],
                          amount: amount,
                          currency: currency,
                          amountInUSD: Math.ceil(amountInUSD),
                          description: description.trim()
                        });
                      }
                    }
                  }
                }
              }
            }
            
            // Додаємо витрати до carData
            if (expensesData.length > 0) {
              carData.expenses = expensesData;
            }
            
            // Оновлюємо прогрес
            setImportProgress({
              isImporting: true,
              current: i + 1,
              total: data.length,
              currentItem: `${carData.brand} ${carData.modelName} (${carData.restoredNumber})`
            });
            
            if (carData.brand && carData.modelName && carData.restoredNumber) {
              // Перевіряємо чи не існує автомобіль з таким номером або VIN
              const checkResponse = await fetch(`/api/cars-restored/check-duplicate`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                  restoredNumber: carData.restoredNumber,
                  vin: carData.vin
                }),
              });
              let response;
              if (checkResponse.ok) {
                const duplicateData = await checkResponse.json();
                if (duplicateData.exists) {
                  // Отримуємо поточний статус автомобіля перед оновленням
                  const currentCarResponse = await fetch(`/api/cars-restored/${duplicateData.carId}`, {
                    credentials: 'include'
                  });
                  let currentStatus = 'available';
                  if (currentCarResponse.ok) {
                    const currentCar = await currentCarResponse.json();
                    currentStatus = currentCar.status || 'available';
                  }
                  
                  // Оновлюємо існуючий запис, використовуючи статус з CSV або зберігаючи поточний
                  const updateData = {
                    ...carData,
                    status: carData.status || currentStatus
                  };
                  
                  response = await fetch(`/api/cars-restored/${duplicateData.carId}`, {
                    method: 'PUT',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify(updateData),
                  });
                } else {
                  // Створюємо новий запис
                  response = await fetch('/api/cars-restored', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    credentials: 'include',
                    body: JSON.stringify(carData),
                  });
                }
              } else {
                // Створюємо новий запис (випадок помилки перевірки)
                response = await fetch('/api/cars-restored', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  credentials: 'include',
                  body: JSON.stringify(carData),
                });
              }
              if (response.ok) {
                const savedCar = await response.json();
                
                // Витрати тепер вбудовані в автомобіль, тому оновлюємо автомобіль з витратами
                if (expensesData.length > 0) {
                  try {
                    
                    // Отримуємо поточні дані автомобіля для збереження існуючих витрат
                    const currentCarResponse = await fetch(`/api/cars-restored/${savedCar._id}`, {
                      credentials: 'include'
                    });
                    
                    let finalExpenses = expensesData;
                    
                    if (currentCarResponse.ok) {
                      const currentCar = await currentCarResponse.json();
                      const currentExpenses = currentCar.expenses || [];
                      
                      // Якщо в файлі є витрати, замінюємо їх повністю
                      // Якщо в файлі немає витрат, зберігаємо існуючі
                      if (expensesData.length > 0) {
                        finalExpenses = expensesData;
                      } else {
                        finalExpenses = currentExpenses;
                      }
                    }
                    
                    // Оновлюємо автомобіль з вбудованими витратами, зберігаючи статус
                    const updateResponse = await fetch(`/api/cars-restored/${savedCar._id}`, {
                      method: 'PUT',
                            headers: {
                              'Content-Type': 'application/json',
                            },
                            credentials: 'include',
                            body: JSON.stringify({
                        ...carData,
                        expenses: finalExpenses,
                        status: savedCar.status || 'available'
                      }),
                    });
                    
                    if (!updateResponse.ok) {
                    }
                  } catch (updateError) {
                  }
                }
                
                successCount++;
              } else {
                errorCount++;
              }
            } else {
              errorCount++;
            }
          } catch (error) {
            errorCount++;
          }
        }
        
        // Ховаємо індикатор прогресу
        setImportProgress({
          isImporting: false,
          current: 0,
          total: 0,
          currentItem: ''
        });
        
        
        const totalErrors = errorCount + expenseErrorCount;
        const message = `Імпорт завершено! Успішно оброблено: ${successCount}, Помилок: ${totalErrors}${expenseErrorCount > 0 ? ` (включаючи ${expenseErrorCount} помилок витрат)` : ''}`;
        showNotification(message, totalErrors > 0 ? 'warning' : 'success');
        // Оновлюємо список автомобілів
        setLoading(true);
        setCars([]);
        setPage(0);
        setHasMore(true);
        fetchCars(0, universalSearch, selectedStatus).then(() => {
          setLoading(false);
        });
      } catch (error) {
        showNotification('Помилка при обробці файлу', 'error');
      }
    };
    
    if (file.name.endsWith('.csv')) {
      reader.readAsText(file);
    } else {
      reader.readAsBinaryString(file);
    }
  };
  const handleImportClick = () => {
    // Знаходимо прихований input і клікаємо по ньому
    const fileInput = document.getElementById('file-upload') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  };
  // Робимо функції глобально доступними для Navigation компонента
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).exportToCSV = exportToCSV;
      (window as any).exportToXLSX = exportToXLSX;
      (window as any).handleImportClick = handleImportClick;
      (window as any).handleAddCar = handleAddCar;
      (window as any).handleOpenReportDialog = handleOpenReportDialog;
    }
  }, []);
  
  // Мемоізована загальна сума витрат для детального модалу
  const totalExpenseAmount = useMemo(() => 
    Math.ceil(carExpenses.reduce((sum, expense) => sum + expense.amountInUSD, 0)), 
    [carExpenses]
  );
  
  // Функція для поділення витрат
  const handleShareExpenses = () => {
    if (!selectedCar || carExpenses.length === 0) return;
    
    // Формат: Марка Модель Кузов Рік Двигун Колір #Номер
    const carInfo = `${selectedCar.brand} ${selectedCar.modelName}${selectedCar.bodyType ? ` ${selectedCar.bodyType}` : ''}${selectedCar.year ? ` ${selectedCar.year}` : ''}${selectedCar.engine ? ` ${selectedCar.engine}` : ''}${selectedCar.color ? ` ${selectedCar.color}` : ''}${selectedCar.restoredNumber ? ` #${selectedCar.restoredNumber}` : ''}`;
    
    const expensesList = carExpenses
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map((expense, index) => {
      // Формат: $сума - опис (без дати, без валюти)
      return `${index + 1}. $${expense.amountInUSD.toLocaleString('uk-UA')} - ${expense.description || 'без опису'}`;
    }).join('\n');
    
    const shareText = `${carInfo}

💰 Список витрат:
${expensesList}

💵 Загальна вартість: $${totalExpenseAmount.toLocaleString('uk-UA')}`;

    if (navigator.share) {
      navigator.share({
        title: `Витрати на ${carInfo}`,
        text: shareText
      });
    } else {
      // Fallback для браузерів без підтримки Web Share API
      navigator.clipboard.writeText(shareText).then(() => {
        showNotification('Список витрат скопійовано в буфер обміну!', 'success');
      }).catch(() => {
        // Якщо clipboard API не підтримується, показуємо сповіщення
        showNotification(shareText, 'info', 8000);
      });
    }
  };
  
  return (
    <ErrorBoundary>
      <CarListContainer>
      <Box 
        sx={{ 
          position: 'sticky', 
          top: 64,
          zIndex: 1101,
          backgroundColor: 'background.paper',
          borderRadius: 1,
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
          p: 2,
          display: 'flex',
          flexDirection: 'column',
          gap: 2
        }}
      >
        {/* Основний рядок з пошуком та чипом */}
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField
            fullWidth
            variant="outlined"
            label="Пошук (Марка, модель, двигун, статус...)"
            size="small"
            value={searchInput || ''}
            onChange={(e) => setSearchInput(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
              endAdornment: searchInput ? (
                <InputAdornment position="end">
                  <IconButton
                    edge="end"
                    size="small"
                    onClick={handleClearSearch}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
          />
          <Chip label={`Знайдено: ${totalCars}`} sx={{ bgcolor: '#FFD600', color: '#333', fontWeight: 600, whiteSpace: 'nowrap' }} />
        </Box>
        
        {/* Другий рядок з фільтрами та кнопками */}
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Фільтр статусу */}
          <Autocomplete
            size="small"
            options={statusOptions}
            getOptionLabel={(option) => typeof option === 'string' ? option : option.label}
            value={selectedStatus === 'all' ? null : statusOptions.find(status => status.value === selectedStatus) || null}
            inputValue={selectedStatus === 'all' ? '' : (statusOptions.find(status => status.value === selectedStatus)?.label || '')}
            onInputChange={(event, newInputValue) => {
              const option = statusOptions.find(status => status.label === newInputValue);
              if (newInputValue === '' || !option) {
                setSelectedStatus('all');
              } else {
                setSelectedStatus(option.value);
              }
            }}
            onChange={(event, newValue) => {
              if (newValue === null) {
                setSelectedStatus('all');
              } else if (typeof newValue === 'string') {
                const option = statusOptions.find(status => status.label === newValue);
                setSelectedStatus(option ? option.value : newValue);
              } else {
                setSelectedStatus(newValue.value);
              }
            }}
            renderInput={(params) => (
              <TextField
                {...params}  
                label="Статус"
                onChange={(e) => {
                  const option = statusOptions.find(status => status.label === e.target.value);
                  if (e.target.value === '' || !option) {
                    setSelectedStatus('all');
                  } else {
                    setSelectedStatus(option.value);
                  }
                }}
              />
            )}
            sx={{ minWidth: 200 }}
            freeSolo
            clearOnEscape
            disableClearable={false}
            clearOnBlur={false}
          />
          
          {/* Кнопка очищення */}
          <IconButton
            onClick={handleClearAll}
            color="secondary"
            sx={{
              backgroundColor: 'transparent',
              border: '1px solid',
              borderColor: 'divider',
            }}
            aria-label="Очистити всі"
          >
            <ClearIcon />
          </IconButton>
        </Box>
        
        {/* Прихований input для завантаження файлу */}
        <input
          id="file-upload"
          type="file"
          accept=".csv,.xlsx"
          onChange={handleFileUpload}
          style={{ display: 'none' }}
        />
      </Box>
      
      {/* Індикатор прогресу імпорту */}
      {importProgress.isImporting && (
        <Box sx={{ 
          position: 'fixed', 
          top: 16, 
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          backgroundColor: 'rgba(255, 255, 255, 0.98)',
          backdropFilter: 'blur(8px)',
          p: 1.5,
          borderRadius: 2,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          minWidth: 300,
          maxWidth: 500
        }}>
          <Typography variant="subtitle1" sx={{ mb: 0.5, textAlign: 'center', fontWeight: 500 }}>
            Імпорт даних...
          </Typography>
          <LinearProgress 
            variant="determinate" 
            value={(importProgress.current / importProgress.total) * 100}
            sx={{ mb: 0.5, height: 6, borderRadius: 3 }}
          />
          <Typography variant="caption" sx={{ textAlign: 'center', color: 'text.secondary', display: 'block' }}>
            {importProgress.current} з {importProgress.total} - {importProgress.currentItem}
          </Typography>
        </Box>
      )}
      {/* Список автомобілів на продаж */}
      {loading ? (
        <Grid container spacing={TILE_CONFIG.grid.spacing} sx={{ pt: 2 }}>
          {Array.from(new Array(12)).map((_, index) => (
            <Grid item xs={12} sm={6} lg={4} xl={3} key={index} sx={{ 
              width: { xs: 'calc(100% - 32px)', sm: '100%', md: '100%', lg: '100%', xl: '100%' },
              mx: { xs: 'auto', sm: 0, md: 0, lg: 0, xl: 0 } // Центрування на мобільних коли одна плитка
            }}>
              <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <Skeleton variant="rectangular" sx={{ aspectRatio: '16/9' }} />
                <CardContent sx={{ flexGrow: 1, p: 2 }}>
                  <Skeleton variant="text" sx={{ fontSize: '1.25rem', mb: 1 }} />
                  <Skeleton variant="text" width="80%" sx={{ mb: 1 }} />
                  <Skeleton variant="text" width="60%" sx={{ mb: 2 }} />
                  <Skeleton variant="text" width="40%" />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      ) : (
        <Grid container spacing={TILE_CONFIG.grid.spacing} sx={{ pt: 2 }}>
          {cars.map((car) => (
          <Grid item xs={12} sm={6} lg={4} xl={3} key={car._id} sx={{ 
              width: { xs: 'calc(100% - 32px)', sm: '100%', md: '100%', lg: '100%', xl: '100%' },
              mx: { xs: 'auto', sm: 0, md: 0, lg: 0, xl: 0 } // Центрування на мобільних коли одна плитка
            }}>
            <VehicleCard
              vehicle={{
                ...car,
                images: car.images || [],
                cloudinaryImages: car.cloudinaryImages || [],
                brand: car.brand,
                modelName: car.modelName,
                year: car.year,
                bodyType: car.bodyType,
                engine: car.engine,
                vin: car.vin,
                color: car.color,
                mileage: car.mileage,
                status: car.status,
                supply: car.supply,
                restoredNumber: car.restoredNumber,
                price: car.expenses ? Math.ceil(car.expenses.reduce((sum: number, expense: any) => sum + (expense.amountInUSD || 0), 0)) : 0
              }}
              type="restored"
              onCardClick={handleShowDetails}
              onEdit={handleEditCar}
              onAddExpense={(car) => {
                setSelectedCar(car);
                setExpenseDialog(true);
              }}
              onDelete={handleDeleteCar}
            />
          </Grid>
        ))}
      </Grid>
      )}
       {/* Індикатор завантаження */}
       {isLoadingMore && (
         <Box sx={{
           display: 'flex',
           justifyContent: 'center',
           alignItems: 'center',
           gap: 2,
           my: 3
         }}>
           <CircularProgress size={20} />
           <Typography variant="body2" color="text.secondary">
             Завантаження...
           </Typography>
         </Box>
       )}
       {/* Кнопка додавання автомобіля тепер доступна через меню "Створити" */}
      {/* Діалог додавання/редагування автомобіля */}
      <Dialog 
        open={addCarDialog} 
        onClose={(event, reason) => {
          // Забороняємо закриття при кліку поза вікном
          if (reason === 'backdropClick') {
            return;
          }
          setAddCarDialog(false);
        }} 
        maxWidth="md" 
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6">
              {editingCar ? 'Редагувати автомобіль на продаж' : 'Додати автомобіль на продаж'}
            </Typography>
            <IconButton 
              onClick={handleCloseDialog}
              sx={{ 
                color: 'text.secondary',
                '&:hover': {
                  color: 'text.primary',
                  backgroundColor: 'rgba(0, 0, 0, 0.04)'
                }
              }}
            >
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Номер"
                value={carForm.restoredNumber}
                onChange={(e) => {
                  setCarForm({ ...carForm, restoredNumber: e.target.value });
                  handleFormChange();
                }}
                autoComplete="off"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                freeSolo
                options={carBrands}
                value={carForm.brand || null}
                onChange={(_, newValue) => {
                  setCarForm({ ...carForm, brand: newValue || '' });
                  handleFormChange();
                }}
                onInputChange={(_, newInputValue) => {
                  setCarForm({ ...carForm, brand: newInputValue || '' });
                  handleFormChange();
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    label="Марка"
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                freeSolo
                options={carModels}
                value={carForm.model || null}
                onChange={(_, newValue) => {
                  setCarForm({ ...carForm, model: newValue || '' });
                  handleFormChange();
                }}
                onInputChange={(_, newInputValue) => {
                  setCarForm({ ...carForm, model: newInputValue || '' });
                  handleFormChange();
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    label="Модель"
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                freeSolo
                options={bodyTypes}
                value={carForm.bodyType || null}
                onChange={(_, newValue) => {
                  setCarForm({ ...carForm, bodyType: newValue || '' });
                  handleFormChange();
                }}
                onInputChange={(_, newInputValue) => {
                  setCarForm({ ...carForm, bodyType: newInputValue || '' });
                  handleFormChange();
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    label="Кузов"
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                freeSolo
                options={equipments}
                value={carForm.equipment || null}
                onChange={(_, newValue) => {
                  setCarForm({ ...carForm, equipment: newValue || '' });
                  handleFormChange();
                }}
                onInputChange={(_, newInputValue) => {
                  setCarForm({ ...carForm, equipment: newInputValue || '' });
                  handleFormChange();
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    label="Комплектація"
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                freeSolo
                options={engines}
                value={carForm.engine || null}
                onChange={(_, newValue) => {
                  setCarForm({ ...carForm, engine: newValue || '' });
                  handleFormChange();
                }}
                onInputChange={(_, newInputValue) => {
                  setCarForm({ ...carForm, engine: newInputValue || '' });
                  handleFormChange();
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    label="Двигун"
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                freeSolo
                options={carYears}
                value={carForm.year || null}
                onChange={(_, newValue) => {
                  setCarForm({ ...carForm, year: newValue ? String(newValue) : '' });
                  handleFormChange();
                }}
                onInputChange={(_, newInputValue) => {
                  setCarForm({ ...carForm, year: newInputValue || '' });
                  handleFormChange();
                }}
                getOptionLabel={(option) => String(option)}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    label="Рік"
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <TextField
                  fullWidth
                  label="Пробіг"
                  type="number"
                  value={carForm.mileage}
                  onChange={(e) => {
                    setCarForm({ ...carForm, mileage: e.target.value });
                    handleFormChange();
                  }}
                  autoComplete="off"
                />
                <FormControl sx={{ minWidth: 120 }}>
                  <InputLabel>Одиниця</InputLabel>
                  <Select
                    value={carForm.mileageUnit}
                    onChange={(e) => {
                    setCarForm({ ...carForm, mileageUnit: e.target.value });
                    handleFormChange();
                  }}
                    label="Одиниця"
                  >
                    <MenuItem value="km">km</MenuItem>
                    <MenuItem value="mi">mi</MenuItem>
                  </Select>
                </FormControl>
              </Box>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                freeSolo
                options={carColors}
                value={carForm.color || null}
                onChange={(_, newValue) => {
                  setCarForm({ ...carForm, color: newValue || '' });
                  handleFormChange();
                }}
                onInputChange={(_, newInputValue) => {
                  setCarForm({ ...carForm, color: newInputValue || '' });
                  handleFormChange();
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    label="Колір"
                    autoComplete="off"
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="VIN"
                value={carForm.vin}
                onChange={(e) => {
                  const vin = e.target.value;
                  // Тільки автозаповнюємо номер якщо він порожній або редагується VIN повністю
                  if (vin.length >= 4 && vin !== carForm.vin) {
                    const autoFilledNumber = vin.slice(-4);
                    setCarForm({
                      ...carForm,
                      vin,
                      restoredNumber: autoFilledNumber
                    });
                    handleFormChange();
                  } else {
                    // Зберігаємо тільки VIN, не змінюючи номер
                    setCarForm({
                      ...carForm,
                      vin
                    });
                    handleFormChange();
                  }
                }}
                autoComplete="off"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Відповідальний</InputLabel>
                <Select
                  value={users.some(u => u._id === carForm.responsible) ? carForm.responsible : ''}
                  onChange={(e) => {
                    setCarForm({ ...carForm, responsible: e.target.value });
                    handleFormChange();
                  }}
                  label="Відповідальний"
                >
                  <MenuItem value="">
                    Не вказано
                  </MenuItem>
                  {users
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((user) => (
                      <MenuItem key={user._id} value={user._id}>
                        {user.name}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Сума винагороди ($)"
                type="number"
                value={carForm.rewardAmount}
                onChange={(e) => {
                    setCarForm({ ...carForm, rewardAmount: e.target.value });
                    handleFormChange();
                  }}
                InputProps={{
                  startAdornment: <InputAdornment position="start">$</InputAdornment>,
                }}
                autoComplete="off"
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Примітка"
                multiline
                rows={3}
                value={carForm.note}
                onChange={(e) => {
                    setCarForm({ ...carForm, note: e.target.value });
                    handleFormChange();
                  }}
                autoComplete="off"
              />
            </Grid>
            <Grid item xs={12}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Статус
              </Typography>
              <FormControl fullWidth>
                <InputLabel>Статус автомобіля</InputLabel>
                <Select
                  value={carForm.status}
                  onChange={(e) => {
                    setCarForm({ ...carForm, status: e.target.value as 'available' | 'sold' | 'in_transit' });
                    handleFormChange();
                  }}
                  label="Статус автомобіля"
                >
                  <MenuItem value="available">В наявності</MenuItem>
                  <MenuItem value="sold">Продано</MenuItem>
                  <MenuItem value="in_transit">В дорозі</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Фото та відео
              </Typography>
              {/* Список доданих фото */}
              <Box sx={{ mb: 2 }}>
                <DndContext
                  key={allMediaState.map(m => m.globalIndex).join('-')}
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleAllMediaDragEnd}
                >
                  <SortableContext items={allMediaState.map((media, index) => `media-${media.globalIndex}`)} strategy={verticalListSortingStrategy}>
                    {allMediaState.map((media, index) => (
                      <SortableMediaItem
                        key={`media-${media.globalIndex}`}
                        media={media.url}
                        index={media.globalIndex}
                        status={carForm.status}
                        onUpdate={(value) => {
                          // Знаходимо поточний індекс елемента в allMediaState
                          const currentMediaIndex = allMediaState.findIndex(m => m.globalIndex === media.globalIndex);
                          if (currentMediaIndex !== -1) {
                            if (media.type === 'photo') {
                              // Знаходимо позицію в масиві photos
                              const photoIndex = allMediaState
                                .slice(0, currentMediaIndex + 1)
                                .filter(m => m.type === 'photo').length - 1;
                              const newPhotos = [...carForm.photos];
                              newPhotos[photoIndex] = value;
                              setCarForm({ ...carForm, photos: newPhotos });
                            } else {
                              // Знаходимо позицію в масиві videos
                              const videoIndex = allMediaState
                                .slice(0, currentMediaIndex + 1)
                                .filter(m => m.type === 'video').length - 1;
                              const newVideos = [...carForm.videos];
                              newVideos[videoIndex] = value;
                              setCarForm({ ...carForm, videos: newVideos });
                            }
                            handleFormChange();
                          }
                        }}
                        onDelete={() => {
                          // Знаходимо поточний індекс елемента в allMediaState
                          const currentMediaIndex = allMediaState.findIndex(m => m.globalIndex === media.globalIndex);
                          if (currentMediaIndex !== -1) {
                            if (media.type === 'photo') {
                              // Знаходимо позицію в масиві photos
                              const photoIndex = allMediaState
                                .slice(0, currentMediaIndex + 1)
                                .filter(m => m.type === 'photo').length - 1;
                              setPhotoToDelete({ index: photoIndex, photo: media.url });
                              setPhotoDeleteConfirmDialog(true);
                            } else {
                              // Знаходимо позицію в масиві videos
                              const videoIndex = allMediaState
                                .slice(0, currentMediaIndex + 1)
                                .filter(m => m.type === 'video').length - 1;
                              setVideoToDelete({ index: videoIndex, video: media.url });
                              setVideoDeleteConfirmDialog(true);
                            }
                          }
                        }}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
                
                {carForm.photos.length === 0 && carForm.videos.length === 0 && (
                  <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
                    Посилання на фото та відео не додано
                  </Typography>
                )}
              </Box>
              {/* Кнопка додавання фото/відео */}
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={() => {
                  setCarForm({
                    ...carForm,
                    photos: [...carForm.photos, '']
                  });
                  handleFormChange();
                }}
              >
                Додати фото/відео (URL)
              </Button>
            </Grid>
            <Grid item xs={12}>
              <Typography variant="subtitle2" sx={{ mb: 1, mt: 2 }}>
                Фото
              </Typography>
              <Box sx={{ mb: 2 }}>
                {/* Відображення файлів, які очікують завантаження */}
                {pendingUploadFiles.length > 0 && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                      Очікують завантаження ({pendingUploadFiles.length}):
                    </Typography>
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handlePendingFilesDragEnd}
                    >
                      <SortableContext items={pendingUploadFiles.map((_, index) => `pending-${index}`)} strategy={verticalListSortingStrategy}>
                        {pendingUploadFiles.map((fileData, index) => (
                          <SortablePendingFileItem
                            key={fileData.id}
                            fileData={fileData}
                            index={index}
                            onPreview={() => {
                              setPreviewImageUrl(fileData.previewUrl);
                              setImagePreviewDialog(true);
                            }}
                            onDelete={() => {
                              setPendingUploadFiles(prev => prev.filter((_, i) => i !== index));
                              URL.revokeObjectURL(fileData.previewUrl);
                            }}
                          />
                        ))}
                      </SortableContext>
                    </DndContext>
                  </Box>
                )}
                
                {/* Відображення завантажених фотографій */}
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleCloudinaryImagesDragEnd}
                >
                  <SortableContext items={carForm.cloudinaryImages.map((_, index) => `cloudinary-${index}`)} strategy={verticalListSortingStrategy}>
                    {carForm.cloudinaryImages.map((image, index) => (
                      <SortableCloudinaryImageItem
                        key={`cloudinary-${index}`}
                        image={image}
                        index={index}
                        onPreview={() => {
                          setPreviewImageUrl(image.url);
                          setImagePreviewDialog(true);
                        }}
                        onDelete={() => {
                          setCloudinaryImageToDelete({ index, image });
                          setCloudinaryImageDeleteConfirmDialog(true);
                        }}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
                
                {carForm.cloudinaryImages.length === 0 && pendingUploadFiles.length === 0 && (
                  <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
                    Фотографії не завантажені
                  </Typography>
                )}
              </Box>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Button
                  variant="outlined"
                  startIcon={<UploadIcon />}
                  onClick={() => document.getElementById('cloudinary-upload-input')?.click()}
                  disabled={uploadingImages}
                >
                  {uploadingImages ? 'Завантаження...' : 'Завантажити фото'}
                </Button>
                <input
                  id="cloudinary-upload-input"
                  type="file"
                  multiple
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleCloudinaryImageUpload}
                />
              </Box>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          {userPermissions?.createRestored && (
            <Button 
              onClick={handleSaveCar} 
              variant="contained"
            >
              Зберегти
            </Button>
          )}
        </DialogActions>
      </Dialog>
      {/* Діалог додавання витрати */}
      <Dialog 
        open={expenseDialog} 
        onClose={(event, reason) => {
          // Забороняємо закриття при кліку поза вікном
          if (reason === 'backdropClick') {
            return;
          }
          setExpenseDialog(false);
          setEditingExpense(null);
          setExpenseForm({
            date: '',
            amount: '',
            currency: 'USD',
            description: ''
          });
        }} 
        maxWidth="lg" 
        fullWidth
      >
        <DialogTitle>
          {editingExpense ? 'Редагувати витрату' : 'Додати витрату'} для {selectedCar?.brand} {selectedCar?.modelName} {selectedCar?.bodyType && selectedCar.bodyType}{selectedCar?.restoredNumber ? ` (#${selectedCar.restoredNumber})` : ''}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Дата"
                type="date"
                value={expenseForm.date}
                onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                onPaste={(e) => {
                  e.preventDefault();
                  const pastedText = e.clipboardData.getData('text');
                  
                  // Функція для парсингу різних форматів дат
                  const parseDate = (dateStr: string): string | null => {
                    // Видаляємо зайві пробіли
                    const cleanStr = dateStr.trim();
                    
                    // Патерни для різних форматів дат
                    const patterns = [
                      /^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{4})$/, // DD.MM.YYYY, DD-MM-YYYY, DD/MM/YYYY
                      /^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})$/, // YYYY.MM.DD, YYYY-MM-DD, YYYY/MM/DD
                      /^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{2})$/, // DD.MM.YY, DD-MM-YY, DD/MM/YY
                    ];
                    
                    for (const pattern of patterns) {
                      const match = cleanStr.match(pattern);
                      if (match) {
                        let day, month, year;
                        
                        if (pattern === patterns[1]) {
                          // YYYY.MM.DD формат
                          [, year, month, day] = match;
                        } else {
                          // DD.MM.YYYY або DD.MM.YY формат
                          [, day, month, year] = match;
                        }
                        
                        // Обробка двоцифрового року
                        if (year.length === 2) {
                          const currentYear = new Date().getFullYear();
                          const currentCentury = Math.floor(currentYear / 100) * 100;
                          year = (parseInt(year) > 50) ? 
                            (currentCentury - 100 + parseInt(year)).toString() : 
                            (currentCentury + parseInt(year)).toString();
                        }
                        
                        // Перевірка валідності дати
                        const yearNum = parseInt(year);
                        const monthNum = parseInt(month);
                        const dayNum = parseInt(day);
                        const dateObj = new Date(yearNum, monthNum - 1, dayNum);
                        if (dateObj.getFullYear() === yearNum && 
                            dateObj.getMonth() === monthNum - 1 && 
                            dateObj.getDate() === dayNum) {
                          // Форматуємо в YYYY-MM-DD для HTML input
                          return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
                        }
                      }
                    }
                    
                    return null;
                  };
                  
                  const parsedDate = parseDate(pastedText);
                  if (parsedDate) {
                    setExpenseForm({ ...expenseForm, date: parsedDate });
                  }
                }}
                InputLabelProps={{ shrink: true }}
                required
                helperText="Можна вставити дату формату: 17.04.2025, 12-05-2025, 15/05/2025"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Сума"
                type="text"
                value={expenseForm.amount}
                onChange={(e) => {
                  // Дозволяємо тільки цифри, крапку та кому
                  const value = e.target.value.replace(/[^0-9.,]/g, '');
                  setExpenseForm({ ...expenseForm, amount: value });
                }}
                required
                sx={{
                  '& input[type=text]::-webkit-outer-spin-button, & input[type=text]::-webkit-inner-spin-button': {
                    WebkitAppearance: 'none',
                    margin: 0,
                  },
                  '& input[type=text]': {
                    MozAppearance: 'textfield',
                  }
                }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label={
                  expenseForm.currency === 'EUR' 
                    ? "Курс євро до долара (1 EUR = ? USD)"
                    : expenseForm.currency === 'UAH'
                    ? "Курс долара до гривні (1 USD = ? UAH)"
                    : "Курс валют"
                }
                type="text"
                value={
                  expenseForm.currency === 'EUR' 
                    ? exchangeRateInput.EUR
                    : expenseForm.currency === 'UAH'
                    ? exchangeRateInput.UAH
                    : ""
                }
                onChange={(e) => {
                  const value = e.target.value;
                  
                  if (expenseForm.currency === 'EUR') {
                    // Оновлюємо відображення
                    setExchangeRateInput(prev => ({ ...prev, EUR: value }));
                    
                    // Оновлюємо числове значення для розрахунків
                    const newRate = parseFloat(value.replace(',', '.'));
                    if (!isNaN(newRate)) {
                      setExchangeRates(prev => ({ ...prev, EUR: newRate }));
                    }
                  } else if (expenseForm.currency === 'UAH') {
                    // Оновлюємо відображення
                    setExchangeRateInput(prev => ({ ...prev, UAH: value }));
                    
                    // Оновлюємо числове значення для розрахунків
                    const usdToUahRate = parseFloat(value.replace(',', '.'));
                    if (!isNaN(usdToUahRate) && usdToUahRate > 0) {
                      const uahToUsdRate = 1 / usdToUahRate;
                      setExchangeRates(prev => ({ ...prev, UAH: uahToUsdRate }));
                    }
                  }
                }}
                disabled={expenseForm.currency === 'USD'}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      {expenseForm.currency === 'EUR' ? 'USD' : expenseForm.currency === 'UAH' ? 'UAH' : ''}
                    </InputAdornment>
                  ),
                }}
                inputProps={{
                  step: "0.001",
                  min: "0",
                  max: expenseForm.currency === 'UAH' ? "100" : "10"
                }}
                sx={{
                  '& input[type=text]::-webkit-outer-spin-button, & input[type=text]::-webkit-inner-spin-button': {
                    WebkitAppearance: 'none',
                    margin: 0,
                  },
                  '& input[type=text]': {
                    MozAppearance: 'textfield',
                  }
                }}
                helperText={
                  expenseForm.currency === 'USD' 
                    ? 'Оберіть валюту для редагування курсу (курс зберігається)'
                    : expenseForm.currency === 'EUR'
                    ? `В USD: ${expenseForm.amount && parseFloat(expenseForm.amount) * exchangeRates.EUR ? Math.ceil(parseFloat(expenseForm.amount) * exchangeRates.EUR) : '0'} USD`
                    : expenseForm.currency === 'UAH'
                    ? `В USD: ${expenseForm.amount && parseFloat(expenseForm.amount) * exchangeRates.UAH ? Math.ceil(parseFloat(expenseForm.amount) * exchangeRates.UAH) : '0'} USD`
                    : ''
                }
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Валюта</InputLabel>
                <Select
                  value={expenseForm.currency}
                  onChange={(e) => {
                    const currency = e.target.value;
                    setExpenseForm({ ...expenseForm, currency });
                    
                    // Оновлюємо відображення курсів при зміні валюти
                    if (currency === 'EUR') {
                      setExchangeRateInput(prev => ({ 
                        ...prev, 
                        EUR: exchangeRates.EUR.toString().replace('.', ',') 
                      }));
                    } else if (currency === 'UAH') {
                      setExchangeRateInput(prev => ({ 
                        ...prev, 
                        UAH: (1 / exchangeRates.UAH).toFixed(2).replace('.', ',') 
                      }));
                    }
                  }}
                  label="Валюта"
                >
                  <MenuItem value="USD">USD ($)</MenuItem>
                  <MenuItem value="EUR">EUR (€)</MenuItem>
                  <MenuItem value="UAH">UAH (грн)</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            {expenseForm.currency !== 'USD' && expenseForm.amount && !isNaN(parseFloat(expenseForm.amount)) && (
              <Grid item xs={12}>
                <Typography variant="body2" color="primary">
                  В USD: ${!isNaN(parseFloat(expenseForm.amount)) ? Math.ceil(parseFloat(expenseForm.amount) * exchangeRates[expenseForm.currency as keyof typeof exchangeRates]).toLocaleString('uk-UA') : '0'} •
                  {expenseForm.currency === 'EUR' && `Курс 1 EUR = ${exchangeRates.EUR} USD`}
                  {expenseForm.currency === 'UAH' && `Курс 1 USD = ${(1 / exchangeRates.UAH).toFixed(2)} UAH`}
                </Typography>
              </Grid>
            )}
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Загальна в USD"
                value={expenseForm.amount && !isNaN(parseFloat(expenseForm.amount)) ? Math.ceil(parseFloat(expenseForm.amount) * exchangeRates[expenseForm.currency as keyof typeof exchangeRates]).toLocaleString('uk-UA') : ''}
                disabled
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Примітка витрати / Опис"
                multiline
                rows={3}
                value={expenseForm.description}
                onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setExpenseDialog(false);
            setEditingExpense(null);
            setExpenseForm({
              date: '',
              amount: '',
              currency: 'USD',
              description: ''
            });
          }}>Скасувати</Button>
          {userPermissions?.createRestored && (
            <Button onClick={handleSaveExpense} variant="contained">
              {editingExpense ? 'Оновити витрату' : 'Додати витрату'}
            </Button>
          )}
        </DialogActions>
      </Dialog>
      {/* Детальний модал автомобіля */}
      <Dialog 
        open={detailDialog} 
        onClose={handleCloseDetailDialog} 
        maxWidth="lg" 
        fullWidth
        sx={{
          '& .MuiDialog-paper': {
            position: 'relative',
            margin: { xs: 1, sm: 2 }, // Зменшені відступи з боків
            maxHeight: '90vh', // Максимальна висота
            width: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)' }, // Ширина з урахуванням відступів
            maxWidth: { xs: 'none', sm: '1000px' }, // Максимальна ширина для великих екранів
            overflow: 'visible' // Дозволяємо контенту виходити за межі
          }
        }}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography component="div" variant="h5" sx={{ fontWeight: 700, fontSize: { xs: '1.2rem', sm: '1.5rem' } }}>
              {selectedCar?.brand} {selectedCar?.modelName} {selectedCar?.bodyType && selectedCar.bodyType}
              {selectedCar?.year && (
                <Typography component="span" color="text.secondary" sx={{ fontWeight: 600, fontSize: { xs: '1rem', sm: '1.2rem' } }}>
                  {' '}({selectedCar.year})
                </Typography>
              )}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {selectedCar?.restoredNumber && (
                <Typography variant="h6" sx={{ color: '#dc3545', fontWeight: 'bold' }}>
                  #{selectedCar.restoredNumber}
                </Typography>
              )}
              <IconButton onClick={handleCloseDetailDialog} size="small">
                <CloseIcon />
              </IconButton>
            </Box>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ p: { xs: 1, sm: 2 }, m: 0, overflowY: 'auto', maxHeight: '85vh' }}>
          {selectedCar && (
            <Box>
              {/* Галерея фото на початку */}
              {((selectedCar.images?.length ?? 0) > 0 || (selectedCar.cloudinaryImages?.length ?? 0) > 0) && (
                <Box sx={{ 
                  position: 'relative',
                  width: '100%',
                  height: { xs: '250px', sm: '700px' },
                  overflow: 'hidden',
                  mb: { xs: 1, sm: 2 },
                  borderRadius: 2
                }}>
                  <ImageGallery
                    images={selectedCar.images || []}
                    cloudinaryImages={selectedCar.cloudinaryImages || []}
                    videos={selectedCar.videos || []}
                    fullscreen={true}
                    itemNumber={selectedCar.restoredNumber || ''}
                    manufacturerNumber={`${selectedCar.brand} ${selectedCar.modelName}`}
                    status={selectedCar.status || 'available'}
                  />
                </Box>
              )}
              
              {/* Блок опису безпосередньо під фото */}
              <Box sx={{
                position: 'relative',
                zIndex: 1,
                mt: { xs: 1, sm: 3 },
                p: { xs: 1.5, sm: 2 },
                backgroundColor: 'background.paper',
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider'
              }}>
                
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                  {selectedCar.engine && (
                    <Typography variant="body2">
                      <Box component="span" sx={{ color: '#6c757d', fontWeight: 'bold' }}>Двигун:</Box>{' '}
                      <Box component="span" sx={{ color: '#212529', fontWeight: '500' }}>{selectedCar.engine}</Box>
                    </Typography>
                  )}

                  {selectedCar.equipment && (
                    <Typography variant="body2">
                      <Box component="span" sx={{ color: '#6c757d', fontWeight: 'bold' }}>Комплектація:</Box>{' '}
                      <Box component="span" sx={{ color: '#212529', fontWeight: '500' }}>{selectedCar.equipment}</Box>
                    </Typography>
                  )}

                  {selectedCar.color && (
                    <Typography variant="body2">
                      <Box component="span" sx={{ color: '#6c757d', fontWeight: 'bold' }}>Колір:</Box>{' '}
                      <Box component="span" sx={{ color: '#212529', fontWeight: '500' }}>{selectedCar.color}</Box>
                    </Typography>
                  )}

                  {selectedCar.mileage !== null && selectedCar.mileage !== undefined && (
                    <Typography variant="body2">
                      <Box component="span" sx={{ color: '#6c757d', fontWeight: 'bold' }}>Пробіг:</Box>{' '}
                      <Box component="span" sx={{ color: '#212529', fontWeight: '500' }}>
                        {selectedCar.mileageUnit === 'mi' ? (
                          `${selectedCar.mileage.toLocaleString()} ml (${Math.round(selectedCar.mileage * 1.60934).toLocaleString()} km)`
                        ) : (
                          `${selectedCar.mileage.toLocaleString()} km (${Math.round(selectedCar.mileage * 0.621371).toLocaleString()} ml)`
                        )}
                      </Box>
                    </Typography>
                  )}

                  {selectedCar.vin && (
                    <Typography variant="body2">
                      <Box component="span" sx={{ color: '#6c757d', fontWeight: 'bold' }}>VIN:</Box>{' '}
                      <Box component="span" sx={{ color: '#1976d2', fontWeight: 'bold' }}>{selectedCar.vin}</Box>
                    </Typography>
                  )}

                  <Typography variant="body1">
                    <Box component="span" sx={{ color: '#6c757d', fontWeight: 'bold' }}>Всього:</Box>{' '}
                    <Box component="span" sx={{ color: '#2e7d32', fontWeight: 'bold' }}>${totalExpenseAmount.toLocaleString()}</Box>
                  </Typography>

                  {selectedCar.note && (
                    <Typography variant="body2" sx={{ mt: 1 }}>
                      <Box component="span" sx={{ color: '#6c757d', fontWeight: 'bold' }}>Примітка:</Box>{' '}
                      <Box component="span" sx={{ color: '#212529', fontStyle: 'italic' }}>{selectedCar.note}</Box>
                    </Typography>
                  )}
                </Box>
              </Box>
                {/* Список витрат */}
                {carExpenses.length > 0 && (
                  <Box sx={{ 
                    mt: { xs: 1, sm: 2 }, // Менший відступ для мобільних
                    position: 'relative',
                    borderRadius: 2 // Додаємо заокруглені кути
                  }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                      <Typography variant="h6">
                        Список витрат
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        {userPermissions?.createRestored && (
                          <IconButton
                          onClick={(e) => {
                            e.stopPropagation();
                            // Очищаємо форму та додаємо номер автомобіля
                            setExpenseForm({
                              date: '',
                              amount: '',
                              currency: 'USD',
                              description: ''
                            });
                            setExpenseDialog(true);
                          }}
                          sx={{ color: 'primary.main' }}
                          title="Додати витрату"
                          >
                            <AddIcon />
                          </IconButton>
                        )}
                      </Box>
                    </Box>
                    <Box sx={{ border: '1px solid #ddd', borderRadius: 1, overflow: 'hidden' }}>
                      {/* Заголовок таблиці */}
                      <Box sx={{
                        display: 'flex',
                        backgroundColor: '#f5f5f5',
                        borderBottom: '1px solid #ddd',
                        p: 1.5,
                        fontWeight: 'bold',
                        fontSize: '0.875rem'
                      }}>
                        <Box sx={{ flex: 1 }}>Опис та вартість</Box>
                        <Box sx={{ flex: '0 0 60px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                          {carExpenses.length > 0 && (
                            <IconButton
                              onClick={(e) => {
                                e.stopPropagation();
                                handleShareExpenses();
                              }}
                              sx={{ color: 'success.main', padding: '4px' }}
                              title="Поділитися списком витрат"
                              >
                              <ShareIcon fontSize="small" />
                            </IconButton>
                          )}
                        </Box>
                      </Box>
                      {/* Рядки витрат */}
                      {carExpenses
                        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                        .map((expense, index) => (
                        <Box
                          key={expense.id || index}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            borderBottom: index < carExpenses.length - 1 ? '1px solid #eee' : 'none',
                            p: 1.5,
                            fontSize: '0.875rem',
                            '&:hover': { backgroundColor: '#fafafa' }
                          }}
                        >
                          <Box sx={{ flex: 1 }}>
                            <Typography variant="body2">
                            {expense.description || 'Без опису'}
                            </Typography>
                            <Typography variant="body2" sx={{ color: '#d32f2f', fontSize: '0.875rem' }}>
                              ${Math.ceil(expense.amountInUSD).toLocaleString('uk-UA')}
                              {expense.currency !== 'USD' && (
                                <Typography component="span" sx={{ color: '#6c757d', fontSize: '0.75rem', ml: 0.5 }}>
                                  ({expense.amount.toLocaleString('uk-UA')} {expense.currency === 'UAH' ? 'грн' : expense.currency === 'EUR' ? '€' : expense.currency})
                                </Typography>
                              )}
                            </Typography>
                          </Box>
                          <Box sx={{ flex: '0 0 80px', display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 0.5, pb: 0.5 }}>
                            {userPermissions?.createRestored && (
                              <>
                              <IconButton
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditExpense(expense);
                                }}
                                sx={{ color: 'primary.main', padding: '4px' }}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                                <IconButton
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const expenseWithId = expense.id ? expense : { ...expense, id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}` };
                                    setExpenseToDelete(expenseWithId);
                                    setExpenseDeleteConfirmDialog(true);
                                  }}
                                  sx={{ color: 'error.main', padding: '4px' }}
                                >
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </>
                            )}
                          </Box>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                )}
            </Box>
          )}
        </DialogContent>
      </Dialog>
        {/* Діалог підтвердження видалення */}
        <Dialog open={deleteConfirmDialog} onClose={() => setDeleteConfirmDialog(false)} maxWidth="lg" fullWidth>
          <DialogTitle>
          Підтвердження видалення
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body1" gutterBottom>
              Ви дійсно хочете видалити автомобіль <strong>{carToDelete?.brand} {carToDelete?.modelName}</strong>?
            </Typography>
            {carExpensesToDelete.length > 0 && (
              <Box sx={{ mt: 2, p: 2, bgcolor: 'warning.light', borderRadius: 1 }}>
                <Typography variant="body2" color="warning.contrastText">
                  ⚠️ Увага! У цього автомобіля є <strong>{carExpensesToDelete.length}</strong> записів витрат:
                </Typography>
                <Box component="ul" sx={{ mt: 1, ml: 2 }}>
                  {carExpensesToDelete
                    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                    .slice(0, 3).map((expense, index) => (
                    <Box component="li" key={index}>
                      <Typography variant="body2" color="warning.contrastText">
                        {expense.amount} {expense.currency}
                        {expense.currency !== 'USD' && ` (${Math.ceil(expense.amountInUSD).toLocaleString('uk-UA')} USD)`}
                      </Typography>
                    </Box>
                  ))}
                  {carExpensesToDelete.length > 3 && (
                    <Box component="li">
                      <Typography variant="body2" color="warning.contrastText">
                        і ще {carExpensesToDelete.length - 3} витрат...
                      </Typography>
                    </Box>
                  )}
                </Box>
                <Typography variant="body2" color="warning.contrastText" sx={{ mt: 1, fontWeight: 'bold' }}>
                  Всі витрати також будуть видалені!
                </Typography>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteConfirmDialog(false)} variant="outlined">
            Скасувати
          </Button>
          <Button onClick={handleConfirmDelete} variant="contained" color="error">
            Видалити
          </Button>
        </DialogActions>
      </Dialog>
      {/* Діалог підтвердження видалення фото */}
      <Dialog open={photoDeleteConfirmDialog} onClose={() => setPhotoDeleteConfirmDialog(false)} maxWidth="lg" fullWidth>
        <DialogTitle>
          Підтвердження видалення фото
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body1" gutterBottom>
              Ви дійсно хочете видалити це фото?
            </Typography>
            {photoToDelete?.photo && (
              <Box sx={{ mt: 2, p: 2, bgcolor: 'action.disabledBackground', borderRadius: 1 }}>
                <img 
                  src={photoToDelete?.photo} 
                  alt="Фото для видалення"
                  style={{ 
                    width: '100%', 
                    maxHeight: '200px', 
                    objectFit: 'contain',
                    borderRadius: '4px'
                  }}
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                  }}
                />
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPhotoDeleteConfirmDialog(false)} variant="outlined">
            Скасувати
          </Button>
          <Button onClick={handleConfirmPhotoDelete} variant="contained" color="error">
            Так
          </Button>
        </DialogActions>
      </Dialog>
      {/* Діалог підтвердження видалення Cloudinary фотографії */}
      <Dialog open={cloudinaryImageDeleteConfirmDialog} onClose={() => setCloudinaryImageDeleteConfirmDialog(false)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          Підтвердження видалення фотографії
          <IconButton onClick={() => setCloudinaryImageDeleteConfirmDialog(false)} sx={{ ml: 2 }}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body1" gutterBottom>
              Ви дійсно хочете видалити цю фотографію? Вона буде видалена з Cloudinary.
            </Typography>
            {cloudinaryImageToDelete?.image && (
              <Box sx={{ mt: 2, p: 2, bgcolor: 'action.disabledBackground', borderRadius: 1 }}>
                <img 
                  src={cloudinaryImageToDelete?.image.url} 
                  alt="Фотографія для видалення"
                  style={{ 
                    width: '100%', 
                    maxHeight: '200px', 
                    objectFit: 'contain',
                    borderRadius: '4px'
                  }}
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                  }}
                />
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleConfirmCloudinaryImageDelete} variant="contained" color="error">
            Так
          </Button>
        </DialogActions>
      </Dialog>
      {/* Діалог перегляду фотографії у збільшеному вигляді */}
      <Dialog open={imagePreviewDialog} onClose={() => setImagePreviewDialog(false)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          Перегляд фотографії
          <IconButton onClick={() => setImagePreviewDialog(false)} sx={{ ml: 2 }}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', justifyContent: 'center' }}>
            {previewImageUrl && (
              <img 
                src={previewImageUrl} 
                alt="Перегляд фотографії"
                style={{ 
                  width: '100%', 
                  maxHeight: '80vh', 
                  objectFit: 'contain',
                  borderRadius: '4px'
                }}
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  target.style.display = 'none';
                }}
              />
            )}
          </Box>
        </DialogContent>
      </Dialog>
      {/* Діалог підтвердження видалення відео */}
      <Dialog open={videoDeleteConfirmDialog} onClose={() => setVideoDeleteConfirmDialog(false)} maxWidth="lg" fullWidth>
        <DialogTitle>
          Підтвердження видалення відео
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body1" gutterBottom>
              Ви впевнені, що хочете видалити це відео?
            </Typography>
            {videoToDelete && (
              <Box sx={{ mt: 2, p: 2, bgcolor: 'action.disabledBackground', borderRadius: 1 }}>
                <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
                  <strong>Посилання:</strong> {videoToDelete.video}
                </Typography>
                <Typography variant="body2">
                  <strong>Номер:</strong> Відео {videoToDelete.index + 1}
                </Typography>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setVideoDeleteConfirmDialog(false)} variant="outlined">
            Скасувати
          </Button>
          <Button onClick={handleConfirmVideoDelete} variant="contained" color="error">
            Так
          </Button>
        </DialogActions>
      </Dialog>
      {/* Діалог підтвердження видалення витрати */}
      <Dialog open={expenseDeleteConfirmDialog} onClose={() => setExpenseDeleteConfirmDialog(false)} maxWidth="lg" fullWidth>
        <DialogTitle>
          Підтвердження видалення витрати
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body1" gutterBottom>
              Ви впевнені, що хочете видалити цю витрату?
            </Typography>
            {expenseToDelete && (
              <Box sx={{ mt: 2, p: 2, bgcolor: 'action.disabledBackground', borderRadius: 1 }}>
                <Typography variant="body2">
                  <strong>Дата:</strong> {formatDate(expenseToDelete.date)}
                </Typography>
                <Typography variant="body2">
                  <strong>Сума:</strong> {expenseToDelete.amount} {expenseToDelete.currency}
                </Typography>
                <Typography variant="body2">
                  <strong>Опис:</strong> {expenseToDelete.description || 'Без опису'}
                </Typography>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setExpenseDeleteConfirmDialog(false)} variant="outlined">
            Скасувати
          </Button>
          <Button onClick={handleConfirmDeleteExpense} variant="contained" color="error">
            Видалити
          </Button>
        </DialogActions>
      </Dialog>
      
      {/* Діалог підтвердження закриття з незбереженими змінами */}
      <Dialog open={closeConfirmDialog} onClose={() => setCloseConfirmDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Підтвердження закриття
        </DialogTitle>
        <DialogContent>
          <Typography>
            У вас є незбережені зміни. Ви впевнені, що хочете закрити вікно без збереження?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCloseConfirmDialog(false)} variant="outlined">
            Продовжити редагування
          </Button>
          <Button onClick={handleForceClose} variant="contained" color="error">
            Закрити без збереження
          </Button>
        </DialogActions>
      </Dialog>

      {/* Діалог звіту */}
      <Dialog
        open={reportDialogOpen}
        onClose={() => setReportDialogOpen(false)}
        maxWidth="md"
        fullWidth
        sx={{
          '& .MuiDialog-paper': {
            maxWidth: '95vw',
            maxHeight: '90vh'
          }
        }}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="h6">Звіт по відновленим авто</Typography>
          <IconButton
            onClick={() => setReportDialogOpen(false)}
            sx={{ ml: 2 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 2 }}>
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, alignItems: { xs: 'stretch', sm: 'flex-end' } }}>
              <TextField
                label="Дата початку"
                type="date"
                value={reportStartDate}
                onChange={(e) => setReportStartDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ flex: 1 }}
                fullWidth
              />
              <TextField
                label="Дата кінця"
                type="date"
                value={reportEndDate}
                onChange={(e) => setReportEndDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ flex: 1 }}
                fullWidth
              />
              <Button
                variant="contained"
                onClick={generateReport}
                sx={{ width: { xs: '100%', sm: 'auto' } }}
              >
                Сформувати звіт
              </Button>
            </Box>

            {reportData.length > 0 && (
              <TableContainer component={Paper} sx={{ maxHeight: 400, overflow: 'auto' }}>
                <Table stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ minWidth: 120 }}>Відповідальний</TableCell>
                      <TableCell align="right" sx={{ minWidth: 100 }}>Кількість авто</TableCell>
                      <TableCell align="right" sx={{ minWidth: 120 }}>Винагорода USD</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {reportData.map((data) => (
                      <TableRow key={data.userId} hover>
                        <TableCell sx={{ fontWeight: 'bold', fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                          {data.userName}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            cursor: 'pointer',
                            color: 'primary.main',
                            fontWeight: 'bold',
                            fontSize: { xs: '0.875rem', sm: '1rem' },
                            '&:hover': {
                              textDecoration: 'underline',
                              backgroundColor: 'action.hover'
                            }
                          }}
                          onClick={() => handleShowCars(data)}
                        >
                          {data.totalCars}
                        </TableCell>
                        <TableCell align="right" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                          {data.totalRewardUSD > 0 ? `$${data.totalRewardUSD.toLocaleString('uk-UA')}` : '-'}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ backgroundColor: 'action.disabledBackground' }}>
                      <TableCell sx={{ fontWeight: 'bold', fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                        Всього
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 'bold', fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                        {reportData.reduce((sum, data) => sum + data.totalCars, 0)}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 'bold', fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                        {reportData.reduce((sum, data) => sum + data.totalRewardUSD, 0) > 0
                          ? `$${reportData.reduce((sum, data) => sum + data.totalRewardUSD, 0).toLocaleString('uk-UA')}`
                          : '-'}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {reportData.length === 0 && reportStartDate && reportEndDate && (
              <Alert severity="info">
                На жаль, за обраний період не знайдено відновлених авто
              </Alert>
            )}
          </Box>
        </DialogContent>
      </Dialog>

      {/* Діалог зі списком автомобілів відповідального */}
      <Dialog
        open={carsDialogOpen}
        onClose={() => setCarsDialogOpen(false)}
        maxWidth="lg"
        fullWidth
        sx={{
          '& .MuiDialog-paper': {
            maxWidth: '95vw',
            maxHeight: '90vh'
          }
        }}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="h6">Автомобілі: {selectedReportUser?.userName}</Typography>
          <IconButton
            onClick={() => setCarsDialogOpen(false)}
            sx={{ ml: 2 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {selectedReportUser && (
            <Box sx={{ pt: 2 }}>
              <TableContainer component={Paper} sx={{ maxHeight: 400, overflow: 'auto' }}>
                <Table stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ minWidth: 80 }}>Номер</TableCell>
                      <TableCell sx={{ minWidth: 150 }}>Марка/Модель</TableCell>
                      <TableCell sx={{ minWidth: 60 }}>Рік</TableCell>
                      <TableCell sx={{ minWidth: 100 }}>Статус</TableCell>
                      <TableCell align="right" sx={{ minWidth: 100 }}>Винагорода</TableCell>
                      <TableCell sx={{ minWidth: 120 }}>Дата створення</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {selectedReportUser.cars
                      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                      .map((car) => (
                        <TableRow key={car._id} hover>
                          <TableCell sx={{ fontWeight: 'bold', fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                            {car.restoredNumber || '-'}
                          </TableCell>
                          <TableCell sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                            {car.brand} {car.model}
                          </TableCell>
                          <TableCell sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                            {car.year || '-'}
                          </TableCell>
                          <TableCell sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                            {car.status === 'available' ? 'Доступне' :
                             car.status === 'sold' ? 'Продане' :
                             car.status === 'in_transit' ? 'В дорозі' : car.status}
                          </TableCell>
                          <TableCell align="right" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                            {car.rewardAmount ? `$${car.rewardAmount.toLocaleString('uk-UA')}` : '-'}
                          </TableCell>
                          <TableCell sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                            {car.createdAt ? formatDate(car.createdAt) : '-'}
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      <ScrollToTop />
      </CarListContainer>
    </ErrorBoundary>
  );
}

// Додаємо CSS анімацію для спіннера
if (typeof window !== 'undefined' && document.head) {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
  `;
  document.head.appendChild(style);
}
