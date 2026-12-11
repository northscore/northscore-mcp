import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  absoluteUrl,
  clearEntityCache,
  lookupEntities,
  normalizeSport,
  searchEntities,
} from '@/services/entities.js';
import { entityRow, json, mockFetch } from '../support/fixtures.js';

afterEach(() => {
  vi.unstubAllGlobals();
  clearEntityCache();
});

describe('url helpers', () => {
  it('makes absolute northscore.ca URLs and encodes spaces', () => {
    expect(absoluteUrl('/cebl/teams/calgary')).toBe('https://northscore.ca/cebl/teams/calgary');
    expect(absoluteUrl('/img/Team Name.png')).toBe('https://northscore.ca/img/Team%20Name.png');
    expect(absoluteUrl(null)).toBeNull();
  });

  it('drops anything that is not a northscore.ca https link', () => {
    for (const value of [
      'https://evil.example/cebl',
      '//evil.example/cebl',
      'javascript:alert(1)',
      'http://northscore.ca/cebl',
      'https://northscore.ca.evil.example/',
    ]) {
      expect(absoluteUrl(value)).toBeNull();
    }
    expect(absoluteUrl('https://northscore.ca/cebl')).toBe('https://northscore.ca/cebl');
  });

  it('maps the directory sport "hockey" to ice_hockey', () => {
    expect(normalizeSport('hockey')).toBe('ice_hockey');
    expect(normalizeSport('soccer')).toBe('soccer');
  });
});

describe('lookupEntities', () => {
  it('sends the publishable key as apikey only and one batched id filter', async () => {
    const fetchMock = mockFetch({
      directory: () => json([entityRow('cebl_calgary', { parent_id: 'cebl' })]),
    });
    const found = await lookupEntities(['cebl_calgary', 'cebl_calgary', 'npl']);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/rest/v1/entities?select=');
    expect(String(url)).toContain('id=in.(cebl_calgary,npl)');
    expect(init?.headers).toEqual({
      apikey: 'test-publishable-key',
      'Content-Type': 'application/json',
    });
    expect(found.get('cebl_calgary')).toMatchObject({
      parentId: 'cebl',
      href: 'https://northscore.ca/cebl_calgary',
    });
    expect(found.has('npl')).toBe(false);
  });

  it('caches hits and misses', async () => {
    const fetchMock = mockFetch({ directory: () => json([entityRow('cebl_calgary')]) });
    await lookupEntities(['cebl_calgary', 'npl']);
    await lookupEntities(['cebl_calgary', 'npl']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('splits more than 100 ids into chunks', async () => {
    const ids = Array.from({ length: 150 }, (_, i) => `team_${i}`);
    const fetchMock = mockFetch({ directory: () => json([]) });
    await lookupEntities(ids);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('skips ids that are not canonical, so nothing odd reaches the filter', async () => {
    const fetchMock = mockFetch({ directory: () => json([]) });
    await lookupEntities(['a),id.neq.(b', 'ok_id']);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('id=in.(ok_id)');
  });

  it.each([
    ['HTTP error', () => new Response('x', { status: 500 })],
    ['malformed body', () => json({ message: 'nope' })],
    ['network failure', () => Promise.reject(new Error('offline'))],
  ])('returns nothing, never throws, on %s', async (_, directory) => {
    mockFetch({ directory });
    await expect(lookupEntities(['cebl_calgary'])).resolves.toEqual(new Map());
  });

  it('does not cache a failed lookup', async () => {
    const fetchMock = mockFetch({ directory: () => new Response('x', { status: 500 }) });
    await lookupEntities(['cebl_calgary']);
    await lookupEntities(['cebl_calgary']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('ignores school rows', async () => {
    mockFetch({ directory: () => json([entityRow('school_x', { entity_type: 'school' })]) });
    expect((await lookupEntities(['school_x'])).size).toBe(0);
  });
});

describe('searchEntities', () => {
  const row = (id: string, rank: number, sport: string) => ({
    id,
    name: id,
    kind: 'team',
    sport,
    href: null,
    logo: null,
    rank,
  });

  it('calls the RPC with the query and null filters by default', async () => {
    const fetchMock = mockFetch({
      directory: () => json([row('cebl_calgary', 2.5, 'basketball')]),
    });
    const hits = await searchEntities({ query: 'calgary', limit: 5 });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe('https://directory.test/rest/v1/rpc/search_entities');
    expect(JSON.parse(String(init?.body))).toEqual({
      search_query: 'calgary',
      filter_kind: null,
      filter_sport: null,
      limit_count: 5,
    });
    expect(hits[0]).toMatchObject({ id: 'cebl_calgary' });
  });

  it('merges hockey and ice_hockey for an ice_hockey filter, best rank first', async () => {
    const fetchMock = mockFetch({
      directory: (_url, init) => {
        const { filter_sport } = JSON.parse(String(init?.body)) as { filter_sport: string };
        return json(
          filter_sport === 'hockey'
            ? [row('chl_barrie-colts', 1, 'hockey')]
            : [row('usports_mhky_carleton', 3, 'ice_hockey')],
        );
      },
    });
    const hits = await searchEntities({ query: 'x', sport: 'ice_hockey', limit: 5 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(hits.map((hit) => [hit.id, hit.sport])).toEqual([
      ['usports_mhky_carleton', 'ice_hockey'],
      ['chl_barrie-colts', 'ice_hockey'],
    ]);
  });

  it('throws when the directory fails', async () => {
    mockFetch({ directory: () => new Response('x', { status: 500 }) });
    await expect(searchEntities({ query: 'x', limit: 5 })).rejects.toThrow(/HTTP 500/);
  });
});
