const CACHE_NAME = 'chiro-fresh-v1';

const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/pages/products.html',
  '/pages/product-details.html',
  '/pages/cart.html',
  '/pages/checkout.html',
  '/pages/login.html',
  '/pages/register.html',
  '/pages/customer-dashboard.html',
  '/pages/farmer-dashboard.html',
  '/pages/delivery-dashboard.html',
  '/pages/admin-dashboard.html',
  '/css/style.css',
  '/css/components.css',
  '/css/dashboard.css',
  '/css/responsive.css',
  '/js/config.js',
  '/js/supabase.js',
  '/js/utils.js',
  '/js/offline-db.js',
  '/js/translations.js',
  '/js/notifications.js',
  '/js/auth.js',
  '/js/products.js',
  '/js/cart.js',
  '/js/orders.js',
  '/js/delivery.js',
  '/js/payments.js',
  '/js/app.js',
  '/locales/en.json',
  '/locales/om.json',
  '/locales/am.json',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/icon.svg',
  '/assets/images/products/default-produce.svg',
  '/assets/images/products/potato.svg',
  '/assets/images/products/tomato.svg',
  '/assets/images/products/onion.svg',
  '/assets/images/products/banana.svg',
  '/assets/images/products/cabbage.svg',
  '/assets/images/products/carrot.svg',
  '/assets/images/products/green-pepper.svg',
  '/assets/images/products/garlic.svg',
  '/assets/images/products/mango.svg',
  '/assets/images/products/avocado.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Security: Never cache API endpoints, payment verification, or Supabase authenticated endpoints
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('api.chapa.co')
  ) {
    return;
  }

  // HTML navigation: Network-first with cached page fallback, then offline.html
  if (request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request, { ignoreSearch: true });
          return cached || caches.match('/offline.html');
        })
    );
    return;
  }

  // Static assets: Cache-first with background refresh
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
