import React from 'react';
import { Box, Typography } from '@mui/material';
import { mobileCardStyles, typographyStyles } from './styles';

// Компонент: InfoRow - для переиспользования
export const InfoRow = ({ label, value, color = 'inherit', fontWeight = 'medium' }: {
  label: string;
  value: string | number;
  color?: string;
  fontWeight?: string;
}) => (
  <Box sx={mobileCardStyles.infoRow}>
    <Typography {...typographyStyles.caption}>
      {label}
    </Typography>
    <Typography variant="body2" fontWeight={fontWeight} color={color}>
      {value}
    </Typography>
  </Box>
);

// Компонент: BalanceRow - для відображення балансу з кольоровим індикатором
export const BalanceRow = ({ label, balance }: {
  label: string;
  balance: number;
}) => (
  <Box sx={mobileCardStyles.infoRow}>
    <Typography {...typographyStyles.caption}>
      {label}
    </Typography>
    <Typography 
      variant="body2" 
      sx={balance >= 0 ? typographyStyles.balancePositive : typographyStyles.balanceNegative}
    >
      ${balance.toFixed(2)}
    </Typography>
  </Box>
);

// Компонент: PaymentsSection - для відображення платежів
export const PaymentsSection = ({ children }: {
  children: React.ReactNode;
}) => (
  <Box sx={mobileCardStyles.paymentsSection}>
    <Typography {...typographyStyles.paymentsHeader}>
      Отримання коштів:
    </Typography>
    {children}
  </Box>
);
