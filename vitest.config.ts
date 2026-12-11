import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    setupFiles: ['tests/support/setup.ts'],
    environment: 'node',
    // Hermetic: config reads these at import, and `.env` never overrides them
    env: {
      NORTHSCORE_STATS_API_KEY: 'test-key',
      NORTHSCORE_API_BASE_URL: 'https://api.test/api/v1',
      SUPABASE_URL: 'https://directory.test',
      SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
      LOG_LEVEL: 'error',
      // Empty, so a token in a local `.env` can never send test traces anywhere
      LOGFIRE_TOKEN: '',
    },
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/integration/**'],
  },
});
