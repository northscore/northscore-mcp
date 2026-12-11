// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  FindNextGameOutput,
  Game,
  GetGamesOutput,
  GetStandingsOutput,
  StandingsRow,
} from '../../src/contract/outputs.js';
import { renderGames, renderNextGame, type GamesView } from '../../ui/src/games.js';
import { renderStandings, type StandingsView } from '../../ui/src/standings.js';

// Local noon, so day labels do not depend on the machine's time zone
const NOW = new Date(2026, 10, 10, 12, 0, 0);
const at = (days: number, hour = 19) => new Date(2026, 10, 10 + days, hour).toISOString();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

function game(overrides: Partial<Game> = {}): Game {
  return {
    id: 'g1',
    league_entity_id: 'cebl',
    sport: 'basketball',
    start_time: at(0),
    state: 'scheduled',
    home: { entity_id: 'cebl_calgary', name: 'Calgary Surge' },
    away: { entity_id: 'cebl_winnipeg', name: 'Winnipeg Sea Bears' },
    ...overrides,
  };
}

function gamesOutput(games: Game[], overrides: Partial<GetGamesOutput> = {}): GetGamesOutput {
  return {
    generated_at: NOW.toISOString(),
    timezone: 'America/Toronto',
    start_date: '2026-11-10',
    end_date: '2026-11-24',
    count: games.length,
    has_more: false,
    partial: false,
    failed_leagues: [],
    leagues: { cebl: { name: 'CEBL', href: 'https://northscore.ca/cebl' } },
    games,
    ...overrides,
  };
}

function gamesView(overrides: Partial<GamesView> = {}): GamesView {
  return {
    open: vi.fn(),
    logos: {},
    locale: 'en-CA',
    expanded: false,
    onExpand: vi.fn(),
    ...overrides,
  };
}

const text = (el: HTMLElement) => el.textContent ?? '';
const rows = (el: HTMLElement) => el.querySelectorAll('li.game');

