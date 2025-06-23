import React, { useState, useEffect } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Pagination, Zoom } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import 'swiper/css/zoom';

import { Box, Typography, Dialog, DialogContent, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ImageWithFallback from './ImageWithFallback';

interface CustomImageGalleryProps {
  images: string[];
  fullscreen?: boolean;
}

const ProductImageGallery: React.FC<CustomImageGalleryProps> = ({ images, fullscreen = true }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [initialSlide, setInitialSlide] = useState(0);
  const [universalSearch, setUniversalSearch] = useState(null);

  const handleImageClick = (index: number) => {
    if (fullscreen) {
      setInitialSlide(index);
      setLightboxOpen(true);
    }
  };

  const handleCloseLightbox = () => {
    setLightboxOpen(false);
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
          <IconButton
            edge="end"
            color="inherit"
            onClick={handleCloseLightbox}
            aria-label="close"
            sx={{
              position: 'absolute',
              top: 10,
              right: 10,
              zIndex: 2,
              color: 'white',
              backgroundColor: 'rgba(0,0,0,0.5)',
              '&:hover': {
                  backgroundColor: 'rgba(0,0,0,0.7)',
              }
            }}
          >
            <CloseIcon />
          </IconButton>
          <DialogContent sx={{ p: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Swiper
              initialSlide={initialSlide}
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
