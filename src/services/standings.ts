/**
 * Standings service: one league's tables with team links.
 */

import type { GetStandingsInput, GetStandingsOutput, StandingsRow } from '../contract/index.js';
import { LEAGUES, leaguesOfOrganization, organizationOf } from '../constants/leagues.js';
import { ToolError } from '../errors.js';
import type { GenericStandings, StandingsData } from '../types/index.js';
import { fetchEnvelope } from './api/client.js';
import { normalizeStandings, type StandingsTable } from './api/normalizers.js';
import { lookupEntities, type EntityInfo } from './entities.js';
import { isoNow } from './time.js';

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

function resolveLeague(leagueId: string) {
  const league = LEAGUES.get(leagueId);
  if (league?.standings) return { ...league, standings: league.standings };

  const sameOrganization = leaguesOfOrganization(organizationOf(leagueId))
    .filter((candidate) => candidate.standings)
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
  season,
  group,
}: GetStandingsInput): Promise<GetStandingsOutput> {
  const league = resolveLeague(league_id);
  const { path, seasonParam } = league.standings;
  if (season !== undefined && !seasonParam) {
    throw new ToolError(`${league_id} has no season option; only the current season is available.`);
  }

  const { data } = await fetchEnvelope<StandingsData>(
    path,
    seasonParam && season !== undefined ? { [seasonParam]: season } : {},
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
      sport: league.sport,
    },
    tables: tables.map(({ title, rows }) => ({
      title,
      rows: rows.map((row) => toRow(row, entities.get(row.team.team_entity_id ?? ''))),
    })),
  };
}
