/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages serves the app from /<repo-name>/, so this must equal the repo name.
  base: '/pdf-insight/',
  plugins: [react()],
  build: { target: 'es2022' },
  test: {
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
    // Step 1 has no tests yet; Step 2 adds the first ones.
    passWithNoTests: true,
  },
});
