'use client';

import { useEffect } from 'react';

export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if ('serviceWorker' in navigator && typeof window !== 'undefined') {
      navigator.serviceWorker.register('/sw.js').then(
        (registration) => {
          console.log('Service Worker зареєстровано:', registration.scope);
        },
        (error) => {
          console.error('Помилка реєстрації Service Worker:', error);
        }
      );
    }
  }, []);

  return null;
}
