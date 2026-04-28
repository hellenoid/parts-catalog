'use client';

import { useEffect } from 'react';

export default function CategoriesRedirect() {
  useEffect(() => {
    // Редирект на канонічну сторінку підгруп
    window.location.href = '/admin/subgroups';
  }, []);

  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'center', 
      alignItems: 'center', 
      height: '100vh',
      flexDirection: 'column',
      gap: '20px'
    }}>
      <h2>Перенаправлення...</h2>
      <p>Сторінку підгруп переміщено на новий адрес</p>
      <p>Якщо вас не перенаправлено автоматично, 
        <a href="/admin/subgroups" style={{ color: '#1976d2', textDecoration: 'underline' }}>
          натисніть тут
        </a>
      </p>
    </div>
  );
}
