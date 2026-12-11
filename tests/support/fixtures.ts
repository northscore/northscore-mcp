import { vi } from 'vitest';
import type { ApiGame, GenericStandings } from '@/types/index.js';

export function apiGame(overrides: Partial<ApiGame> = {}): ApiGame {
  return {
    league_entity_id: 'usports_wbb',
    id: 'game-1',
    date: '2026-11-06T23:00:00Z',
    status: 'FINAL',
    home_team: {
      team: { id: 'w', name: { en: 'Waterloo' }, team_entity_id: 'usports_wbb_waterloo' },
      score: 71,
    },
    away_team: {
      team: { id: 'c', name: { en: 'Carleton' }, team_entity_id: 'usports_wbb_carleton' },
      score: 89,
    },
    league_id: 'usports_basketball',
    broadcast: ['OUA TV'],
    sport: 'basketball',
    ...overrides,
  };
}

export function apiStanding(name: string, rank: number, extra: Partial<GenericStandings> = {}) {
  const slug = name.toLowerCase().replaceAll(' ', '-');
  return {
    league_entity_id: 'ohl',
    team: { id: slug, name: { en: name }, team_entity_id: `chl_${slug}` },
    wins: 10,
    losses: 5,
    rank,
    league_id: 'ohl',
    stats: { games_played: 15, points: 21 },
    ...extra,
  } satisfies GenericStandings;
}

export function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

export function envelope<T>(data: T, extra: Record<string, unknown> = {}) {
  return { success: true, data, request_id: 'r', timestamp: 't', ...extra };
}

export function apiError(code: number, message: string, details: Record<string, unknown> = {}) {
  return { error: { code, message, timestamp: 't', details } };
}

/** Entity row as PostgREST returns it. */
export function entityRow(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name: id,
    entity_type: 'team',
    sport: 'basketball',
    parent_id: null,
    href: `/${id}`,
    logo: `/img/${id}.png`,
    ...extra,
  };
}

type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;

/**
 * Replace global fetch with one handler for the Northscore API (`api.test`)
 * and one for the entity directory (`directory.test`).
 */
export function mockFetch({ api, directory }: { api?: Handler; directory?: Handler }) {
  const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const handler = url.host === 'api.test' ? api : directory;
    if (!handler) return Promise.reject(new Error(`Unexpected fetch to ${url.href}`));
    return Promise.resolve(handler(url, init));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
