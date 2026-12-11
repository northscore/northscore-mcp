import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchLeaguesOutput } from '@/contract/index.js';
import { clearEntityCache } from '@/services/entities.js';
import { capabilitiesOf, searchLeagues } from '@/services/search.js';
import { entityRow, json, mockFetch } from '../support/fixtures.js';

afterEach(() => {
  vi.unstubAllGlobals();
  clearEntityCache();
});

describe('capabilitiesOf', () => {
  it('reads league capabilities from the league table', () => {
    expect(capabilitiesOf({ id: 'chl_ohl', kind: 'league' }, null)).toEqual({
      games: true,
      standings: true,
    });
    expect(capabilitiesOf({ id: 'usports_wrug', kind: 'league' }, null)).toEqual({
      games: true,
      standings: false,
    });
    // Individual sports are in the directory but not in the games API
    expect(capabilitiesOf({ id: 'usports_mtrack', kind: 'league' }, null)).toEqual({
      games: false,
      standings: false,
    });
  });

  it('lets an organization filter games but has no standings of its own', () => {
    expect(capabilitiesOf({ id: 'usports', kind: 'organization' }, null)).toEqual({
      games: true,
      standings: false,
    });
  });

  it('gives a team the standings of its league', () => {
    expect(capabilitiesOf({ id: 'cebl_calgary', kind: 'team' }, 'cebl')).toEqual({
      games: true,
      standings: true,
    });
    expect(capabilitiesOf({ id: 'npl_x', kind: 'team' }, null).games).toBe(true);
  });
});

describe('searchLeagues', () => {
  it('returns entity ids, links, the parent league and capabilities', async () => {
    mockFetch({
      directory: (url) =>
        url.pathname.endsWith('/rpc/search_entities')
          ? json([
              {
                id: 'chl_barrie-colts',
                name: 'Barrie Colts',
                kind: 'team',
                sport: 'hockey',
                href: '/chl/teams/barrie-colts',
                logo: '/img/colts.png',
                rank: 2,
              },
            ])
          : json([entityRow('chl_barrie-colts', { parent_id: 'chl_ohl' })]),
    });

    const output = await searchLeagues({ query: 'colts', limit: 10 });

    expect(output.results[0]).toEqual({
      entity_id: 'chl_barrie-colts',
      name: 'Barrie Colts',
      kind: 'team',
      sport: 'ice_hockey',
      organization_id: 'chl',
      league_entity_id: 'chl_ohl',
      href: 'https://northscore.ca/chl/teams/barrie-colts',
      logo_url: 'https://northscore.ca/img/colts.png',
      capabilities: { games: true, standings: true },
    });
    expect(searchLeaguesOutput.safeParse(output).success).toBe(true);
  });

  it('returns an empty list for no match', async () => {
    mockFetch({ directory: () => json([]) });
    await expect(searchLeagues({ query: 'zzzz', limit: 10 })).resolves.toEqual({
      query: 'zzzz',
      count: 0,
      results: [],
    });
  });

  it('fails with an actionable error when the directory is down', async () => {
    mockFetch({ directory: () => new Response('x', { status: 500 }) });
    await expect(searchLeagues({ query: 'colts', limit: 10 })).rejects.toThrow(
      /temporarily unavailable/,
    );
  });
});
