'use client';
import { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';

function decodeJwt(token: string) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(function (c) {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        })
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
}

export default function AdminPage() {
  const [user, setUser] = useState<{ email: string; name: string; role: string } | null>(null);

  useEffect(() => {
    const token = document.cookie.split('; ').find(row => row.startsWith('token='))?.split('=')[1];
    if (token) {
      const decoded: any = decodeJwt(token);
      setUser(decoded);
    }
  }, []);

  return (
    <Box sx={{ p: 4 }}>
      <Typography variant="h4" gutterBottom>Адмін-панель</Typography>
      {user ? (
        <Typography variant="body1">Вітаю, {user.name} ({user.role})</Typography>
      ) : (
        <Typography variant="body1">Завантаження даних користувача...</Typography>
      )}
    </Box>
  );
} 