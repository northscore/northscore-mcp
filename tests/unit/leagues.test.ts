import { describe, expect, it } from 'vitest';
import { LEAGUES, leaguesOfOrganization, organizationOf } from '@/constants/leagues.js';

function standingsPath(id: string): string | undefined {
  return LEAGUES.get(id)?.standings?.path;
}

describe('league table', () => {
  it('holds every league the API serves', () => {
    // 7 pro + 3 CHL + 9 CJHL + 14 PSL + 11 U SPORTS + 30 conference + 6 CCAA nationals
    expect(LEAGUES.size).toBe(80);
    expect([...LEAGUES.keys()].every((id) => /^[a-z0-9][a-z0-9_-]*$/.test(id))).toBe(true);
  });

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

  it('knows which leagues take a season param', () => {
    expect(LEAGUES.get('nsl')?.standings?.seasonParam).toBe('season');
    expect(LEAGUES.get('cjhl_ojhl')?.standings?.seasonParam).toBe('year');
    expect(LEAGUES.get('psl_apl-mens')?.standings?.seasonParam).toBe('year');
    expect(LEAGUES.get('cfl')?.standings?.seasonParam).toBeNull();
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
