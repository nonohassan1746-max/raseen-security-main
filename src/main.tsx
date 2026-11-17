import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installFetchSessionInterceptor } from './utils/fetchSessionInterceptor';
import { installClientErrorTracker } from './utils/clientErrorTracker';

installFetchSessionInterceptor();
installClientErrorTracker();

// Google Maps Platform Demo/Starter Key Runtime Quota & Auth Listeners
if (typeof window !== 'undefined') {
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

createRoot(document.getElementById('root')!).render(<App />);

