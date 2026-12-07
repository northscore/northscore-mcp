/**
 * Short-lived cache for upstream reads.
 *
 * On Vercel this is the runtime cache, shared by every function instance in a
 * region. Anywhere else (stdio, tests) `getCache` falls back to memory. A cache
 * failure is never an error: the value is loaded as if it had missed.
 */

import { getCache } from '@vercel/functions';
import { errorMessage } from './errors.js';
import { logger } from './logger.js';

const NAMESPACE = 'northscore-mcp';

/** Loads already running in this instance, so identical concurrent calls share one request. */
const inFlight = new Map<string, Promise<unknown>>();

interface CacheOptions<T> {
  ttlSeconds: number;
  /** Return false for a value that must not be reused, such as a partial result. */
  shouldCache?: (value: T) => boolean;
}

export async function cached<T>(
  key: string,
  load: () => Promise<T>,
  { ttlSeconds, shouldCache = () => true }: CacheOptions<T>,
): Promise<T> {
  const running = inFlight.get(key);
  if (running) return running as Promise<T>;

  const task = (async () => {
    const cache = getCache({ namespace: NAMESPACE });
    try {
      const hit = await cache.get(key);
      if (hit != null) {
        logger.debug('Cache hit', { key });
        return hit as T;
      }
    } catch (error) {
      logger.warn('Cache read failed', { key, error: errorMessage(error) });
    }

    const value = await load();
    if (shouldCache(value)) {
      // Not awaited: a slow or failed write must not delay or fail the answer
      void cache.set(key, value, { ttl: ttlSeconds }).catch((error: unknown) => {
        logger.warn('Cache write failed', { key, error: errorMessage(error) });
      });
    }
    return value;
  })();

  inFlight.set(key, task);
  try {
    return await task;
  } finally {
    inFlight.delete(key);
  }
}
