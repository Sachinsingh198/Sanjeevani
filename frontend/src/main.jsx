import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import * as Sentry from '@sentry/react';
import App from './App';
import './index.css';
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
  Sentry.init({
    dsn: sentryDsn,
    integrations: [
      Sentry.browserTracingIntegration(),
    ],
    tracesSampleRate: 0.1,
    beforeSend(event) {
      // Scrub PII: user details, phone numbers, patient names
      if (event.user) {
        delete event.user.ip_address;
        delete event.user.email;
        delete event.user.username;
        if (event.user.id) event.user.id = '[SCRUBBED]';
      }

      // Scrub breadcrumbs data
      if (event.breadcrumbs) {
        event.breadcrumbs.forEach((crumb) => {
          if (crumb.data && typeof crumb.data === 'object') {
            ['phone', 'name', 'patient_name', 'otp', 'password', 'token', 'authorization'].forEach((key) => {
              if (crumb.data[key]) crumb.data[key] = '[SCRUBBED]';
            });
          }
        });
      }

      // Regex scrub 10-digit Indian phone numbers from event message
      if (typeof event.message === 'string') {
        event.message = event.message.replace(/\b[6-9]\d{9}\b/g, '[SCRUBBED_PHONE]');
      }

      return event;
    },
  });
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
