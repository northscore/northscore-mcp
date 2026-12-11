import { afterEach, describe, expect, it, vi } from 'vitest';
import { SERVER_VERSION } from '@/constants/index.js';
import { fetchEnvelope, NorthscoreApiClientError } from '@/services/api/client.js';
import { apiError, envelope, json, mockFetch } from '../support/fixtures.js';

afterEach(() => vi.unstubAllGlobals());

const CACHE = { cacheSeconds: 30 };

describe('fetchEnvelope', () => {
  it('sends the API key and client headers, repeats array params and skips unset ones', async () => {
    const fetchMock = mockFetch({ api: () => json(envelope([1], { has_more: true })) });
    const body = await fetchEnvelope<number[]>(
      '/games',
      {
        team_ids: ['a_b', 'c_d'],
        league_ids: [],
        limit: 5,
        sport: undefined,
      },
      CACHE,
    );

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe('https://api.test/api/v1/games?team_ids=a_b&team_ids=c_d&limit=5');
    expect(init?.headers).toMatchObject({
      'X-API-KEY': 'test-key',
      'X-Northscore-Client': `mcp/${SERVER_VERSION}`,
    });
    expect(body.has_more).toBe(true);
  });

  it('keeps the fields next to data', async () => {
    mockFetch({ api: () => json(envelope([], { failed_leagues: ['cebl'] })) });
    expect((await fetchEnvelope('/games', {}, CACHE)).failed_leagues).toEqual(['cebl']);
  });

  it('maps an API error body and Retry-After', async () => {
    mockFetch({
      api: () =>
        json(apiError(429, 'Too many', { detail: 'slow down' }), {
          status: 429,
          headers: { 'retry-after': '7' },
        }),
    });
    await expect(fetchEnvelope('/games', {}, CACHE)).rejects.toMatchObject({
      statusCode: 429,
      type: 'RATE_LIMIT',
      message: 'Too many',
      details: { detail: 'slow down', retry_after_seconds: 7 },
    });
  });

  it('handles non-JSON error bodies', async () => {
    mockFetch({ api: () => new Response('<html>', { status: 502, statusText: 'Bad Gateway' }) });
    await expect(fetchEnvelope('/games', {}, CACHE)).rejects.toMatchObject({
      statusCode: 502,
      type: 'SERVER_ERROR',
    });
  });

  it('rejects a success response without data', async () => {
    mockFetch({ api: () => json({ success: true, data: null }) });
    await expect(fetchEnvelope('/games', {}, CACHE)).rejects.toBeInstanceOf(
      NorthscoreApiClientError,
    );
  });

  it('reports network failures and timeouts', async () => {
    mockFetch({ api: () => Promise.reject(new TypeError('fetch failed')) });
    await expect(fetchEnvelope('/games', {}, CACHE)).rejects.toMatchObject({
      type: 'NETWORK_ERROR',
    });

    mockFetch({ api: () => Promise.reject(new DOMException('timed out', 'TimeoutError')) });
    await expect(fetchEnvelope('/games', {}, CACHE)).rejects.toMatchObject({
      type: 'TIMEOUT',
      statusCode: 408,
    });
  });
});
