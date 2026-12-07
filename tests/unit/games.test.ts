import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolError } from '@/errors.js';
import { NorthscoreApiClientError } from '@/services/index.js';
import {
  buildGamesQuery,
  compactGame,
  findGames,
  findNextGame,
  resolveWindow,
} from '@/services/games.js';
import { clearEntityCache } from '@/services/entities.js';
import { getGamesOutput, findNextGameOutput } from '@/contract/index.js';
import { apiError, apiGame, entityRow, envelope, json, mockFetch } from '../support/fixtures.js';

afterEach(() => {
  vi.unstubAllGlobals();
  clearEntityCache();
});

describe('compactGame', () => {
  it('keeps the useful fields and the scores of a final game', () => {
    const game = compactGame(apiGame());
    expect(game).toEqual({
      id: 'game-1',
      league_entity_id: 'usports_wbb',
      sport: 'basketball',
      start_time: '2026-11-06T23:00:00Z',
      state: 'final',
      broadcasts: ['OUA TV'],
      home: { entity_id: 'usports_wbb_waterloo', name: 'Waterloo', score: 71 },
      away: { entity_id: 'usports_wbb_carleton', name: 'Carleton', score: 89 },
    });
  });

  it('stays near 300 bytes', () => {
    expect(JSON.stringify(compactGame(apiGame())).length).toBeLessThan(400);
  });

  it('hides the placeholder 0-0 score of a scheduled game', () => {
    const game = compactGame(
      apiGame({
        status: 'SCHEDULED',
        home_team: { team: { id: '1', name: { en: 'A' } }, score: 0 },
        away_team: { team: { id: '2', name: { en: 'B' } }, score: 0 },
      }),
    );
    expect(game.state).toBe('scheduled');
    expect(game.home).toEqual({ entity_id: null, name: 'A' });
    expect(game.away).not.toHaveProperty('score');
  });

  it('maps status variants and keeps overtime detail', () => {
    expect(compactGame(apiGame({ status: 'FINAL - OT' }))).toMatchObject({
      state: 'final',
      status_text: 'FINAL - OT',
    });
    expect(compactGame(apiGame({ status: 'LIVE', status_text: '4th - 00:06' }))).toMatchObject({
      state: 'live',
      status_text: '4th - 00:06',
      home: { score: 71 },
    });
    expect(compactGame(apiGame({ status: 'POSTPONED' })).state).toBe('postponed');
    expect(compactGame(apiGame({ status: 'CANCELLED' })).state).toBe('cancelled');
    expect(compactGame(apiGame({ status: 'UNKNOWN' })).state).toBe('unknown');
  });

  it('adds optional fields only when present', () => {
    const game = compactGame(
      apiGame({ competition: 'PLAYOFFS', venue: 'BMO Field', time_tbd: true, broadcast: [] }),
    );
    expect(game).toMatchObject({ competition: 'Playoffs', venue: 'BMO Field', time_tbd: true });
    expect(game).not.toHaveProperty('broadcasts');
    expect(compactGame(apiGame({ competition: 'REGULAR' }))).not.toHaveProperty('competition');
  });
});

describe('resolveWindow and buildGamesQuery', () => {
  const now = new Date('2026-12-07T15:00:00Z');

  it('defaults to today plus 14 days in the timezone', () => {
    expect(resolveWindow({}, 'America/Toronto', now)).toEqual({
      start_date: '2026-12-07',
      end_date: '2026-12-21',
    });
  });

  it('reads a lone past end_date as the 14 days up to it', () => {
    expect(resolveWindow({ end_date: '2026-12-01' }, 'America/Toronto', now)).toEqual({
      start_date: '2026-11-17',
      end_date: '2026-12-01',
    });
    expect(resolveWindow({ end_date: '2027-01-15' }, 'America/Toronto', now).start_date).toBe(
      '2026-12-07',
    );
  });

  it('rejects a window the API would refuse', () => {
    expect(() =>
      resolveWindow({ start_date: '2026-12-07', end_date: '2026-12-01' }, 'America/Toronto', now),
    ).toThrow(ToolError);
    expect(() =>
      resolveWindow({ start_date: '2025-01-01', end_date: '2026-12-01' }, 'America/Toronto', now),
    ).toThrow(ToolError);
    expect(() => resolveWindow({ start_date: '2026-01-01' }, 'America/Toronto', now)).not.toThrow();
  });

  it('sends repeated params and skips unset ones', () => {
    const query = buildGamesQuery(
      { status: 'all', limit: 20, order: 'asc', team_ids: ['a_b'] },
      { start_date: '2026-12-07', end_date: '2026-12-21' },
      'America/Toronto',
    );
    expect(query).toMatchObject({ team_ids: ['a_b'], limit: 20, order: 'asc' });
    expect(query.sport).toBeUndefined();
  });
});

