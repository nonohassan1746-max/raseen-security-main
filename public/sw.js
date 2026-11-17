// Service Worker for Push Notifications, Live Network-First PWA Sync, and Offline Fallback — رَصِين الأمنية
const CACHE_NAME = 'raseen-command-center-v6';
const STATIC_ASSETS = [
  '/manifest.json?v=2',
  '/pwa-192x192.png?v=2',
  '/pwa-512x512.png?v=2',
  '/pwa-maskable-192x192.png?v=2',
  '/pwa-maskable-512x512.png?v=2',
  '/apple-touch-icon.png?v=2',
  '/favicon.ico?v=2',
];

// Install Event: Precache icons/manifest and activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[SW] Cache addAll skipped for non-static assets:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// Activate Event: Claim all clients immediately and delete stale caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'PURGE_RUNTIME_CACHE') {
    event.waitUntil(
      caches.keys().then((names) => Promise.all(names.map((n) => caches.delete(n))))
    );
  }
});

// Push Event: Triggers when server sends a Push Notification (Even when app is closed / screen locked)
self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = {
        title: 'رَصِين الأمنية',
        body: event.data.text(),
      };
    }
  } else {
    data = {
      title: 'رَصِين الأمنية',
      body: 'يوجد إشعار جديد داخل منظومة رَصِين الأمنية.',
    };
  }

  const rawTitle = data.title || 'رَصِين الأمنية';
  const title = rawTitle.includes('رَصِين') ? rawTitle : `رَصِين الأمنية • ${rawTitle}`;
  const payloadData = data.data || {};
  const tabParam = payloadData.tab || '';
  const recordParam = payloadData.recordId || payloadData.violationId || payloadData.requestId || '';
  const entityParam = payloadData.entityType || '';
  const notifIdParam = payloadData.notificationId || '';

  let targetUrl = data.url || '/';
  if (!data.url && tabParam) {
    const qs = new URLSearchParams();
    qs.set('tab', tabParam);
    if (recordParam) qs.set('recordId', recordParam);
    if (entityParam) qs.set('entityType', entityParam);
    if (notifIdParam) qs.set('notificationId', notifIdParam);
    targetUrl = `/?${qs.toString()}`;
  } else if (!data.url && payloadData.type === 'violation') {
    targetUrl = `/?tab=violation_monitoring&violationId=${encodeURIComponent(payloadData.violationId || '')}`;
  } else if (!data.url && payloadData.type === 'circular') {
    targetUrl = '/?tab=circulars';
  } else if (!data.url && payloadData.type === 'takeover') {
    targetUrl = '/?tab=radar';
  }

  const options = {
    body: data.body || 'تنبيه فوري من منظومة رَصِين للأمن والسلامة',
    icon: data.icon || '/pwa-192x192.png',
    badge: data.badge || '/pwa-192x192.png',
    vibrate: [300, 140, 300, 140, 420],
    dir: 'rtl',
    lang: 'ar',
    silent: false,
    tag: data.tag || `raseen-alert-${Date.now()}`,
    renotify: true,
    requireInteraction: true,
    timestamp: Date.now(),
    data: {
      url: targetUrl,
      timestamp: Date.now(),
      ...payloadData,
    },
    actions: [
      { action: 'open', title: 'عرض الإجراء' },
      { action: 'dismiss', title: 'إغلاق' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Notification Click Event: Focus or Open Application and navigate straight to exact procedure
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') {
    return;
  }

  const targetUrl = event.notification.data?.url || '/';
  const notifData = event.notification.data || {};

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({
            type: 'NOTIFICATION_CLICK',
            data: notifData,
            url: targetUrl,
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// Fetch Event: NEVER cache API/WebSocket routes; Network-First for all HTML/JS/CSS so mobile PWA always stays fresh
self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (
    event.request.method !== 'GET' ||
    url.includes('/api/') ||
    url.includes('/ws/') ||
    !url.startsWith('http')
  ) {
    return;
  }

  // Icons / manifest can safely use cache-first with background refresh
  const isStaticMedia =
    url.endsWith('.png') ||
    url.endsWith('.jpg') ||
    url.endsWith('.ico') ||
    url.endsWith('/manifest.json');

  if (isStaticMedia) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          fetch(event.request)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
              }
            })
            .catch(() => {});
          return cachedResponse;
        }
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const cloned = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, cloned));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // Network-First for index.html, navigations, and app JS/CSS bundles
  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const cloned = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, cloned));
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate' || event.request.headers.get('accept')?.includes('text/html')) {
            return caches.match('/index.html');
          }
          return new Response('', { status: 504 });
        });
      })
  );
});
