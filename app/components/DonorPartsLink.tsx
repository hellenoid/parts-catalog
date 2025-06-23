'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Box, Chip, Button, CircularProgress } from '@mui/material';

interface DonorPartsLinkProps {
  donorNumber: string;
}

function getPartNoun(count: number): string {
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;

  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
    return 'запчастин';
  }
  if (lastDigit === 1) {
    return 'запчастина';
  }
  if (lastDigit >= 2 && lastDigit <= 4) {
    return 'запчастини';
  }
  return 'запчастин';
}

const DonorPartsLink: React.FC<DonorPartsLinkProps> = ({ donorNumber }) => {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!donorNumber) return;

    setLoading(true);
    fetch(`/api/parts/count?donorNumber=${donorNumber}`)
      .then(res => res.json())
      .then(data => {
        setCount(data.count);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [donorNumber]);

  if (loading) {
    return <CircularProgress size={20} />;
  }

  if (count === null || count === 0) {
    return null; // або можна показувати "Запчастин не знайдено"
  }

  const noun = getPartNoun(count);

  return (
    <Link href={`/catalog?donorNumber=${donorNumber}`} passHref style={{ textDecoration: 'none' }}>
      <Chip 
        label={`${count} ${noun}`} 
        color="primary" 
        variant="filled" 
        clickable
      />
    </Link>
  );
};

export default DonorPartsLink; 