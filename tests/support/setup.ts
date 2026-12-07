import { vi } from 'vitest';

// Failure-path tests log errors on purpose; keep the test output clean
vi.mock('@/logger.js', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
