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
    },
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/integration/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'ui/src/**/*.ts'],
      exclude: ['src/types/generated.ts', 'src/ui/app-html.generated.ts'],
      reporter: ['text-summary', 'text'],
    },
  },
});
