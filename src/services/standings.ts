/**
 * Standings service: one league's tables with team links.
 */

import type { GetStandingsInput, GetStandingsOutput, StandingsRow } from '../contract/index.js';
import { STANDINGS_CACHE_SECONDS } from '../constants/index.js';
import { LEAGUES, leaguesOfOrganization, organizationOf } from '../constants/leagues.js';
import { ToolError } from '../errors.js';
import type { GenericStandings, StandingsData } from '../types/index.js';
import { fetchEnvelope } from './api/client.js';
import { lookupEntities, type EntityInfo } from './entities.js';
import { isoNow } from './time.js';

interface StandingsTable {
  /** Conference, division or group; null when the league has a single table */
  title: string | null;
  rows: GenericStandings[];
}

/** Keys that hold the full table; HOME/AWAY repeat the same teams as splits. */
const OVERALL_KEYS = ['OVERALL', 'TOTAL'];
const SPLIT_KEYS = ['HOME', 'AWAY'];

function groupBy(rows: GenericStandings[], key: (row: GenericStandings) => string | null) {
  const tables = new Map<string | null, GenericStandings[]>();
  for (const row of rows) {
    const title = key(row);
    const group = tables.get(title);
    if (group) group.push(row);
    else tables.set(title, [row]);
  }
  return [...tables].map(([title, group]): StandingsTable => ({ title, rows: group }));
}

/**
 * Turn any standings payload into titled tables.
 * - A keyed object with an OVERALL/TOTAL key is one table (HOME/AWAY dropped).
 * - Any other keyed object is one table per key (conference or division).
 * - A flat list is split by `division` when rows carry one.
 */
export function normalizeStandings(data: StandingsData): StandingsTable[] {
  if (Array.isArray(data)) return groupBy(data, (row) => row.division ?? null);

  const overall = OVERALL_KEYS.find((key) => data[key]);
  if (overall) return [{ title: null, rows: data[overall] ?? [] }];

  return Object.entries(data)
    .filter(([key]) => !SPLIT_KEYS.includes(key))
    .map(([title, rows]) => ({ title, rows }));
}

const PLAYED_KEYS = ['played', 'games_played', 'matches_played'];

function statNumber(stats: GenericStandings['stats'], keys: string[]): number | null {
  for (const key of keys) {
    const value = stats?.[key];
    if (typeof value === 'number') return value;
  }
  return null;
}

export function toRow(row: GenericStandings, entity: EntityInfo | undefined): StandingsRow {
  const { team, stats = {} } = row;
  return {
    rank: row.rank,
    entity_id: team.team_entity_id ?? null,
    name: team.name.en,
    short_name: team.short_name?.en ?? null,
    abbreviation: team.abbreviation ?? null,
    href: entity?.href ?? null,
    logo_url: entity?.logoUrl ?? null,
    wins: row.wins,
    losses: row.losses,
    played: statNumber(stats, PLAYED_KEYS),
    points: statNumber(stats, ['points']),
    stats,
  };
}

/** Keep only the table named `group` (case-insensitive). */
export function selectGroup(tables: StandingsTable[], group: string | undefined): StandingsTable[] {
  if (!group) return tables;
  const wanted = group.toLowerCase();
  const match = tables.filter((table) => table.title?.toLowerCase() === wanted);
  if (match.length > 0) return match;

  const titles = tables.flatMap((table) => table.title ?? []);
  throw new ToolError(
    titles.length > 0
      ? `Unknown group "${group}". Groups in this league: ${titles.join(', ')}.`
      : 'This league has a single table; leave group out.',
  );
}

function resolveLeague(leagueId: string): { sport: string; path: string } {
  const league = LEAGUES.get(leagueId);
  if (league?.standingsPath) return { sport: league.sport, path: league.standingsPath };

  const sameOrganization = leaguesOfOrganization(organizationOf(leagueId))
    .filter((candidate) => candidate.standingsPath)
    .map((candidate) => candidate.id);
  const reason = league ? `${leagueId} has no standings` : `Unknown league id "${leagueId}"`;
  const hint =
    sameOrganization.length > 0
      ? ` Leagues with standings in this organization: ${sameOrganization.join(', ')}.`
      : '';
  throw new ToolError(`${reason}.${hint} Use search_leagues to find league ids.`);
}

export async function getStandings({
  league_id,
  group,
}: GetStandingsInput): Promise<GetStandingsOutput> {
  const { sport, path } = resolveLeague(league_id);
  const { data } = await fetchEnvelope<StandingsData>(
    path,
    {},
    { cacheSeconds: STANDINGS_CACHE_SECONDS },
  );
  const tables = selectGroup(normalizeStandings(data), group);

  const entities = await lookupEntities([
    league_id,
    ...tables.flatMap((table) => table.rows.flatMap((row) => row.team.team_entity_id ?? [])),
  ]);
  const leagueEntity = entities.get(league_id);

  return {
    generated_at: isoNow(),
    // The API's own league id on standings rows is not canonical for CHL, CJHL and PSL
    league: {
      entity_id: league_id,
      name: leagueEntity?.name ?? null,
      href: leagueEntity?.href ?? null,
      sport,
    },
    tables: tables.map(({ title, rows }) => ({
      title,
      rows: rows.map((row) => toRow(row, entities.get(row.team.team_entity_id ?? ''))),
    })),
  };
}
