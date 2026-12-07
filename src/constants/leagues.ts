/**
 * Every league the Northscore API serves, keyed by canonical entity id
 * (`cebl`, `chl_ohl`, `usports_wbb`, `psl_ppl-mens`). The part before the first
 * `_` is the organization. Mirrors the API's own league list: the integration
 * test checks every id against the live API.
 */

import type { Sport } from '../contract/index.js';

export interface League {
  id: string;
  sport: Sport;
  /** Standings route and its season query param; null = the API has no standings. */
  standings: { path: string; seasonParam: 'season' | 'year' | null } | null;
}

type StandingsOptions = Pick<NonNullable<League['standings']>, 'seasonParam'>;

const leagues = new Map<string, League>();

function add(id: string, sport: Sport, path: string | null, options?: StandingsOptions): void {
  leagues.set(id, {
    id,
    sport,
    standings: path === null ? null : { path, seasonParam: options?.seasonParam ?? null },
  });
}

// Single-league organizations: /{id}/standings
add('cfl', 'football', '/cfl/standings');
add('cpl', 'soccer', '/cpl/standings');
add('cebl', 'basketball', '/cebl/standings');
add('hoopqueens', 'basketball', '/hoopqueens/standings');
add('npl', 'basketball', '/npl/standings');
add('nsl', 'soccer', '/nsl/standings', { seasonParam: 'season' });
add('mwba', 'basketball', '/mwba/standings');

for (const code of ['ohl', 'whl', 'qmjhl']) {
  add(`chl_${code}`, 'ice_hockey', `/chl/${code}/standings`);
}

for (const code of ['ajhl', 'cchl', 'mjhl', 'nojhl', 'ojhl', 'sijhl', 'sjhl', 'mhl', 'lhjaaaq']) {
  add(`cjhl_${code}`, 'ice_hockey', `/cjhl/${code}/standings`, { seasonParam: 'year' });
}

for (const tier of ['ppl', 'apl', 'bcpl', 'opl-1', 'opl-2', 'opl-3', 'opl-u20']) {
  for (const gender of ['mens', 'womens']) {
    add(`psl_${tier}-${gender}`, 'soccer', `/psl/${tier}-${gender}/standings`, {
      seasonParam: 'year',
    });
  }
}

/** College league code -> sport; also the sport path segment of its routes. */
const COLLEGE_CODES = {
  mbb: 'basketball',
  wbb: 'basketball',
  mvb: 'volleyball',
  wvb: 'volleyball',
  msoc: 'soccer',
  wsoc: 'soccer',
} as const satisfies Record<string, Sport>;

const USPORTS_CODES = {
  ...COLLEGE_CODES,
  mfb: 'football',
  mhky: 'ice_hockey',
  whky: 'ice_hockey',
} as const satisfies Record<string, Sport>;

for (const [code, sport] of Object.entries(USPORTS_CODES)) {
  add(`usports_${code}`, sport, `/usports/${sport}/${code}/standings`);
}
// Schedule only: the API has no standings for these
add('usports_wrug', 'rugby', null);
add('usports_wfh', 'field_hockey', null);

for (const conference of ['ocaa', 'acac', 'pacwest', 'acaa', 'mcac']) {
  for (const [code, sport] of Object.entries(COLLEGE_CODES)) {
    add(`${conference}_${code}`, sport, `/${conference}/${sport}/${code}/standings`);
  }
}
// National championships: games only
for (const [code, sport] of Object.entries(COLLEGE_CODES)) {
  add(`ccaa_${code}`, sport, null);
}

export const LEAGUES: ReadonlyMap<string, League> = leagues;

export function organizationOf(entityId: string): string {
  return entityId.split('_', 1)[0] ?? entityId;
}

/** Leagues of one organization, e.g. every `chl_*` league. */
export function leaguesOfOrganization(organizationId: string): League[] {
  return [...LEAGUES.values()].filter((league) => organizationOf(league.id) === organizationId);
}
