import React, { useState, useEffect } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination, Zoom } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import 'swiper/css/zoom';

import { Box, Typography, Dialog, DialogContent, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close'
import ShareIcon from '@mui/icons-material/Share';
import ImageWithFallback from './ImageWithFallback';

interface CustomImageGalleryProps {
  images: string[];
  fullscreen?: boolean;
  itemNumber?: string;
  manufacturerNumber?: string;
}

const ProductImageGallery: React.FC<CustomImageGalleryProps> = ({ images, fullscreen = true, itemNumber = '', manufacturerNumber = '' }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [initialSlide, setInitialSlide] = useState(0);
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeLightboxSlide, setActiveLightboxSlide] = useState(0);
  const [universalSearch, setUniversalSearch] = useState(null);

  const handleImageClick = (index: number) => {
    if (fullscreen) {
      setInitialSlide(index);
      setActiveLightboxSlide(index);
      setLightboxOpen(true);
    }
  };

  const handleCloseLightbox = () => {
    setLightboxOpen(false);
  };

  const handleShare = async (src: string) => {
    // Спроба поділитися файлом через Web Share API
    if (navigator.canShare && navigator.canShare({ files: [new File([], '')] })) {
      try {
        const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(src)}`;
        const response = await fetch(proxyUrl);
        const blob = await response.blob();
        const fileName = `${itemNumber}${manufacturerNumber ? `_${manufacturerNumber}` : ''}.jpg`;
        const file = new File([blob], fileName, { type: blob.type });
        await navigator.share({
          files: [file],
          title: `${itemNumber}`,
          text: `${manufacturerNumber}`
        });
        return;
      } catch (e) {
        console.error('Помилка при спробі поділитися файлом:', e);
        if (!(e instanceof DOMException && e.name === 'AbortError')) {
          alert('Не вдалося поділитися файлом');
        }
        return;
      }
    }
    alert('Ваш браузер не підтримує поділитися файлом напряму.');
  };

  useEffect(() => {
    const savedSearch = localStorage.getItem('carUniversalSearch');
    if (savedSearch) {
      try {
        setUniversalSearch(JSON.parse(savedSearch));
      } catch (e) {
        localStorage.removeItem('carUniversalSearch');
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('carUniversalSearch', JSON.stringify(universalSearch));
  }, [universalSearch]);

  if (!images || images.length === 0) {
    return (
      <Box
        sx={{
          width: '100%',
          aspectRatio: '4/3',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#eee',
          borderRadius: 2,
        }}
      >
        <svg width="48" height="48" fill="none" viewBox="0 0 48 48" style={{ opacity: 0.3, marginBottom: 8 }}>
          <rect x="6" y="10" width="36" height="28" rx="3" stroke="#888" strokeWidth="2" fill="none" />
          <circle cx="16" cy="20" r="3" fill="#bbb" />
          <path d="M10 34l8-10 7 8 7-6 6 8" stroke="#bbb" strokeWidth="2" fill="none" />
        </svg>
        <Typography color="text.secondary">Зображення відсутнє</Typography>
      </Box>
    );
  }

  return (
    <>
      <Box sx={{
        width: '100%',
        height: '100%',
        backgroundColor: '#eee',
        '--swiper-navigation-color': '#fff',
        '--swiper-pagination-color': '#fff',
        position: 'relative',
        '& .swiper-button-prev, & .swiper-button-next': {
          color: '#fff',
          backgroundColor: 'rgba(0,0,0,0.5)',
          borderRadius: '50%',
          width: 32,
          height: 32,
          '&:after': {
            fontSize: '16px',
          },
        },
        '& .swiper-pagination-bullet-active': {
          backgroundColor: '#fff',
        }
      }}>
        <Swiper
          modules={[Navigation, Pagination]}
          onSlideChange={(swiper) => setActiveSlide(swiper.activeIndex)}
          spaceBetween={10}
          slidesPerView={1}
          navigation
          pagination={{ clickable: true }}
          style={{ width: '100%', height: '100%', touchAction: 'pan-y' }}
        >
          {images.map((src, i) => (
            <SwiperSlide key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Box onClick={() => handleImageClick(i)} sx={{ cursor: fullscreen ? 'pointer' : 'default', width: '100%', height: '100%' }}>
                <ImageWithFallback
                  src={src}
                  alt={`Зображення ${i + 1}`}
                  sx={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    display: 'block',
                  }}
                />
              </Box>
            </SwiperSlide>
          ))}
        </Swiper>
        <IconButton
          onClick={(e) => { e.stopPropagation(); handleShare(images[activeSlide]); }}
          sx={{
            position: 'absolute',
            top: 8,
            right: 8,
            backgroundColor: 'rgba(0,0,0,0.5)',
            color: '#fff',
            width: 32,
            height: 32,
            zIndex: 10,
            boxShadow: 2,
            '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
            borderRadius: '50%',
          }}
          size="small"
          aria-label="Поділитися фото"
        >
          <ShareIcon fontSize="small" />
        </IconButton>
      </Box>

      {fullscreen && (
        <Dialog
          open={lightboxOpen}
          onClose={handleCloseLightbox}
          fullScreen
          PaperProps={{
            sx: {
              backgroundColor: 'rgba(0, 0, 0, 0.9)',
              '--swiper-navigation-color': '#fff',
              '--swiper-pagination-color': '#fff',
              '& .swiper-button-prev, & .swiper-button-next': {
                color: '#fff',
                backgroundColor: 'rgba(0,0,0,0.5)',
                borderRadius: '50%',
                width: 32,
                height: 32,
                '&:after': {
                  fontSize: '16px',
                },
              },
              '& .swiper-pagination-bullet-active': {
                backgroundColor: '#fff',
              }
            },
          }}
        >
          <DialogContent sx={{ p: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
            <Box sx={{ position: 'absolute', top: 0, right: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 10 }}>
              <Box sx={{ position: 'absolute', top: 16, right: 16, pointerEvents: 'auto' }}>
                <IconButton
                  edge="end"
                  color="inherit"
                  onClick={handleCloseLightbox}
                  aria-label="close"
                  sx={{
                    backgroundColor: 'rgba(0,0,0,0.5)',
                    width: 32,
                    height: 32,
                    padding: 0,
                    minWidth: 0,
                    borderRadius: '50%',
                    boxShadow: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',                    
                    '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
                  }}
                >
                  <CloseIcon style={{ fontSize: 20 }} />
                </IconButton>
              </Box>
              <Box sx={{ position: 'absolute', top: 56, right: 16, pointerEvents: 'auto' }}>
                <IconButton
                  onClick={(e) => { e.stopPropagation(); if (images[activeLightboxSlide]) handleShare(images[activeLightboxSlide]); }}
                  sx={{
                    backgroundColor: 'rgba(0,0,0,0.5)',
                    width: 32,
                    height: 32,
                    padding: 0,
                    minWidth: 0,
                    borderRadius: '50%',
                    boxShadow: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    '&:hover': { backgroundColor: 'rgba(0,0,0,0.7)' },
                  }}
                  size="small"
                  aria-label="Поділитися фото"
                >
                  <ShareIcon fontSize="inherit" sx={{ fontSize: 20 }} />
                </IconButton>
              </Box>
            </Box>
            <Swiper
              initialSlide={initialSlide}
              onSlideChange={(swiper) => setActiveLightboxSlide(swiper.activeIndex)}
              modules={[Navigation, Pagination, Zoom]}
              zoom={true}
              spaceBetween={10}
              slidesPerView={1}
              navigation
              pagination={{ clickable: true }}
              style={{ width: '100%', height: '100%' }}
            >
              {images.map((src, i) => (
                <SwiperSlide key={`lightbox-${i}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div className="swiper-zoom-container">
                    <ImageWithFallback
                      src={src}
                      alt={`Зображення ${i + 1}`}
                      sx={{
                        width: 'auto',
                        height: 'auto',
                        maxWidth: '100vw',
                        maxHeight: '100vh',
                        objectFit: 'contain',
                      }}
                    />
                  </div>
                </SwiperSlide>
              ))}
            </Swiper>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
};

export default ProductImageGallery;
