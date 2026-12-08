import { describe, expect, it, vi } from 'vitest';
import { cached } from '@/cache.js';

describe('cached', () => {
  it('loads once and reuses the answer', async () => {
    const load = vi.fn().mockResolvedValue({ games: 3 });
    expect(await cached('k', load, { ttlSeconds: 30 })).toEqual({ games: 3 });
    expect(await cached('k', load, { ttlSeconds: 30 })).toEqual({ games: 3 });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('shares one load between identical calls made at the same time', async () => {
    const load = vi.fn(() => new Promise((resolve) => setTimeout(() => resolve('value'), 5)));
    const results = await Promise.all([
      cached('same', load, { ttlSeconds: 30 }),
      cached('same', load, { ttlSeconds: 30 }),
      cached('other', load, { ttlSeconds: 30 }),
    ]);
    expect(results).toEqual(['value', 'value', 'value']);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not keep a value that shouldCache refuses, or a failure', async () => {
    const partial = vi.fn().mockResolvedValue({ partial: true });
    const options = {
      ttlSeconds: 30,
      shouldCache: (value: { partial: boolean }) => !value.partial,
    };
    await cached('p', partial, options);
    await cached('p', partial, options);
    expect(partial).toHaveBeenCalledTimes(2);

    const failing = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue('up');
    await expect(cached('f', failing, { ttlSeconds: 30 })).rejects.toThrow('down');
    expect(await cached('f', failing, { ttlSeconds: 30 })).toBe('up');
  });
});
