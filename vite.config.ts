/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** "https://api.example.dev/some/path" → "https://api.example.dev" (CSP needs an origin). */
function originOf(url: string): string {
  return /^https?:\/\/[^/]+/.exec(url)?.[0] ?? '';
}

/**
 * Adds a Content-Security-Policy <meta> to the production index.html (SPEC §9): code, styles and
 * the pdf.js worker may only come from our own origin, and fetch() may only reach our origin and
 * the Worker API. Build only: the dev server needs inline scripts and styles for hot reload.
 */
function contentSecurityPolicy(apiUrl: string): Plugin {
  const policy = [
    "default-src 'self'",
    `connect-src 'self' ${originOf(apiUrl)}`.trim(),
    "worker-src 'self' blob:",
    "img-src 'self' data:",
    "style-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');

  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig(({ mode }) => {
  // VITE_API_URL comes from .env.local locally and from the repo variable in CI.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    // GitHub Pages serves the app from /<repo-name>/, so this must equal the repo name.
    base: '/pdf-insight/',
    plugins: [react(), contentSecurityPolicy(env.VITE_API_URL ?? '')],
    build: { target: 'es2022' },
    test: {
      include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
    },
  };
});
