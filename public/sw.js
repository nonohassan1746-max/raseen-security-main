// Service Worker for Push Notifications, Live Network-First PWA Sync, and Offline Fallback — رَصِين الأمنية
const CACHE_NAME = 'raseen-command-center-v9';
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
  const dmPeerParam = payloadData.dmPeerId || '';

  let targetUrl = data.url || '/';
  if (!data.url && tabParam) {
    const qs = new URLSearchParams();
    qs.set('tab', tabParam);
    if (recordParam) qs.set('recordId', recordParam);
    if (entityParam) qs.set('entityType', entityParam);
    if (notifIdParam) qs.set('notificationId', notifIdParam);
    if (dmPeerParam) qs.set('dmPeerId', dmPeerParam);
    targetUrl = `/?${qs.toString()}`;
  } else if (!data.url && payloadData.type === 'violation') {
    targetUrl = `/?tab=violation_monitoring&violationId=${encodeURIComponent(payloadData.violationId || '')}`;
  } else if (!data.url && payloadData.type === 'circular') {
    targetUrl = '/?tab=circulars';
  } else if (!data.url && payloadData.type === 'takeover') {
    targetUrl = '/?tab=radar';
  } else if (!data.url && payloadData.type === 'employee_private_chat' && dmPeerParam) {
    targetUrl = `/?tab=employee_chat&dmPeerId=${encodeURIComponent(dmPeerParam)}`;
  } else if (!data.url && payloadData.type === 'employee_chat') {
    targetUrl = '/?tab=employee_chat';
  }

  const isChatNotif =
    payloadData.type === 'employee_chat' || payloadData.type === 'employee_private_chat';
  const options = {
    body: data.body || 'تنبيه فوري من منظومة رَصِين للأمن والسلامة',
    icon: data.icon || '/pwa-192x192.png',
    badge: data.badge || '/pwa-192x192.png',
    vibrate: isChatNotif ? [200, 90, 200] : [300, 140, 300, 140, 420],
    dir: 'rtl',
    lang: 'ar',
    silent: false,
    tag: data.tag || `raseen-alert-${Date.now()}`,
    renotify: true,
    requireInteraction: !isChatNotif,
    timestamp: Date.now(),
    data: {
      url: targetUrl,
      timestamp: Date.now(),
      ...payloadData,
    },
    actions: [
      { action: 'open', title: isChatNotif ? 'فتح المحادثة' : 'عرض الإجراء' },
      { action: 'dismiss', title: 'إغلاق' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Notification Click Event: Focus or Open Application and navigate straight to exact procedure/chat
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

// Fetch Event: NEVER intercept API, WebSocket, Vite dev modules, or immutable /assets/ bundles
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  let parsedUrl;
  try {
    parsedUrl = new URL(event.request.url);
  } catch {
    return;
  }

  if (parsedUrl.origin !== self.location.origin) {
    return;
  }

  const p = parsedUrl.pathname;
  if (
    p.startsWith('/api/') ||
    p.startsWith('/ws/') ||
    p.startsWith('/assets/') ||
    p.startsWith('/@vite/') ||
    p.startsWith('/@react-refresh') ||
    p.startsWith('/@fs/') ||
    p.startsWith('/@id/') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/')
  ) {
    return;
  }

  // Icons / manifest can safely use cache-first with background refresh
  const isStaticMedia =
    p.endsWith('.png') ||
    p.endsWith('.jpg') ||
    p.endsWith('.jpeg') ||
    p.endsWith('.ico') ||
    p === '/manifest.json';

  if (isStaticMedia) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          fetch(event.request)
            .then((networkResponse) => {
              const ct = (networkResponse.headers.get('content-type') || '').toLowerCase();
              if (networkResponse && networkResponse.status === 200 && !ct.includes('text/html')) {
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
              }
            })
            .catch(() => {});
          return cachedResponse;
        }
        return fetch(event.request).then((networkResponse) => {
          const ct = (networkResponse.headers.get('content-type') || '').toLowerCase();
          if (networkResponse && networkResponse.status === 200 && !ct.includes('text/html')) {
            const cloned = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, cloned));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // Network-First ONLY for navigation / HTML documents so app never serves stale JS/HTML
  const isNavigation =
    event.request.mode === 'navigate' ||
    (event.request.headers.get('accept') || '').includes('text/html');

  if (!isNavigation) {
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then((networkResponse) => {
        const ct = (networkResponse.headers.get('content-type') || '').toLowerCase();
        if (networkResponse && networkResponse.status === 200 && ct.includes('text/html')) {
          const cloned = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, cloned));
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request).then((cached) => {
          if (cached) return cached;
          return caches.match('/index.html').then((fallback) => {
            if (fallback) return fallback;
            return new Response(
              '<!doctype html><html lang="ar" dir="rtl"><body style="background:#051424;color:#fff;font-family:sans-serif;text-align:center;padding:40px"><h2>تعذر الاتصال بالخادم حالياً</h2><p>يرجى التحقق من اتصال الإنترنت ثم إعادة تحميل الصفحة.</p><button onclick="location.reload()" style="padding:10px 20px;border-radius:8px;background:#0891b2;color:#fff;border:none;cursor:pointer">إعادة المحاولة</button></body></html>',
              { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            );
          });
        });
      })
  );
});
