import { z } from 'zod';
import { DEFAULT_TIMEZONE, MAX_RANGE_DAYS } from './dates.js';
import { ENTITY_KINDS, dateSchema, entityIdSchema, sportSchema, timezoneSchema } from './ids.js';

export const searchLeaguesInput = z.strictObject({
  query: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .describe('Name or part of a name, e.g. "carleton", "calgary surge", "whl"'),
  kind: z.enum(ENTITY_KINDS).optional().describe('Only this kind of result'),
  sport: sportSchema.optional().describe('Only this sport'),
  limit: z.number().int().min(1).max(25).default(10).describe('Most results to return'),
});

export const getGamesInput = z.strictObject({
  sport: sportSchema.optional().describe('Only games of this sport'),
  league_ids: z
    .array(entityIdSchema)
    .max(15)
    .optional()
    .describe('League ids, e.g. "cebl", "chl_ohl", "usports_wbb". A game matches any of them'),
  organization_ids: z
    .array(entityIdSchema)
    .max(10)
    .optional()
    .describe('Organization ids covering all their leagues, e.g. "usports", "chl", "ocaa"'),
  team_ids: z
    .array(entityIdSchema)
    .max(20)
    .optional()
    .describe('Team ids, e.g. "cebl_calgary", "usports_wbb_carleton"'),
  status: z
    .enum(['scheduled', 'live', 'final', 'all'])
    .default('all')
    .describe('"final" includes overtime and shootout results; postponed games only in "all"'),
  timezone: timezoneSchema
    .optional()
    .describe(`IANA timezone the dates are read in. Default ${DEFAULT_TIMEZONE}`),
  start_date: dateSchema
    .optional()
    .describe('First day, YYYY-MM-DD. Default: today (14 days before a past end_date)'),
  end_date: dateSchema
    .optional()
    .describe(
      `Last day (inclusive), YYYY-MM-DD, at most ${MAX_RANGE_DAYS} days after start_date. Default: 14 days after start_date, or today if later`,
    ),
  limit: z.number().int().min(1).max(100).default(20).describe('Most games to return'),
  order: z
    .enum(['asc', 'desc'])
    .default('asc')
    .describe('By start time: "asc" soonest first, "desc" latest first (use for recent results)'),
});

export const getStandingsInput = z.strictObject({
  league_id: entityIdSchema.describe('League id, e.g. "chl_ohl", "usports_wbb", "cpl"'),
  group: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .optional()
    .describe('Only this conference or division, e.g. "OUA", "East". Case-insensitive'),
});

export const findNextGameInput = z.strictObject({
  team_id: entityIdSchema.describe('Team id, e.g. "cebl_calgary"'),
  from_date: dateSchema
    .optional()
    .describe('Search from this day (today or later), YYYY-MM-DD. Default: today'),
  timezone: timezoneSchema
    .optional()
    .describe(`IANA timezone the dates are read in. Default ${DEFAULT_TIMEZONE}`),
});

export type SearchLeaguesInput = z.output<typeof searchLeaguesInput>;
export type GetGamesInput = z.output<typeof getGamesInput>;
export type GetStandingsInput = z.output<typeof getStandingsInput>;
export type FindNextGameInput = z.output<typeof findNextGameInput>;
