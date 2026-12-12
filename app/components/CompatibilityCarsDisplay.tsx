'use client';

import React, { useEffect, useState } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import {
  CompatibleCarGroup,
  CompatibleCarRow,
  extractNonTableHtml,
  groupCompatibleCars,
  parseCompatibleCarsFromHTML,
  splitEngineVariants,
} from '../lib/compatible-cars';

interface CompatibilityCarsDisplayProps {
  html: string;
}

const CompatibilityCarsDisplay: React.FC<CompatibilityCarsDisplayProps> = ({ html }) => {
  const [cars, setCars] = useState<CompatibleCarRow[]>([]);
  const [extraHtml, setExtraHtml] = useState('');
  const [groups, setGroups] = useState<CompatibleCarGroup[]>([]);

  useEffect(() => {
    const parsedCars = parseCompatibleCarsFromHTML(html);
    setCars(parsedCars);
    setGroups(groupCompatibleCars(parsedCars));
    setExtraHtml(extractNonTableHtml(html));
  }, [html]);

  if (cars.length === 0) {
    if (!extraHtml) {
      return (
        <Typography variant="body2" color="text.secondary">
          Опис відсутній
        </Typography>
      );
    }

    return (
      <Box
        sx={{
          mt: 1,
          '& p': { m: 0, mb: 1, fontSize: '0.875rem', lineHeight: 1.5 },
        }}
        dangerouslySetInnerHTML={{ __html: extraHtml }}
      />
    );
  }

  const showGroupHeaders = groups.length > 1;

  return (
    <Stack spacing={2} sx={{ mt: 1 }}>
      {extraHtml && (
        <Box
          sx={{
            '& p': { m: 0, mb: 1, fontSize: '0.875rem', lineHeight: 1.5 },
          }}
          dangerouslySetInnerHTML={{ __html: extraHtml }}
        />
      )}

      {groups.map((group) => (
        <Box key={`${group.make}-${group.model}`}>
          {showGroupHeaders && (
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
              {group.make} {group.model}
            </Typography>
          )}

          <Stack spacing={1}>
            {group.entries.map((entry, index) => (
              <Box
                key={`${entry.year}-${entry.trim}-${index}`}
                sx={{
                  p: 1.5,
                  bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'action.hover' : 'grey.50'),
                  borderRadius: 1,
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mb: entry.engine ? 0.75 : 0 }}>
                  {entry.year.split(',').map((year, yearIndex) => (
                    <Chip
                      key={`${entry.year}-${yearIndex}`}
                      label={year.trim()}
                      size="small"
                      color="primary"
                      variant="outlined"
                    />
                  ))}
                  {!showGroupHeaders && (
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {entry.make} {entry.model}
                    </Typography>
                  )}
                  {entry.trim && entry.trim !== '-' && (
                    <Typography variant="caption" color="text.secondary">
                      {entry.trim}
                    </Typography>
                  )}
                </Box>

                {entry.engine && (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {splitEngineVariants(entry.engine).map((engine) => (
                      <Chip
                        key={`${entry.year}-${engine}`}
                        label={engine}
                        size="small"
                        variant="outlined"
                        sx={{ height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 } }}
                      />
                    ))}
                  </Box>
                )}
              </Box>
            ))}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
};

export default CompatibilityCarsDisplay;
