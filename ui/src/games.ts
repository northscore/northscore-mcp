import type { FindNextGameOutput, Game, GetGamesOutput } from '../../src/contract/outputs.js';
import { badge, h, link, type OpenLink } from './dom.js';

export interface GamesView {
  open: OpenLink;
  /** Team logo URLs by entity id, sent to the view only */
  logos: Record<string, string>;
  locale: string | undefined;
  expanded: boolean;
  onExpand: () => void;
}

/** Games shown before "Show all": an inline card should stay a glance, not a page. */
export const INLINE_GAMES = 5;
const SITE_URL = 'https://northscore.ca';
const DAY_MS = 86_400_000;

/** A game's start as a local Date; a day-only value ("time to be announced") is that local day. */
function startOf(game: Game): Date | null {
  if (!game.start_time) return null;
  if (game.time_tbd) {
    const [year = 0, month = 1, day = 1] = game.start_time.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  const date = new Date(game.start_time);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dayLabel(date: Date | null, locale: string | undefined, now = new Date()): string {
  if (!date) return 'Date to be announced';
  const midnight = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const offset = Math.round((midnight(date) - midnight(now)) / DAY_MS);
  if (offset === 0) return 'Today';
  if (offset === 1) return 'Tomorrow';
  if (offset === -1) return 'Yesterday';
  return date.toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  });
}

function timeLabel(game: Game, locale: string | undefined): string {
  const date = startOf(game);
  if (!date || game.time_tbd) return 'TBD';
  return date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
}

function statusCell(game: Game, locale: string | undefined): HTMLElement {
  switch (game.state) {
    case 'live':
      return h(
        'div',
        { class: 'status' },
        h('span', { class: 'chip live' }, 'Live'),
        game.status_text && h('span', { class: 'sub' }, game.status_text),
      );
    case 'final':
      return h(
        'div',
        { class: 'status' },
        h('span', { class: 'strong' }, 'Final'),
        // "FINAL - OT" keeps only its detail
        game.status_text &&
          h('span', { class: 'sub' }, game.status_text.replace(/^final\s*-?\s*/i, '')),
      );
    case 'postponed':
    case 'cancelled':
      return h(
        'div',
        { class: 'status' },
        h('span', { class: 'strong' }, game.state === 'postponed' ? 'Postponed' : 'Cancelled'),
      );
    default:
      return h('div', { class: 'status' }, h('span', { class: 'strong' }, timeLabel(game, locale)));
  }
}

function teamRow(team: Game['home'], other: Game['home'], game: Game, view: GamesView) {
  const lost =
    game.state === 'final' &&
    team.score !== undefined &&
    other.score !== undefined &&
    team.score < other.score;
  const logo = team.entity_id ? view.logos[team.entity_id] : undefined;
  return h(
    'div',
    { class: lost ? 'team lost' : 'team' },
    badge(team.name, logo, team.abbreviation),
    h('span', { class: 'name' }, team.name),
    team.score !== undefined && h('span', { class: 'score' }, team.score),
  );
}

function gameCard(game: Game, leagueName: string | null, view: GamesView): HTMLElement {
  const details = [leagueName, game.competition, game.venue, game.broadcasts?.join(', ')].filter(
    Boolean,
  );
  return h(
    'li',
    { class: game.state === 'live' ? 'game is-live' : 'game' },
    h(
      'div',
      { class: 'matchup' },
      h(
        'div',
        { class: 'teams' },
        teamRow(game.away, game.home, game, view),
        teamRow(game.home, game.away, game, view),
      ),
      statusCell(game, view.locale),
    ),
    details.length > 0 && h('p', { class: 'details' }, details.join(' · ')),
  );
}

function footer(href: string | null | undefined, label: string, open: OpenLink): HTMLElement {
  return h(
    'footer',
    null,
    link(
      href ?? SITE_URL,
      open,
      { class: 'more' },
      h('span', { class: 'mark', 'aria-hidden': 'true' }),
      label,
    ),
  );
}

function notice(partial: boolean): HTMLElement | false {
  return (
    partial &&
    h('p', { class: 'notice' }, 'Some leagues could not be loaded, so games may be missing.')
  );
}

export function renderGames(data: GetGamesOutput, view: GamesView): HTMLElement {
  const leagueIds = Object.keys(data.leagues);
  const single = leagueIds.length === 1 ? data.leagues[leagueIds[0] ?? ''] : undefined;
  const title = single?.name ?? 'Games';

  if (data.games.length === 0) {
    return h(
      'section',
      { class: 'card' },
      h('header', null, h('h1', null, title)),
      h('p', { class: 'empty' }, 'No games in this date range.'),
      notice(data.partial),
      footer(single?.href, 'Open Northscore', view.open),
    );
  }

  const shown = view.expanded ? data.games : data.games.slice(0, INLINE_GAMES);
  const list = h('ul', { class: 'games' });
  let lastDay = '';
  for (const game of shown) {
    const day = dayLabel(startOf(game), view.locale);
    if (day !== lastDay) {
      list.append(h('li', { class: 'day' }, day));
      lastDay = day;
    }
    const leagueName = single ? null : (data.leagues[game.league_entity_id]?.name ?? null);
    list.append(gameCard(game, leagueName, view));
  }

  const hidden = data.games.length - shown.length;
  const showAll = h(
    'button',
    { type: 'button', class: 'show-all' },
    `Show all ${data.games.length} games`,
  );
  showAll.addEventListener('click', view.onExpand);

  return h(
    'section',
    { class: 'card' },
    h('header', null, h('h1', null, title)),
    list,
    hidden > 0 && showAll,
    hidden === 0 &&
      data.has_more &&
      h('p', { class: 'notice' }, 'More games match. Ask for a narrower range to see them.'),
    notice(data.partial),
    footer(single?.href, single ? `${title} on Northscore` : 'Open Northscore', view.open),
  );
}

export function renderNextGame(data: FindNextGameOutput, view: GamesView): HTMLElement {
  const { game } = data;
  if (!game) {
    const until = new Date(`${data.searched_until}T12:00:00`).toLocaleDateString(view.locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return h(
      'section',
      { class: 'card' },
      h('header', null, h('h1', null, 'Next game')),
      h('p', { class: 'empty' }, `No game is scheduled through ${until}.`),
      notice(data.partial),
      footer(null, 'Open Northscore', view.open),
    );
  }
  const league = data.leagues[game.league_entity_id];
  return h(
    'section',
    { class: 'card' },
    h(
      'header',
      null,
      h('h1', null, 'Next game'),
      h('span', { class: 'when' }, dayLabel(startOf(game), view.locale)),
    ),
    h('ul', { class: 'games' }, gameCard(game, league?.name ?? null, view)),
    footer(
      league?.href,
      league?.name ? `${league.name} on Northscore` : 'Open Northscore',
      view.open,
    ),
  );
}
