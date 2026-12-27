import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Die Bibliothek bringt eine zweite, größere WebAssembly-Laufzeit mit (27 MB). Die App lädt
// stattdessen die schlanke Variante aus public/ort, die überzählige Datei fliegt aus dem Build.
const dropUnusedWasm = {
  name: 'drop-unused-wasm',
  generateBundle(_: unknown, bundle: Record<string, unknown>) {
    for (const file of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(file)) delete bundle[file];
  },
};

// Relative Basis, damit die App auch in einem Unterordner läuft (z. B. GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [
    preact(),
    dropUnusedWasm,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Steinfinder',
        short_name: 'Steinfinder',
        description: 'Gesteine und Minerale im Gelände bestimmen, auch ohne Netz.',
        lang: 'de',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4eedf',
        theme_color: '#2a1e11',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App-Hülle und Datenbank sofort; Modell und Referenzbilder erst auf Wunsch (siehe Offline-Seite).
        globPatterns: ['**/*.{js,css,html,svg,png,json,bin,woff2}'],
        globIgnores: ['models/**', 'ort/**', 'refs/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/(models|ort)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'sf-modell', expiration: { maxEntries: 20 } },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/refs\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'sf-referenzbilder', expiration: { maxEntries: 1500 } },
          },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
