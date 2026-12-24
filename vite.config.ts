import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'PortalReady — Photo, Signature & PDF Resizer',
        short_name: 'PortalReady',
        description:
          '100% local, privacy-first photo, signature, and PDF resizer for exam, job, and visa portals.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        theme_color: '#ffffff',
        background_color: '#f8fafc',
        categories: ['utilities', 'productivity'],
        icons: [
          {
            src: '/icons/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache app shell, React chunks, pdfjs worker, pdf-lib, and jszip.
        // Keep optional heavy WASM decoders (HEIC 3.2 MB & Ghostscript 16.5 MB raw / ~11 MB gzip)
        // in CacheFirst runtime caches so initial install stays fast while working offline after first use.
        globPatterns: [
          '**/*.{js,mjs,css,html,ico,png,svg,webp,woff2}',
          // Small pdf.js scan decoders (JBIG2/fax and JPEG 2000), needed offline
          '**/{jbig2,openjpeg}-*.wasm',
        ],
        globIgnores: ['**/heic-to-*.js', '**/wghostscript*.wasm', '**/wghostscript*.js'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [
          /^\/assets\//,
          /^\/icons\//,
          /^\/sw\.js$/,
          /^\/workbox-.*\.js$/,
          /^\/manifest\.webmanifest$/,
          /^\/favicon\.ico$/,
          /^\/icon\.svg$/,
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: /\/assets\/heic-to-.*\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'heic-decoder-cache',
              expiration: {
                maxEntries: 2,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /\/assets\/wghostscript.*\.(?:wasm|js)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ghostscript-wasm-cache',
              expiration: {
                maxEntries: 4,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/pdfjs-dist')) return 'pdfjs';
          if (id.includes('node_modules/pdf-lib')) return 'pdflib';
          if (id.includes('node_modules/react-easy-crop')) return 'cropper';
          return undefined;
        },
      },
    },
  },
  worker: {
    format: 'es',
  },
});
