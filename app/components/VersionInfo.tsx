'use client';

import React, { useState, useEffect } from 'react';
import { Box, Typography, Chip, Tooltip, CircularProgress } from '@mui/material';
import { formatDate, formatDateTime } from '../lib/date-utils';

interface VersionInfoProps {
  showCommitHash?: boolean;
  showBuildTime?: boolean;
  variant?: 'body1' | 'body2' | 'caption';
  color?: 'primary' | 'secondary' | 'text.secondary';
}

const VersionInfo: React.FC<VersionInfoProps> = ({ 
  showCommitHash = false, 
  showBuildTime = false,
  variant = 'body2',
  color = 'text.secondary'
}) => {
  const [versionInfo, setVersionInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchVersionInfo = async () => {
      try {
        const response = await fetch('/api/version');
        if (response.ok) {
          const data = await response.json();
          setVersionInfo(data);
        }
      } catch (error) {
      } finally {
        setLoading(false);
      }
    };

    fetchVersionInfo();
  }, []);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <CircularProgress size={16} />
        <Typography variant={variant} color={color}>
          Завантаження...
        </Typography>
      </Box>
    );
  }

  if (!versionInfo) {
    return null;
  }

  return (
    <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
      <Typography variant={variant} color={color}>
        v{versionInfo.version}
      </Typography>
      
      {showCommitHash && versionInfo.commitHash && (
        <Tooltip title={`Коміт: ${versionInfo.commitHash}`}>
          <Chip 
            label={versionInfo.commitHash} 
            size="small" 
            variant="outlined"
            sx={{ fontSize: '0.7rem', height: '20px' }}
          />
        </Tooltip>
      )}
      
      {showBuildTime && versionInfo.buildTime && (
        <Tooltip title={`Час збірки: ${formatDateTime(versionInfo.buildTime)}`}>
          <Typography variant="caption" color={color}>
            {formatDate(versionInfo.buildTime)}
          </Typography>
        </Tooltip>
      )}
    </Box>
  );
};

export default VersionInfo;
