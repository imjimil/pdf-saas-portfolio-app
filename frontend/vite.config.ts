/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import vercel from './vercel.json' with { type: 'json' };

// One source of truth: dev and preview send exactly the headers production sends,
// so e2e tests catch CSP / cross-origin-isolation breakage before deploy.
const headers = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));

// Set as middleware rather than `server.headers`/`preview.headers`, which skip 304 responses:
// WebKit then blocks revalidated worker scripts under COEP and engines fail after a reload.
const securityHeaders: Plugin = {
  name: 'cocoon-security-headers',
  configureServer: (s) => void s.middlewares.use((_req, res, next) => (Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v)), next())),
  configurePreviewServer: (s) => void s.middlewares.use((_req, res, next) => (Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v)), next())),
};

export default defineConfig({
  plugins: [react(), tailwindcss(), securityHeaders],
  server: { port: 3000, host: true },
  preview: { port: 4173 },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
