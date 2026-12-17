/// <reference types="vitest/config" />
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import vercel from './vercel.json' with { type: 'json' };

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
  name: 'cocoon-security-headers',
  configureServer: (s) => void s.middlewares.use(apply),
  configurePreviewServer: (s) => void s.middlewares.use(apply),
};

export default defineConfig({
  plugins: [react(), tailwindcss(), securityHeaders],
  server: { port: 3000, host: true },
  preview: { port: 4173 },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false, rollupOptions: { input: { main: 'index.html', office: 'office-host.html' } } },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
