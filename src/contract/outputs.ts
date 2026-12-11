import { z } from 'zod';
import { GAME_STATES, ENTITY_KINDS } from './ids.js';

const nullableString = z.string().nullable();

export const leagueRefSchema = z.object({
  name: nullableString,
  href: nullableString.describe('northscore.ca page of the league'),
});

export const gameTeamSchema = z.object({
  entity_id: nullableString,
  name: z.string(),
  abbreviation: z.string().optional(),
  score: z.number().optional().describe('Absent unless the game is live or final'),
});

/** One game; optional fields are left out when unknown to keep results small. */
export const gameSchema = z.object({
  id: z.string(),
  league_entity_id: z.string().describe('Key into the result\'s "leagues" map'),
  sport: z.string(),
  start_time: nullableString.describe(
    'ISO 8601 UTC, or a bare YYYY-MM-DD day when "time_tbd" is true',
  ),
  time_tbd: z.literal(true).optional().describe('The start time is not announced yet'),
  state: z.enum(GAME_STATES),
  status_text: z
    .string()
    .optional()
    .describe('Live clock text, or the detail of a final such as "FINAL - OT"'),
  competition: z
    .string()
    .optional()
    .describe('Set for playoffs, championship, all-star and pre-season games'),
  venue: z.string().optional(),
  broadcasts: z.array(z.string()).optional(),
  home: gameTeamSchema,
  away: gameTeamSchema,
});

const leaguesSchema = z
  .record(z.string(), leagueRefSchema)
  .describe('League name and page link by entity id, for the leagues of the games returned');

const partialSchema = {
  partial: z.boolean().describe('True when some leagues failed to load, so games are missing'),
  failed_leagues: z.array(z.string()).describe('League ids that failed; a retry may succeed'),
  leagues: leaguesSchema,
};

export const getGamesOutput = z.object({
  generated_at: z.string(),
  timezone: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  count: z.number(),
  has_more: z
    .boolean()
    .describe('More games matched than "limit": narrow the dates or filters to see them'),
  ...partialSchema,
  games: z.array(gameSchema),
});

export const findNextGameOutput = z.object({
  generated_at: z.string(),
  team_id: z.string(),
  searched_until: z.string().describe('Last day searched'),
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
  stats: z
    .record(z.string(), z.union([z.number(), z.string(), z.null()]))
    .describe('League-specific columns such as draws, goals_for, streak'),
});

export const getStandingsOutput = z.object({
  generated_at: z.string(),
  league: leagueRefSchema.extend({ entity_id: z.string(), sport: z.string() }),
  tables: z.array(
    z.object({
      title: nullableString.describe('Conference or division; null when the league has one table'),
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
  league_entity_id: nullableString.describe('For a team, the league it plays in'),
  href: nullableString,
  logo_url: nullableString,
  capabilities: z.object({
    games: z
      .boolean()
      .describe('Usable in get_games (any kind) and, for a team, in find_next_game'),
    standings: z.boolean().describe('The league has standings for get_standings'),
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
