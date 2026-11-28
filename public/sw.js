const CACHE_NAME = 'bot-domicilio-shell-v1';
const SHELL_ASSETS = [
  '/manifest.json',
  '/brand/isotipo.png',
  '/brand/logo.png',
  '/brand/logotipo.png',
  '/brand/icon-192.png',
  '/brand/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Zero-Trust: NEVER cache API routes, auth endpoints, or authenticated dashboard data
  if (
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/dashboard') ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // Only cache static brand assets & manifest; network-first for HTML pages
  if (url.pathname.startsWith('/brand/') || url.pathname === '/manifest.json') {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
  }
});
