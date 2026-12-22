// ===========================================================================
// Topnet Solutions Academy — Service Worker
// Installable app shell: offline page, cached static assets and images, and
// the public pages last seen. Signed-in pages and API responses are never
// cached: they are private, and a shared phone must not show them offline.
// ===========================================================================

// v3: only public pages are cached, offline page, bounded image cache
// (activate deletes the v2 caches, which could hold signed-in pages)
const VERSION = 'v3';
const PAGE_CACHE = `topnet-pages-${VERSION}`;
const STATIC_CACHE = `topnet-static-${VERSION}`;
const IMAGE_CACHE = `topnet-images-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const MAX_IMAGES = 120;
const MAX_PAGES = 40;

const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.json',
  '/logo-topnet.jpg',
  '/icon-192.png',
];

// Pages anyone can see: safe to keep for offline reading
const PUBLIC_PAGES = [
  /^\/$/,
  /^\/catalog(\/|$)/,
  /^\/category\//,
  /^\/paths(\/|$)/,
  /^\/skills\/?$/,
  /^\/search\/?$/,
  /^\/shop(\/|$)/,
  /^\/verify\//,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const current = [PAGE_CACHE, STATIC_CACHE, IMAGE_CACHE];
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => !current.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// The page can ask for an immediate update ("SKIP_WAITING")
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API responses are private (cart, orders, account, progress)
  if (url.pathname.startsWith('/api/')) return;

  // Next.js build files never change once published
  if (url.pathname.startsWith('/_next/static/') || request.destination === 'font') {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  if (request.destination === 'image' || url.pathname.startsWith('/_next/image') ||
      /\.(png|jpe?g|gif|webp|avif|svg|ico)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request, IMAGE_CACHE, MAX_IMAGES));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(navigation(request, url));
  }
  // Everything else (RSC payloads, scripts outside _next/static) goes to the network
});

async function cacheFirst(request, cacheName, maxEntries) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      await cache.put(request, response.clone());
      if (maxEntries) trim(cacheName, maxEntries);
    }
    return response;
  } catch {
    return new Response('', { status: 503, statusText: 'Offline' });
  }
}

// Network first; public pages are kept for offline use, others fall back to
// the offline page
async function navigation(request, url) {
  const isPublic = PUBLIC_PAGES.some((re) => re.test(url.pathname));
  try {
    const response = await fetch(request);
    // A redirect (signed-in visitor sent from / to /dashboard) is never kept
    if (isPublic && response.ok && response.type === 'basic' && !response.redirected) {
      const cache = await caches.open(PAGE_CACHE);
      await cache.put(url.pathname + url.search, response.clone());
      trim(PAGE_CACHE, MAX_PAGES);
    }
    return response;
  } catch {
    if (isPublic) {
      const cached = await caches.match(url.pathname + url.search, { cacheName: PAGE_CACHE });
      if (cached) return cached;
    }
    return (await caches.match(OFFLINE_URL)) || new Response('Hors connexion', { status: 503 });
  }
}

// Keeps a cache under maxEntries, oldest first
async function trim(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - maxEntries; i++) await cache.delete(keys[i]);
}
