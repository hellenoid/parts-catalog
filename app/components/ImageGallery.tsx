import React, { useState, useCallback, useEffect } from 'react';
import { Box, IconButton, Typography, Dialog, DialogContent } from '@mui/material';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination, Zoom } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import 'swiper/css/zoom';
import { useNotificationContext } from '../contexts/NotificationContext';
import ShareIcon from '@mui/icons-material/Share';
import CloseIcon from '@mui/icons-material/Close';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

interface CustomImageGalleryProps {
  images: string[];
  cloudinaryImages?: Array<{ url: string; publicId: string; width?: number; height?: number; size?: number; format?: string }>;
  videos?: string[];
  fullscreen?: boolean;
  itemNumber?: string;
  manufacturerNumber?: string;
  carId?: string;
  onImageClick?: (index: number, event: React.MouseEvent) => void;
  openLightbox?: boolean;
  status?: 'available' | 'sold' | 'in_transit';
}

const ProductImageGallery: React.FC<CustomImageGalleryProps> = ({ 
  images, 
  cloudinaryImages = [],
  videos = [], 
  fullscreen = true, 
  itemNumber = '', 
  manufacturerNumber = '', 
  carId, 
  onImageClick, 
  openLightbox = true, 
  status = 'available' 
}) => {
  const { showNotification } = useNotificationContext();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [initialSlide, setInitialSlide] = useState(0);
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeLightboxSlide, setActiveLightboxSlide] = useState(0);
  const [swiperInstance, setSwiperInstance] = useState<any>(null);
  const [lightboxSwiperInstance, setLightboxSwiperInstance] = useState<any>(null);

  // Ефект для синхронізації позиції основного Swiper при закритті lightbox
  useEffect(() => {
    if (swiperInstance && !lightboxOpen) {
      swiperInstance.slideTo(activeLightboxSlide, 300); // Плавне перемикання
    }
  }, [lightboxOpen, swiperInstance, activeLightboxSlide]);

  // Об'єднуємо URL з cloudinaryImages з images
  const cloudinaryUrls = cloudinaryImages
    .map((img) => (typeof img === 'string' ? img : img?.url))
    .filter((url): url is string => Boolean(url));
  const allMedia = [...cloudinaryUrls, ...(images || []), ...(videos || [])].filter(Boolean);

  const isVideoUrl = (url: string) => {
    const lowerUrl = url.toLowerCase();
    return lowerUrl.includes('.mp4') || 
           lowerUrl.includes('.mov') || 
           lowerUrl.includes('.avi') || 
           lowerUrl.includes('.webm') ||
           lowerUrl.includes('.m4v') ||
           lowerUrl.includes('blob.core.windows.net') ||
           lowerUrl.includes('video') ||
           lowerUrl.includes('streaming');
  };

  const handleShare = useCallback(async (imageUrl: string) => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Запчастина ${itemNumber}`,
          text: `Запчастина ${itemNumber}${manufacturerNumber ? ` (${manufacturerNumber})` : ''}`,
          url: imageUrl
        });
      } else {
        await navigator.clipboard.writeText(imageUrl);
        showNotification('Посилання на зображення скопійовано!', 'success');
      }
    } catch (error) {
      showNotification('Помилка поширення', 'error');
    }
  }, [itemNumber, manufacturerNumber, showNotification]);

  const handleImageClick = useCallback((index: number, event: React.MouseEvent) => {
    event.preventDefault();
    if (onImageClick) {
      onImageClick(index, event);
    } else if (openLightbox) {
      setInitialSlide(index);
      setActiveLightboxSlide(index); // Встановлюємо позицію в lightbox
      setLightboxOpen(true);
    }
  }, [onImageClick, openLightbox]);

  if (!allMedia || allMedia.length === 0) {
    return (
      <Box
        sx={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f5f5f5',
          borderRadius: 2,
          border: '2px dashed #ccc'
        }}
      >
        <svg width="48" height="48" fill="none" viewBox="0 0 48 48" style={{ opacity: 0.3, marginBottom: 8 }}>
          <rect x="6" y="10" width="36" height="28" rx="3" stroke="#888" strokeWidth="2" fill="none" />
          <circle cx="16" cy="20" r="3" fill="#bbb" />
          <path d="M10 34l8-10 7 8 7-6 6 8" stroke="#bbb" strokeWidth="2" fill="none" />
        </svg>
        <Typography color="text.secondary">Медіа відсутнє</Typography>
      </Box>
    );
  }

  return (
    <>
      <Box sx={{
        width: '100%',
        mb: 0,
        position: 'relative',
        height: '100%',
        display: 'flex',
        flexDirection: 'column'
      }}>
        <Swiper
          modules={[Navigation, Pagination]}
          spaceBetween={0}
          slidesPerView={1}
          navigation={false}
          pagination={{ clickable: true }}
          initialSlide={activeSlide}
          onSlideChange={(swiper) => setActiveSlide(swiper.activeIndex)}
          onSwiper={setSwiperInstance}
          className="main-swiper"
          style={{
            borderRadius: '8px',
            overflow: 'hidden',
            marginBottom: '0px',
            width: '100%',
            flex: 1,
            minHeight: 0,
            height: '100%',
            '--swiper-pagination-bottom': '0px'
          } as React.CSSProperties}
        >
          {allMedia.map((media, index) => (
            <SwiperSlide key={index} style={{ height: '100%' }}>
              <Box
                sx={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                {isVideoUrl(media) ? (
                  <video
                    controls
                    muted
                    playsInline
                    loop
                    style={{
                      maxWidth: '100%',
                      maxHeight: '100%',
                      objectFit: 'contain',
                      width: 'auto',
                      height: 'auto'
                    }}
                    onClick={(e) => handleImageClick(index, e)}
                  >
                    <source src={media} type="video/mp4" />
                    Ваш браузер не підтримує відео.
                  </video>
                ) : (
                  <img
                    src={media}
                    alt={`Зображення ${index + 1}`}
                    sizes="(max-width:768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    style={{
                      objectFit: 'contain',
                      borderRadius: '8px',
                      maxWidth: '100%',
                      maxHeight: '100%',
                      width: 'auto',
                      height: 'auto'
                    }}
                    onClick={(e) => handleImageClick(index, e)}
                    loading="lazy"
                  />
                )}
              </Box>
            </SwiperSlide>
          ))}
        </Swiper>

        {/* Кнопка поділитись */}
        <IconButton
          onClick={(e) => { 
            e.stopPropagation(); 
            handleShare(allMedia[activeSlide]); 
          }}
          sx={{
            position: 'absolute',
            top: { xs: 6, sm: 8 },
            right: { xs: 6, sm: 8 },
            backgroundColor: 'rgba(0,0,0,0.5)',
            color: '#fff',
            width: { xs: 26, sm: 32 },
            height: { xs: 26, sm: 32 },
            boxShadow: 2,
            '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
            borderRadius: '50%',
            zIndex: 10,
          }}
        >
          <ShareIcon sx={{ fontSize: { xs: '0.9rem', sm: '1rem' } }} />
        </IconButton>

        {/* Кнопки перелистування */}
        {allMedia.length > 1 && (
          <>
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                if (swiperInstance) {
                  swiperInstance.slidePrev();
                }
              }}
              disabled={activeSlide === 0}
              sx={{
                position: 'absolute',
                left: { xs: 6, sm: 8 },
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 10,
                backgroundColor: 'rgba(0,0,0,0.5)',
                color: '#fff',
                width: { xs: 30, sm: 40 },
                height: { xs: 30, sm: 40 },
                boxShadow: 2,
                '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
                '&.Mui-disabled': { opacity: 0.3 },
              }}
              aria-label="Попереднє фото"
            >
              <ChevronLeftIcon sx={{ fontSize: { xs: '1.1rem', sm: '1.5rem' } }} />
            </IconButton>
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                if (swiperInstance) {
                  swiperInstance.slideNext();
                }
              }}
              disabled={activeSlide === allMedia.length - 1}
              sx={{
                position: 'absolute',
                right: { xs: 6, sm: 8 },
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 10,
                backgroundColor: 'rgba(0,0,0,0.5)',
                color: '#fff',
                width: { xs: 30, sm: 40 },
                height: { xs: 30, sm: 40 },
                boxShadow: 2,
                '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
                '&.Mui-disabled': { opacity: 0.3 },
              }}
              aria-label="Наступне фото"
            >
              <ChevronRightIcon sx={{ fontSize: { xs: '1.1rem', sm: '1.5rem' } }} />
            </IconButton>
          </>
        )}
      </Box>

      {/* Lightbox */}
      {lightboxOpen && (
        <Dialog 
          open={lightboxOpen} 
          onClose={() => {
            setLightboxOpen(false);
            // ActiveSlide вже синхронізується через onSlideChange
          }} 
          fullScreen
          PaperProps={{
            sx: {
              backgroundColor: 'rgba(0,0,0,0.95)',
              border: 'none',
              borderRadius: 0,
              margin: 0
            }
          }}
        >
          <DialogContent sx={{ p: 0, position: 'relative', height: '100%', overflow: 'hidden' }}>
            <IconButton
              onClick={() => setLightboxOpen(false)}
              sx={{
                position: 'absolute',
                top: { xs: 10, sm: 16 },
                right: { xs: 10, sm: 16 },
                zIndex: 10,
                backgroundColor: 'rgba(255,255,255,0.1)',
                color: '#fff',
                width: { xs: 34, sm: 40 },
                height: { xs: 34, sm: 40 },
                '& .MuiSvgIcon-root': {
                  fontSize: { xs: '1.1rem', sm: '1.5rem' }
                },
                '&:hover': { backgroundColor: 'rgba(255,255,255,0.2)' },
              }}
            >
              <CloseIcon />
            </IconButton>

            <Swiper
              modules={[Navigation, Pagination, Zoom]}
              spaceBetween={0}
              slidesPerView={1}
              navigation={false} // Вимикаємо стандартні іконки
              pagination={{ clickable: true }}
              zoom={{
                maxRatio: 3,
                minRatio: 1,
                toggle: true,
              }}
              initialSlide={activeLightboxSlide}
              onSlideChange={(swiper) => {
                const newSlide = swiper.activeIndex;
                setActiveLightboxSlide(newSlide);
                setActiveSlide(newSlide); // Синхронізуємо з основним станом
              }}
              onSwiper={setLightboxSwiperInstance}
              className="lightbox-swiper"
              style={{ height: '100%', width: '100%' }}
            >
              {allMedia.map((media, index) => (
                <SwiperSlide key={index} zoom style={{ height: '100%' }}>
                  <Box
                    sx={{
                      height: '100%',
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {isVideoUrl(media) ? (
                      <video
                        controls
                        autoPlay
                        muted
                        playsInline
                        loop
                        style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                      >
                        <source src={media} type="video/mp4" />
                      </video>
                    ) : (
                      <div
                        className="swiper-zoom-container"
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <img
                          src={media}
                          alt={`Зображення ${index + 1}`}
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', width: 'auto', height: 'auto' }}
                        />
                      </div>
                    )}
                  </Box>
                </SwiperSlide>
              ))}
            </Swiper>

            {/* Кнопки перелистування для lightbox */}
            {allMedia.length > 1 && (
              <>
                <IconButton
                  onClick={(e) => {
                    e.stopPropagation();
                    if (lightboxSwiperInstance) {
                      lightboxSwiperInstance.slidePrev();
                    }
                  }}
                  disabled={activeLightboxSlide === 0}
                  sx={{
                    position: 'absolute',
                    left: { xs: 8, sm: 16 },
                    top: '50%',
                    transform: 'translateY(-50%)',
                    zIndex: 20,
                    backgroundColor: 'rgba(0,0,0,0.5)',
                    color: '#fff',
                    width: { xs: 36, sm: 48 },
                    height: { xs: 36, sm: 48 },
                    boxShadow: 3,
                    '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
                    '&.Mui-disabled': { opacity: 0.3 },
                  }}
                  aria-label="Попереднє фото"
                >
                  <ChevronLeftIcon sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                </IconButton>
                <IconButton
                  onClick={(e) => {
                    e.stopPropagation();
                    if (lightboxSwiperInstance) {
                      lightboxSwiperInstance.slideNext();
                    }
                  }}
                  disabled={activeLightboxSlide === allMedia.length - 1}
                  sx={{
                    position: 'absolute',
                    right: { xs: 8, sm: 16 },
                    top: '50%',
                    transform: 'translateY(-50%)',
                    zIndex: 20,
                    backgroundColor: 'rgba(0,0,0,0.5)',
                    color: '#fff',
                    width: { xs: 36, sm: 48 },
                    height: { xs: 36, sm: 48 },
                    boxShadow: 3,
                    '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
                    '&.Mui-disabled': { opacity: 0.3 },
                  }}
                  aria-label="Наступне фото"
                >
                  <ChevronRightIcon sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                </IconButton>
              </>
            )}

            {/* Кнопка поділитись в lightbox */}
            <IconButton
              onClick={(e) => { 
                e.stopPropagation(); 
                handleShare(allMedia[activeLightboxSlide]); 
              }}
              sx={{
                position: 'absolute',
                top: { xs: 52, sm: 64 }, // Нижче хрестика закриття
                right: { xs: 10, sm: 16 },
                backgroundColor: 'rgba(0,0,0,0.5)',
                color: '#fff',
                width: { xs: 34, sm: 40 },
                height: { xs: 34, sm: 40 },
                boxShadow: 3,
                '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
                borderRadius: '50%',
                zIndex: 20,
              }}
              aria-label="Поділитися фото"
            >
              <ShareIcon />
            </IconButton>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
};

export default ProductImageGallery;
