'use client';
import React from 'react';
import { Box } from '@mui/material';

interface CarListContainerProps {
  children: React.ReactNode;
}

const CarListContainer: React.FC<CarListContainerProps> = ({ children }) => {
  return (
    <Box 
      sx={{
        width: '100%',
        maxWidth: '1440px',
        mx: 'auto',
        px: { xs: 2, md: 4 }, // Стандартні відступи
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center' // Центрування контейнера по горизонталі
      }}
    >
      {children}
    </Box>
  );
};

export default CarListContainer;
