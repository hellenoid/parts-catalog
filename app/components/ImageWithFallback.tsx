import React, { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import ImageIcon from '@mui/icons-material/Image';

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  sx?: object;
  onClick?: (event: React.MouseEvent) => void;
  className?: string;
}

const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({ src, alt, sx, onClick, className }) => {
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  const handleError = () => {
    setError(true);
  };

  const handleRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    setError(false);
    setRetry(prev => prev + 1);
  };

  if (!src) {
    return (
      <Box
        sx={{
          ...sx,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'action.disabledBackground',
          color: 'grey.400',
        }}
        onClick={onClick}
        className={className}
      >
        <ImageIcon sx={{ fontSize: 40 }}/>
        <Typography variant="caption" sx={{ mt: 1 }}>Немає фото</Typography>
      </Box>
    );
  }

  // Обробка deepzoom URL
  const isDeepZoom = src.includes('anvis.iaai.com/deepzoom');
  const imageSrc = isDeepZoom ? src : `${src.split('?')[0]}?retry=${retry}`;

  if (error) {
    return (
      <Box
        sx={{
          ...sx,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'action.hover',
        }}
        onClick={onClick}
        className={className}
      >
        <Typography variant="caption" color="text.secondary" align="center" sx={{p: 1}}>
          Не вдалося завантажити
        </Typography>
        <Button size="small" onClick={handleRetry}>
          Спробувати ще
        </Button>
      </Box>
    );
  }

  return (
    <Box
      component="img"
      src={imageSrc}
      alt={alt}
      onError={handleError}
      sx={sx}
      onClick={onClick}
      className={className}
    />
  );
};

export default ImageWithFallback; 
