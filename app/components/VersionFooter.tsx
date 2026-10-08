'use client';

import React from 'react';
import { Box } from '@mui/material';
import VersionInfo from './VersionInfo';

const VersionFooter: React.FC = () => {
  return (
    <Box
      component="footer"
      sx={{
        position: 'fixed',
        bottom: 0,
        right: 0,
        left: 0,
        height: 32,
        backgroundColor: 'background.paper',
        borderTop: '1px solid',
        borderColor: 'divider',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        px: 2,
        zIndex: 1000
      }}
    >
      <VersionInfo variant="caption" color="text.secondary" />
    </Box>
  );
};

export default VersionFooter;
