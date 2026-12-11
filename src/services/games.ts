/**
 * Games service: `GET /games` projected into compact, link-enriched games.
 */

import { GAMES_CACHE_SECONDS, GAMES_TIMEOUT_MS } from '../constants/index.js';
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

const STATES: Readonly<Record<string, Exclude<GameState, 'unknown'>>> = {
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

/**
 * Fill the default window: today and the next 14 days, in `timezone`. With only an
 * `end_date` in the past ("results up to Dec 1") it is the 14 days up to that day. With only a
 * `start_date` it is 14 days from it, and at least up to today.
 */
export function resolveWindow(
  { start_date, end_date }: Pick<GetGamesInput, 'start_date' | 'end_date'>,
  timezone: string,
  now: Date = new Date(),
): { start_date: string; end_date: string } {
  const today = todayIn(timezone, now);
  const start =
    start_date ?? (end_date && end_date < today ? addDays(end_date, -DEFAULT_WINDOW_DAYS) : today);
  // No end_date: 14 days from the start, and never before today ("results since X")
  const windowEnd = addDays(start, DEFAULT_WINDOW_DAYS);
  const end = end_date ?? (windowEnd > today ? windowEnd : today);
  const problem = dateRangeError(start, end);
  if (problem) throw new ToolError(problem);
  return { start_date: start, end_date: end };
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
  // "FINAL - OT" is a final with a detail worth keeping; plain statuses need no text
  const [base = '', detail] = game.status.split(' - ');
  const state = STATES[base] ?? 'unknown';
  const scored = state === 'live' || state === 'final';
  const statusText = game.status_text ?? (detail ? game.status : null);
  const competition = game.competition && COMPETITIONS[game.competition];
  // Some feeds send a placeholder where the venue is not known
  const venue = game.venue && !/^(unknown|tbd|tba)$/i.test(game.venue.trim()) ? game.venue : null;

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
    ...(venue && { venue }),
    ...(game.broadcast?.length && { broadcasts: game.broadcast }),
    home: compactTeam(game.home_team, scored),
    away: compactTeam(game.away_team, scored),
  };
}

/** Name and page link of every league that appears in `games`. */
async function leaguesOf(games: Game[]): Promise<Record<string, LeagueRef>> {
  const ids = [...new Set(games.map((game) => game.league_entity_id))];
  const entities = await lookupEntities(ids);
  return Object.fromEntries(
    ids.map((id) => {
      const entity = entities.get(id);
      return [id, { name: entity?.name ?? null, href: entity?.href ?? null }];
    }),
  );
}

type GamesPage = Pick<GetGamesOutput, 'games' | 'has_more' | 'partial' | 'failed_leagues'>;

async function queryGames(params: QueryParams): Promise<GamesPage> {
  const { data, has_more, failed_leagues } = await fetchEnvelope<ApiGame[]>('/games', params, {
    cacheSeconds: GAMES_CACHE_SECONDS,
    timeoutMs: GAMES_TIMEOUT_MS,
  });
  const failed = failed_leagues ?? [];
  return {
    games: data.map(compactGame),
    has_more: has_more ?? false,
    partial: failed.length > 0,
    failed_leagues: failed,
  };
}

export async function getGames(input: GetGamesInput): Promise<GetGamesOutput> {
  const timezone = input.timezone ?? DEFAULT_TIMEZONE;
  const window = resolveWindow(input, timezone);
  const page = await queryGames({ ...input, ...window, timezone });
  return {
    generated_at: isoNow(),
    timezone,
    ...window,
    count: page.games.length,
    ...page,
    leagues: await leaguesOf(page.games),
  };
}

/** Logo URL of every team in `games` that has one, by entity id. For the view, not the model. */
export async function teamLogos(games: Game[]): Promise<Record<string, string>> {
  const ids = games
    .flatMap(({ home, away }) => [home.entity_id, away.entity_id])
    .filter((id) => id !== null);
  const entities = await lookupEntities(ids);
  return Object.fromEntries(
    [...entities].flatMap(([id, entity]) => (entity.logoUrl ? [[id, entity.logoUrl]] : [])),
  );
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
  const { games, partial, failed_leagues } = await queryGames({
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
    leagues: await leaguesOf(game ? [game] : []),
  };
}
