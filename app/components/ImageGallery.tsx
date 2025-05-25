import React from 'react';
import ImageGallery from 'react-image-gallery';
import "react-image-gallery/styles/css/image-gallery.css";
import "../styles/gallery.css";
import { Box } from '@mui/material';

interface ImageGalleryProps {
  images: string[];
}

const ProductImageGallery: React.FC<ImageGalleryProps> = ({ images }) => {
  const galleryItems = images.map(image => ({
    original: image,
    thumbnail: image,
  }));

  return (
    <Box sx={{ width: '100%', maxWidth: 800, margin: '0 auto' }}>
      <ImageGallery
        items={galleryItems}
        showPlayButton={false}
        showFullscreenButton={true}
        showNav={true}
        showThumbnails={true}
        thumbnailPosition="bottom"
        slideInterval={0}
        slideOnThumbnailOver={true}
        additionalClass="custom-gallery"
      />
    </Box>
  );
};

export default ProductImageGallery; 