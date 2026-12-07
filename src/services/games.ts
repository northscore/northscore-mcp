/**
 * Games service: `GET /games` projected into compact, link-enriched games.
 */

import { GAMES_TIMEOUT_MS } from '../constants/index.js';
import {
  DEFAULT_TIMEZONE,
  MAX_RANGE_DAYS,
  addDays,
  dateRangeError,
  todayIn,
  type FindNextGameInput,
  type Game,
  type GetGamesInput,
  type GetGamesOutput,
  type FindNextGameOutput,
} from '../contract/index.js';
import { ToolError } from '../errors.js';
import type { ApiGame } from '../types/index.js';
import { fetchEnvelope, type QueryParams } from './api/client.js';
import { lookupEntities } from './entities.js';
import { isoNow } from './time.js';

const DEFAULT_WINDOW_DAYS = 14;

type LeagueRef = GetGamesOutput['leagues'][string];
type GameState = Game['state'];

const STATES: Readonly<Record<string, GameState>> = {
  SCHEDULED: 'scheduled',
  LIVE: 'live',
  FINAL: 'final',
  POSTPONED: 'postponed',
  CANCELLED: 'cancelled',
};

const COMPETITIONS: Readonly<Record<string, string>> = {
  PLAYOFFS: 'Playoffs',
  CHAMPIONSHIP: 'Championship',
  ALL_STAR: 'All-Star',
  PRE_SEASON: 'Pre-season',
};

export interface DateWindow {
  start_date: string;
  end_date: string;
}

/** Fill the default window: today and the next 14 days, in `timezone`. */
export function resolveWindow(
  { start_date, end_date }: Pick<GetGamesInput, 'start_date' | 'end_date'>,
  timezone: string,
  now: Date = new Date(),
): DateWindow {
  const start = start_date ?? todayIn(timezone, now);
  const end = end_date ?? addDays(start, DEFAULT_WINDOW_DAYS);
  const problem = dateRangeError(start, end);
  if (problem) throw new ToolError(problem);
  return { start_date: start, end_date: end };
}

export function buildGamesQuery(
  input: Omit<GetGamesInput, 'start_date' | 'end_date'>,
  window: DateWindow,
  timezone: string,
): QueryParams {
  return {
    sport: input.sport,
    league_ids: input.league_ids,
    organization_ids: input.organization_ids,
    team_ids: input.team_ids,
    status: input.status,
    timezone,
    ...window,
    limit: input.limit,
    order: input.order,
  };
}

function compactTeam(side: ApiGame['home_team'], scored: boolean): Game['home'] {
  const { team } = side;
  return {
    entity_id: team.team_entity_id ?? null,
    name: team.name.en,
    ...(team.abbreviation && { abbreviation: team.abbreviation }),
    ...(scored && side.score != null && { score: side.score }),
  };
}

/** One API game reduced to the fields a model needs (about 300 bytes). */
export function compactGame(game: ApiGame): Game {
  const state = STATES[game.status.split(' - ')[0] ?? ''] ?? 'unknown';
  const scored = state === 'live' || state === 'final';
  // Live clock text, or the detail in "FINAL - OT"; plain statuses need none
  const statusText = game.status_text ?? (game.status.includes(' - ') ? game.status : null);
  const competition = game.competition && COMPETITIONS[game.competition];

  return {
    id: game.id,
    league_entity_id: game.league_entity_id,
    sport: game.sport,
    start_time: game.date ?? null,
    ...(game.time_tbd && { time_tbd: true as const }),
    state,
    ...(statusText && { status_text: statusText }),
    ...(competition && { competition }),
    ...(game.venue && { venue: game.venue }),
    ...(game.broadcast?.length && { broadcasts: game.broadcast }),
    home: compactTeam(game.home_team, scored),
    away: compactTeam(game.away_team, scored),
  };
}

/** Name and page link of every league that appears in `games`. */
export async function leaguesOf(games: Game[]): Promise<Record<string, LeagueRef>> {
  const ids = [...new Set(games.map((game) => game.league_entity_id))];
  const entities = await lookupEntities(ids);
  return Object.fromEntries(
    ids.map((id) => [
      id,
      { name: entities.get(id)?.name ?? null, href: entities.get(id)?.href ?? null },
    ]),
  );
}

interface GamesPage {
  games: Game[];
  leagues: Record<string, LeagueRef>;
  has_more: boolean;
  partial: boolean;
  failed_leagues: string[];
}

async function queryGames(params: QueryParams): Promise<GamesPage> {
  const { data, has_more, failed_leagues } = await fetchEnvelope<ApiGame[]>(
    '/games',
    params,
    GAMES_TIMEOUT_MS,
  );
  const games = data.map(compactGame);
  const failed = failed_leagues ?? [];
  return {
    games,
    leagues: await leaguesOf(games),
    has_more: has_more ?? false,
    partial: failed.length > 0,
    failed_leagues: failed,
  };
}

export async function findGames(input: GetGamesInput): Promise<GetGamesOutput> {
  const timezone = input.timezone ?? DEFAULT_TIMEZONE;
  const window = resolveWindow(input, timezone);
  const page = await queryGames(buildGamesQuery(input, window, timezone));
  return {
    generated_at: isoNow(),
    timezone,
    ...window,
    count: page.games.length,
    ...page,
  };
}

export async function findNextGame({
  team_id,
  from_date,
  timezone = DEFAULT_TIMEZONE,
}: FindNextGameInput): Promise<FindNextGameOutput> {
  const start = from_date ?? todayIn(timezone);
  const end = addDays(start, MAX_RANGE_DAYS);
  const { games, partial, failed_leagues, leagues } = await queryGames({
    team_ids: [team_id],
    status: 'scheduled',
    order: 'asc',
    limit: 1,
    timezone,
    start_date: start,
    end_date: end,
  });
  return {
    generated_at: isoNow(),
    team_id,
    searched_until: end,
    game: games[0] ?? null,
    partial,
    failed_leagues,
    leagues,
  };
}
