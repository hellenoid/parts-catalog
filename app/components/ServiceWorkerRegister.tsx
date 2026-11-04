'use client';

import { useEffect } from 'react';

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      // Register service worker only in production
      if (process.env.NODE_ENV === 'production') {
        navigator.serviceWorker.register('/sw.js').then(
          (registration) => {
            console.log('Service Worker registered:', registration);
          },
          (error) => {
            console.error('Service Worker registration failed:', error);
          }
        );
      } else {
        console.log('Service Worker skipped in development mode');
      }
    }
  }, []);

  return null;
}
