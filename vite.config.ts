import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  test: {
    // The crypto engine is plain TypeScript and is tested directly in Node,
    // which provides the same Web Crypto API as the browser.
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    testTimeout: 30_000
  }
});
