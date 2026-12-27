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
        includeAssets: [
          'favicon.svg',
          'uttarakhand-elevation.bin',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'pwa-192x192.svg',
          'pwa-512x512.svg',
        ],
        manifest: {
          name: 'Sanjeevani — AI Health Assistant',
          short_name: 'Sanjeevani',
          description: 'Bilingual AI Health Assistant for Rural India',
          theme_color: '#164E41',
          background_color: '#F8F7F2',
          display: 'standalone',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-192x192.svg',
              sizes: '192x192',
              type: 'image/svg+xml',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.svg',
              sizes: '512x512',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-notifications.js'],
          // Migrate away from older precaches that may contain HTML under script URLs.
          cacheId: 'sanjeevani',
          cleanupOutdatedCaches: true,
          // Let online navigations load the current deployment, including at "/".
          directoryIndex: null,
          navigateFallback: null,
          globIgnores: ['**/wasm/**', '**/models/**', '**/videos/**'],
          runtimeCaching: [
            {
              urlPattern: ({ request, url, sameOrigin }) =>
                sameOrigin && request.mode === 'navigate' &&
                !url.pathname.startsWith('/assets/') && !url.pathname.includes('.'),
              handler: 'NetworkOnly',
              options: {
                precacheFallback: { fallbackURL: 'index.html' },
              },
            },
            {
              // NEVER cache chat, auth, or sensitive API endpoints
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/community') ||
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
              // Vite scripts and styles belong only in the build's precache.
              urlPattern: ({ request }) =>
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

  return {
    plugins,
    server: {
      proxy: {
        '/community': 'http://localhost:8000',
        '/companion': 'http://localhost:8000',
        '/screen': 'http://localhost:8000',
        '/auth': 'http://localhost:8000',
        '/chat': 'http://localhost:8000',
        '^/admin/': 'http://localhost:8000',
        '/reports': 'http://localhost:8000',
        '/voice': 'http://localhost:8000',
        '/notifications': 'http://localhost:8000',
        '/activity': 'http://localhost:8000',
        '/api': {
          target: 'http://localhost:8000',
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});
