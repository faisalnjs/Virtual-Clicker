const DEVELOPMENT = new URL(self.location.href).searchParams.get('dev') === '1';
const CACHE_PREFIX = 'virtual-clicker';
const CACHE_VERSION = '__BUILD_CACHE_VERSION__';
const PAGE_CACHE = `${CACHE_PREFIX}-pages-${CACHE_VERSION}`;
const ASSET_CACHE = `${CACHE_PREFIX}-assets-${CACHE_VERSION}`;
const STATIC_DESTINATIONS = new Set(['style', 'script', 'worker', 'image', 'font', 'video', 'audio', 'manifest']);
const PRECACHE_ASSETS = /* __BUILD_PRECACHE_ASSETS__ */[];
const PRECACHE_EXTERNAL = /* __BUILD_PRECACHE_EXTERNAL__ */[];
const PRECACHE_URLS = ['/', '/manifest.webmanifest', '/banner-meta.png', '/favicon.ico', ...PRECACHE_ASSETS];
const PUBLIC_PAGES = new Set(['/', '/index', '/index.html', '/404', '/404.html', '/resetcookies', '/resetcookies.html', '/manifest.webmanifest']);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    if (DEVELOPMENT) {
      await self.skipWaiting();
      return;
    }
    const cache = await caches.open(PAGE_CACHE);
    await cache.addAll(PRECACHE_URLS);
    await Promise.all(PRECACHE_EXTERNAL.map(async url => {
      try {
        const response = await fetch(new Request(url, { mode: 'no-cors', signal: AbortSignal.timeout(10000) }));
        if (response.ok || response.type === 'opaque') await cache.put(url, response);
      } catch { }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    if (DEVELOPMENT) {
      await self.clients.claim();
      return;
    }
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames.map((cacheName) => {
      if (cacheName.startsWith(CACHE_PREFIX) && (cacheName !== PAGE_CACHE) && (cacheName !== ASSET_CACHE)) {
        return caches.delete(cacheName);
      }
      return Promise.resolve();
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (DEVELOPMENT) return;
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) {
    if ((request.mode === 'no-cors') && ['script', 'style'].includes(request.destination) && PRECACHE_EXTERNAL.includes(request.url)) {
      event.respondWith(networkFirstExternal(request));
    }
    return;
  }
  const path = new URL(request.url).pathname;
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    return;
  }
  if (/^\/(admin|ta)(?:\/|$)/i.test(decodedPath)) return;
  if ((request.mode === 'navigate') || (path === '/manifest.webmanifest')) {
    if (PUBLIC_PAGES.has(path)) event.respondWith(networkFirst(request));
    return;
  }
  if (!STATIC_DESTINATIONS.has(request.destination)) return;
  event.respondWith(path.startsWith('/assets/') ? cacheFirst(request) : networkFirst(request, ASSET_CACHE));
});

async function networkFirst(request, cacheName = PAGE_CACHE) {
  const cache = await caches.open(cacheName);
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: cacheName === PAGE_CACHE }) ||
      ((cacheName === PAGE_CACHE && ['/index', '/index.html'].includes(new URL(request.url).pathname)) ? await cache.match('/') : null) ||
      (cacheName !== PAGE_CACHE ? await (await caches.open(PAGE_CACHE)).match(request) : null);
    if (cached) return cached;
    throw error;
  }
  if (response.ok) await cache.put(request, response.clone()).catch(() => { });
  return response;
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request) || await (await caches.open(PAGE_CACHE)).match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => { });
  return response;
}

async function networkFirstExternal(request) {
  const cache = await caches.open(PAGE_CACHE);
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
  if (response.ok || response.type === 'opaque') await cache.put(request, response.clone()).catch(() => { });
  return response;
}
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = clients.find(item => {
      const url = new URL(item.url);
      return url.origin === self.location.origin && ['/', '/index.html'].includes(url.pathname);
    });
    if (client) {
      await client.focus();
      client.postMessage({ type: event.notification.data?.type === 'bugs' ? 'open-bug-reports' : 'open-suggestions' });
    } else {
      await self.clients.openWindow(event.notification.data?.type === 'bugs' ? '/#bug-reports' : '/#suggestions');
    }
  })());
});

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let payload;
    try {
      payload = event.data?.json();
    } catch {
      return;
    }
    if (!['suggestions', 'bugs'].includes(payload?.type)) return;
    const bug = payload.type === 'bugs';
    await self.registration.showNotification(bug ? 'Reply to bug report' : 'Reply to suggestion', {
      body: `Seat ${payload.seatCode}: ${bug ? 'Your bug report has been replied to. Open My Bug Reports to read it.' : 'Your suggestion has been replied to. Open My Suggestions to read it.'}`,
      icon: '/banner-meta.png', badge: '/favicon.ico',
      tag: `${bug ? 'bug-report-replies' : 'suggestion-responses'}-${payload.seatCode}`,
      data: { type: payload.type, url: bug ? '/#bug-reports' : '/#suggestions' },
    });
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(client => client.postMessage({ type: bug ? 'bug-reports-updated' : 'suggestions-updated' }));
  })());
});
