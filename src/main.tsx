import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { installFetchSessionInterceptor } from './utils/fetchSessionInterceptor';
import { installClientErrorTracker } from './utils/clientErrorTracker';

installFetchSessionInterceptor();
installClientErrorTracker();

function triggerStaleAssetRecovery() {
  if (typeof window === 'undefined') return;
  try {
    const lastRecovery = Number(sessionStorage.getItem('raseen_chunk_recovery_at') || '0');
    if (Date.now() - lastRecovery < 20000) return;
    sessionStorage.setItem('raseen_chunk_recovery_at', String(Date.now()));
  } catch {
    // ignore storage access issues
  }
  if (typeof window.caches !== 'undefined') {
    window.caches
      .keys()
      .then((names) => Promise.all(names.map((n) => window.caches.delete(n))))
      .finally(() => window.location.reload());
  } else {
    window.location.reload();
  }
}

// Google Maps Platform Demo/Starter Key Runtime Quota & Auth Listeners & Stale Chunk Recovery
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    triggerStaleAssetRecovery();
  });

  window.addEventListener(
    'error',
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
        const src = (target as HTMLScriptElement).src || (target as HTMLLinkElement).href || '';
        if (src.includes('/assets/')) {
          triggerStaleAssetRecovery();
        }
      }
    },
    true
  );

  (window as any).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    origConsoleError.apply(console, args);
    const msg = args.map((a) => String(a)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };
}

// Proactive Service Worker Registration for Web Push and Seamless Same-URL Updates
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        console.log('[ServiceWorker] Registered with scope:', reg.scope);

        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }

        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              newWorker.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });

        let lastUpdateCheck = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && Date.now() - lastUpdateCheck > 300000) {
            lastUpdateCheck = Date.now();
            reg.update().catch(() => {});
          }
        });
      })
      .catch((err) => {
        console.warn('[ServiceWorker] Registration error:', err);
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

