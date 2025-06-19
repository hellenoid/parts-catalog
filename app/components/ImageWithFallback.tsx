import React, { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';

interface ImageWithFallbackProps {
  src: string;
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

  const imageSrc = `${src.split('?')[0]}?retry=${retry}`;

  if (error) {
    return (
      <Box
        sx={{
          ...sx,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'grey.200',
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