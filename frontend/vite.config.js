import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const enablePwa = mode === 'production' && env.VITE_ENABLE_PWA !== 'false';

  const plugins = [
    react(),
    tailwindcss(),
  ];

  if (enablePwa) {
    plugins.push(
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'pwa-192x192.svg', 'pwa-512x512.svg'],
        manifest: {
          name: 'Sanjeevani — AI Health Assistant',
          short_name: 'Sanjeevani',
          description: 'Bilingual AI Health Assistant for Rural India',
          theme_color: '#164E41',
          background_color: '#F8F7F2',
          display: 'standalone',
          icons: [
            {
              src: '/pwa-192x192.svg',
              sizes: '192x192',
              type: 'image/svg+xml',
              purpose: 'any maskable',
            },
            {
              src: '/pwa-512x512.svg',
              sizes: '512x512',
              type: 'image/svg+xml',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-notifications.js'],
          globIgnores: ['**/wasm/**', '**/models/**'],
          runtimeCaching: [
            {
              // NEVER cache chat, auth, or sensitive API endpoints
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/chat') ||
                url.pathname.startsWith('/auth') ||
                url.pathname.startsWith('/admin') ||
                url.pathname.startsWith('/voice') ||
                url.pathname.startsWith('/screen') ||
                url.pathname.startsWith('/notifications') ||
                url.pathname.startsWith('/companion'),
              handler: 'NetworkOnly',
            },
            {
              // Static assets (CSS, JS, fonts, images)
              urlPattern: ({ request }) =>
                request.destination === 'style' ||
                request.destination === 'script' ||
                request.destination === 'image' ||
                request.destination === 'font',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'sanjeevani-static-assets',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 30 * 24 * 60 * 60, // 30 Days
                },
              },
            },
          ],
        },
      })
    );
  }

  const spaBackendProxy = () => ({
    target: 'http://localhost:8000',
    bypass(req) {
      if (req.headers.accept && req.headers.accept.includes('text/html')) {
        return '/index.html';
      }
    },
  });

  const proxyConfig = {
    '/companion': spaBackendProxy(),
    '/screen': spaBackendProxy(),
    '/auth': spaBackendProxy(),
    '/chat': spaBackendProxy(),
    '/admin': spaBackendProxy(),
    '/reports': spaBackendProxy(),
    '/voice': spaBackendProxy(),
    '/notifications': spaBackendProxy(),
    '/activity': spaBackendProxy(),
    '/api': {
      target: 'http://localhost:8000',
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  };

  return {
    plugins,
    server: {
      proxy: proxyConfig,
    },
    preview: {
      proxy: proxyConfig,
    },
  };
});