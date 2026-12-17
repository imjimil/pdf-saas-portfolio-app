/// <reference types="vitest/config" />
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import vercel from './vercel.json' with { type: 'json' };
import { fileHandlerAccept } from './src/formats/openable.ts';

// One source of truth: dev and preview send exactly the headers production sends, per path,
// so e2e tests catch CSP / cross-origin-isolation breakage before deploy.
// Vercel `source` patterns used here are plain regex groups, so anchoring them gives the same match.
const rules = vercel.headers.map((r) => ({ re: new RegExp(`^${r.source}$`), headers: r.headers }));
const apply: Connect.NextHandleFunction = (req, res, next) => {
  const path = (req.url ?? '/').split('?')[0];
  for (const r of rules) if (r.re.test(path)) for (const h of r.headers) res.setHeader(h.key, h.value);
  next();
};

// Set as middleware rather than `server.headers`/`preview.headers`, which skip 304 responses:
// WebKit then blocks revalidated worker scripts under COEP and engines fail after a reload.
const securityHeaders: Plugin = {
  name: 'burrow-security-headers',
  configureServer: (s) => void s.middlewares.use(apply),
  configurePreviewServer: (s) => void s.middlewares.use(apply),
};

// Hashed or versioned files never change, so cache-first is safe. Engines stay cached for offline use.
const engines = { handler: 'CacheFirst' as const, options: { cacheName: 'cocoon-engines', cacheableResponse: { statuses: [200] } } };

const pwa = VitePWA({
  registerType: 'prompt',
  includeAssets: ['favicon.svg', 'theme.js', 'engines.json'],
  manifest: {
    name: 'Burrow',
    short_name: 'Burrow',
    description: 'Turn any file into the one you need. It never leaves your device.',
    theme_color: '#3B1238',
    background_color: '#F7F6FA',
    display: 'standalone',
    scope: '/',
    start_url: '/',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // "Open with Burrow" from the OS; an open window takes the file instead of starting a second one.
    file_handlers: [{ action: '/', accept: fileHandlerAccept() }],
    launch_handler: { client_mode: 'navigate-existing' },
    share_target: { action: '/share', method: 'POST', enctype: 'multipart/form-data', params: { files: [{ name: 'files', accept: ['*/*'] }] } },
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,woff2,svg,png,json}'],
    // Office and pandoc parts (tens of MB) live in the engine loader's own cache (src/convert/assets.ts).
    globIgnores: ['wasm/**', 'pdfjs/**', 'share-target.js'],
    importScripts: ['/share-target.js'],
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/(wasm|pdfjs|assets)\//, /^\/office-host\.html/],
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      { urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'), ...engines },
      { urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/pdfjs/'), ...engines },
      { urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/wasm\/.+\.js$/.test(url.pathname), ...engines },
    ],
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), securityHeaders, pwa],
  server: { port: 3000, host: true },
  preview: { port: 4173 },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false, rollupOptions: { input: { main: 'index.html', office: 'office-host.html' } } },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
