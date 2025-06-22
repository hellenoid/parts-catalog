import React, { useState, useEffect, useRef } from 'react';
import ImageGallery from 'react-image-gallery';
import "react-image-gallery/styles/css/image-gallery.css";
import "../styles/gallery.css";
import { Box, IconButton, Tooltip } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ImageWithFallback from './ImageWithFallback';

interface ImageGalleryProps {
  images: string[];
  fullscreen?: boolean;
}

const ProductImageGallery: React.FC<ImageGalleryProps> = ({ images, fullscreen = true }) => {
  console.log('ImageGallery images:', images);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const timeoutRef = useRef<NodeJS.Timeout>();
  const galleryRef = useRef<ImageGallery>(null);

  // Обмежуємо кількість мініатюр до 5
  const getVisibleThumbnails = () => {
    const half = Math.floor(5 / 2);
    const start = Math.max(0, currentIndex - half);
    const end = Math.min(images.length, start + 5);
    return images.slice(start, end);
  };

  const transparentImg = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/wcAAgMBApU1nAAAAABJRU5ErkJggg==';
  const galleryItems = images.length > 0
    ? images.map(image => ({ original: image, thumbnail: image }))
    : [{ original: transparentImg, isPlaceholder: true }];

  const hideControls = () => {
    setShowControls(false);
  };

  const showControlsTemporarily = () => {
    setShowControls(true);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = setTimeout(hideControls, 2000);
  };

  const updateOrientation = () => {
    if (window.matchMedia("(orientation: portrait)").matches) {
      setOrientation('portrait');
    } else {
      setOrientation('landscape');
    }
  };

  useEffect(() => {
    showControlsTemporarily();
    updateOrientation();
    window.addEventListener("resize", updateOrientation);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      window.removeEventListener("resize", updateOrientation);
    };
  }, []);

  const renderCustomItem = (item: any) => {
    if (item.isPlaceholder) {
      return (
        <Box
          className="image-gallery-image"
          sx={{
            width: '100%',
            minHeight: 225,
            maxHeight: 500,
            height: { xs: 225, sm: 300, md: 400, lg: 500 },
            objectFit: 'contain',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'none',
            p: 0,
            m: 0,
          }}
        >
          <svg width="48" height="48" fill="none" viewBox="0 0 48 48" style={{ opacity: 0.3, marginBottom: 8 }}>
            <rect x="6" y="10" width="36" height="28" rx="3" stroke="#888" strokeWidth="2" fill="#fff" />
            <circle cx="16" cy="20" r="3" fill="#bbb" />
            <path d="M10 34l8-10 7 8 7-6 6 8" stroke="#bbb" strokeWidth="2" fill="none" />
          </svg>
          <span style={{ color: '#888', fontSize: 16 }}>Зображення відсутнє</span>
        </Box>
      );
    }
    return (
      <ImageWithFallback
        src={item.original}
        alt={item.originalAlt}
        className="image-gallery-image"
      />
    );
  };

  return (
    images.length === 0 ? (
      <Box
        className="custom-gallery show-controls portrait-mode"
        sx={{ width: '100%', maxWidth: 800, margin: '0 auto', position: 'relative', backgroundColor: '#eee', borderRadius: 2, overflow: 'hidden' }}
      >
        <Box
          className="image-gallery-slide"
          sx={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.7)',
          }}
        >
          <Box
            className="image-gallery-image"
            sx={{
              width: '100%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'none',
              p: 0,
              m: 0,
              border: '2px solid red',
            }}
          >
            <svg width="48" height="48" fill="none" viewBox="0 0 48 48" style={{ color: 'red', opacity: 1, marginBottom: 8 }}>
              <rect x="6" y="10" width="36" height="28" rx="3" stroke="red" strokeWidth="2" fill="#fff" />
              <circle cx="16" cy="20" r="3" fill="red" />
              <path d="M10 34l8-10 7 8 7-6 6 8" stroke="red" strokeWidth="2" fill="none" />
            </svg>
            <span style={{ color: 'red', fontSize: 16 }}>Зображення відсутнє</span>
          </Box>
        </Box>
      </Box>
    ) : (
      <Box
        sx={{ width: '100%', maxWidth: 800, margin: '0 auto', position: 'relative', backgroundColor: '#eee', borderRadius: 2, overflow: 'hidden' }}
        onMouseMove={showControlsTemporarily}
        onTouchStart={showControlsTemporarily}
      >
        <ImageGallery
          ref={galleryRef}
          items={galleryItems}
          renderItem={renderCustomItem}
          showPlayButton={false}
          showFullscreenButton={false}
          showNav={true}
          showThumbnails={fullscreen ? isFullscreen : false}
          slideInterval={0}
          slideOnThumbnailOver={true}
          additionalClass={`custom-gallery ${fullscreen && isFullscreen ? 'fullscreen' : ''} ${showControls ? 'show-controls' : ''} ${orientation}-mode`}
          onSlide={(index) => {
            setCurrentIndex(index);
            showControlsTemporarily();
          }}
          {...(fullscreen ? {
            onScreenChange: setIsFullscreen,
            useBrowserFullscreen: false,
            onClick: (e: any) => {
              const target = e.target as HTMLElement;
              if (target.classList.contains('image-gallery-image') || target.classList.contains('image-gallery-slide')) {
                const galleryElement = document.querySelector('.custom-gallery') as any;
                if (galleryElement) {
                  if (document.fullscreenElement) {
                    document.exitFullscreen();
                  } else {
                    galleryElement.requestFullscreen();
                  }
                }
              }
            }
          } : {})}
        />
        {/* Кнопка відкриття фото в новій вкладці */}
        {images.length > 0 && (
          <Tooltip title="Відкрити в новій вкладці">
            <IconButton
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                window.open(images[currentIndex], '_blank');
              }}
              sx={{
                position: 'absolute',
                top: 8,
                right: 8,
                zIndex: 10,
                bgcolor: 'rgba(0, 0, 0, 0.5)',
                color: 'white',
                '&:hover': {
                  bgcolor: 'rgba(0, 0, 0, 0.7)',
                },
              }}
              size="small"
            >
              <OpenInNewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {/* Кастомні мініатюри */}
        {fullscreen && isFullscreen && images.length > 0 && (
          <Box
            className="custom-thumbnails"
            sx={{
              display: 'flex',
              justifyContent: 'center',
              gap: 1,
              mt: 2,
              overflowX: 'auto',
              opacity: orientation === 'landscape' && !showControls ? 0 : 1,
              transition: 'opacity 0.3s ease',
              pointerEvents: orientation === 'landscape' && !showControls ? 'none' : 'auto',
              width: '100%',
              pb: '8px',
              boxSizing: 'border-box',
              flexShrink: 0,
              maxWidth: '100%',
            }}
          >
            {getVisibleThumbnails().map((thumb, indexInVisible) => {
              const half = Math.floor(5 / 2);
              const start = Math.max(0, currentIndex - half);
              const actualIndex = start + indexInVisible;
              return (
                <ImageWithFallback
                  key={thumb}
                  src={thumb}
                  alt={`Thumbnail ${actualIndex + 1}`}
                  onClick={() => galleryRef.current?.slideToIndex(actualIndex)}
                  sx={{
                    width: 60,
                    height: 60,
                    borderRadius: 1,
                    objectFit: 'cover',
                    border: actualIndex === currentIndex ? '2px solid #1976d2' : '2px solid transparent',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                />
              );
            })}
          </Box>
        )}
      </Box>
    )
  );
};

export default ProductImageGallery;
