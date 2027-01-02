import { describe, expect, it } from 'vitest';
import { LEAGUES, leaguesOfOrganization, organizationOf } from '@/constants/leagues.js';

function standingsPath(id: string): string | undefined {
  return LEAGUES.get(id)?.standingsPath ?? undefined;
}

describe('league table', () => {
  it.each([
    ['cebl', '/cebl/standings'],
    ['cpl', '/cpl/standings'],
    ['nsl', '/nsl/standings'],
    ['chl_ohl', '/chl/ohl/standings'],
    ['chl_qmjhl', '/chl/qmjhl/standings'],
    ['cjhl_ojhl', '/cjhl/ojhl/standings'],
    ['psl_ppl-mens', '/psl/ppl-mens/standings'],
    ['psl_opl-u20-womens', '/psl/opl-u20-womens/standings'],
    ['usports_wbb', '/usports/basketball/wbb/standings'],
    ['usports_mhky', '/usports/ice_hockey/mhky/standings'],
    ['ocaa_mvb', '/ocaa/volleyball/mvb/standings'],
    ['pacwest_wsoc', '/pacwest/soccer/wsoc/standings'],
    ['acac_mhky', '/acac/ice_hockey/mhky/standings'],
    ['acac_whky', '/acac/ice_hockey/whky/standings'],
    ['rseq_mbb', '/rseq/basketball/mbb/standings'],
  ])('maps %s to %s', (id, path) => {
    expect(standingsPath(id)).toBe(path);
  });

  it('has no standings for schedule-only leagues and national championships', () => {
    for (const id of ['usports_wrug', 'usports_wfh', 'ccaa_mbb', 'ccaa_wsoc']) {
      expect(LEAGUES.has(id)).toBe(true);
      expect(standingsPath(id)).toBeUndefined();
    }
  });

  it('has college hockey for U SPORTS and ACAC only', () => {
    const hockey = [...LEAGUES.keys()].filter((id) => /_[mw]hky$/.test(id));
    expect(hockey).toEqual(['usports_mhky', 'usports_whky', 'acac_mhky', 'acac_whky']);
  });

  it('groups leagues by organization prefix', () => {
    expect(organizationOf('usports_wbb_carleton')).toBe('usports');
    expect(organizationOf('cebl')).toBe('cebl');
    expect(leaguesOfOrganization('chl').map((league) => league.id)).toEqual([
      'chl_ohl',
      'chl_whl',
      'chl_qmjhl',
    ]);
    expect(leaguesOfOrganization('rseq').map((league) => league.id)).toEqual([
      'rseq_mbb',
      'rseq_wbb',
      'rseq_mvb',
      'rseq_wvb',
      'rseq_msoc',
      'rseq_wsoc',
    ]);
    expect(leaguesOfOrganization('nope')).toEqual([]);
  });
});
