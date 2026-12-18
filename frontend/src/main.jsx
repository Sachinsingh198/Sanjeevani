import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App';
import './index.css';
import './experience.css';
import './design-system/buttons.css';
import { initOfflineSyncListeners } from './lib/offlineSyncManager';

initOfflineSyncListeners();

// In development, automatically unregister stale PWA service workers and clear caches
// so browser instantly reflects UI changes without aggressive cache persistence
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      registration.unregister();
    }
  });
  if ('caches' in window) {
    caches.keys().then((names) => {
      for (const name of names) {
        caches.delete(name);
      }
    });
  }
}

const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
if (sentryDsn) {
  import('./lib/monitoring').then(({initializeMonitoring}) => initializeMonitoring(sentryDsn))
    .catch(() => console.warn('Monitoring unavailable'));
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="top-right"
        containerStyle={{ top: 'calc(5.5rem + env(safe-area-inset-top))' }}
        toastOptions={{
          style: {
            borderRadius: '14px',
            background: 'var(--surface)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-elevated)',
            fontFamily: 'var(--font-sans)',
            fontSize: '13px',
            fontWeight: 600,
          },
          success: { iconTheme: { primary: '#123B32', secondary: '#FFFFFF' } },
          error: { iconTheme: { primary: '#B42824', secondary: '#FFFFFF' } },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
);
