import React, { useState, useEffect, useRef } from 'react';
import ImageGallery from 'react-image-gallery';
import "react-image-gallery/styles/css/image-gallery.css";
import "../styles/gallery.css";
import { Box } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';

interface ImageGalleryProps {
  images: string[];
}

const ProductImageGallery: React.FC<ImageGalleryProps> = ({ images }) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [thumbErrorCount, setThumbErrorCount] = useState<{ [url: string]: number }>({});
  const [thumbKey, setThumbKey] = useState<{ [url: string]: number }>({});
  const [mainImageErrorCount, setMainImageErrorCount] = useState<{ [url: string]: number }>({});
  const [mainImageKey, setMainImageKey] = useState<{ [url: string]: number }>({});
  const timeoutRef = useRef<NodeJS.Timeout>();

  // Обмежуємо кількість мініатюр до 5
  const getVisibleThumbnails = () => {
    const half = Math.floor(5 / 2);
    const start = Math.max(0, currentIndex - half);
    const end = Math.min(images.length, start + 5);
    return images.slice(start, end);
  };

  const galleryItems = images.map(image => {
    const errorCount = mainImageErrorCount[image] || 0;
    const key = mainImageKey[image] || 0;
    return {
      original: errorCount > 0 ? `${image}?retry=${key}` : image,
      thumbnail: image,
      onError: () => {
        if (errorCount < 1) {
          // Автоматична спроба ще раз
          setMainImageErrorCount(prev => ({ ...prev, [image]: errorCount + 1 }));
          setMainImageKey(prev => ({ ...prev, [image]: (prev[image] || 0) + 1 }));
        }
      },
      renderItem: (item: any) => (
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          <img
            src={item.original}
            alt={item.description}
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            onError={item.onError}
          />
          {errorCount > 1 && (
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                backgroundColor: 'rgba(255,255,255,0.7)',
                borderRadius: '50%',
                padding: '10px',
                cursor: 'pointer',
              }}
              onClick={(e) => {
                e.stopPropagation();
                setMainImageErrorCount(prev => ({ ...prev, [image]: 1 }));
                setMainImageKey(prev => ({ ...prev, [image]: (prev[image] || 0) + 1 }));
              }}
            >
              <RefreshIcon fontSize="large" color="primary" />
            </div>
          )}
        </div>
      ),
    };
  });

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
        showThumbnails={isFullscreen}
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
            const errorCount = thumbErrorCount[thumb] || 0;
            const key = thumbKey[thumb] || 0;
            return (
              <Box key={thumb}
                sx={{ position: 'relative', display: 'inline-block' }}
              >
                <Box
                  component="img"
                  src={errorCount > 0 ? `${thumb}?retry=${key}` : thumb}
                  alt={`Thumbnail ${actualIndex + 1}`}
                  onClick={() => setCurrentIndex(actualIndex)}
                  onError={() => {
                    if (errorCount < 1) {
                      // Автоматична спроба ще раз
                      setThumbErrorCount(prev => ({ ...prev, [thumb]: errorCount + 1 }));
                      setThumbKey(prev => ({ ...prev, [thumb]: (prev[thumb] || 0) + 1 }));
                    }
                  }}
                  sx={{
                    width: 60,
                    height: 60,
                    borderRadius: 1,
                    objectFit: 'cover',
                    border: actualIndex === currentIndex ? '2px solid #1976d2' : '2px solid transparent',
                    cursor: 'pointer',
                    flexShrink: 0,
                    opacity: errorCount > 1 ? 0.3 : 1,
                    filter: errorCount > 1 ? 'grayscale(1)' : 'none',
                  }}
                />
                {errorCount > 0 && (
                  <Box
                    sx={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      pointerEvents: 'none',
                    }}
                  >
                    {errorCount > 1 && (
                      <Box
                        sx={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: '100%',
                          bgcolor: 'rgba(255,255,255,0.7)',
                          zIndex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          pointerEvents: 'auto',
                          cursor: 'pointer',
                        }}
                        onClick={e => {
                          e.stopPropagation();
                          setThumbErrorCount(prev => ({ ...prev, [thumb]: 1 }));
                          setThumbKey(prev => ({ ...prev, [thumb]: (prev[thumb] || 0) + 1 }));
                        }}
                      >
                        <RefreshIcon fontSize="large" color="primary" />
                      </Box>
                    )}
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
};

export default ProductImageGallery;
