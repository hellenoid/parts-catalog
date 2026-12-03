const CACHE_NAME = 'catalog-at-v3';
const STATIC_ASSETS = [
  '/manifest.webmanifest',
  '/icon-192x192.png',
  '/icon-512x512.png',
  '/favicon.ico',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Пропускаємо не-GET запити без втручання
  if (request.method !== 'GET') {
    return;
  }

  // API запити завжди з мережі
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request));
    return;
  }

  // Кешуємо лише імутабельні статики: /_next/static (хешовані чанки),
  // іконки та manifest. HTML-сторінки НЕ кешуємо — інакше після деплою
  // користувачі отримують застарілий HTML з посиланнями на видалені чанки.
  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    STATIC_ASSETS.includes(url.pathname);

  if (!isStaticAsset) {
    // Все інше (HTML, навігація, динамічні ресурси) — напряму з мережі
    event.respondWith(fetch(request));
    return;
  }

  // Cache First для статики з фоновим оновленням
  event.respondWith(
    caches.match(request).then((response) => {
      if (response) {
        fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, networkResponse);
            });
          }
        }).catch(() => {
          // Ігноруємо помилки мережі при оновленні кешу
        });
        return response;
      }
      return fetch(request).then((networkResponse) => {
        if (networkResponse && networkResponse.ok) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseToCache);
          });
        }
        return networkResponse;
      });
    })
  );
});
