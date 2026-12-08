import { beforeEach, vi } from 'vitest';

// Failure-path tests log errors on purpose; keep the test output clean
vi.mock('@/logger.js', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// A fresh cache for every test, in place of the Vercel runtime cache
const store = new Map<string, unknown>();
vi.mock('@vercel/functions', () => ({
  getCache: () => ({
    get: (key: string) => Promise.resolve(store.get(key) ?? null),
    set: (key: string, value: unknown) => Promise.resolve(void store.set(key, value)),
  }),
  waitUntil: () => undefined,
}));
beforeEach(() => store.clear());
