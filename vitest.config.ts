import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Every test runs in Eastern time so date math matches production.
    env: { TZ: 'America/New_York' },
  },
});
