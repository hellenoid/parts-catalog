import React, { useState, useEffect } from 'react';
import { Box, Typography } from '@mui/material';
import ImageWithFallback from './ImageWithFallback';

interface ImageWithWatermarkProps {
  src: string;
  alt: string;
  status?: 'available' | 'sold' | 'in_transit';
  sx?: any;
  onClick?: (event: React.MouseEvent) => void;
  className?: string;
  variant?: 'thumbnail' | 'medium' | 'large';
}

const ImageWithWatermark: React.FC<ImageWithWatermarkProps> = ({ 
  src, 
  alt, 
  status = 'available', 
  sx, 
  onClick, 
  className,
  variant = 'medium'
}) => {
  const [imageLoaded, setImageLoaded] = useState(false);

  const getWatermarkText = () => {
    switch (status) {
      case 'sold':
        return 'ПРОДАНО';
      case 'in_transit':
        return 'В ДОРОЗІ';
      default:
        return null;
    }
  };

  const getWatermarkColor = () => {
    switch (status) {
      case 'sold':
        return '#2e7d32'; // Зелений
      case 'in_transit':
        return '#ed6c02'; // Помаранчевий
      default:
        return '#1976d2'; // Синій
    }
  };

  const watermarkText = getWatermarkText();
  const watermarkColor = getWatermarkColor();

  const getWatermarkSizes = () => {
    switch (variant) {
      case 'thumbnail':
        return {
          padding: '4px 8px',
          fontSize: '8px',
          letterSpacing: '1px',
          borderWidth: '2px',
          borderRadius: '6px'
        };
      case 'large':
        return {
          padding: { xs: '8px 16px', sm: '12px 24px', md: '16px 32px' },
          fontSize: { xs: '16px', sm: '24px', md: '32px' },
          letterSpacing: { xs: '2px', sm: '3px', md: '4px' },
          borderWidth: { xs: '3px', sm: '4px', md: '6px' },
          borderRadius: { xs: '10px', sm: '12px', md: '16px' }
        };
      default: // medium
        return {
          padding: '8px 16px',
          fontSize: '16px',
          letterSpacing: '2px',
          borderWidth: '3px',
          borderRadius: '10px'
        };
    }
  };

  const watermarkSizes = getWatermarkSizes();

  if (!watermarkText) {
    return (
      <ImageWithFallback
        src={src}
        alt={alt}
        sx={sx}
        onClick={onClick}
        className={className}
      />
    );
  }

  return (
    <Box
      sx={{
        position: 'relative',
        display: 'inline-block',
        ...sx
      }}
      className={className}
    >
      <ImageWithFallback
        src={src}
        alt={alt}
        sx={{
          width: '100%',
          height: '100%',
          ...sx
        }}
        onClick={onClick}
      />
      
      {/* Водяний знак */}
      <Box
        sx={{
          position: 'absolute',
          top: '8px',
          left: '8px',
          backgroundColor: 'rgba(255, 255, 255, 0.7)',
          border: `${typeof watermarkSizes.borderWidth === 'object' ? watermarkSizes.borderWidth.md : watermarkSizes.borderWidth}px solid ${watermarkColor}`,
          borderRadius: typeof watermarkSizes.borderRadius === 'object' ? watermarkSizes.borderRadius : watermarkSizes.borderRadius,
          padding: typeof watermarkSizes.padding === 'object' ? watermarkSizes.padding : watermarkSizes.padding,
          boxShadow: '0 6px 12px rgba(0, 0, 0, 0.4), inset 0 2px 4px rgba(0, 0, 0, 0.1)',
          zIndex: 10,
          pointerEvents: 'none',
          opacity: imageLoaded ? 1 : 0,
          transition: 'opacity 0.3s ease-in-out',
          // Ефект печатки з нерівними краями
          clipPath: 'polygon(0% 0%, 100% 0%, 95% 10%, 100% 20%, 95% 30%, 100% 40%, 95% 50%, 100% 60%, 95% 70%, 100% 80%, 95% 90%, 100% 100%, 0% 100%, 5% 90%, 0% 80%, 5% 70%, 0% 60%, 5% 50%, 0% 40%, 5% 30%, 0% 20%, 5% 10%)',
          // Додаємо текстуру
          backgroundImage: `
            radial-gradient(circle at 20% 20%, rgba(0,0,0,0.1) 1px, transparent 1px),
            radial-gradient(circle at 80% 80%, rgba(0,0,0,0.1) 1px, transparent 1px),
            radial-gradient(circle at 40% 60%, rgba(0,0,0,0.1) 1px, transparent 1px)
          `,
          backgroundSize: '20px 20px, 15px 15px, 25px 25px'
        }}
      >
        <Typography
          variant="h6"
          sx={{
            fontWeight: 'bold',
            color: watermarkColor,
            fontSize: typeof watermarkSizes.fontSize === 'object' ? watermarkSizes.fontSize : watermarkSizes.fontSize,
            textShadow: '2px 2px 4px rgba(0, 0, 0, 0.4), 1px 1px 2px rgba(255, 255, 255, 0.3)',
            letterSpacing: typeof watermarkSizes.letterSpacing === 'object' ? watermarkSizes.letterSpacing : watermarkSizes.letterSpacing,
            textAlign: 'center',
            whiteSpace: 'nowrap',
            // Додаємо ефект "вдавленого" тексту
            textStroke: '1px rgba(0, 0, 0, 0.2)',
            WebkitTextStroke: '1px rgba(0, 0, 0, 0.2)'
          }}
        >
          {watermarkText}
        </Typography>
      </Box>
      
      {/* Невидимий елемент для відстеження завантаження зображення */}
      <img
        src={src}
        style={{ display: 'none' }}
        onLoad={() => setImageLoaded(true)}
        onError={() => setImageLoaded(true)}
      />
    </Box>
  );
};

export default ImageWithWatermark;
