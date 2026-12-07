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

/**
 * Fill the default window: today and the next 14 days, in `timezone`. With only an
 * `end_date` in the past ("results up to Dec 1") it is the 14 days up to that day.
 */
export function resolveWindow(
  { start_date, end_date }: Pick<GetGamesInput, 'start_date' | 'end_date'>,
  timezone: string,
  now: Date = new Date(),
): DateWindow {
  const today = todayIn(timezone, now);
  const start =
    start_date ?? (end_date && end_date < today ? addDays(end_date, -DEFAULT_WINDOW_DAYS) : today);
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
    // A game with no time yet carries midnight at the venue; only its day means anything
    start_time: (game.time_tbd ? game.date?.slice(0, 10) : game.date) ?? null,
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

/** A feed can leave a played game "scheduled" for a while; one that started this long ago is not next. */
const STALE_AFTER_MS = 3 * 60 * 60_000;

function isUpcoming(game: Game, now: Date): boolean {
  if (game.time_tbd || !game.start_time) return true;
  return Date.parse(game.start_time) > now.getTime() - STALE_AFTER_MS;
}

export async function findNextGame({
  team_id,
  from_date,
  timezone = DEFAULT_TIMEZONE,
}: FindNextGameInput): Promise<FindNextGameOutput> {
  const now = new Date();
  const today = todayIn(timezone, now);
  const start = from_date && from_date > today ? from_date : today;
  const end = addDays(start, MAX_RANGE_DAYS);
  const { games, partial, failed_leagues, leagues } = await queryGames({
    team_ids: [team_id],
    status: 'scheduled',
    order: 'asc',
    // A few, so a stale game earlier today does not hide the real next one
    limit: 3,
    timezone,
    start_date: start,
    end_date: end,
  });
  const game = games.find((candidate) => isUpcoming(candidate, now)) ?? null;
  return {
    generated_at: isoNow(),
    team_id,
    searched_until: end,
    game,
    partial,
    failed_leagues,
    leagues: game ? { [game.league_entity_id]: leagues[game.league_entity_id]! } : {},
  };
}
