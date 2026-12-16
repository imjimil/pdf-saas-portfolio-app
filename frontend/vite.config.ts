/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import vercel from './vercel.json' with { type: 'json' };

// One source of truth: dev and preview send exactly the headers production sends,
// so e2e tests catch CSP / cross-origin-isolation breakage before deploy.
const headers = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 3000, host: true, headers },
  preview: { port: 4173, headers },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
