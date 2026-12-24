import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { licensesPlugin } from './scripts/licenses-plugin.mjs';
import { siteFilesPlugin } from './scripts/site-files-plugin.mjs';
import { BRAND } from './src/config/brand.ts';
import { PORTAL_PRESETS } from './src/data/presets.ts';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    licensesPlugin({ sourceCodeUrl: BRAND.sourceCodeUrl }),
    siteFilesPlugin({ siteUrl: BRAND.siteUrl, presetIds: PORTAL_PRESETS.map((p) => p.id) }),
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
          'third-party-licenses.txt',
        ],
        globIgnores: ['404.html', 'icons/share-card.png', '**/heic-to-*.js', '**/wghostscript*.wasm', '**/wghostscript*.js'],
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
          /^\/third-party-licenses\.txt$/,
          /^\/(robots\.txt|sitemap\.xml)$/,
        ],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: /\/assets\/heic-to-.*\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'heic-decoder-cache',
              // No age limit: file names change with their content, and an expired
              // engine would stop working offline
              expiration: { maxEntries: 2 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /\/assets\/wghostscript.*\.(?:wasm|js)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ghostscript-wasm-cache',
              expiration: { maxEntries: 4 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    // Oldest browsers that understand the app's CSS
    target: ['chrome99', 'edge99', 'firefox97', 'safari15.4'],
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('src/lib/pdfPolyfills.ts')) return 'pdfjs';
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
