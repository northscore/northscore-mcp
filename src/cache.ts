/**
 * Short-lived cache for upstream reads.
 *
 * On Vercel this is the runtime cache, shared by every function instance in a
 * region. Anywhere else (stdio, tests) `getCache` falls back to memory. A cache
 * failure is never an error: the value is loaded as if it had missed.
 */

import { createHash } from 'node:crypto';
import { getCache, waitUntil } from '@vercel/functions';
import { errorMessage } from './errors.js';
import { logger } from './logger.js';
import { addSpanEvent } from './tracing.js';

const NAMESPACE = 'northscore-mcp';

/** The default key hash is 32-bit, and search text is caller-chosen: two keys must never meet. */
const keyHashFunction = (key: string): string => createHash('sha256').update(key).digest('hex');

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
    const cache = getCache({ namespace: NAMESPACE, keyHashFunction });
    try {
      const hit = await cache.get(key);
      if (hit != null) {
        logger.debug('Cache hit', { key });
        addSpanEvent('cache hit');
        return hit as T;
      }
    } catch (error) {
      logger.warn('Cache read failed', { key, error: errorMessage(error) });
    }

    const value = await load();
    if (shouldCache(value)) {
      // Not awaited, so a slow or failed write cannot delay the answer; `waitUntil` keeps
      // the function alive until the write is done
      waitUntil(
        cache.set(key, value, { ttl: ttlSeconds }).catch((error: unknown) => {
          logger.warn('Cache write failed', { key, error: errorMessage(error) });
        }),
      );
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
