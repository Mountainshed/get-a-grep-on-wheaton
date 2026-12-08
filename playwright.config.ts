import { defineConfig } from '@playwright/test';

/**
 * Accessibility checks: axe runs against the built site in a real browser.
 * `npm run test:a11y` builds first. Locally, PW_CHANNEL=chrome (or msedge)
 * uses an installed browser instead of downloading Playwright's Chromium.
 */
const PORT = 4322;

export default defineConfig({
  testDir: 'tests/a11y',
  testMatch: '**/*.pw.ts',
  timeout: 60_000,
  // One retry on CI absorbs a rare timing hiccup; Playwright still reports it as "flaky".
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.PW_CHANNEL || undefined,
    timezoneId: 'America/New_York',
  },
  webServer: {
    command: `npx astro preview --port ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
