import React, { useState, useEffect, useRef } from 'react';
import ImageGallery from 'react-image-gallery';
import "react-image-gallery/styles/css/image-gallery.css";
import "../styles/gallery.css";
import { Box } from '@mui/material';

interface ImageGalleryProps {
  images: string[];
}

const ProductImageGallery: React.FC<ImageGalleryProps> = ({ images }) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const timeoutRef = useRef<NodeJS.Timeout>();

  // Обмежуємо кількість мініатюр до 5
  const getVisibleThumbnails = () => {
    const half = Math.floor(5 / 2);
    const start = Math.max(0, currentIndex - half);
    const end = Math.min(images.length, start + 5);
    return images.slice(start, end);
  };

  const galleryItems = images.map(image => ({
    original: image,
    thumbnail: image,
  }));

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

  return (
    <Box
      sx={{ width: '100%', maxWidth: 800, margin: '0 auto' }}
      onMouseMove={showControlsTemporarily}
      onTouchStart={showControlsTemporarily}
    >
      <ImageGallery
        items={galleryItems}
        showPlayButton={false}
        showFullscreenButton={false}
        showNav={true}
        showThumbnails={false}
        slideInterval={0}
        slideOnThumbnailOver={true}
        additionalClass={`custom-gallery ${isFullscreen ? 'fullscreen' : ''} ${showControls ? 'show-controls' : ''} ${orientation}-mode`}
        onScreenChange={setIsFullscreen}
        useBrowserFullscreen={false}
        onSlide={(index) => {
          setCurrentIndex(index);
          showControlsTemporarily();
        }}
        onClick={(e) => {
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
        }}
      />

      {/* Кастомні мініатюри */}
      {isFullscreen && (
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
              <Box
                key={thumb}
                component="img"
                src={thumb}
                alt={`Thumbnail ${actualIndex + 1}`}
                onClick={() => setCurrentIndex(actualIndex)}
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
  );
};

export default ProductImageGallery;
