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
  ])('maps %s to %s', (id, path) => {
    expect(standingsPath(id)).toBe(path);
  });

  it('has no standings for schedule-only leagues and national championships', () => {
    for (const id of ['usports_wrug', 'usports_wfh', 'ccaa_mbb', 'ccaa_wsoc']) {
      expect(LEAGUES.has(id)).toBe(true);
      expect(standingsPath(id)).toBeUndefined();
    }
  });

  it('uses hyphenated PSL ids and the corrected QMJHL spelling', () => {
    expect(LEAGUES.has('psl_ppl-mens')).toBe(true);
    expect(LEAGUES.has('psl_ppl_mens')).toBe(false);
    expect(LEAGUES.has('chl_qmjhl')).toBe(true);
    expect(LEAGUES.has('chl_qjmhl')).toBe(false);
  });

  it('groups leagues by organization prefix', () => {
    expect(organizationOf('usports_wbb_carleton')).toBe('usports');
    expect(organizationOf('cebl')).toBe('cebl');
    expect(leaguesOfOrganization('chl').map((league) => league.id)).toEqual([
      'chl_ohl',
      'chl_whl',
      'chl_qmjhl',
    ]);
    expect(leaguesOfOrganization('nope')).toEqual([]);
  });
});
