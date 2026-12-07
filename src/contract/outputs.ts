import { z } from 'zod';
import { GAME_STATES, ENTITY_KINDS } from './ids.js';

const nullableString = z.string().nullable();

export const leagueRefSchema = z.object({
  name: nullableString,
  /** northscore.ca page of the league */
  href: nullableString,
});

export const gameTeamSchema = z.object({
  entity_id: nullableString,
  name: z.string(),
  abbreviation: z.string().optional(),
  /** Absent unless the game is live or final */
  score: z.number().optional(),
});

/** One game; optional fields are left out when unknown to keep results small. */
export const gameSchema = z.object({
  id: z.string(),
  /** Key into the result's `leagues` map */
  league_entity_id: z.string(),
  sport: z.string(),
  /** ISO 8601 UTC; when `time_tbd` is true only the day is known */
  start_time: nullableString,
  time_tbd: z.literal(true).optional(),
  state: z.enum(GAME_STATES),
  /** Live clock text, or the detail of a final such as "FINAL - OT" */
  status_text: z.string().optional(),
  /** Set for playoffs, championship, all-star and pre-season games */
  competition: z.string().optional(),
  venue: z.string().optional(),
  broadcasts: z.array(z.string()).optional(),
  home: gameTeamSchema,
  away: gameTeamSchema,
});

/** League name and page link by entity id, for the leagues present in the games. */
const leaguesSchema = z.record(z.string(), leagueRefSchema);

const partialSchema = {
  /** True when some leagues failed to load, so games are missing */
  partial: z.boolean(),
  /** League entity ids that failed; a retry may succeed */
  failed_leagues: z.array(z.string()),
  leagues: leaguesSchema,
};

export const getGamesOutput = z.object({
  generated_at: z.string(),
  timezone: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  count: z.number(),
  /** More games matched than `limit`: narrow the dates or filters to see them */
  has_more: z.boolean(),
  ...partialSchema,
  games: z.array(gameSchema),
});

export const findNextGameOutput = z.object({
  generated_at: z.string(),
  team_id: z.string(),
  /** Last day searched */
  searched_until: z.string(),
  game: gameSchema.nullable(),
  ...partialSchema,
});

export const standingsRowSchema = z.object({
  rank: z.number(),
  entity_id: nullableString,
  name: z.string(),
  short_name: nullableString,
  abbreviation: nullableString,
  href: nullableString,
  logo_url: nullableString,
  wins: z.number(),
  losses: z.number(),
  played: z.number().nullable(),
  points: z.number().nullable(),
  /** League-specific columns such as draws, goals_for, streak */
  stats: z.record(z.string(), z.union([z.number(), z.string(), z.null()])),
});

export const getStandingsOutput = z.object({
  generated_at: z.string(),
  league: leagueRefSchema.extend({ entity_id: z.string(), sport: z.string() }),
  tables: z.array(
    z.object({
      /** Conference or division; null when the league has one table */
      title: nullableString,
      rows: z.array(standingsRowSchema),
    }),
  ),
});

export const searchResultSchema = z.object({
  entity_id: z.string(),
  name: z.string(),
  kind: z.enum(ENTITY_KINDS),
  sport: nullableString,
  organization_id: z.string(),
  /** For a team, the league it plays in */
  league_entity_id: nullableString,
  href: nullableString,
  logo_url: nullableString,
  capabilities: z.object({
    /** Usable in get_games (leagues and organizations) or find_next_game (teams) */
    games: z.boolean(),
    /** The league has standings for get_standings */
    standings: z.boolean(),
  }),
});

export const searchLeaguesOutput = z.object({
  query: z.string(),
  count: z.number(),
  results: z.array(searchResultSchema),
});

export type Game = z.infer<typeof gameSchema>;
export type GetGamesOutput = z.infer<typeof getGamesOutput>;
export type FindNextGameOutput = z.infer<typeof findNextGameOutput>;
export type StandingsRow = z.infer<typeof standingsRowSchema>;
export type GetStandingsOutput = z.infer<typeof getStandingsOutput>;
export type SearchResult = z.infer<typeof searchResultSchema>;
export type SearchLeaguesOutput = z.infer<typeof searchLeaguesOutput>;