describe('games card', () => {
  it('groups games under Yesterday, Today and Tomorrow', () => {
    const el = renderGames(
      gamesOutput([
        game({ start_time: at(-1) }),
        game({ start_time: at(0) }),
        game({ start_time: at(1) }),
      ]),
      gamesView(),
    );
    const days = [...el.querySelectorAll('li.day')].map((day) => day.textContent);
    expect(days).toEqual(['Yesterday', 'Today', 'Tomorrow']);
  });

  it('shows one heading for several games on the same day', () => {
    const el = renderGames(gamesOutput([game({ id: 'a' }), game({ id: 'b' })]), gamesView());
    expect(el.querySelectorAll('li.day')).toHaveLength(1);
    expect(rows(el)).toHaveLength(2);
  });

  it('treats a day-only start as that local day, with the time to be announced', () => {
    const el = renderGames(
      gamesOutput([game({ start_time: '2026-11-11', time_tbd: true })]),
      gamesView(),
    );
    expect(text(el)).toContain('Tomorrow');
    expect(text(el)).toContain('TBD');
  });

  it('says when the date is missing', () => {
    const el = renderGames(gamesOutput([game({ start_time: null })]), gamesView());
    expect(text(el)).toContain('Date to be announced');
  });

  it('shows a live game with its clock, and a final with only the detail of its status', () => {
    const el = renderGames(
      gamesOutput([
        game({ id: 'l', state: 'live', status_text: 'Q3 4:12' }),
        game({ id: 'f', state: 'final', status_text: 'FINAL - OT' }),
      ]),
      gamesView(),
    );
    const [live, final] = [...rows(el)];
    expect(live?.classList.contains('is-live')).toBe(true);
    expect(live?.querySelector('.chip.live')?.textContent).toBe('Live');
    expect(live?.querySelector('.sub')?.textContent).toBe('Q3 4:12');
    expect(final?.querySelector('.strong')?.textContent).toBe('Final');
    expect(final?.querySelector('.sub')?.textContent).toBe('OT');
  });

  it('labels postponed and cancelled games', () => {
    const el = renderGames(
      gamesOutput([game({ state: 'postponed' }), game({ state: 'cancelled' })]),
      gamesView(),
    );
    expect([...el.querySelectorAll('.status .strong')].map((s) => s.textContent)).toEqual([
      'Postponed',
      'Cancelled',
    ]);
  });

  it('dims only the losing team of a final game', () => {
    const el = renderGames(
      gamesOutput([
        game({
          state: 'final',
          home: { entity_id: 'h', name: 'Home', score: 71 },
          away: { entity_id: 'a', name: 'Away', score: 89 },
        }),
      ]),
      gamesView(),
    );
    const lost = [...el.querySelectorAll('.team.lost .name')].map((n) => n.textContent);
    expect(lost).toEqual(['Home']);
  });

  it('dims nobody in a live game or a tie', () => {
    const el = renderGames(
      gamesOutput([
        game({
          state: 'live',
          home: { entity_id: 'h', name: 'Home', score: 1 },
          away: { entity_id: 'a', name: 'Away', score: 2 },
        }),
        game({
          state: 'final',
          home: { entity_id: 'h', name: 'Home', score: 2 },
          away: { entity_id: 'a', name: 'Away', score: 2 },
        }),
      ]),
      gamesView(),
    );
    expect(el.querySelector('.team.lost')).toBeNull();
  });

  it('names the league on each game only when several leagues are shown', () => {
    const single = renderGames(gamesOutput([game()]), gamesView());
    expect(single.querySelector('h1')?.textContent).toBe('CEBL');
    expect(single.querySelector('.details')).toBeNull();

    const multi = renderGames(
      gamesOutput([game()], {
        leagues: {
          cebl: { name: 'CEBL', href: null },
          cfl: { name: 'CFL', href: null },
        },
      }),
      gamesView(),
    );
    expect(multi.querySelector('h1')?.textContent).toBe('Games');
    expect(multi.querySelector('.details')?.textContent).toContain('CEBL');
  });

  it('shows 5 games, then all of them after "Show all"', () => {
    const many = Array.from({ length: 8 }, (_, i) => game({ id: `g${i}` }));
    const onExpand = vi.fn();
    const collapsed = renderGames(gamesOutput(many), gamesView({ onExpand }));
    expect(rows(collapsed)).toHaveLength(5);
    const button = collapsed.querySelector<HTMLButtonElement>('button.show-all');
    expect(button?.textContent).toBe('Show all 8 games');
    button?.click();
    expect(onExpand).toHaveBeenCalledOnce();

    const expanded = renderGames(gamesOutput(many), gamesView({ expanded: true }));
    expect(rows(expanded)).toHaveLength(8);
    expect(expanded.querySelector('button.show-all')).toBeNull();
  });

  it('warns about missing leagues and about more matches than were returned', () => {
    const el = renderGames(gamesOutput([game()], { partial: true, has_more: true }), gamesView());
    expect(text(el)).toContain('Some leagues could not be loaded');
    expect(text(el)).toContain('More games match');
  });

  it('shows an empty state and still links to the site through the host', () => {
    const open = vi.fn();
    const el = renderGames(gamesOutput([]), gamesView({ open }));
    expect(text(el)).toContain('No games in this date range.');
    el.querySelector('a')?.click();
    expect(open).toHaveBeenCalledWith('https://northscore.ca/cebl');
  });
});

describe('next game card', () => {
  const next = (overrides: Partial<FindNextGameOutput> = {}): FindNextGameOutput => ({
    generated_at: NOW.toISOString(),
    team_id: 'cebl_calgary',
    searched_until: '2027-11-10',
    game: game({ start_time: at(1) }),
    partial: false,
    failed_leagues: [],
    leagues: { cebl: { name: 'CEBL', href: 'https://northscore.ca/cebl' } },
    ...overrides,
  });

  it('shows the game and when it is', () => {
    const el = renderNextGame(next(), gamesView());
    expect(el.querySelector('.when')?.textContent).toBe('Tomorrow');
    expect(rows(el)).toHaveLength(1);
  });

  it('says how far it looked when no game is scheduled', () => {
    const el = renderNextGame(next({ game: null }), gamesView());
    expect(text(el)).toMatch(/No game is scheduled through .*2027/);
  });
});

