import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  TOOLS,
  addDays,
  dateRangeError,
  daysBetween,
  findNextGameInput,
  getGamesInput,
  getStandingsInput,
  searchLeaguesInput,
  todayIn,
} from '@/contract/index.js';

describe('tool definitions', () => {
  it('lists the four tools in a fixed order', () => {
    expect(TOOLS.map((tool) => tool.name)).toEqual([
      'search_leagues',
      'get_games',
      'get_standings',
      'find_next_game',
    ]);
  });

  it.each(TOOLS.map((tool) => [tool.name, tool] as const))(
    '%s is read-only and annotated',
    (_, tool) => {
      expect(tool.title.length).toBeGreaterThan(0);
      expect(tool.description.length).toBeGreaterThan(40);
      expect(tool.annotations).toMatchObject({
        title: tool.title,
        readOnlyHint: true,
        destructiveHint: false,
      });
      expect(typeof tool.annotations.openWorldHint).toBe('boolean');
    },
  );

  it('imports nothing but zod, so the website can install it', () => {
    const dir = new URL('../../src/contract/', import.meta.url);
    for (const file of readdirSync(dir)) {
      const source = readFileSync(new URL(file, dir), 'utf8');
      const specifiers = [...source.matchAll(/^(?:import|export)\b[^;=]*?\sfrom '([^']+)'/gm)].map(
        (match) => match[1],
      );
      for (const specifier of specifiers) {
        expect(specifier === 'zod' || specifier?.startsWith('./')).toBe(true);
      }
      expect(source).not.toMatch(/process\.env|node:/);
    }
  });
});

describe('date helpers', () => {
  it('adds days across month and DST boundaries', () => {
    expect(addDays('2026-12-07', 14)).toBe('2026-12-21');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(daysBetween('2026-12-07', '2027-12-07')).toBe(365);
  });

  it('reads today in the requested timezone', () => {
    const now = new Date('2026-06-10T03:00:00Z');
    expect(todayIn('America/Toronto', now)).toBe('2026-06-09');
    expect(todayIn('Asia/Tokyo', now)).toBe('2026-06-10');
  });

  it('accepts a 365-day span and rejects 366 or a reversed range', () => {
    expect(dateRangeError('2026-12-07', '2027-12-07')).toBeNull();
    expect(dateRangeError('2026-12-07', '2027-12-08')).toMatch(/at most 365/);
    expect(dateRangeError('2026-12-07', '2026-12-06')).toMatch(/must not be before/);
  });
});

describe('search_leagues input', () => {
  it('applies defaults and trims', () => {
    expect(searchLeaguesInput.parse({ query: '  carleton ' })).toEqual({
      query: 'carleton',
      limit: 10,
    });
  });

  it.each([{ query: 'a' }, { query: 'ok', limit: 26 }, { query: 'ok', kind: 'school' }])(
    'rejects %j',
    (input) => {
      expect(searchLeaguesInput.safeParse(input).success).toBe(false);
    },
  );
});

describe('get_games input', () => {
  it('applies the owner-set defaults', () => {
    expect(getGamesInput.parse({})).toEqual({ status: 'all', limit: 20, order: 'asc' });
  });

  it('mirrors the API limits', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `team_${i}`);
    expect(getGamesInput.safeParse({ league_ids: ids(15) }).success).toBe(true);
    expect(getGamesInput.safeParse({ league_ids: ids(16) }).success).toBe(false);
    expect(getGamesInput.safeParse({ organization_ids: ids(11) }).success).toBe(false);
    expect(getGamesInput.safeParse({ team_ids: ids(20) }).success).toBe(true);
    expect(getGamesInput.safeParse({ team_ids: ids(21) }).success).toBe(false);
    expect(getGamesInput.safeParse({ limit: 100 }).success).toBe(true);
    expect(getGamesInput.safeParse({ limit: 101 }).success).toBe(false);
    expect(getGamesInput.safeParse({ limit: 0 }).success).toBe(false);
  });

  it('rejects free-text names, bad dates, bad timezones and long ranges', () => {
    expect(getGamesInput.safeParse({ team_ids: ['Calgary Surge'] }).success).toBe(false);
    expect(getGamesInput.safeParse({ start_date: '2026-13-01' }).success).toBe(false);
    expect(getGamesInput.safeParse({ timezone: 'Mars/Base' }).success).toBe(false);
    expect(getGamesInput.safeParse({ sport: 'cricket' }).success).toBe(false);
    expect(
      getGamesInput.safeParse({ start_date: '2026-01-01', end_date: '2027-01-02' }).success,
    ).toBe(false);
    expect(
      getGamesInput.safeParse({ start_date: '2026-02-01', end_date: '2026-01-01' }).success,
    ).toBe(false);
    expect(
      getGamesInput.safeParse({ start_date: '2026-01-01', end_date: '2027-01-01' }).success,
    ).toBe(true);
  });
});

describe('get_standings and find_next_game input', () => {
  it('requires a canonical id', () => {
    expect(getStandingsInput.safeParse({}).success).toBe(false);
    expect(getStandingsInput.safeParse({ league_id: 'OHL' }).success).toBe(false);
    expect(getStandingsInput.safeParse({ league_id: 'chl_ohl', season: 2026 }).success).toBe(true);
    expect(findNextGameInput.safeParse({ team_id: 'cebl_calgary' }).success).toBe(true);
    expect(findNextGameInput.safeParse({ team_id: 'Calgary' }).success).toBe(false);
  });
});
