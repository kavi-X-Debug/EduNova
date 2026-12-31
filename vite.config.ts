import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { META_CSP, SECURITY_HEADERS } from './security-headers.ts';

/** Puts the policy in the built page itself, so it applies even on hosts that cannot send headers. Not in dev (HMR needs inline scripts). */
const cspMeta = (): Plugin => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: META_CSP }, injectTo: 'head-prepend' },
  ],
});

/** Nova's server (npm run server). The visitor's address is passed on for its rate limit. */
const proxy = { '/api': { target: 'http://127.0.0.1:8787', xfwd: true } };

export default defineConfig({
  plugins: [react(), cspMeta()],
  build: { sourcemap: false },
  server: { proxy },
  preview: { headers: SECURITY_HEADERS, proxy },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'supabase/tests/*.test.ts', 'server/tests/*.test.ts'] },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