describe('standings card', () => {
  const row = (name: string, overrides: Partial<StandingsRow> = {}): StandingsRow => ({
    rank: 1,
    entity_id: null,
    name,
    short_name: null,
    abbreviation: null,
    href: null,
    logo_url: null,
    wins: 10,
    losses: 5,
    played: 15,
    points: null,
    stats: {},
    ...overrides,
  });

  const standings = (tables: GetStandingsOutput['tables']): GetStandingsOutput => ({
    generated_at: NOW.toISOString(),
    league: { entity_id: 'cebl', sport: 'basketball', name: 'CEBL', href: null },
    tables,
  });

  const view = (overrides: Partial<StandingsView> = {}): StandingsView => ({
    open: vi.fn(),
    table: 0,
    onTable: vi.fn(),
    ...overrides,
  });

  const headers = (el: HTMLElement) =>
    [...el.querySelectorAll('thead th')].map((th) => th.textContent);

  it('picks points when the league has them, else a winning percentage', () => {
    const withPoints = renderStandings(
      standings([{ title: null, rows: [row('A', { points: 21 })] }]),
      view(),
    );
    expect(headers(withPoints)).toEqual(['Rank', 'Team', 'GP', 'W', 'L', 'PTS']);

    const withPct = renderStandings(
      standings([{ title: null, rows: [row('A', { stats: { win_percentage: 0.667 } })] }]),
      view(),
    );
    expect(headers(withPct)).toEqual(['Rank', 'Team', 'GP', 'W', 'L', 'PCT']);
    expect(withPct.querySelector('td.key')?.textContent).toBe('.667');
  });

  it('prefers overtime losses over ties, and shows ties when there are none', () => {
    const both = renderStandings(
      standings([{ title: null, rows: [row('A', { stats: { overtime_losses: 2, ties: 1 } })] }]),
      view(),
    );
    expect(headers(both)).toContain('OTL');
    expect(headers(both)).not.toContain('T');

    const ties = renderStandings(
      standings([{ title: null, rows: [row('A', { stats: { drawn: 3 } })] }]),
      view(),
    );
    expect(headers(ties)).toContain('T');
  });

  it('shows a dash for a missing value', () => {
    const el = renderStandings(
      standings([{ title: null, rows: [row('A', { played: null, points: 4 })] }]),
      view(),
    );
    expect(el.querySelector('tbody td:nth-child(3)')?.textContent).toBe('–');
  });

  it('shows tabs only for several tables, and reports the tab clicked', () => {
    const onTable = vi.fn();
    const el = renderStandings(
      standings([
        { title: 'East', rows: [row('A')] },
        { title: 'West', rows: [row('B')] },
      ]),
      view({ table: 1, onTable }),
    );
    const tabs = [...el.querySelectorAll<HTMLButtonElement>('button.tab')];
    expect(tabs.map((t) => [t.textContent, t.getAttribute('aria-pressed')])).toEqual([
      ['East', 'false'],
      ['West', 'true'],
    ]);
    expect(el.querySelector('tbody')?.textContent).toContain('B');
    tabs[0]?.click();
    expect(onTable).toHaveBeenCalledWith(0);

    const single = renderStandings(standings([{ title: null, rows: [row('A')] }]), view());
    expect(single.querySelector('.tabs')).toBeNull();
  });

  it('falls back to the first table when the selected one is gone', () => {
    const el = renderStandings(
      standings([{ title: 'East', rows: [row('A')] }]),
      view({ table: 5 }),
    );
    expect(el.querySelector('tbody')?.textContent).toContain('A');
  });

  it('shows an empty state when there are no rows', () => {
    expect(text(renderStandings(standings([]), view()))).toContain('No standings yet.');
    expect(text(renderStandings(standings([{ title: null, rows: [] }]), view()))).toContain(
      'No standings yet.',
    );
  });
});
