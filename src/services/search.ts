/**
 * search_leagues service: directory search plus what each hit supports.
 */

import { LEAGUES, leaguesOfOrganization, organizationOf } from '../constants/leagues.js';
import type { SearchLeaguesInput, SearchLeaguesOutput, SearchResult } from '../contract/index.js';
import { ToolError } from '../errors.js';
import { logger } from '../logger.js';
import { isDirectoryConfigured, lookupEntities, searchEntities } from './entities.js';
import type { EntityInfo, SearchHit } from './entities.js';

/** What the API can do with an entity id (the directory knows nothing of this). */
export function capabilitiesOf(
  hit: Pick<EntityInfo, 'id' | 'kind'>,
  leagueId: string | null,
): SearchResult['capabilities'] {
  switch (hit.kind) {
    case 'league':
      return { games: LEAGUES.has(hit.id), standings: Boolean(LEAGUES.get(hit.id)?.standings) };
    case 'organization':
      return { games: leaguesOfOrganization(hit.id).length > 0, standings: false };
    case 'team':
      return {
        games: leaguesOfOrganization(organizationOf(hit.id)).length > 0,
        standings: Boolean(leagueId && LEAGUES.get(leagueId)?.standings),
      };
  }
}

export function toSearchResult(hit: SearchHit, leagueId: string | null): SearchResult {
  return {
    entity_id: hit.id,
    name: hit.name,
    kind: hit.kind,
    sport: hit.sport,
    organization_id: organizationOf(hit.id),
    league_entity_id: hit.kind === 'team' ? leagueId : null,
    href: hit.href,
    logo_url: hit.logoUrl,
    capabilities: capabilitiesOf(hit, leagueId),
  };
}

export async function searchLeagues({
  query,
  kind,
  sport,
  limit,
}: SearchLeaguesInput): Promise<SearchLeaguesOutput> {
  if (!isDirectoryConfigured()) {
    throw new ToolError('Search is not configured on this server (entity directory unset).');
  }
  const hits = await searchEntities({ query, kind, sport, limit }).catch((error: unknown) => {
    logger.warn('Entity search failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw new ToolError('Search is temporarily unavailable. Retry shortly.');
  });

  // A team's league is its parent entity
  const parents = await lookupEntities(
    hits.filter((hit) => hit.kind === 'team').map((hit) => hit.id),
  );
  const results = hits.map((hit) => toSearchResult(hit, parents.get(hit.id)?.parentId ?? null));
  return { query, count: results.length, results };
}
