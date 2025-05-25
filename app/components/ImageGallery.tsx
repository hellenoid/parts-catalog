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
  const timeoutRef = useRef<NodeJS.Timeout>();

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

  useEffect(() => {
    showControlsTemporarily();
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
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
        showFullscreenButton={true}
        showNav={true}
        showThumbnails={true}
        thumbnailPosition="bottom"
        slideInterval={0}
        slideOnThumbnailOver={true}
        additionalClass={`custom-gallery ${isFullscreen ? 'fullscreen' : ''} ${showControls ? 'show-controls' : ''}`}
        onScreenChange={(isFullscreen) => setIsFullscreen(isFullscreen)}
        useBrowserFullscreen={false}
        startIndex={0}
        onSlide={showControlsTemporarily}
      />
    </Box>
  );
};

export default ProductImageGallery; 