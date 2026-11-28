import { defineConfig } from '@playwright/test';

/**
 * Browser tests for the interface. They run against the production build.
 *
 *   npx playwright install chromium   (once)
 *   npm run test:e2e
 *
 * Set PW_CHANNEL=chrome to use an installed Google Chrome instead.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    channel: process.env.PW_CHANNEL,
    launchOptions: { args: ['--no-sandbox'] }
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 120_000
  }
});
