// Service Worker for Push Notifications, Background Sync, and PWA Offline Support — رَصِين الأمنية
const CACHE_NAME = 'raseen-command-center-v3';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
];

// Install Event: Cache essential assets and activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[SW] Cache addAll skipped for non-static assets:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// Activate Event: Claim all clients immediately and remove old caches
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

// Fetch Event: Cache-first for offline PWA static assets, always network for API
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.url.includes('/api/')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
          }
        }).catch(() => {});
        return cachedResponse;
      }
      return fetch(event.request).catch(() => {
        if (event.request.headers.get('accept')?.includes('text/html')) {
          return caches.match('/index.html');
        }
      });
    })
  );
});