describe('findGames', () => {
  it('queries /games once and links leagues from the directory', async () => {
    const fetchMock = mockFetch({
      api: () => json(envelope([apiGame()], { has_more: true })),
      directory: () =>
        json([
          entityRow('usports_wbb', { name: "U SPORTS Women's Basketball", entity_type: 'league' }),
        ]),
    });

    const output = await findGames({
      team_ids: ['usports_wbb_carleton', 'usports_wbb_waterloo'],
      status: 'all',
      limit: 20,
      order: 'asc',
      start_date: '2026-11-01',
      end_date: '2026-12-01',
    });

    const apiUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(apiUrl.pathname).toBe('/api/v1/games');
    expect(apiUrl.searchParams.getAll('team_ids')).toEqual([
      'usports_wbb_carleton',
      'usports_wbb_waterloo',
    ]);
    expect(apiUrl.searchParams.get('timezone')).toBe('America/Toronto');
    expect(output).toMatchObject({
      count: 1,
      has_more: true,
      partial: false,
      failed_leagues: [],
      leagues: {
        usports_wbb: {
          name: "U SPORTS Women's Basketball",
          href: 'https://northscore.ca/usports_wbb',
        },
      },
    });
    expect(getGamesOutput.safeParse(output).success).toBe(true);
  });

  it('reports a partial result', async () => {
    mockFetch({
      api: () => json(envelope([apiGame()], { has_more: false, failed_leagues: ['cebl'] })),
      directory: () => json([]),
    });
    const output = await findGames({ status: 'all', limit: 20, order: 'asc' });
    expect(output).toMatchObject({ partial: true, failed_leagues: ['cebl'] });
  });

  it('still answers, without links, when the directory is down', async () => {
    mockFetch({
      api: () => json(envelope([apiGame()], { has_more: false })),
      directory: () => new Response('down', { status: 503 }),
    });
    const output = await findGames({ status: 'all', limit: 20, order: 'asc' });
    expect(output.games).toHaveLength(1);
    expect(output.leagues).toEqual({ usports_wbb: { name: null, href: null } });
  });

  it('turns a network failure of the directory into no links', async () => {
    mockFetch({
      api: () => json(envelope([apiGame()])),
      directory: () => Promise.reject(new Error('boom')),
    });
    const output = await findGames({ status: 'all', limit: 20, order: 'asc' });
    expect(output.leagues.usports_wbb).toEqual({ name: null, href: null });
  });

  it.each([
    [422, 'VALIDATION_ERROR'],
    [429, 'RATE_LIMIT'],
    [503, 'SERVER_ERROR'],
  ])('surfaces API status %i as %s', async (status, type) => {
    mockFetch({
      api: () => json(apiError(status, 'nope'), { status, headers: { 'retry-after': '12' } }),
    });
    const error = await findGames({ status: 'all', limit: 20, order: 'asc' }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(NorthscoreApiClientError);
    expect(error).toMatchObject({ statusCode: status, type, details: { retry_after_seconds: 12 } });
  });
});

describe('findNextGame', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-07T23:30:00Z'), toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const scheduled = (id: string, date: string, extra = {}) =>
    apiGame({ id, date, status: 'SCHEDULED', ...extra });

  it('asks for scheduled games from today up to 365 days ahead', async () => {
    const fetchMock = mockFetch({
      api: () => json(envelope([scheduled('next', '2026-12-10T00:00:00Z')], { has_more: true })),
      directory: () => json([]),
    });
    const output = await findNextGame({ team_id: 'usports_wbb_carleton', from_date: '2026-01-01' });

    const params = new URL(String(fetchMock.mock.calls[0]?.[0])).searchParams;
    expect(Object.fromEntries(params)).toMatchObject({
      team_ids: 'usports_wbb_carleton',
      status: 'scheduled',
      limit: '3',
      order: 'asc',
      start_date: '2026-12-07',
      end_date: '2027-12-07',
    });
    expect(output.searched_until).toBe('2027-12-07');
    expect(output.game?.state).toBe('scheduled');
    expect(findNextGameOutput.safeParse(output).success).toBe(true);
  });

  it('skips a game still marked scheduled hours after its start', async () => {
    mockFetch({
      api: () =>
        json(
          envelope([
            scheduled('stale', '2026-12-07T18:00:00Z'),
            scheduled('tbd', '2026-12-07T05:00:00Z', { time_tbd: true }),
          ]),
        ),
      directory: () => json([]),
    });
    const output = await findNextGame({ team_id: 'usports_wbb_carleton' });
    expect(output.game).toMatchObject({ id: 'tbd', start_time: '2026-12-07', time_tbd: true });
    expect(findNextGameOutput.safeParse(output).success).toBe(true);
  });

  it('returns game null, not an error, when nothing is scheduled', async () => {
    mockFetch({ api: () => json(envelope([])), directory: () => json([]) });
    const output = await findNextGame({ team_id: 'usports_wbb_carleton' });
    expect(output.game).toBeNull();
    expect(output.partial).toBe(false);
  });
});
