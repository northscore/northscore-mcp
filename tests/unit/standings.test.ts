import { afterEach, describe, expect, it, vi } from 'vitest';
import { getStandingsOutput } from '@/contract/index.js';
import { ToolError } from '@/errors.js';
import { clearEntityCache } from '@/services/entities.js';
import { getStandings, normalizeStandings, selectGroup, toRow } from '@/services/standings.js';
import { apiStanding, entityRow, envelope, json, mockFetch } from '../support/fixtures.js';

afterEach(() => {
  vi.unstubAllGlobals();
  clearEntityCache();
});

describe('toRow', () => {
  it('reads played and points from the stats a league happens to use', () => {
    const row = toRow(
      apiStanding('Cavalry', 1, { stats: { matches_played: 28, points: 60 } }),
      undefined,
    );
    expect(row).toMatchObject({ played: 28, points: 60, entity_id: 'chl_cavalry', href: null });
    expect(toRow(apiStanding('X', 1, { stats: { played: 9 } }), undefined)).toMatchObject({
      played: 9,
      points: null,
    });
    const { stats: _omitted, ...withoutStats } = apiStanding('X', 1);
    expect(toRow(withoutStats, undefined).stats).toEqual({});
  });

  it('adds the page link and logo from the directory', () => {
    const entity = {
      id: 'chl_cavalry',
      name: 'Cavalry',
      kind: 'team' as const,
      sport: null,
      parentId: null,
      href: 'https://northscore.ca/x',
      logoUrl: 'https://northscore.ca/x.png',
    };
    expect(toRow(apiStanding('Cavalry', 1), entity)).toMatchObject({
      href: 'https://northscore.ca/x',
      logo_url: 'https://northscore.ca/x.png',
    });
  });
});

describe('selectGroup', () => {
  const tables = [
    { title: 'AUS', rows: [] },
    { title: 'OUA', rows: [] },
  ];

  it('matches case-insensitively', () => {
    expect(selectGroup(tables, 'oua')).toEqual([tables[1]]);
    expect(selectGroup(tables, undefined)).toBe(tables);
  });

  it('lists the real groups when none match', () => {
    expect(() => selectGroup(tables, 'XYZ')).toThrow(/AUS, OUA/);
    expect(() => selectGroup([{ title: null, rows: [] }], 'East')).toThrow(/single table/);
  });
});

describe('getStandings', () => {
  it('stamps the requested canonical league id, not the API row id', async () => {
    const fetchMock = mockFetch({
      api: () => json(envelope([apiStanding('Barrie Colts', 1, { division: 'East' })])),
      directory: (url) =>
        json(
          url.searchParams.get('id')?.includes('chl_ohl')
            ? [entityRow('chl_ohl', { name: 'OHL', entity_type: 'league' })]
            : [],
        ),
    });

    const output = await getStandings({ league_id: 'chl_ohl' });

    expect(new URL(String(fetchMock.mock.calls[0]?.[0])).pathname).toBe(
      '/api/v1/chl/ohl/standings',
    );
    expect(output.league).toEqual({
      entity_id: 'chl_ohl',
      name: 'OHL',
      href: 'https://northscore.ca/chl_ohl',
      sport: 'ice_hockey',
    });
    expect(output.tables[0]?.title).toBe('East');
    expect(getStandingsOutput.safeParse(output).success).toBe(true);
  });

  it('explains unknown and standings-less ids', async () => {
    mockFetch({});
    await expect(getStandings({ league_id: 'chl_nope' })).rejects.toThrow(
      /chl_ohl, chl_whl, chl_qmjhl/,
    );
    await expect(getStandings({ league_id: 'usports_wrug' })).rejects.toThrow(/has no standings/);
    await expect(getStandings({ league_id: 'zzz' })).rejects.toBeInstanceOf(ToolError);
  });
});

describe('normalizeStandings', () => {
  it('keeps one table for CPL and drops the HOME/AWAY duplicates', () => {
    const teams = [apiStanding('Cavalry', 1), apiStanding('Forge', 2)];
    const tables = normalizeStandings({ TOTAL: teams, HOME: teams, AWAY: teams });
    expect(tables).toHaveLength(1);
    expect(tables[0]?.title).toBeNull();
    expect(tables[0]?.rows).toHaveLength(2);
  });

  it('keeps OVERALL as the single table', () => {
    const tables = normalizeStandings({ OVERALL: [apiStanding('Mohawk', 1)] });
    expect(tables).toEqual([{ title: null, rows: [apiStanding('Mohawk', 1)] }]);
  });

  it('makes one titled table per key for conferences and divisions', () => {
    const tables = normalizeStandings({
      AUS: [apiStanding('UNB', 1)],
      OUA: [apiStanding('Carleton', 1)],
    });
    expect(tables.map((table) => table.title)).toEqual(['AUS', 'OUA']);
  });

  it('splits a flat list by division, in order of first appearance', () => {
    const tables = normalizeStandings([
      apiStanding('Barrie', 1, { division: 'East' }),
      apiStanding('London', 2, { division: 'West' }),
      apiStanding('Ottawa', 3, { division: 'East' }),
    ]);
    expect(tables.map((table) => [table.title, table.rows.length])).toEqual([
      ['East', 2],
      ['West', 1],
    ]);
  });

  it('returns one untitled table for a flat list without divisions', () => {
    const tables = normalizeStandings([apiStanding('Roses', 1), apiStanding('Wave', 2)]);
    expect(tables).toEqual([
      { title: null, rows: [apiStanding('Roses', 1), apiStanding('Wave', 2)] },
    ]);
  });
});
