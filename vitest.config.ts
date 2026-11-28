import { defineConfig } from 'vitest/config';

// The crypto core is plain TypeScript, so it is tested directly in Node
// (which provides the same Web Crypto API as the browser).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    testTimeout: 30_000
  }
});
